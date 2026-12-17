/** Research capture preflight, no writes. A successful job is not EOD proof. */
import {createClient} from '@libsql/client';
import {readFile,appendFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {decodeSnapshot} from './rotation-outcomes.mjs';
const ok=(v,c)=>{if(!v)throw Error(c)};
const day=s=>typeof s==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const kst=t=>new Date(t.getTime()+32400000).toISOString().slice(0,10);
const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const num=x=>x!==null&&x!==undefined&&/^\d+$/.test(String(x))&&Number.isSafeInteger(Number(x))?Number(x):null;
export async function preflight(db,calendar,now=new Date(),{allowArchived=false,parent=null}={}){
 const receipt=kst(now);
 ok(Array.isArray(calendar)&&calendar.length>=2&&calendar.length<=400&&calendar.every((x,i)=>day(x.day)&&Number.isFinite(Date.parse(x.close))&&kst(new Date(x.close))===x.day&&(!i||x.day>calendar[i-1].day)),'ROTATION_CALENDAR_INVALID');
 // Require calendar to cover the present date, even around weekends/holidays.
 ok(calendar[0].day<=receipt&&calendar.at(-1).day>receipt,'ROTATION_CALENDAR_RANGE');
 const expected=calendar.filter(x=>Date.parse(x.close)<=now.getTime()).at(-1)?.day;
 ok(expected,'ROTATION_CALENDAR_NO_CLOSED_SESSION');
 let reads=0,alreadyArchived=false;
 const read=async(sql,args=[])=>{reads++;return (await db.execute({sql,args})).rows};
 const done=(status,extra={})=>({status,expected_day:expected,receipt_day:receipt,reads,writes:0,...extra});
 if(parent){
  ok(day(parent.day)&&sha(parent.hash)&&Number.isSafeInteger(parent.rows)&&parent.rows>=1700&&parent.rows<=10000,'ROTATION_PARENT_PROOF_INVALID');
  if(parent.day!==expected)return done('PARENT_NOT_LATEST_CLOSED_SESSION',{parent_day:parent.day});
 }
 const tables=new Set((await read("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_eod_ingest_audit_v1','blue_eod_daily_v1','blue_research_signal_audit_v1','blue_research_signals_v1','blue_rotation_observations_v1')")).map(r=>r.name));
 if(!['blue_eod_ingest_audit_v1','blue_eod_daily_v1','blue_research_signal_audit_v1','blue_research_signals_v1'].every(x=>tables.has(x)))return done('AUDIT_TABLE_MISSING');
 if(tables.has('blue_rotation_observations_v1')){
  const rows=await read('SELECT receipt_day,source_observed_at,payload_json,payload_sha256,recorded_at FROM blue_rotation_observations_v1 ORDER BY receipt_day DESC LIMIT 60');
  const seen=new Set();
  for(const r of rows){
   const a=decodeSnapshot({...r,observed_at_utc:r.source_observed_at}),at=Date.parse(r.recorded_at);
   ok(Number.isFinite(at)&&at>=Date.parse(a.source_observed_at)&&at<=now.getTime()&&kst(new Date(at))===a.receipt_day&&!seen.has(a.receipt_day),'ROTATION_ARCHIVE_TIMESTAMP');
   seen.add(a.receipt_day);
   if(a.receipt_day===receipt||a.source_day===expected){if(!allowArchived)return done('ALREADY_ARCHIVED');alreadyArchived=true;}
  }
 }
 const e=(await read('SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',[expected]))[0];
 if(!e)return done('EOD_NOT_READY');
 const n=num(e.row_count);
 if(parent)ok(e.day_sha256===parent.hash&&n===parent.rows,'ROTATION_PARENT_EOD_MISMATCH');
 ok(e.trade_day===expected&&n>=1700&&n<=10000&&sha(e.day_sha256)&&['KRX_PYKRX_EXACT_DAY_VERIFIED','KRX_OPENAPI_EXACT_DAY_VERIFIED'].includes(e.source),'ROTATION_EOD_AUDIT');
 const count=(await read('SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?',[expected]))[0];
 ok(num(count?.n)===n,'ROTATION_EOD_COUNT');
 const a=(await read('SELECT row_count,observed_stocks,signal_events,source_payload_sha256 FROM blue_research_signal_audit_v1 WHERE trade_day=?',[expected]))[0];
 if(!a||num(a.observed_stocks)!==n||!sha(a.source_payload_sha256))return done('SIGNAL_NOT_READY');
 const sc=(await read('SELECT COUNT(*) AS n FROM blue_research_signals_v1 WHERE trade_day=? AND source_payload_sha256=?',[expected,a.source_payload_sha256]))[0];
 ok(num(a.row_count)!==null&&num(sc?.n)===num(a.row_count),'ROTATION_SIGNAL_COUNT');
 return done('READY',{eod_rows:n,signal_rows:num(a.row_count),...(allowArchived?{already_archived:alreadyArchived}:{})});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let db;
 try{
  const mode=process.argv[3]||'inspect';
  ok(['inspect','verify','apply'].includes(mode),'ROTATION_GUARD_MODE');
  ok(process.env.TURSO_DATABASE_URL&&process.env.TURSO_AUTH_TOKEN,'ROTATION_DB_CONFIG');
  db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
  const parent=process.env.GITHUB_EVENT_NAME==='workflow_run'?{day:process.env.PARENT_DAY,hash:process.env.PARENT_HASH,rows:Number(process.env.PARENT_ROWS)}:null;
  const r=await preflight(db,JSON.parse(await readFile(process.argv[2],'utf8')),new Date(),{allowArchived:mode==='verify',parent});
  console.log('G158_ROTATION_ARCHIVE_PREFLIGHT',JSON.stringify(r));
  if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,'ready='+(r.status==='READY'&&mode!=='inspect'?'true':'false')+'\n');
  if(r.status==='READY'&&mode!=='inspect'&&process.env.GITHUB_ENV)await appendFile(process.env.GITHUB_ENV,'ROTATION_EXPECTED_DAY='+r.expected_day+'\nROTATION_EXPECTED_RECEIPT='+r.receipt_day+'\n');
 }catch(e){console.error('G158_PREFLIGHT_FAILED',/^[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1;}
 finally{db?.close();}
}
