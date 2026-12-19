import {createHash} from 'node:crypto';
import {outcomes} from './env20-f-outcome-core.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const q=(db,sql,args=[])=>db.execute({sql,args});
export async function trackConfirmed(db,{apply=false,cutoff}={}){
 if(!/^20\d{2}-\d{2}-\d{2}$/.test(cutoff))throw Error('F_CUTOFF');
 const captures=(await q(db,'SELECT day,payload_json,payload_sha256 FROM blue_env20_f_capture_v1 WHERE day<? ORDER BY day',[cutoff])).rows;
 const sessions=(await q(db,'SELECT trade_day FROM blue_eod_ingest_audit_v1 WHERE trade_day<=? AND row_count>=1700 ORDER BY trade_day',[cutoff])).rows.map(r=>String(r.trade_day));
 const results=[];
 for(const c of captures){
  if(hash(c.payload_json)!==c.payload_sha256)throw Error('F_CAPTURE_HASH');
  const p=JSON.parse(c.payload_json);
  if(p.day!==c.day||!sessions.includes(c.day))throw Error('F_CAPTURE_SESSION');
  const end=sessions.slice(sessions.indexOf(c.day)+1,sessions.indexOf(c.day)+16).at(-1);
  if(!end)continue;
  for(const r of p.rows){
   const rows=(await q(db,'SELECT trade_day,open,high,low,close FROM blue_eod_daily_v1 WHERE code=? AND trade_day>? AND trade_day<=? ORDER BY trade_day',[r.code,c.day,end])).rows;
   const bars=rows.map(b=>({day:String(b.trade_day),open:Number(b.open),high:Number(b.high),low:Number(b.low),close:Number(b.close)}));
   for(const o of outcomes({day:c.day,price:r.close,kind:'CONFIRMED'},sessions,bars))results.push({day:c.day,code:r.code,kind:'CONFIRMED',state:r.state,entry:r.close,capture_sha256:c.payload_sha256,...o});
  }
 }
 if(apply){
  await q(db,'CREATE TABLE IF NOT EXISTS blue_env20_f_outcome_v1(day TEXT,code TEXT,kind TEXT,h INTEGER,payload_json TEXT NOT NULL,payload_sha256 TEXT NOT NULL,PRIMARY KEY(day,code,kind,h))');
  for(const r of results.filter(r=>r.status==='COMPLETE')){
   const raw=JSON.stringify(r),sha=hash(raw),key=[r.day,r.code,r.kind,r.h];
   await q(db,'INSERT INTO blue_env20_f_outcome_v1 VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING',[...key,raw,sha]);
   const got=(await q(db,'SELECT payload_json,payload_sha256 FROM blue_env20_f_outcome_v1 WHERE day=? AND code=? AND kind=? AND h=?',key)).rows[0];
   if(got?.payload_json!==raw||got?.payload_sha256!==sha)throw Error('F_OUTCOME_CONFLICT');
  }
 }
 return results;
}
