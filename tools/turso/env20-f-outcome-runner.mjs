import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {outcomes} from './env20-f-outcome-core.mjs';

const hash=s=>createHash('sha256').update(s).digest('hex');
const q=(db,sql,args=[])=>db.execute({sql,args});
const validDay=s=>typeof s==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(s)&&
  Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const need=(x,m)=>{if(!x)throw Error(m)};
const table=async(db,name)=>(await q(db,"SELECT name FROM sqlite_master WHERE type='table' AND name=?",[name])).rows.length===1;
const CONFIRMED='blue_env20_f_capture_v1',PROVISIONAL='blue_env20_f_provisional_capture_v1';

// No fallback to a calendar inferred from available price rows.
export async function captureStart(db){
 const days=[];
 for(const name of [CONFIRMED,PROVISIONAL])if(await table(db,name)){
   const r=(await q(db,'SELECT MIN(day) AS day FROM '+name)).rows[0];
   if(r?.day!=null){need(validDay(r.day),'F_CAPTURE_DATE');days.push(r.day)}
 }
 return days.sort()[0]??null;
}
function calendarSessions(calendar,cutoff){
 need(validDay(cutoff)&&calendar?.source==='KRX_KOSPI_KOSDAQ_INDEX_CALENDAR'&&calendar.cutoff===cutoff&&validDay(calendar.start),'F_CALENDAR_PROOF');
 const s=calendar.sessions;
 need(Array.isArray(s)&&s.length>0&&s.every((d,i)=>validDay(d)&&d>=calendar.start&&d<=cutoff&&(!i||d>s[i-1])),'F_CALENDAR_ORDER');
 return s;
}
const validState=r=>[true,false,null].includes(r.chart_risk)&&[true,false,null].includes(r.market_risk)&&
 r.state===(r.chart_risk===true||r.market_risk===true?'RISK':r.chart_risk===false&&r.market_risk===false?'CLEAR':'UNKNOWN');
