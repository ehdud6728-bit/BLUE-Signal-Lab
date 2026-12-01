/** Read-only pre-deployment gate for the exact two verified compact publications.
 * No credentials or individual stock records in logs. */
import {createClient} from '@libsql/client/web';
import {tursoResearchSearch,tursoResearchChart} from './turso-research.ts';
import {makeRhythmRecord} from '../../web/src/rhythm-observation.mjs';
const url=(process.env.TURSO_DATABASE_URL||'').trim(),authToken=(process.env.TURSO_AUTH_TOKEN||'').trim();
if(!/^(libsql|https):\/\//.test(url)||!authToken)throw Error('COMPACT_PREFLIGHT_CONFIG');
const env={TURSO_DATABASE_URL:url,TURSO_AUTH_TOKEN:authToken};
const log=x=>console.log('BLUE_COMPACT_PREFLIGHT '+JSON.stringify(x));
const require=(v,c)=>{if(!v)throw Error(c);};
let queries=0;
const started=performance.now();
const factory=args=>{
 const db=createClient(args);
 return {async execute(cmd){
  const sql=typeof cmd==='string'?cmd:cmd.sql;
  require(/^\s*(SELECT|WITH)\s/i.test(sql)&&!sql.includes(';'),'READ_ONLY_REQUIRED');
  require(++queries<=180&&performance.now()-started<180000,'PREFLIGHT_BUDGET');
  const t=performance.now();let timer;
  try{const result=await Promise.race([db.execute(cmd),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QUERY_DEADLINE')),20000);})]);log({event:'query_ok',query:queries,kind:sql.includes('page_keys AS MATERIALIZED')?'NARROW_PAGE':sql.includes('compact_count')?'PROOF':'OTHER',ms:Math.round(performance.now()-t),rows:result.rows.length});return result;}
  catch(e){log({event:'query_failed',query:queries,ms:Math.round(performance.now()-t),kind:e?.message==='QUERY_DEADLINE'?'TIMEOUT':'DB_ERROR'});throw Error('PREFLIGHT_DB_FAILED');}
  finally{clearTimeout(timer);}
 },close(){db.close();}};
};
const basis=items=>items.map(x=>[x.day,x.code,x.close_price,x.signals]);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function search(label,opts,expected,msLimit){
 const t=performance.now();
 const out=await tursoResearchSearch(env,new URLSearchParams({sort:'recent',min_amount_eok:'300',min_pattern_n:'8',limit:'100',page:'1',...opts}),factory,true);
 const wall_ms=Math.round(performance.now()-t);
 require(out.data_status==='AVAILABLE'&&out.search_source==='VERIFIED_COMPACT_V1','COMPACT_NOT_USED');
 require(expected===null||out.total===expected,'RESULT_COUNT_MISMATCH');
 require(out.items.every(x=>x.day>=out.start&&x.day<=out.end),'RESULT_DATE_MISMATCH');
 log({event:'search',label,start:out.start,end:out.end,total:out.total,returned:out.items.length,wall_ms,timing_ms:out.timing_ms,rhythm_rows:out.items.filter(x=>x.extras.rhythm_observation_v1).length});
 require(wall_ms<=msLimit,'PREFLIGHT_SPEED_LIMIT');
 return out;
}
try{
 for(const [date,expected] of [['2026-11-27',20],['2026-11-30',37]]){
  const basic=await search('basic',{date,basic:'1'},expected,5000);
  const evidence=await search('evidence',{date,page_evidence:'1',include_classification:'1'},expected,20000);
  require(same(basis(basic.items),basis(evidence.items)),'EVIDENCE_PAGE_MISMATCH');
  const first=evidence.items[0];
  require(!!first,'EMPTY_EVIDENCE');
  const chart=await tursoResearchChart(env,new URLSearchParams({date,code:first.code}),factory,true);
  require(chart.status==='READY'&&chart.chart.asof===date&&chart.chart.bars.at(-1).c===first.close_price&&chart.stats,'DETAIL_CHART_MISMATCH');
  // Compare the displayed rhythm against original bars, not compact metadata.
  const rhythm=first.extras.rhythm_observation_v1;
  const derived=makeRhythmRecord(chart.chart.bars,date,first.close_price,rhythm?.capturedAt||new Date().toISOString(),'DISPLAY');
  require(same(derived??null,rhythm??null),'DETAIL_RHYTHM_MISMATCH');
  log({event:'chart_verified',day:date,bars:chart.chart.bars.length,rhythm:!!rhythm});
  const ai=await search('recommended',{date,sort:'recommended',ai_summary:'1'},expected,20000);
  const only=await search('ai_only',{date,ai_summary:'1',ai_only:'1'},null,20000);
  require(ai.ai_rows===only.total&&only.unfiltered_total===expected,'AI_COUNT_MISMATCH');
  const a=await search('amount_sort',{date,basic:'1',sort:'amount_surge'},expected,5000);
  require(a.items.every((x,i)=>i===0||(a.items[i-1].amount_ratio20_sort??-Infinity)>=(x.amount_ratio20_sort??-Infinity)),'AMOUNT_SORT_MISMATCH');
  require(same(basic.items.map(x=>x.code).sort(),a.items.map(x=>x.code).sort()),'SORT_UNIVERSE_MISMATCH');
 }
 const range=await search('range',{mode:'range',start:'2026-11-27',end:'2026-11-30',basic:'1'},57,5000);
 require(same(range.daily_counts.map(x=>x.day),['2026-11-30','2026-11-27']),'RANGE_DAY_MISMATCH');
 log({event:'complete',status:'COMPACT_PREFLIGHT_PASSED',queries,ms:Math.round(performance.now()-started),mutations:0});
}catch(e){const m=e?.message;log({event:'failed',status:typeof m==='string'&&/^[A-Z_]{1,100}$/.test(m)?m:'SANITIZED_FAILURE',mutations:0});process.exitCode=1;}
