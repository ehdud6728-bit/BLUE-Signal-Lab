// Bounded read-only diagnosis. No raw stock records, secrets, DDL, or full table scans.
import {pathToFileURL} from 'node:url';
import {createClient} from '@libsql/client/web';
const validDay=x=>/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const safeCode=e=>{const code=e?.code??e?.cause?.code;return typeof code==='string'&&/^[A-Z0-9_]{1,64}$/.test(code)?code:null;};
const safeInt=x=>{if(x==null||!Number.isSafeInteger(Number(x))||Number(x)<0)throw Error('INVALID_COUNT');return Number(x);};
export async function probeHealth({day,clientFactory,log=()=>{},timeoutMs=12000}){
 if(!validDay(day)||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)throw Error('INVALID_HEALTH_SCOPE');
 const stages={};
 async function probe(stage,sql,args=[],summarize=rows=>({rows:rows.length})){
  if(!/^SELECT\s/i.test(sql)||sql.includes(';'))throw Error('READ_ONLY_REQUIRED');
  let client,timer;const start=performance.now();log({stage,event:'start'});
  try{
   client=clientFactory();
   const out=await Promise.race([client.execute({sql,args}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('PROBE_DEADLINE')),timeoutMs);})]);
   const data=summarize(out.rows);
   stages[stage]={ok:true,ms:Math.round(performance.now()-start),...data};
   log({stage,event:'done',...stages[stage]});
   return data;
  }catch(e){
   stages[stage]={ok:false,ms:Math.round(performance.now()-start),kind:e?.message==='PROBE_DEADLINE'?'TIMEOUT':'ERROR',code:safeCode(e)};
   log({stage,event:'failed',...stages[stage]});return null;
  }finally{clearTimeout(timer);try{client?.close();}catch{}}
 }
 await probe('connect','SELECT 1 AS ok');
 await probe('schema_inventory',"SELECT type,name,tbl_name FROM sqlite_master WHERE type IN ('table','index') ORDER BY type,tbl_name,name LIMIT 512",[],rows=>({tables:rows.filter(x=>x.type==='table').map(x=>String(x.name)),indexes:rows.filter(x=>x.type==='index').map(x=>({table:String(x.tbl_name),name:String(x.name)})),truncated:rows.length===512}));
 await probe('page_stats','SELECT (SELECT page_count FROM pragma_page_count) AS pages,(SELECT page_size FROM pragma_page_size) AS page_size,(SELECT freelist_count FROM pragma_freelist_count) AS free_pages',[],rows=>({pages:safeInt(rows[0]?.pages),page_size:safeInt(rows[0]?.page_size),free_pages:safeInt(rows[0]?.free_pages)}));
 const audit=await probe('audit_expected','SELECT row_count FROM blue_research_signal_audit_v1 WHERE trade_day=?',[day],rows=>({expected:rows.length===1?safeInt(rows[0].row_count):null}));
 if(audit?.expected==null||audit.expected<1||audit.expected>10000){log({event:'complete',status:'NO_VALID_AUDIT',day,stages});return {status:'NO_VALID_AUDIT',stages};}
 const simple=await probe('indexed_day_count','SELECT COUNT(*) AS n FROM blue_research_signals_v1 WHERE trade_day=?',[day],rows=>({n:safeInt(rows[0]?.n)}));
 await probe('key_only_sample','SELECT code FROM blue_research_signals_v1 WHERE trade_day=? ORDER BY code LIMIT 3',[day]);
 await probe('hash_sample','SELECT s.source_payload_sha256=a.source_payload_sha256 AS matched FROM blue_research_signals_v1 s JOIN blue_research_signal_audit_v1 a ON a.trade_day=s.trade_day WHERE s.trade_day=? ORDER BY s.code LIMIT 3',[day],rows=>({sample_n:rows.length,matching:rows.filter(x=>Number(x.matched)===1).length}));
 await probe('json_size_sample','SELECT length(CAST(record_json AS BLOB)) AS bytes FROM blue_research_signals_v1 WHERE trade_day=? ORDER BY code LIMIT 3',[day],rows=>({sample_n:rows.length,bytes:rows.map(x=>safeInt(x.bytes))}));
 await probe('eod_day_count','SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?',[day],rows=>({n:safeInt(rows[0]?.n)}));
 const result={status:'PROBED',day,indexed_count_matches_audit:simple?simple.n===audit.expected:null,stages};
 log({event:'complete',...result});
 return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const url=process.env.TURSO_DATABASE_URL||'',authToken=process.env.TURSO_AUTH_TOKEN||'';
 if(!url||!authToken)throw Error('DB_CONFIG_MISSING');
 const day=process.env.SEARCH_DIAG_DAY||'2026-11-27';
 const result=await probeHealth({day,clientFactory:()=>createClient({url,authToken,intMode:'string'}),log:x=>console.log('BLUE_DB_HEALTH '+JSON.stringify(x))});
 if(result.status!=='PROBED'||result.indexed_count_matches_audit!==true||Object.entries(result.stages).some(([k,v])=>k!=='page_stats'&&!v.ok))process.exitCode=1;
}
