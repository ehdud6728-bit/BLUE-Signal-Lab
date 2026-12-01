/** Read-only diagnostic: no production routing, mutations or stock records in logs. */
import {createClient} from '@libsql/client/web';
import {createHash} from 'node:crypto';
import {tursoResearchSearch} from './turso-research.ts';
const url=(process.env.TURSO_DATABASE_URL||'').trim(),authToken=(process.env.TURSO_AUTH_TOKEN||'').trim();
if(!/^(libsql|https):\/\//.test(url)||!authToken)throw Error('CONFIG');
const env={TURSO_DATABASE_URL:url,TURSO_AUTH_TOKEN:authToken};
const args={url,authToken,intMode:'string'};
const log=x=>console.log('BLUE_COMPACT_PROBE '+JSON.stringify(x));
const require=(v,c)=>{if(!v)throw Error(c)};
const start=performance.now();let queries=0;
const days=['2026-11-27','2026-11-30'],expected=[20,37];
const captured=new Map(),baseline=new Map(),samples=[];
let context='';
async function run(db,cmd,kind){
 const sql=typeof cmd==='string'?cmd:cmd.sql;
 require(/^\s*(SELECT|WITH|EXPLAIN QUERY PLAN)\s/i.test(sql)&&!sql.includes(';'),'READ_ONLY_REQUIRED');
 require(++queries<=100&&performance.now()-start<210000,'PROBE_BUDGET');
 let timer;const t=performance.now();
 try{
  const out=await Promise.race([db.execute(cmd),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QUERY_TIMEOUT')),15000)})]);
  log({event:'sql',context,kind,ms:Math.round(performance.now()-t),rows:out.rows.length});
  return out;
 }finally{clearTimeout(timer)}
}
const factory=a=>{const db=createClient(a);return {async execute(cmd){
 const sql=typeof cmd==='string'?cmd:cmd.sql;
 const kind=sql.includes('page_keys AS MATERIALIZED')?'PAGE':sql.includes('compact_count')?'PROOF':'OTHER';
 if(kind!=='OTHER')captured.set(context+':'+kind,cmd);
 return run(db,cmd,kind);
},close(){db.close()}}};
const digest=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
async function search(d,round){
 context='round'+round+':'+d;
 const t=performance.now();
 const opts=d==='range'?{mode:'range',start:days[0],end:days[1]}:{date:d};
 const out=await tursoResearchSearch(env,new URLSearchParams({...opts,basic:'1',sort:'recent',min_amount_eok:'300',limit:'100',page:'1'}),factory,true);
 const ms=Math.round(performance.now()-t);
 const n=d==='range'?57:expected[days.indexOf(d)];
 require(out.search_source==='VERIFIED_COMPACT_V1'&&out.total===n&&out.items.length===n,'COUNT_OR_ROUTE_MISMATCH');
 const hash=digest({items:out.items,daily_counts:out.daily_counts});
 if(baseline.has(d))require(baseline.get(d)===hash,'REPEAT_RESULT_MISMATCH');else baseline.set(d,hash);
 samples.push({day:d,round,ms});log({event:'search',day:d,round,ms,total:n,timing:out.timing_ms,within_5s:ms<=5000});
}
try{
 // AB/BA counterbalance; each search uses the production fresh-client path.
 for(const [i,order] of [[0,days],[1,[...days].reverse()],[2,days],[3,[...days].reverse()]]){
  for(const d of order)await search(d,i);
 }
 await search('range',4);await search('range',5);
 const db=createClient(args);
 try{
  context='baseline';
  for(let i=0;i<4;i++)await run(db,'SELECT 1 AS ok','PING');
  for(const d of days){
   context='shape:'+d;
   for(const table of ['blue_search_compact_rows_v1','blue_research_signals_v1']){
    const out=await run(db,{sql:'SELECT COUNT(*) AS n, SUM(length(CAST(record_json AS BLOB))) AS bytes, MIN(length(CAST(record_json AS BLOB))) AS min_bytes, MAX(length(CAST(record_json AS BLOB))) AS max_bytes, AVG(length(CAST(record_json AS BLOB))) AS avg_bytes, SUM(CASE WHEN json_valid(record_json)=0 THEN 1 ELSE 0 END) AS invalid_json FROM '+table+' WHERE trade_day=?',args:[d]},'SHAPE');
    log({event:'shape',day:d,table,stats:out.rows[0]});
   }
   for(const kind of ['PROOF','PAGE']){
    const cmd=captured.get('round0:'+d+':'+kind);require(cmd,'MISSING_CAPTURE');
    const plan=await run(db,{sql:'EXPLAIN QUERY PLAN '+cmd.sql,args:cmd.args},'PLAN');
    log({event:'plan',day:d,kind,details:plan.rows.map(r=>String(r.detail))});
    for(let i=0;i<2;i++)await run(db,cmd,'REPLAY_'+kind);
   }
  }
 }finally{db.close()}
 for(const day of [...days,'range']){
  const ms=samples.filter(s=>s.day===day).map(s=>s.ms).sort((a,b)=>a-b);
  log({event:'summary',day,n:ms.length,min:ms[0],median:(ms[Math.floor((ms.length-1)/2)]+ms[Math.floor(ms.length/2)])/2,max:ms.at(-1),within_5s:ms.filter(x=>x<=5000).length});
 }
 log({event:'complete',queries,mutations:0,status:'DIAGNOSTIC_ONLY'});
}catch(e){log({event:'failed',status:/^[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE',mutations:0});process.exitCode=1}
