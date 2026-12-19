// Research-only, first successfully published observation per day/code; no production updates.
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const hash=s=>createHash('sha256').update(s).digest('hex');
const need=(x,m)=>{if(!x)throw Error(m)};
const q=(db,sql,args=[])=>db.execute({sql,args});
const kstDay=t=>new Date(t+9*3600000).toISOString().slice(0,10);
const table='blue_env20_f_provisional_capture_v1';
export async function freezeProvisional(db,snapshot,{now=new Date()}={}){
 need(snapshot?.day===kstDay(now.getTime())&&/^[a-f0-9]{64}$/.test(snapshot.id),'F_PROVISIONAL_DAY');
 const head=(await q(db,'SELECT snapshot_id,row_count,metadata_json FROM blue_provisional_pattern_head_v1 WHERE trade_day=?',[snapshot.day])).rows[0];
 need(head?.snapshot_id===snapshot.id&&Number(head.row_count)===snapshot.rows.length&&head.metadata_json===snapshot.metadata,'F_PROVISIONAL_HEAD');
 const candidates=[];
 for(const v of snapshot.rows){
  const r=JSON.parse(v.raw),f=r.env20_f_observation_v1;
  if(f==null)continue;
  need(r.code===v.code&&r.date===snapshot.day&&r.provisional===true&&r.pattern_confirmed===false&&
   r.source==='KIS_PROVISIONAL'&&r.signals.split(',').includes('ENV20_LOWER_TOUCH')&&Number.isSafeInteger(r.close)&&r.close>0&&
   f.basis==='KIS_PROVISIONAL'&&f.day===r.date&&f.observed_at===r.observed_at_utc&&
   Number.isFinite(Date.parse(f.observed_at))&&Date.parse(f.observed_at)<=now.getTime()&&kstDay(Date.parse(f.observed_at))===r.date&&
   Number.isFinite(f.amount_ratio20_exact)&&f.amount_ratio20_exact>=.5&&f.amount_ratio20_exact<1&&
   [true,false,null].includes(f.chart_risk)&&[true,false,null].includes(f.market_risk)&&
   f.state===(f.chart_risk===true||f.market_risk===true?'RISK':f.chart_risk===false&&f.market_risk===false?'CLEAR':'UNKNOWN'),'F_PROVISIONAL_RECORD');
  const got=(await q(db,'SELECT record_json,row_sha256 FROM blue_provisional_pattern_rows_v1 WHERE snapshot_id=? AND code=?',[snapshot.id,v.code])).rows[0];
  need(got?.record_json===v.raw&&got?.row_sha256===v.hash&&hash(v.raw)===v.hash,'F_PROVISIONAL_READBACK');
  candidates.push({...f,code:r.code,close:r.close,snapshot_id:snapshot.id,record_sha256:v.hash});
 }
 await q(db,'CREATE TABLE IF NOT EXISTS '+table+'(day TEXT NOT NULL,code TEXT NOT NULL,payload_json TEXT NOT NULL,payload_sha256 TEXT NOT NULL,captured_at TEXT NOT NULL,PRIMARY KEY(day,code))');
 let inserted=0,retained=0;
 for(const r of candidates){
  const raw=JSON.stringify(r),sha=hash(raw),key=[r.day,r.code];
  // Never modify a first capture. Later published quotes remain in the existing snapshot store.
  const before=(await q(db,'SELECT payload_json,payload_sha256 FROM '+table+' WHERE day=? AND code=?',key)).rows[0];
  if(before){
   const prior=JSON.parse(before.payload_json);
   need(hash(before.payload_json)===before.payload_sha256&&prior.day===r.day&&prior.code===r.code,'F_PROVISIONAL_CAPTURE_HASH');
   retained++;continue;
  }
  await q(db,'INSERT INTO '+table+' VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING',[...key,raw,sha,now.toISOString()]);
  const got=(await q(db,'SELECT payload_json,payload_sha256 FROM '+table+' WHERE day=? AND code=?',key)).rows[0];
  need(got?.payload_json===raw&&got?.payload_sha256===sha,'F_PROVISIONAL_CAPTURE_CONFLICT');inserted++;
 }
 return {day:snapshot.day,scope:'FIRST_PUBLISHED_PER_CODE_DAY',candidates:candidates.length,inserted,retained,readback_verified:true};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let db;
 try{
  const [resultFile,quotesFile,publishLog]=process.argv.slice(2);
  const log=await readFile(publishLog,'utf8');
  const record=log.split('\n').filter(s=>s.startsWith('BLUE_PROVISIONAL_PUBLISH '));
  need(record.length===1,'F_PROVISIONAL_PUBLISH_LOG');
  const published=JSON.parse(record[0].slice('BLUE_PROVISIONAL_PUBLISH '.length));
  if(published.status!=='OK')console.log('F_PROVISIONAL_CAPTURE_SKIPPED',published.status);
  else{
   const {validateSnapshot}=await import('./provisional-pattern-publish.mjs');
   const s=validateSnapshot(JSON.parse(await readFile(resultFile,'utf8')),JSON.parse(await readFile(quotesFile,'utf8')));
   need(s.id===published.snapshot_id,'F_PROVISIONAL_PUBLISH_ID');
   const {createClient}=await import('@libsql/client');
   db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
   console.log('F_PROVISIONAL_CAPTURE',JSON.stringify(await freezeProvisional(db,s)));
  }
 }catch(e){console.error('F_PROVISIONAL_CAPTURE_FAILED',/^F_[A-Z_]+$/.test(e?.message)?e.message:'SANITIZED_FAILURE');process.exitCode=1}
 finally{db?.close()}
}
