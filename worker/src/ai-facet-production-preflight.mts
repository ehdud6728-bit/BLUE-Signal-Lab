/** Read-only regression for the December 14 user-reported AI picker failure. */
import {createClient} from '@libsql/client/web';
import {tursoResearchSearch} from './turso-research.ts';
import {caseParams,readAiFacets,matchesSelectedCase} from '../../web/src/ai-case-selection.ts';
const url=(process.env.TURSO_DATABASE_URL||'').trim(),authToken=(process.env.TURSO_AUTH_TOKEN||'').trim();
if(!/^(libsql|https):\/\//.test(url)||!authToken)throw Error('AI_FACET_PREFLIGHT_CONFIG');
const env={TURSO_DATABASE_URL:url,TURSO_AUTH_TOKEN:authToken},date='2026-12-14';
const log=x=>console.log('BLUE_AI_FACET_PREFLIGHT '+JSON.stringify(x));
const need=(v,c)=>{if(!v)throw Error(c)};
let queries=0,queryFailures=0;
const started=performance.now();
const factory=args=>{
 const db=createClient(args);
 return {async execute(cmd){
  const sql=typeof cmd==='string'?cmd:cmd.sql;
  need(/^\s*(SELECT|WITH)\s/i.test(sql)&&!sql.includes(';'),'AI_FACET_READ_ONLY');
  need(++queries<=140&&performance.now()-started<110000,'AI_FACET_QUERY_BUDGET');
  const t=performance.now();let timer;
  try{
   const result=await Promise.race([db.execute(cmd),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QUERY_DEADLINE')),16000);})]);
   log({event:'query',query:queries,ms:Math.round(performance.now()-t),rows:result.rows.length,binds:typeof cmd==='string'?0:cmd.args?.length??0,kind:sql.includes("json_extract(value,'$[0]') AS day")?'AUDITED_CANDLES':sql.includes('AS record_asof')?'NARROW_KEYS':sql.includes('AS bars_json')?'PAGE_CHARTS':sql.includes('WITH requested(day,code,hash,source_hash)')?'PAGE_RECORDS':'OTHER'});
   return result;
  }catch(e){
   queryFailures++;
   const code=typeof e?.code==='string'&&/^[A-Z0-9_]{1,80}$/.test(e.code)?e.code:'UNKNOWN';
   // Classify known DB limit messages without logging raw provider text.
   const msg=String(e?.message??'');
   const reason=msg==='QUERY_DEADLINE'?'TIMEOUT':/too many SQL variables|too many.*(bind|param)|variable number/i.test(msg)?'BIND_LIMIT':/expression tree|expression.*too (large|complex)|parser stack|too many terms/i.test(msg)?'EXPRESSION_LIMIT':'DB_ERROR';
   log({event:'query_failed',query:queries,reason,code,binds:typeof cmd==='string'?0:cmd.args?.length??0,kind:sql.includes("json_extract(value,'$[0]') AS day")?'AUDITED_CANDLES':sql.includes('AS record_asof')?'NARROW_KEYS':'OTHER'});throw Error('AI_FACET_DB_FAILED');
 }
  finally{clearTimeout(timer);}
 },close(){db.close();}};
};
// Match the normal search UI's default technical signal selection. The screenshot
// count is a diagnostic reference, not a hardcoded production result.
const signals='BB20,BB30,BB40,ENV20,ENV40,BB20_LOWER,BB30_LOWER,BB40_LOWER,BB40_LOWER_ALT,BB30_LOWER_RECLAIM,ENV20_LOWER_TOUCH';
const params=opts=>new URLSearchParams({date,mode:'single',signals,logic:'any',sort:'recent',min_amount_eok:'0',min_pattern_n:'4',page:'1',limit:'1',...opts});
async function run(label,opts,limitMs){
 const t=performance.now();
 const out=await tursoResearchSearch(env,params(opts),factory,true);
 const ms=Math.round(performance.now()-t);
 need(out.data_status==='AVAILABLE'&&out.start===date&&out.end===date,'AI_FACET_DATE_SCOPE');
 log({event:label,date,total:out.total,returned:out.items.length,base_count:out.unfiltered_total,ai_count:out.ai_count,options:out.ai_facets?.options.length??null,unknown:out.ai_facets?.unknown_count??null,ms,timing_ms:out.timing_ms});
 need(ms<=limitMs,'AI_FACET_SPEED_LIMIT');
 return out;
}
try{
 const basic=await run('basic',{basic:'1'},7000);
 need(basic.total>0,'AI_FACET_NO_BASE');
 const before=queries;
 const count=await run('count_only',{ai_facets:'1',ai_facets_only:'1'},20000);
 const f=readAiFacets(count.ai_facets,date);
 need(count.ai_facets_only===true&&count.items.length===0&&f&&f.base_count===basic.total&&count.total===basic.total&&count.ai_count===f.ai_count,'AI_FACET_COUNT_PARITY');
 need(queries>before,'AI_FACET_QUERY_NOT_RUN');
 // Exercise a positive condition rather than just the empty-list case.
 need(f.options.length>0,'AI_FACET_NO_POSITIVE_OPTION');
 const selected=[...f.options].sort((a,b)=>b.count-a.count)[0],s=selected.selection;
 const detail=await run('selected',{ai_facets:'1',ai_only:'1',limit:'100',include_classification:'1',g79_overlay:'1',...Object.fromEntries(caseParams(s))},25000);
 need(detail.total===selected.count&&detail.ai_count===selected.count&&detail.unfiltered_total===basic.total&&detail.items.length===Math.min(100,selected.count)&&detail.items.every(x=>matchesSelectedCase(s,x.day,x.signals,x.extras.audited_candle_features)),'AI_FACET_SELECTED_PARITY');
 need(JSON.stringify(detail.ai_facets)===JSON.stringify(count.ai_facets),'AI_FACET_OPTIONS_CHANGED');
 const all=await run('all_ai',{ai_facets:'1',ai_only:'1',limit:'100',include_classification:'1',g79_overlay:'1'},25000);
 need(all.total===f.ai_count&&all.ai_count===f.ai_count&&all.unfiltered_total===f.base_count&&all.items.length===Math.min(100,f.ai_count),'AI_FACET_ALL_PARITY');
 need(queryFailures===0,'AI_FACET_OPTIONAL_QUERY_FAILED');
 log({event:'complete',status:'AI_FACET_PREFLIGHT_PASSED',date,base:basic.total,ai:f.ai_count,options:f.options.length,queries,mutations:0});
}catch(e){const m=e?.message;log({event:'failed',status:typeof m==='string'&&/^[A-Z_]{1,100}$/.test(m)?m:'SANITIZED_FAILURE',mutations:0});process.exitCode=1;}
