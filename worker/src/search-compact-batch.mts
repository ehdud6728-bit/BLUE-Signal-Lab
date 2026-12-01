/** Bounded sequential backfill. No original writes or production routing changes. */
import {createClient} from '@libsql/client';
import {spawn} from 'node:child_process';
import {validCompactDay} from './search-compact-projection.mjs';
const log=x=>console.log('BLUE_COMPACT_BATCH '+JSON.stringify(x));
const url=(process.env.TURSO_DATABASE_URL||'').trim(),authToken=(process.env.TURSO_AUTH_TOKEN||'').trim();
const from=process.env.COMPACT_FROM,to=process.env.COMPACT_TO,limit=Number(process.env.COMPACT_LIMIT);
const mode=process.env.COMPACT_MODE;
if(!validCompactDay(from)||!validCompactDay(to)||from>to||!Number.isInteger(limit)||limit<1||limit>10||!['inventory','batch'].includes(mode)||!url||!authToken)throw Error('BATCH_CONFIG');
if(mode==='batch'&&process.env.COMPACT_CONFIRM!=='BUILD_COMPACT_BATCH')throw Error('BATCH_AUTH');
const db=createClient({url,authToken,intMode:'string'});
let rows;
try{
 const out=await db.execute({sql:`SELECT a.trade_day,a.row_count,a.observed_stocks,
 CASE WHEN c.trade_day IS NULL THEN 'MISSING'
 WHEN c.source_payload_sha256=a.source_payload_sha256 AND c.source_audit_sha256=a.source_audit_sha256
 AND c.row_count=a.row_count AND c.observed_stocks=a.observed_stocks AND c.signal_events=a.signal_events
 AND c.projection_version='BLUE_SEARCH_COMPACT_V1'
 AND (SELECT COUNT(*) FROM blue_search_compact_rows_v1 s WHERE s.trade_day=a.trade_day)=a.row_count
 AND (SELECT COUNT(*) FROM blue_search_compact_rows_v1 s WHERE s.trade_day=a.trade_day AND s.source_payload_sha256=a.source_payload_sha256)=a.row_count
 THEN 'PUBLISHED' ELSE 'CONFLICT' END AS status
 FROM blue_research_signal_audit_v1 a LEFT JOIN blue_search_compact_audit_v1 c ON c.trade_day=a.trade_day
 WHERE a.trade_day BETWEEN ? AND ? ORDER BY a.trade_day DESC LIMIT 1001`,args:[from,to]});
 rows=out.rows;
}finally{db.close()}
if(rows.length>1000||rows.some(x=>!validCompactDay(x.trade_day)))throw Error('INVENTORY_LIMIT');
const missing=rows.filter(x=>x.status==='MISSING'),conflicts=rows.filter(x=>x.status==='CONFLICT');
log({event:'inventory',from,to,total:rows.length,published:rows.filter(x=>x.status==='PUBLISHED').length,missing:missing.length,conflicts:conflicts.map(x=>x.trade_day),days:rows.map(x=>({day:x.trade_day,status:x.status,rows:Number(x.row_count)}))});
if(mode==='inventory')process.exit(0);
if(conflicts.length)throw Error('EXISTING_PUBLICATION_CONFLICT');
const chosen=missing.slice(0,limit);
let completed=0;const start=performance.now();
for(const row of chosen){
 if(performance.now()-start>35*60*1000){log({event:'budget_stop'});break}
 const day=row.trade_day;
 log({event:'day_start',day});
 const code=await new Promise((resolve,reject)=>{
  const p=spawn(process.execPath,['--experimental-strip-types',new URL('./search-compact-pilot.mts',import.meta.url).pathname],{stdio:['ignore','inherit','inherit'],env:{...process.env,PILOT_DAY:day,PILOT_CONFIRM:'BUILD_SEARCH_PILOT_'+day.replaceAll('-','')}});
  const timer=setTimeout(()=>p.kill('SIGTERM'),1200000);
  p.once('error',e=>{clearTimeout(timer);reject(e)});
  p.once('exit',c=>{clearTimeout(timer);resolve(c)});
 });
 if(code!==0){log({event:'day_failed',day,completed,remaining:missing.length-completed});process.exitCode=1;break}
 completed++;log({event:'day_complete',day});
}
log({event:'complete',completed,selected:chosen.length,remaining:missing.length-completed,production_routing_changed:false});
