/** Bounded SELECT-only priority list. No database writes, no chart payload export. */
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const need=(v,m)=>{if(!v)throw Error(m)};
const day=x=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const count=x=>Number.isSafeInteger(Number(x))&&Number(x)>=0;
const code=x=>typeof x==='string'&&/^[0-9A-Z]{6}$/.test(x);
export async function fetchPriority(db,end){
 need(day(end),'PRIORITY_DAY');
 const q=async(sql,args=[])=>{need(/^SELECT\b/.test(sql),'PRIORITY_READ_ONLY');return (await db.execute({sql,args})).rows};
 const tables=new Set((await q("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_eod_ingest_audit_v1','blue_eod_daily_v1','blue_research_signals_v1','blue_research_signal_audit_v1','blue_g80_overlay_v1','blue_g80_overlay_audit_v1')")).map(x=>String(x.name)));
 need(tables.has('blue_eod_ingest_audit_v1')&&tables.has('blue_eod_daily_v1'),'PRIORITY_NO_EOD');
 const dates=await q('SELECT trade_day,row_count,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day<=? AND row_count>=1700 ORDER BY trade_day DESC LIMIT 20',[end]);
 const rows=[],status=[];
 for(const a of dates){
  const d=String(a.trade_day),n=Number(a.row_count);
  need(day(d)&&d<=end&&count(n)&&n>=1700&&n<=10000&&hash(a.day_sha256),'PRIORITY_EOD_RECEIPT');
  const actual=Number((await q('SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?',[d]))[0]?.n);
  if(actual!==n){status.push({date:d,source:'EOD',status:'COUNT_MISMATCH'});continue;}
  for(const kind of ['SIGNAL','G80']){
   try{
    if(kind==='SIGNAL'){
     if(!tables.has('blue_research_signal_audit_v1')||!tables.has('blue_research_signals_v1')){status.push({date:d,source:kind,status:'NO_TABLE'});continue;}
     const r=(await q('SELECT row_count,observed_stocks,source_payload_sha256,source_audit_sha256 FROM blue_research_signal_audit_v1 WHERE trade_day=?',[d]))[0];
     if(!r){status.push({date:d,source:kind,status:'NO_RECEIPT'});continue;}
     need(count(r.row_count)&&Number(r.row_count)<=n&&Number(r.observed_stocks)===n&&hash(r.source_payload_sha256)&&hash(r.source_audit_sha256),'SIGNAL_RECEIPT');
     const arows=await q('SELECT s.code,s.close_price,s.source_payload_sha256,e.code AS eod_code,e.close AS eod_close FROM blue_research_signals_v1 s LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=s.trade_day AND e.code=s.code WHERE s.trade_day=? ORDER BY s.code LIMIT 10001',[d]);
     need(arows.length===Number(r.row_count)&&new Set(arows.map(x=>x.code)).size===arows.length&&arows.every(x=>code(x.code)&&x.eod_code===x.code&&Number(x.close_price)>0&&Number(x.close_price)===Number(x.eod_close)&&x.source_payload_sha256===r.source_payload_sha256),'SIGNAL_PARITY');
     rows.push(...arows.map(x=>({date:d,code:x.code,close:Number(x.close_price),source:kind})));
     status.push({date:d,source:kind,status:'READY',count:arows.length});
    }else{
     if(!tables.has('blue_g80_overlay_audit_v1')||!tables.has('blue_g80_overlay_v1')){status.push({date:d,source:kind,status:'NO_TABLE'});continue;}
     const r=(await q('SELECT row_count,candidate_count,observed,source_day_sha256,overlay_sha256,version FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',[d]))[0];
     if(!r){status.push({date:d,source:kind,status:'NO_RECEIPT'});continue;}
     need(count(r.row_count)&&count(r.candidate_count)&&Number(r.candidate_count)<=Number(r.row_count)&&Number(r.row_count)<=n&&Number(r.observed)===n&&r.source_day_sha256===a.day_sha256&&hash(r.overlay_sha256)&&r.version==='G80_OVERLAY_V1','G80_RECEIPT');
     // Aggregate count and candidate close parity, not a full overlay payload re-audit.
     const all=Number((await q('SELECT COUNT(*) AS n FROM blue_g80_overlay_v1 WHERE trade_day=?',[d]))[0]?.n);
     const arows=await q('SELECT o.code,o.close_price,e.code AS eod_code,e.close AS eod_close FROM blue_g80_overlay_v1 o LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day AND e.code=o.code WHERE o.trade_day=? AND o.candidate=1 ORDER BY o.code LIMIT 10001',[d]);
     need(all===Number(r.row_count)&&arows.length===Number(r.candidate_count)&&new Set(arows.map(x=>x.code)).size===arows.length&&arows.every(x=>code(x.code)&&x.eod_code===x.code&&Number(x.close_price)>0&&Number(x.close_price)===Number(x.eod_close)),'G80_PARITY');
     rows.push(...arows.map(x=>({date:d,code:x.code,close:Number(x.close_price),source:kind})));
     status.push({date:d,source:kind,status:'READY',count:arows.length});
    }
   }catch(e){status.push({date:d,source:kind,status:'INVALID_OR_UNAVAILABLE'});}
  }
 }
 return {schema:'BLUE_CONTACT_FLOW_PRIORITY_V1',end,rows,status};
}
async function main(){
 const {createClient}=await import('@libsql/client');
 const end=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
 const out=process.argv[2];need(out,'PRIORITY_OUTPUT');
 const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{const r=await fetchPriority(db,end);await writeFile(out,JSON.stringify(r));console.log('CONTACT_PRIORITY_READY',JSON.stringify({rows:r.rows.length,status:r.status}));}finally{db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('CONTACT_PRIORITY_SOURCE_UNAVAILABLE');process.exitCode=1;});
