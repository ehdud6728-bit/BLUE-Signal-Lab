// Explicit one-index maintenance only. No stock data writes or deletes.
import {createClient} from '@libsql/client/web';
const NAME='blue_research_signals_day_source_v1';
const DDL='CREATE INDEX IF NOT EXISTS '+NAME+' ON blue_research_signals_v1(trade_day,source_payload_sha256)';
const mode=process.env.INDEX_MODE||'inspect',day=process.env.SEARCH_DIAG_DAY||'2026-11-27';
const confirm=process.env.INDEX_CONFIRM||'';
if(!['inspect','apply'].includes(mode)||mode==='apply'&&confirm!=='CREATE_SEARCH_AUDIT_INDEX'||!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day)throw Error('INDEX_SCOPE_INVALID');
const url=process.env.TURSO_DATABASE_URL||'',authToken=process.env.TURSO_AUTH_TOKEN||'';
if(!url||!authToken)throw Error('INDEX_CONFIG_MISSING');
const client=createClient({url,authToken,intMode:'string'});
const log=x=>console.log('BLUE_SEARCH_INDEX '+JSON.stringify(x));
const query='SELECT s.trade_day,COUNT(*) AS n FROM blue_research_signals_v1 s JOIN blue_research_signal_audit_v1 a ON a.trade_day=s.trade_day AND a.source_payload_sha256=s.source_payload_sha256 WHERE s.trade_day BETWEEN ? AND ? GROUP BY s.trade_day ORDER BY s.trade_day DESC';
const alternative='SELECT a.trade_day,a.row_count AS expected,(SELECT COUNT(*) FROM blue_research_signals_v1 s WHERE s.trade_day=a.trade_day AND s.source_payload_sha256=a.source_payload_sha256) AS n FROM blue_research_signal_audit_v1 a WHERE a.trade_day=?';
async function run(stage,sql,args=[]){
 if(!/^(SELECT|EXPLAIN QUERY PLAN)\s/i.test(sql)&&!(mode==='apply'&&confirm==='CREATE_SEARCH_AUDIT_INDEX'&&sql===DDL))throw Error('INDEX_STATEMENT_DENIED');
 const start=performance.now();log({stage,event:'start'});
 try{const out=await client.execute({sql,args});log({stage,event:'done',ms:Math.round(performance.now()-start),rows:out.rows.length});return out.rows;}
 catch{log({stage,event:'failed',ms:Math.round(performance.now()-start)});throw Error('INDEX_STAGE_FAILED_'+stage);}
}
async function metadata(){
 const rows=await run('index_inventory',"SELECT name,tbl_name,sql FROM sqlite_master WHERE type='index' AND name=?",[NAME]);
 if(rows.length>1||rows.length&&rows[0].tbl_name!=='blue_research_signals_v1')throw Error('INDEX_NAME_CONFLICT');
 if(!rows.length)return false;
 const cols=await run('index_columns','SELECT name FROM pragma_index_info(?) ORDER BY seqno',[NAME]);
 if(cols.map(x=>String(x.name)).join(',')!=='trade_day,source_payload_sha256'||!/^CREATE INDEX (?:IF NOT EXISTS )?blue_research_signals_day_source_v1 ON blue_research_signals_v1\s*\(\s*trade_day\s*,\s*source_payload_sha256\s*\)$/i.test(String(rows[0].sql)))throw Error('INDEX_DEFINITION_CONFLICT');
 return true;
}
try{
 const cols=await run('table_columns',"SELECT name FROM pragma_table_info('blue_research_signals_v1')");
 if(!['trade_day','source_payload_sha256'].every(k=>cols.some(x=>x.name===k)))throw Error('INDEX_TABLE_SCHEMA_MISMATCH');
 const before=await metadata();
 const expected=await run('audit_expected','SELECT row_count FROM blue_research_signal_audit_v1 WHERE trade_day=?',[day]);
 if(expected.length!==1||!Number.isSafeInteger(Number(expected[0].row_count))||Number(expected[0].row_count)<1)throw Error('INDEX_AUDIT_MISSING');
 const planBefore=await run('plan_before','EXPLAIN QUERY PLAN '+query,[day,day]);log({stage:'before',exists:before,plan:planBefore.map(x=>String(x.detail))});
 if(mode==='inspect'&&!before){log({status:'INDEX_ABSENT_READ_ONLY'});}
 else{
  if(!before)await run('create_index',DDL);
  if(!await metadata())throw Error('INDEX_READBACK_MISSING');
  const plan=await run('plan_after','EXPLAIN QUERY PLAN '+query,[day,day]);const covering=plan.some(x=>String(x.detail).includes('COVERING INDEX '+NAME));log({stage:'after',covering,plan:plan.map(x=>String(x.detail))});
  const old=await run('original_count',query,[day,day]),alt=await run('alternative_count',alternative,[day]);
  const n=Number(expected[0].row_count),parity=old.length===1&&alt.length===1&&old[0].trade_day===day&&alt[0].trade_day===day&&Number(old[0].n)===n&&Number(alt[0].n)===n&&Number(alt[0].expected)===n;
  log({status:parity&&covering?'INDEX_AND_AUDIT_VERIFIED':'INDEX_VERIFICATION_FAILED',day,expected:n,original:old.length===1?Number(old[0].n):null,alternative:alt.length===1?Number(alt[0].n):null,covering,parity});
  if(!parity||!covering)process.exitCode=1;
 }
}catch(e){log({status:'FAILED_CHECK_INDEX_STATE_BEFORE_RETRY',reason:e instanceof Error?e.message:'UNKNOWN'});process.exitCode=1;}
finally{client.close();}
