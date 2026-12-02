/** Read-only day-bounded collection diagnostics. Counts and receipt times only. */
import {createClient} from '@libsql/client/web';
import {pathToFileURL} from 'node:url';
import {auditDay} from './provisional-audit.mjs';
const TABLES=['blue_eod_ingest_audit_v1','blue_eod_daily_v1','blue_kis_provisional_daily_v1','blue_kis_live_quotes_r141','blue_kis_live_history_r141','blue_kis_provisional_pacing_v1'];
const REG='KIS_REST_INQUIRE_PRICE_PROVISIONAL',DAILY='KIS_REST_INQUIRE_DAILY_PRICE_PROVISIONAL';
const count=v=>{const n=Number(v??0);if(!Number.isSafeInteger(n)||n<0)throw Error('INVALID_COUNT');return n;};
const stamp=v=>typeof v==='string'&&/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(v)&&Number.isFinite(Date.parse(v))?v:null;
export async function auditCollectionCoverage(db,input,now=new Date()){
 const day=auditDay(input,now),q=async(sql,args=[])=>(await db.execute({sql,args})).rows;
 const found=new Set((await q('SELECT name FROM sqlite_master WHERE type=\'table\' AND name IN (?,?,?,?,?,?)',TABLES)).map(x=>String(x.name)));
 const out={day,asof_utc:now.toISOString(),missing_tables:TABLES.filter(t=>!found.has(t)),reference:null,coverage:null,pacing:null,regular_receipts:null,
 limits:['RECEIPTS_NOT_CRON_INVOCATIONS','HISTORY_INCLUDES_OTHER_KIS_J_REGULAR_ROUTES','LATEST_PROVISIONAL_ROW_MAY_HAVE_CHANGED_PHASE','NO_RETROSPECTIVE_FRESHNESS_RECONSTRUCTION','NO_PROVIDER_QUOTA_OR_TOKEN_CAUSE_INFERENCE']};
 if(found.has(TABLES[0])&&found.has(TABLES[1])){
  const a=(await q('SELECT trade_day,row_count FROM blue_eod_ingest_audit_v1 WHERE trade_day<? AND row_count>=1700 ORDER BY trade_day DESC LIMIT 1',[day]))[0];
  if(a){
   const expected=count(a.row_count),actual=count((await q('SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?',[String(a.trade_day)]))[0]?.n);
   out.reference={day:String(a.trade_day),expected,actual,ready:expected===actual&&expected>=1700&&expected<=10000};
  }
 }
 if(out.reference?.ready&&found.has(TABLES[2])&&found.has(TABLES[3])){
  const rows=await q(`SELECT p.source,COUNT(*) AS n,
   SUM(CASE WHEN l.received_at_utc=p.observed_at_utc THEN 1 ELSE 0 END) AS exact_receipt,
   SUM(CASE WHEN julianday(l.received_at_utc)>julianday(p.observed_at_utc) THEN 1 ELSE 0 END) AS newer_latest,
   SUM(CASE WHEN l.received_at_utc IS NULL THEN 1 ELSE 0 END) AS missing_latest,
   SUM(CASE WHEN l.received_at_utc=p.observed_at_utc AND julianday(p.observed_at_utc)<=julianday(?) AND julianday(p.observed_at_utc)>=julianday(?) THEN 1 ELSE 0 END) AS exact_within90,
   MAX(p.observed_at_utc) AS newest
   FROM blue_kis_provisional_daily_v1 p JOIN blue_eod_daily_v1 e ON e.trade_day=p.reference_day AND e.code=p.code
   LEFT JOIN blue_kis_live_quotes_r141 l ON l.trade_date=p.trade_day AND l.market=p.market AND l.code=p.code
   WHERE p.trade_day=? AND p.reference_day=? AND p.market='J' AND p.source IN (?,?) GROUP BY p.source`,
   [now.toISOString(),new Date(now.getTime()-90*60000).toISOString(),day,out.reference.day,REG,DAILY]);
  const all=count((await q('SELECT COUNT(*) AS n FROM blue_kis_provisional_daily_v1 WHERE trade_day=?',[day]))[0]?.n);
  const by_source=rows.map(v=>{const n=count(v.n),exact=count(v.exact_receipt),newer=count(v.newer_latest),missing=count(v.missing_latest),fresh=count(v.exact_within90);
   if(exact+newer+missing>n||fresh>exact)throw Error('INVALID_JOIN_COUNTS');
   return {source:v.source,rows:n,exact_receipt:exact,newer_latest:newer,missing_latest:missing,other_latest:n-exact-newer-missing,
    exact_within90_at_audit:day===new Date(now.getTime()+9*3600000).toISOString().slice(0,10)?fresh:null,newest:stamp(v.newest)};
  });
  const joined=by_source.reduce((s,x)=>s+x.rows,0);if(joined>all)throw Error('INVALID_REFERENCE_COUNTS');
  out.coverage={all_rows:all,reference_matched_rows:joined,other_rows:all-joined,by_source,exact_receipt_not_payload_validation:true};
 }
 if(found.has(TABLES[5])){
  const p=(await q('SELECT batch_cap,cooldown_until_utc FROM blue_kis_provisional_pacing_v1 WHERE trade_day=?',[day]))[0];
  if(p){const cap=count(p.batch_cap),until=stamp(p.cooldown_until_utc);out.pacing={batch_cap:cap>=10&&cap<=40?cap:null,cooldown_until_utc:until,active_at_audit:until?Date.parse(until)>now.getTime():null};}
 }
 if(found.has(TABLES[4])){
  const rows=await q(`SELECT substr(received_at_utc,1,16) AS minute,COUNT(*) AS receipts,COUNT(DISTINCT code) AS symbols
    FROM blue_kis_live_history_r141 WHERE trade_date=? AND market='J' AND phase='KRX_REGULAR'
    AND date(received_at_utc,'+9 hours')=trade_date AND time(received_at_utc,'+9 hours')>='09:00:00'
    AND time(received_at_utc,'+9 hours')<'15:20:00' AND julianday(received_at_utc)<=julianday(?)
    GROUP BY 1 ORDER BY 1`,[day,now.toISOString()]);
  const end=Math.min(Date.parse(day+'T15:20:00+09:00'),now.getTime());
  const start=Date.parse(day+'T09:00:00+09:00'),elapsed=Math.max(0,Math.ceil((end-start)/60000));
  if(rows.length>elapsed||rows.some(x=>!stamp(x.minute+':00Z')))throw Error('INVALID_RECEIPT_MINUTE');
  const totals=rows.map(x=>count(x.receipts));const sorted=[...totals].sort((a,b)=>a-b);
  out.regular_receipts={elapsed_minutes:elapsed,minutes_with_receipts:rows.length,minutes_without_receipts:elapsed-rows.length,
   total_receipts:totals.reduce((a,b)=>a+b,0),median_receipts_active_minute:sorted.length?(sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2:null,
   by_hour:Object.values(rows.reduce((a,x)=>{const hour=new Date(Date.parse(x.minute+':00Z')+9*3600000).toISOString().slice(11,13);
    const v=a[hour]??={hour_kst:hour,minutes:0,receipts:0};v.minutes++;v.receipts+=count(x.receipts);return a;},{}))};
 }
 return out;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let db;try{db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
 console.log('BLUE_PROVISIONAL_COVERAGE_AUDIT',JSON.stringify(await auditCollectionCoverage(db,process.argv[2])));
 }catch{console.error('BLUE_PROVISIONAL_COVERAGE_AUDIT_UNAVAILABLE');process.exitCode=1;}finally{db?.close();}
}