function validateEntry(r,day,kind){
 need(r?.day===day&&/^[0-9A-Z]{6}$/.test(r.code)&&Number.isSafeInteger(r.close)&&r.close>0&&validState(r),'F_CAPTURE_ROW');
 if(kind==='PROVISIONAL')need(typeof r.observed_at==='string'&&Number.isFinite(Date.parse(r.observed_at))&&
   new Date(Date.parse(r.observed_at)+9*3600000).toISOString().slice(0,10)===day,'F_CAPTURE_CLOCK');
}
async function auditedDays(db,start,cutoff,sessions){
 const audits=(await q(db,'SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day BETWEEN ? AND ? ORDER BY trade_day',[start,cutoff])).rows;
 const counts=(await q(db,'SELECT trade_day,COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day BETWEEN ? AND ? GROUP BY trade_day',[start,cutoff])).rows;
 const byDay=new Map(counts.map(r=>[String(r.trade_day),Number(r.n)]));
 const verified=new Set(),seen=new Set(),sessionSet=new Set(sessions);
 for(const a of audits){
  const d=String(a.trade_day),n=Number(a.row_count);
  need(validDay(d)&&!seen.has(d)&&sessionSet.has(d),'F_EOD_CALENDAR_MISMATCH');seen.add(d);
  if(Number.isSafeInteger(n)&&n>=1700&&n<=10000&&String(a.source).startsWith('KRX_')&&
    /^[a-f0-9]{64}$/.test(String(a.day_sha256))&&byDay.get(d)===n)verified.add(d);
 }
 return verified;
}
export async function trackConfirmed(db,{apply=false,cutoff,calendar}={}){
 const sessions=calendarSessions(calendar,cutoff),start=await captureStart(db);
 if(!start)return [];
 need(calendar.start<=start&&sessions.includes(start),'F_CAPTURE_CALENDAR_COVERAGE');
 const verified=await auditedDays(db,start,cutoff,sessions);
 const entries=[];
 if(await table(db,CONFIRMED)){
  for(const c of (await q(db,'SELECT day,payload_json,payload_sha256 FROM '+CONFIRMED+' WHERE day<=? ORDER BY day',[cutoff])).rows){
   need(hash(c.payload_json)===c.payload_sha256,'F_CAPTURE_HASH');
   const p=JSON.parse(c.payload_json);
   need(p.day===c.day&&Array.isArray(p.rows)&&sessions.includes(c.day)&&verified.has(c.day),'F_CAPTURE_SESSION');
   const codes=new Set();
   for(const r of p.rows){
    validateEntry(r,c.day,'CONFIRMED');need(!codes.has(r.code),'F_CAPTURE_DUPLICATE');codes.add(r.code);
    entries.push({r,kind:'CONFIRMED',sha:c.payload_sha256});
   }
  }
 }
 if(await table(db,PROVISIONAL)){
  for(const c of (await q(db,'SELECT day,code,payload_json,payload_sha256 FROM '+PROVISIONAL+' WHERE day<=? ORDER BY day,code',[cutoff])).rows){
   need(hash(c.payload_json)===c.payload_sha256,'F_CAPTURE_HASH');
   const r=JSON.parse(c.payload_json);validateEntry(r,c.day,'PROVISIONAL');
   need(r.code===c.code&&sessions.includes(c.day),'F_CAPTURE_SESSION');
   entries.push({r,kind:'PROVISIONAL',sha:c.payload_sha256});
  }
 }
 const results=[];
 for(const {r,kind,sha} of entries){
  const i=sessions.indexOf(r.day),end=sessions.slice(i+1,i+16).at(-1);
  const rows=end?(await q(db,'SELECT trade_day,open,high,low,close FROM blue_eod_daily_v1 WHERE code=? AND trade_day>? AND trade_day<=? ORDER BY trade_day',[r.code,r.day,end])).rows:[];
  const bars=rows.filter(b=>verified.has(String(b.trade_day))).map(b=>({day:String(b.trade_day),open:Number(b.open),high:Number(b.high),low:Number(b.low),close:Number(b.close)}));
  const base={day:r.day,code:r.code,kind,state:r.state,entry:r.close,capture_sha256:sha};
  if(kind==='PROVISIONAL')base.observed_at=r.observed_at;
  for(const o of outcomes({day:r.day,price:r.close,kind},sessions,bars))results.push({...base,...o});
 }
 // Check every existing immutable outcome before any write, including dry-run.
 const outputTable='blue_env20_f_outcome_v1';
 const keyOf=r=>[r.day,r.code,r.kind,Number(r.h)].join('|');
 const computed=new Map(results.map(r=>[keyOf(r),r]));
 need(computed.size===results.length,'F_OUTCOME_DUPLICATE');
 if(await table(db,outputTable)){
  const prior=(await q(db,'SELECT day,code,kind,h,payload_json,payload_sha256 FROM '+outputTable+' WHERE day<=?',[cutoff])).rows;
  for(const old of prior){
   const next=computed.get(keyOf(old));
   need(next?.status==='COMPLETE','F_OUTCOME_PROOF_CHANGED');
   const raw=JSON.stringify(next);
   need(old.payload_json===raw&&old.payload_sha256===hash(raw),'F_OUTCOME_CONFLICT');
  }
 }
 if(apply){
  await q(db,'CREATE TABLE IF NOT EXISTS blue_env20_f_outcome_v1(day TEXT,code TEXT,kind TEXT,h INTEGER,payload_json TEXT NOT NULL,payload_sha256 TEXT NOT NULL,PRIMARY KEY(day,code,kind,h))');
  for(const r of results.filter(r=>r.status==='COMPLETE')){
   const raw=JSON.stringify(r),sha=hash(raw),key=[r.day,r.code,r.kind,r.h];
   await q(db,'INSERT INTO blue_env20_f_outcome_v1 VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING',[...key,raw,sha]);
   const got=(await q(db,'SELECT payload_json,payload_sha256 FROM blue_env20_f_outcome_v1 WHERE day=? AND code=? AND kind=? AND h=?',key)).rows[0];
   need(got?.payload_json===raw&&got?.payload_sha256===sha,'F_OUTCOME_CONFLICT');
  }
 }
 return results;
}
export function summarize(results){
 const groups=new Map();
 for(const r of results){
  const key=[r.kind,r.state,r.h].join(':');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 return Object.fromEntries([...groups].map(([k,rs])=>{
  const complete=rs.filter(r=>r.status==='COMPLETE'),v=complete.map(r=>r.ret).sort((a,b)=>a-b),n=v.length;
  const avg=xs=>n?xs.reduce((a,b)=>a+b,0)/n:null;
  return [k,{sample_count:n,positive_pct:n?100*v.filter(x=>x>0).length/n:null,mean_return_pct:avg(v),
   median_return_pct:n?(v[Math.floor((n-1)/2)]+v[Math.ceil((n-1)/2)])/2:null,
   mean_mfe_pct:avg(complete.map(r=>r.mfe)),mean_mae_pct:avg(complete.map(r=>r.mae)),
   pending:rs.filter(r=>r.status==='PENDING').length,missing:rs.filter(r=>r.status==='MISSING').length,
   review:rs.filter(r=>r.status==='REVIEW').length}];
 }));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let db;
 try{
  const {createClient}=await import('@libsql/client');
  db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
  if(process.argv[2]==='--start')console.log(await captureStart(db)??'NONE');
  else{
   const [file,mode='dry_run']=process.argv.slice(2);need(['dry_run','apply'].includes(mode),'F_MODE');
   const calendar=JSON.parse(await readFile(file,'utf8'));
   const results=await trackConfirmed(db,{calendar,cutoff:calendar.cutoff,apply:mode==='apply'});
   console.log('F_OUTCOME_SUMMARY',JSON.stringify({mode,groups:summarize(results),basis:'RAW_KRX_PRICES_CORPORATE_ACTION_PROOF_INCOMPLETE'}));
  }
 }catch(e){console.error('F_OUTCOME_FAILED',/^F_[A-Z_]+$/.test(e?.message)?e.message:'SANITIZED_FAILURE');process.exitCode=1}
 finally{db?.close()}
}
