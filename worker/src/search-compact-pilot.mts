/** Explicit pilot only. Reads immutable originals, writes only isolated pilot tables.
 * Existing search function is exercised against original and compact data.
 */
import {createClient as createNodeClient} from '@libsql/client';
import {createClient as createWebClient} from '@libsql/client/web';
import {DatabaseSync} from 'node:sqlite';
import {setImmediate as yieldIO,setTimeout as sleep} from 'node:timers/promises';
import {recoverPilotRead,isRetryableTransport} from './search-compact-transport.mjs';
import {tursoResearchSearch} from './turso-research.ts';
import {DAY as DEFAULT_DAY,validCompactDay,VERSION,ROWS,AUDIT,ROW_DDL,AUDIT_DDL,HASH_INDEX_DDL,AMOUNT_INDEX_DDL,COLUMNS,sha,assert,validateDay,sameRow,mapPilotSql} from './search-compact-projection.mjs';
const url=(process.env.TURSO_DATABASE_URL||'').trim(),authToken=(process.env.TURSO_AUTH_TOKEN||'').trim();
const DAY=process.env.PILOT_DAY||DEFAULT_DAY;
assert(validCompactDay(DAY)&&process.env.PILOT_CONFIRM==='BUILD_SEARCH_PILOT_'+DAY.replaceAll('-','')&&/^(libsql|https):\/\//.test(url)&&authToken,'PILOT_AUTH_REQUIRED');
const env={TURSO_DATABASE_URL:url,TURSO_AUTH_TOKEN:authToken};
let client=createNodeClient({url,authToken,intMode:'string'});
let clientKind='node';
function rotateClient(kind='node'){try{client.close();}catch{}clientKind=kind;client=(kind==='web'?createWebClient:createNodeClient)({url,authToken,intMode:'string'});}
const log=x=>console.log('BLUE_SEARCH_PILOT '+JSON.stringify(x));
const started=performance.now(),sourceCols=COLUMNS.filter(k=>k!=='compact_sha256').join(',');
const sourceAuditSql='SELECT trade_day,row_count,observed_stocks,signal_events,source_payload_sha256,source_audit_sha256 FROM blue_research_signal_audit_v1 WHERE trade_day=?';
const auditFields=['trade_day','row_count','observed_stocks','signal_events','source_payload_sha256','source_audit_sha256'];
const auditKey=a=>JSON.stringify(auditFields.map(k=>String(a[k])));
const readOnly=sql=>/^\s*(SELECT|WITH|EXPLAIN QUERY PLAN SELECT)\s/i.test(sql)&&!sql.includes(';');
const insertRows=n=>`INSERT INTO ${ROWS} (${COLUMNS.join(',')}) VALUES ${Array.from({length:n},()=>'(?,?,?,?,?,?,?,?,?)').join(',')} ON CONFLICT(trade_day,code) DO NOTHING`;
const insertAudit=`INSERT INTO ${AUDIT} (${auditFields.join(',')},projection_sha256,projection_version) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(trade_day) DO NOTHING`;
async function executeOnce(stage,sql,args=[],write=false){
 const allowed=sql===ROW_DDL||sql===AUDIT_DDL||sql===HASH_INDEX_DDL||sql===AMOUNT_INDEX_DDL||sql===insertAudit||Array.from({length:10},(_,i)=>insertRows(i+1)).includes(sql);
 assert(write?allowed:readOnly(sql),'PILOT_SQL_DENIED');
 assert(performance.now()-started<1_050_000,'PILOT_TOTAL_DEADLINE');
 const t=performance.now();let timer;
 if(write)assert(clientKind==='node','WRITE_REQUIRES_NODE_CLIENT');
 try{
  const out=await Promise.race([client.execute({sql,args}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('SQL_DEADLINE')),30000)})]);
  return {rows:out.rows,ms:Math.round(performance.now()-t)};
 }catch(e){const code=e?.code??e?.cause?.code;log({stage,client:clientKind,event:'failed',ms:Math.round(performance.now()-t),kind:e?.message==='SQL_DEADLINE'?'TIMEOUT':'DB_ERROR',code:typeof code==='string'&&/^[A-Z0-9_]{1,64}$/.test(code)?code:null});throw e;}
 finally{clearTimeout(timer);}
}
async function execute(stage,sql,args=[],write=false){
 const t=performance.now();
 // Only transient read failures can be retried. Every write remains single-attempt.
 try{
  const result=await recoverPilotRead({write,run:()=>executeOnce(stage,sql,args,write),
   reconnect:async attempt=>{const kind=clientKind;await sleep(500*attempt);rotateClient(kind);await sleep(100);},
   onRetry:(attempt,code)=>log({event:'read_transport_retry',stage,client:clientKind,attempt,code})});
  return {...result,ms:Math.round(performance.now()-t)};
 }catch(e){if(!write&&isRetryableTransport(e))log({event:'read_transport_exhausted',stage,client:clientKind});throw Error('PILOT_SQL_FAILED');}
}
async function sourceAudit(){
 const out=await execute('source_audit',sourceAuditSql,[DAY]);
 assert(out.rows.length===1,'SOURCE_AUDIT_MISSING');return out.rows[0];
}
async function readPages(table,cols,batch,max){
 const result=[];let cursor='';
 while(true){
  const q=await execute(table,'SELECT '+cols+' FROM '+table+' WHERE trade_day=? AND code>? ORDER BY code LIMIT ?',[DAY,cursor,batch]);
  assert(q.rows.length<=batch,'PAGE_LIMIT');
  for(const row of q.rows){assert(typeof row.code==='string'&&row.code>cursor,'PAGE_ORDER');cursor=row.code;result.push(row);assert(result.length<=max,'PAGE_COUNT_LIMIT');}
  if(result.length%100===0||q.rows.length<batch)log({stage:table,event:'progress',rows:result.length,ms:Math.round(performance.now()-started)});
  if(q.rows.length<batch)break;
 }
 return result;
}
function auditRecord(a,projection){return {...a,projection_sha256:projection.projection_sha256,projection_version:VERSION};}
function insertLocal(db,table,columns,records){
 const stmt=db.prepare('INSERT INTO '+table+' ('+columns.join(',')+') VALUES ('+columns.map(()=>'?').join(',')+')');
 db.exec('BEGIN');try{for(const row of records)stmt.run(...columns.map(k=>row[k]));db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
}
function localSource(db,raw,audit,projection){
 db.exec(ROW_DDL);db.exec(AUDIT_DDL);db.exec(HASH_INDEX_DDL);db.exec(AMOUNT_INDEX_DDL);
 db.exec(ROW_DDL.replace(ROWS,'blue_research_signals_v1'));db.exec(AUDIT_DDL.replace(AUDIT,'blue_research_signal_audit_v1'));
 insertLocal(db,'blue_research_signals_v1',COLUMNS,raw.map(x=>({...x,compact_sha256:x.row_sha256})));
 insertLocal(db,ROWS,COLUMNS,projection.rows);
 const cols=[...auditFields,'projection_sha256','projection_version'],a=auditRecord(audit,projection);
 insertLocal(db,'blue_research_signal_audit_v1',cols,[a]);insertLocal(db,AUDIT,cols,[a]);
}
const params=(opts,page=1)=>new URLSearchParams({date:DAY,basic:'1',sort:'recent',limit:'100',page:String(page),...opts});
const comparable=out=>{const {timing_ms,...rest}=out;return sha(JSON.stringify(rest));};
function localFactory(db,pilot){
 return ()=>({async execute(cmd){
  const sql=typeof cmd==='string'?cmd:cmd.sql,args=typeof cmd==='string'?[]:cmd.args;
  assert(readOnly(sql),'LOCAL_READ_ONLY');return {rows:db.prepare(pilot?mapPilotSql(sql):sql).all(...args)};
 },close(){}});
}
function remoteFactory(){
 return ()=>({async execute(cmd){
  const sql=typeof cmd==='string'?cmd:cmd.sql,args=typeof cmd==='string'?[]:cmd.args;
  return execute('pilot_search',mapPilotSql(sql),args);
 },close(){}});
}
const scenarios=[
 ['all',{}],['300eok',{min_amount_eok:'300'}],['100eok',{min_amount_eok:'100'}],
 ['500eok',{min_amount_eok:'500'}],['1000eok',{min_amount_eok:'1000'}],
 ['amount_surge',{sort:'amount_surge',min_amount_eok:'300'}],['amount_decline',{sort:'amount_decline'}],
 ['gc_any',{gc:'rsi,slow14,slow12,slow20,macd',gc_logic:'any'}],['gc_all',{gc:'rsi,slow14,slow12,slow20,macd',gc_logic:'all'}],
 ['tech_any',{tech:'inverse,ma112,ma224',tech_logic:'any'}],['tech_all',{tech:'inverse,ma112,ma224',tech_logic:'all'}],
 ['tip',{research_tip:'stoch12_5_5_gc'}],['signal_any',{signals:'BB20,BB30,ENV20_LOWER_TOUCH',logic:'any'}],
 ['signal_all',{signals:'BB20,BB30,ENV20_LOWER_TOUCH',logic:'all'}],
 ['pattern80',{only_pattern:'1',min_pattern_up:'80',min_pattern_n:'8',min_amount_eok:'300'}],
 ['pattern90',{only_pattern:'1',min_pattern_up:'90',min_pattern_n:'30'}],
 ['pattern60',{only_pattern:'1',min_pattern_up:'60',min_pattern_n:'3'}],
 ['mixed',{signals:'ENV20_LOWER_TOUCH',gc:'slow12',tech:'inverse',min_amount_eok:'300',only_pattern:'1',min_pattern_up:'80'}]
];
let local;
try{
 log({event:'start',day:DAY,version:VERSION,writer:'@libsql/client',reader_benchmark:'@libsql/client/web',url_scheme:url.startsWith('libsql:')?'libsql':'https'});
 const a=await sourceAudit(),expected=Number(a.row_count);
 assert(Number.isSafeInteger(expected)&&expected>0&&expected<=2000,'SOURCE_COUNT_LIMIT');
 // Schema only: fail early before rereading 48 MB. No original table is touched.
 // Previously verified 11/27 source/parity; for both dates row insertion remains gated below.
 const existingSchema=await execute('schema_before',"SELECT type,name,tbl_name FROM sqlite_master WHERE name IN (?,?,?,?) ORDER BY name",[ROWS,AUDIT,'blue_search_compact_day_hash_v1','blue_search_compact_day_amount_v1']);
 log({event:'schema_before',objects:existingSchema.rows.map(r=>({type:String(r.type),name:String(r.name)}))});
 for(const [stage,ddl] of [['create_compact_rows',ROW_DDL],['create_compact_audit',AUDIT_DDL],['create_hash_index',HASH_INDEX_DDL],['create_amount_index',AMOUNT_INDEX_DDL]]){
  // Previously created schema is reused, not rewritten. Metadata is verified below.
  const name=stage==='create_compact_rows'?ROWS:stage==='create_compact_audit'?AUDIT:stage==='create_hash_index'?'blue_search_compact_day_hash_v1':'blue_search_compact_day_amount_v1';
  if(existingSchema.rows.some(r=>r.name===name)){log({event:'schema_step_existing',stage});continue;}
  const result=await execute(stage,ddl,[],true);log({event:'schema_step_done',stage,ms:result.ms,client:clientKind});
 }
 const schemaAfter=await execute('schema_after',"SELECT type,name,tbl_name FROM sqlite_master WHERE name IN (?,?,?,?) ORDER BY name",[ROWS,AUDIT,'blue_search_compact_day_hash_v1','blue_search_compact_day_amount_v1']);
 const expectedObjects=new Map([[ROWS,['table',ROWS]],[AUDIT,['table',AUDIT]],['blue_search_compact_day_hash_v1',['index',ROWS]],['blue_search_compact_day_amount_v1',['index',ROWS]]]);
 assert(schemaAfter.rows.length===4&&schemaAfter.rows.every(r=>expectedObjects.has(r.name)&&expectedObjects.get(r.name)[0]===r.type&&expectedObjects.get(r.name)[1]===r.tbl_name),'PILOT_SCHEMA_READBACK_FAILED');
 log({event:'schema_verified',objects:4});
 const raw=await readPages('blue_research_signals_v1',sourceCols,5,expected);
 const projection=validateDay(raw,a);
 assert(auditKey(await sourceAudit())===auditKey(a),'SOURCE_AUDIT_CHANGED');
 // Cross-check prices against independent audited EOD, not merely projected data.
 const eodAudit=await execute('eod_audit','SELECT row_count FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',[DAY]);
 const eod=await execute('eod_prices','SELECT code,close FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',[DAY]);
 const prices=new Map(eod.rows.map(x=>[String(x.code),Number(x.close)]));
 assert(eodAudit.rows.length===1&&Number(eodAudit.rows[0].row_count)===Number(a.observed_stocks)&&
  prices.size===Number(a.observed_stocks)&&prices.size===eod.rows.length&&raw.every(x=>prices.get(x.code)===Number(x.close_price)),'EOD_CROSSCHECK_FAILED');
 log({event:'source_verified',rows:raw.length,eod_rows:prices.size,source_bytes:projection.source_bytes,compact_bytes:projection.compact_bytes});
 local=new DatabaseSync(':memory:');localSource(local,raw,a,projection);
 scenarios.push(['code',{code:raw[0].code}],['name_query',{q:String(JSON.parse(raw[0].record_json).extras.name||JSON.parse(raw[0].record_json).extras.Name||raw[0].code).slice(0,60)}]);
 let pages=0;
 for(const [name,opts] of scenarios){
  let p=1,total=0;
  do{
   const original=await tursoResearchSearch(env,params(opts,p),localFactory(local,false));
   const compact=await tursoResearchSearch(env,params(opts,p),localFactory(local,true));
   assert(comparable(original)===comparable(compact),'LOCAL_SEARCH_PARITY_'+name);
   total=original.total;pages++;p++;
   // Synchronous SQLite work otherwise starves socket close/timer events.
   await yieldIO();
  }while((p-1)*100<total);
  log({event:'local_parity',scenario:name,total});
 }
 log({event:'local_parity_complete',scenarios:scenarios.length,pages});
 // Only now insert verified rows. Recheck the source audit after local work.
 // Let queued socket-close events run before the first post-parity read.
 await yieldIO();
 assert(auditKey(await sourceAudit())===auditKey(a),'SOURCE_AUDIT_CHANGED');
 log({event:'post_parity_source_audit_verified'});
 const expectedRows=new Map(projection.rows.map(x=>[x.code,x]));
 const before=await readPages(ROWS,COLUMNS.join(','),20,expected);
 assert(before.every(x=>expectedRows.has(x.code)&&sameRow(x,expectedRows.get(x.code))),'PILOT_EXISTING_ROW_CONFLICT');
 const prior=await execute('pilot_audit_before','SELECT * FROM '+AUDIT+' WHERE trade_day=?',[DAY]);
 const expectedAudit=auditRecord(a,projection);
 const sameAudit=x=>auditKey(x)===auditKey(expectedAudit)&&x.projection_sha256===expectedAudit.projection_sha256&&x.projection_version===VERSION;
 assert(prior.rows.length<=1&&(!prior.rows.length||sameAudit(prior.rows[0])&&before.length===expected),'PILOT_EXISTING_AUDIT_CONFLICT');
 const existing=new Set(before.map(x=>x.code)),missing=projection.rows.filter(x=>!existing.has(x.code));
 for(let i=0;i<missing.length;i+=10){
  const chunk=missing.slice(i,i+10);
  await execute('insert_pilot_rows',insertRows(chunk.length),chunk.flatMap(x=>COLUMNS.map(k=>x[k])),true);
  if(i%100===0||i+10>=missing.length)log({event:'write_progress',rows:Math.min(i+10,missing.length)});
 }
 const after=await readPages(ROWS,COLUMNS.join(','),20,expected);
 assert(after.length===expected&&after.every((x,i)=>sameRow(x,projection.rows[i])&&sha(x.record_json)===x.compact_sha256),'PILOT_READBACK_MISMATCH');
 assert(auditKey(await sourceAudit())===auditKey(a),'SOURCE_AUDIT_CHANGED');
 await execute('publish_pilot_audit',insertAudit,[...auditFields.map(k=>expectedAudit[k]),expectedAudit.projection_sha256,VERSION],true);
 const published=await execute('pilot_audit_after','SELECT * FROM '+AUDIT+' WHERE trade_day=?',[DAY]);
 assert(published.rows.length===1&&sameAudit(published.rows[0]),'PILOT_AUDIT_READBACK_MISMATCH');
 log({event:'pilot_verified',rows:after.length,projection_sha256:projection.projection_sha256});
 rotateClient('web');
 const planQueries=[['audit_recount',`SELECT s.trade_day,COUNT(*) AS n FROM ${ROWS} s JOIN ${AUDIT} a ON a.trade_day=s.trade_day AND a.source_payload_sha256=s.source_payload_sha256 WHERE s.trade_day BETWEEN ? AND ? GROUP BY s.trade_day ORDER BY s.trade_day DESC`,[DAY,DAY]],['amount_filter',`SELECT COUNT(*) AS n FROM ${ROWS} s JOIN ${AUDIT} a ON a.trade_day=s.trade_day AND a.source_payload_sha256=s.source_payload_sha256 WHERE s.trade_day BETWEEN ? AND ? AND CAST(json_extract(json_extract(s.record_json,'$.extras'),'$.traded_amount_krw') AS REAL)>=?`,[DAY,DAY,30000000000]]];
 for(const [stage,sql,args] of planQueries){
  const plan=await execute('plan_'+stage,'EXPLAIN QUERY PLAN '+sql,args);
  log({event:'query_plan',stage,details:plan.rows.map(r=>String(r.detail).slice(0,250))});
 }
 const timings=[];
 for(const opts of [{min_amount_eok:'300'},{min_amount_eok:'300'},{}]){
  rotateClient('web');
  const t=performance.now();
  const actual=await tursoResearchSearch(env,params(opts),remoteFactory());
  const wallMs=Math.round(performance.now()-t);
  const original=await tursoResearchSearch(env,params(opts),localFactory(local,false));
  assert(comparable(actual)===comparable(original),'REMOTE_SEARCH_PARITY_FAILED');
  const ms=actual.timing_ms.total;timings.push(Math.max(ms,wallMs));
  log({event:'live_search_parity',client:clientKind,wall_ms:wallMs,amount_eok:Number(opts.min_amount_eok||0),total:actual.total,returned:actual.items.length,ms,timing_ms:actual.timing_ms});
 }
 rotateClient('node');
 assert(auditKey(await sourceAudit())===auditKey(a),'SOURCE_AUDIT_CHANGED');
 const fast=timings.every(x=>x<=5000);
 log({event:'complete',status:fast?'PILOT_PARITY_AND_SPEED_PASSED':'PILOT_PARITY_PASSED_SPEED_NOT_MET',rows:expected,scenarios:scenarios.length,pages,timings_ms:timings,production_routing_changed:false});
 if(!fast)process.exitCode=1;
}catch(e){const code=e?.message;log({event:'failed',status:typeof code==='string'&&/^[A-Z_]+(?:[a-z_]+)?$/.test(code)?code:'SANITIZED_FAILURE',production_routing_changed:false});process.exitCode=1;}
finally{local?.close();client.close();}
