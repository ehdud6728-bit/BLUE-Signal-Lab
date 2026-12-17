import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const sha=x=>createHash('sha256').update(x).digest('hex');
const count=x=>Number.isSafeInteger(Number(x))&&Number(x)>=0;
const validDay=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const need=(x,m)=>{if(!x)throw Error(m)};
export async function g80Coverage(db,end,sessions=28){
 need(validDay(end)&&Number.isInteger(sessions)&&sessions>=1&&sessions<=60,'COVERAGE_SCOPE');
 const q=async(sql,args=[])=>{need(/^SELECT\b/i.test(sql),'COVERAGE_READ_ONLY');return (await db.execute({sql,args})).rows};
 const tables=new Set((await q("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_eod_ingest_audit_v1','blue_eod_daily_v1','blue_g80_overlay_v1','blue_g80_overlay_audit_v1')")).map(r=>String(r.name)));
 need(tables.has('blue_eod_ingest_audit_v1')&&tables.has('blue_eod_daily_v1'),'COVERAGE_EOD_TABLE_MISSING');
 const days=await q('SELECT trade_day,row_count,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day<=? AND row_count>=1700 ORDER BY trade_day DESC LIMIT ?',[end,sessions]);
 const out=[];
 for(const a of days){
  const day=String(a.trade_day),expected=Number(a.row_count);
  need(validDay(day)&&count(expected),'COVERAGE_EOD_RECEIPT');
  const actual=Number((await q('SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?',[day]))[0]?.n);
  const row={day,eod_expected:expected,eod_actual:actual,overlay_rows:null,candidates:null,not_in_overlay:null,price_mismatch:null,hash_mismatch:null,status:'EOD_COUNT_MISMATCH'};
  out.push(row);if(actual!==expected)continue;
  if(!tables.has('blue_g80_overlay_v1')||!tables.has('blue_g80_overlay_audit_v1')){row.status='OVERLAY_TABLE_MISSING';continue;}
  const receipt=(await q('SELECT row_count,candidate_count,observed,source_day_sha256,overlay_sha256,version FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',[day]))[0];
  if(!receipt){row.status='NO_G80_RECEIPT';continue;}
  const n=Number(receipt.row_count),hits=Number(receipt.candidate_count);
  if(!count(n)||!count(hits)||hits>n||n>expected||receipt.version!=='G80_OVERLAY_V1'||Number(receipt.observed)!==expected||String(receipt.source_day_sha256)!==String(a.day_sha256)){row.status='G80_RECEIPT_MISMATCH';continue;}
  const rows=await q('SELECT o.code,o.close_price,o.candidate,o.row_sha256,e.code AS eod_code,e.close AS eod_close FROM blue_g80_overlay_v1 o LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day AND e.code=o.code WHERE o.trade_day=? ORDER BY o.code LIMIT 10001',[day]);
  row.overlay_rows=rows.length;row.candidates=rows.filter(x=>Number(x.candidate)===1).length;
  row.price_mismatch=rows.filter(x=>x.code!==x.eod_code||Number(x.close_price)!==Number(x.eod_close)).length;
  if(rows.length!==n||row.candidates!==hits||new Set(rows.map(x=>x.code)).size!==n){row.status='G80_COUNT_MISMATCH';continue;}
  row.hash_mismatch=sha(JSON.stringify(rows.map(x=>[String(x.code),String(x.row_sha256)])))!==receipt.overlay_sha256;
  if(row.hash_mismatch||row.price_mismatch){row.status='G80_ANCHOR_OR_RECEIPT_HASH_MISMATCH';continue;}
  row.not_in_overlay=expected-n;row.status='RECEIPT_COUNTS_AND_CLOSE_MATCH';
 }
 return {schema:'BLUE_G80_DISPLAY_COVERAGE_V1',end,requested_sessions:sessions,scope:'AUDITED_STORED_DAYS_NOT_EXCHANGE_CALENDAR',days:out,writes:0,limits:['Hash list receipt and discovery close only; payload bytes and full OHLC not independently reverified in this bounded aggregate audit.','Not in overlay is not a negative signal. Ineligible history, gaps, invalid OHLCV and collection omissions require full source replay to distinguish.']};
}
async function main(){
 const {createClient}=await import('@libsql/client');
 const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{const report=await g80Coverage(db,process.argv[2],Number(process.argv[3]??28));await mkdir('output/g80-display',{recursive:true});await writeFile('output/g80-display/report.json',JSON.stringify(report,null,2)+'\n');console.log('BLUE_G80_DISPLAY_COVERAGE',JSON.stringify(report));}finally{db.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('BLUE_G80_DISPLAY_COVERAGE_FAILED',/^COVERAGE_[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
