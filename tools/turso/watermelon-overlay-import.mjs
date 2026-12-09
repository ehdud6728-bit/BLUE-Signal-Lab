import {createHash} from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
const ok=(v,m)=>{if(!v)throw Error(m)};
const day=v=>typeof v==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export function validateOverlay(p,snapshot){
 const {audit,items}=snapshot;
 ok(p?.version==='G80_OVERLAY_V1'&&p.day===snapshot.day&&JSON.stringify(p.audit)===JSON.stringify(audit)&&Array.isArray(p.rows)&&p.rows.length===audit.eligible,'G80_OVERLAY_SCOPE');
 const matches=new Map(items.map(x=>[x.code,x]));let prior='';
 const records=p.rows.map(x=>{
  ok(/^[0-9A-Z]{6}$/.test(x.code)&&x.code>prior&&x.day===p.day&&day(x.history_start)&&x.history_start<=x.day&&typeof x.candidate==='boolean'&&x.candidate===matches.has(x.code)&&Array.isArray(x.bars)&&x.bars.length===11,'G80_OVERLAY_ROW');prior=x.code;
  for(let i=0;i<x.bars.length;i++){
   const b=x.bars[i];
   ok(day(b.t)&&b.t<=p.day&&(!i||x.bars[i-1].t<b.t)&&['o','h','l','c','v','blue','green','legacy'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k])&&b[k]>0)&&b.h>=Math.max(b.o,b.c,b.l)&&b.l<=Math.min(b.o,b.c,b.h)&&['active','ripe','short','narrow','doji','quiet'].every(k=>typeof b[k]==='boolean')&&b.active===(b.l>b.green)&&b.ripe===(b.c>b.blue),'G80_OVERLAY_BAR');
  }
  const b=x.bars.at(-1);ok(b.t===p.day&&b.c===x.close,'G80_OVERLAY_ANCHOR');
  if(x.candidate)ok(JSON.stringify(x.bars)===JSON.stringify(matches.get(x.code).bars.slice(-11)),'G80_CANDIDATE_PARITY');
  const payload=JSON.stringify(x);return {code:x.code,close:x.close,candidate:Number(x.candidate),payload,hash:sha(payload)};
 });
 ok(records.filter(x=>x.candidate).length===items.length,'G80_CANDIDATE_MISSING');
 return records;
}
export async function saveOverlay(c,p,snapshot,mode){
 const records=validateOverlay(p,snapshot),a=p.audit,d=p.day;
 ok(['dry_run','apply'].includes(mode),'G80_MODE');
 const audit=await c.execute({sql:'SELECT row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',args:[d]});
 ok(audit.rows.length===1&&Number(audit.rows[0].row_count)===a.observed&&String(audit.rows[0].source)===a.source&&String(audit.rows[0].day_sha256)===a.source_day_sha256,'G80_EOD_AUDIT');
 const e=await c.execute({sql:'SELECT code,open,high,low,close,volume FROM blue_eod_daily_v1 WHERE trade_day=?',args:[d]});
 ok(e.rows.length===a.observed,'G80_EOD_COUNT');
 const by=new Map(e.rows.map(x=>[String(x.code),x]));
 for(const x of p.rows){const b=x.bars.at(-1),r=by.get(x.code);ok(r&&['open','high','low','close','volume'].every((k,i)=>Number(r[k])===b[['o','h','l','c','v'][i]]),'G80_EOD_ANCHOR_MISMATCH')}
 const digest=sha(JSON.stringify(records.map(x=>[x.code,x.hash])));
 const result={day:d,count:records.length,candidates:a.count,sha:digest};
 if(mode==='dry_run')return {status:'G80_DRY_RUN_VERIFIED',...result};
 await c.execute('CREATE TABLE IF NOT EXISTS blue_g80_overlay_v1 (trade_day TEXT NOT NULL,code TEXT NOT NULL,close_price INTEGER NOT NULL,candidate INTEGER NOT NULL CHECK(candidate IN (0,1)),payload_json TEXT NOT NULL,row_sha256 TEXT NOT NULL,PRIMARY KEY(trade_day,code))');
 await c.execute('CREATE TABLE IF NOT EXISTS blue_g80_overlay_audit_v1 (trade_day TEXT PRIMARY KEY,row_count INTEGER NOT NULL,candidate_count INTEGER NOT NULL,observed INTEGER NOT NULL,source_day_sha256 TEXT NOT NULL,overlay_sha256 TEXT NOT NULL,version TEXT NOT NULL)');
 const old=await c.execute({sql:'SELECT row_count,candidate_count,observed,source_day_sha256,overlay_sha256,version FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',args:[d]});
 const expected=[records.length,a.count,a.observed,a.source_day_sha256,digest,'G80_OVERLAY_V1'];
 const keys=['row_count','candidate_count','observed','source_day_sha256','overlay_sha256','version'];
 if(old.rows.length)ok(keys.every((k,i)=>String(old.rows[0][k])===String(expected[i])),'G80_IMMUTABLE_AUDIT_CONFLICT');
 if(!old.rows.length)for(let i=0;i<records.length;i+=50){
  const chunk=records.slice(i,i+50);
  await c.execute({sql:'INSERT INTO blue_g80_overlay_v1(trade_day,code,close_price,candidate,payload_json,row_sha256) VALUES '+chunk.map(()=>'(?,?,?,?,?,?)').join(',')+' ON CONFLICT(trade_day,code) DO NOTHING',args:chunk.flatMap(x=>[d,x.code,x.close,x.candidate,x.payload,x.hash])});
 }
 const n=await c.execute({sql:'SELECT COUNT(*) AS n FROM blue_g80_overlay_v1 WHERE trade_day=?',args:[d]});
 ok(Number(n.rows[0]?.n)===records.length,'G80_READBACK_COUNT');
 for(let i=0;i<records.length;i+=50){const chunk=records.slice(i,i+50);const read=await c.execute({sql:'SELECT code,close_price,candidate,payload_json,row_sha256 FROM blue_g80_overlay_v1 WHERE trade_day=? AND code IN ('+chunk.map(()=>'?').join(',')+') ORDER BY code',args:[d,...chunk.map(x=>x.code)]});
  ok(read.rows.length===chunk.length&&read.rows.every((r,j)=>{const x=chunk[j];return String(r.code)===x.code&&Number(r.close_price)===x.close&&Number(r.candidate)===x.candidate&&String(r.row_sha256)===x.hash&&String(r.payload_json)===x.payload}),'G80_READBACK_CONFLICT')
 }
 await c.execute({sql:'INSERT INTO blue_g80_overlay_audit_v1(trade_day,row_count,candidate_count,observed,source_day_sha256,overlay_sha256,version) VALUES(?,?,?,?,?,?,?) ON CONFLICT(trade_day) DO NOTHING',args:[d,...expected]});
 const proof=await c.execute({sql:'SELECT row_count,candidate_count,observed,source_day_sha256,overlay_sha256,version FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',args:[d]});
 ok(proof.rows.length===1&&keys.every((k,i)=>String(proof.rows[0][k])===String(expected[i])),'G80_AUDIT_READBACK_CONFLICT');
 return {status:'G80_STORED_VERIFIED',...result};
}
