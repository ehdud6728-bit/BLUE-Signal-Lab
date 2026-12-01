// Validate every hash for one audited day via indexed keyset batches.
// Diagnostic only: never used by production search and never writes to the DB.
import {createClient} from '@libsql/client/web';
import {pathToFileURL} from 'node:url';
const HASH=/^[a-f0-9]{64}$/i,CODE=/^[0-9A-Z]{6}$/;
const validDay=d=>/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const assert=(v,c)=>{if(!v)throw Error(c)};
const AUDIT='SELECT row_count,source_payload_sha256 FROM blue_research_signal_audit_v1 WHERE trade_day=?';
const BATCH=40,MAX_ROWS=2000;
export async function verifyBatchedDay({day,client,log=()=>{},timeoutMs=10000}){
 assert(validDay(day)&&Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=10000,'INVALID_SCOPE');
 const start=performance.now();
 async function read(stage,sql,args){
  assert(/^SELECT\s/i.test(sql)&&!sql.includes(';'),'READ_ONLY_REQUIRED');
  const t=performance.now();let timer;
  try{
   const out=await Promise.race([client.execute({sql,args}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QUERY_DEADLINE')),timeoutMs);})]);
   log({stage,event:'done',ms:Math.round(performance.now()-t),rows:out.rows.length});
   return out.rows;
  }catch(e){const code=e?.code??e?.cause?.code;log({stage,event:'failed',ms:Math.round(performance.now()-t),kind:e?.message==='QUERY_DEADLINE'?'TIMEOUT':'ERROR',code:typeof code==='string'&&/^[A-Z0-9_]{1,64}$/.test(code)?code:null});throw Error('BATCH_READ_FAILED');}
  finally{clearTimeout(timer);}
 }
 function audit(rows){
  assert(rows.length===1,'AUDIT_NOT_FOUND');
  const n=Number(rows[0].row_count),hash=String(rows[0].source_payload_sha256);
  assert(Number.isSafeInteger(n)&&n>0&&n<=MAX_ROWS&&HASH.test(hash),'AUDIT_SCOPE_INVALID');
  return {n,hash};
 }
 const before=audit(await read('audit_before',AUDIT,[day]));
 let cursor='',count=0,batches=0;
 while(true){
  assert(performance.now()-start<110000,'TOTAL_DEADLINE');
  const rows=await read('hash_batch_'+(++batches),'SELECT code,source_payload_sha256 FROM blue_research_signals_v1 WHERE trade_day=? AND code>? ORDER BY code LIMIT ?',[day,cursor,BATCH]);
  assert(rows.length<=BATCH,'BATCH_LIMIT');
  for(const row of rows){
   const code=String(row.code);
   assert(CODE.test(code)&&code>cursor,'INVALID_OR_DUPLICATE_CODE');
   assert(String(row.source_payload_sha256)===before.hash,'SOURCE_HASH_MISMATCH');
   cursor=code;count++;assert(count<=before.n,'EXTRA_RECORDS');
  }
  if(rows.length<BATCH)break;
 }
 assert(count===before.n,'INCOMPLETE_AUDIT');
 const after=audit(await read('audit_after',AUDIT,[day]));
 assert(after.n===before.n&&after.hash===before.hash,'AUDIT_CHANGED');
 const result={status:'ALL_SOURCE_HASHES_MATCH',day,expected:before.n,verified:count,batches,total_ms:Math.round(performance.now()-start)};
 log({event:'complete',...result});return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const url=process.env.TURSO_DATABASE_URL||'',authToken=process.env.TURSO_AUTH_TOKEN||'';
 assert(url&&authToken,'DB_CONFIG_MISSING');
 const client=createClient({url,authToken,intMode:'string'});
 const log=x=>console.log('BLUE_AUDIT_BATCH '+JSON.stringify(x));
 try{await verifyBatchedDay({day:process.env.SEARCH_DIAG_DAY||'2026-11-27',client,log});}
 catch(e){log({event:'failed',status:/^[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE'});process.exitCode=1;}
 finally{client.close();}
}
