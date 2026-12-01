/** Bounded sequential backfill. No original writes or production routing changes. */
import {createClient} from '@libsql/client';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {writeFile} from 'node:fs/promises';
import {classifyPilotFailure} from './search-compact-batch-policy.mjs';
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
 const out=await db.execute({sql:`SELECT a.trade_day,a.row_count,a.observed_stocks,e.row_count AS eod_count,
 CASE WHEN e.trade_day IS NULL OR e.row_count<>a.observed_stocks THEN 'EOD_BLOCKED'
 WHEN c.trade_day IS NULL THEN 'MISSING'
 WHEN c.source_payload_sha256=a.source_payload_sha256 AND c.source_audit_sha256=a.source_audit_sha256
 AND c.row_count=a.row_count AND c.observed_stocks=a.observed_stocks AND c.signal_events=a.signal_events
 AND c.projection_version='BLUE_SEARCH_COMPACT_V1'
 AND (SELECT COUNT(*) FROM blue_search_compact_rows_v1 s WHERE s.trade_day=a.trade_day)=a.row_count
 AND (SELECT COUNT(*) FROM blue_search_compact_rows_v1 s WHERE s.trade_day=a.trade_day AND s.source_payload_sha256=a.source_payload_sha256)=a.row_count
 THEN 'PUBLISHED' ELSE 'CONFLICT' END AS status
 FROM blue_research_signal_audit_v1 a LEFT JOIN blue_search_compact_audit_v1 c ON c.trade_day=a.trade_day
 LEFT JOIN blue_eod_ingest_audit_v1 e ON e.trade_day=a.trade_day
 WHERE a.trade_day BETWEEN ? AND ? ORDER BY a.trade_day DESC LIMIT 1001`,args:[from,to]});
 rows=out.rows;
}finally{db.close()}
if(rows.length>1000||rows.some(x=>!validCompactDay(x.trade_day)))throw Error('INVENTORY_LIMIT');
const missing=rows.filter(x=>x.status==='MISSING');
const blocked=rows.filter(x=>['CONFLICT','EOD_BLOCKED'].includes(x.status)).map(x=>({day:x.trade_day,status:x.status,reason:x.status==='CONFLICT'?'EXISTING_PUBLICATION_CONFLICT':x.eod_count==null?'EOD_AUDIT_MISSING':'SIGNAL_OBSERVED_VS_EOD_COUNT_MISMATCH',observed:Number(x.observed_stocks),eod:x.eod_count==null?null:Number(x.eod_count)}));
const inventory={from,to,total:rows.length,published:rows.filter(x=>x.status==='PUBLISHED').length,missing:missing.length,blocked,days:rows.map(x=>({day:x.trade_day,status:x.status,rows:Number(x.row_count)}))};
log({event:'inventory',...inventory});
const completed=[],failed=[],attempted=[];
let fatal=null;
const report=async()=>{const summary={...inventory,completed,failed,attempted,fatal,remaining:missing.length-completed.length,unattempted:missing.length-attempted.length,production_routing_changed:false};log({event:'complete',...summary});await writeFile('compact-batch-report.json',JSON.stringify(summary,null,2)+'\n');};
if(mode==='inventory'){await report();process.exit(0);}
const chosen=missing.slice(0,limit);
const start=performance.now();
for(const row of chosen){
 if(performance.now()-start>35*60*1000){log({event:'budget_stop'});break}
 const day=row.trade_day;
 attempted.push(day);log({event:'day_start',day});
 let status=null,timedOut=false;
 try{
 const code=await new Promise((resolve,reject)=>{
  const p=spawn(process.execPath,['--experimental-strip-types',new URL('./search-compact-pilot.mts',import.meta.url).pathname],{stdio:['ignore','pipe','inherit'],env:{...process.env,PILOT_DAY:day,PILOT_CONFIRM:'BUILD_SEARCH_PILOT_'+day.replaceAll('-','')}});
  const reader=createInterface({input:p.stdout});
  reader.on('line',line=>{console.log(line);if(line.startsWith('BLUE_SEARCH_PILOT ')){try{const x=JSON.parse(line.slice('BLUE_SEARCH_PILOT '.length));if((x.event==='failed'||x.event==='complete')&&!x.stage&&typeof x.status==='string')status=x.status}catch{}}});
  const timer=setTimeout(()=>{timedOut=true;p.kill('SIGTERM')},1200000);
  p.once('error',e=>{clearTimeout(timer);reject(e)});
  p.once('close',c=>{clearTimeout(timer);resolve(c)});
 });
 if(code===0&&status==='PILOT_PARITY_AND_SPEED_PASSED'){completed.push(day);log({event:'day_complete',day});continue}
 const policy=classifyPilotFailure(status,timedOut);
 failed.push({day,reason:policy.reason,isolated:policy.isolated});log({event:'day_failed',...failed.at(-1)});
 if(!policy.isolated){fatal={day,reason:policy.reason};break}
 }catch{fatal={day,reason:'CHILD_PROCESS_FAILED'};failed.push({...fatal,isolated:false});break}
}
await report();
if(fatal||failed.length||blocked.length)process.exitCode=1;
