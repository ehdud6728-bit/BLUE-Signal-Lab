import {createClient} from '@libsql/client/web';
const day=process.env.SEARCH_DIAG_DAY||'2026-11-27';
const url=process.env.TURSO_DATABASE_URL||'',authToken=process.env.TURSO_AUTH_TOKEN||'';
if(!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day||!url||!authToken)throw Error('DIAGNOSTIC_CONFIG_INVALID');
const log=x=>console.log('BLUE_SEARCH_PLAN '+JSON.stringify(x));
const original=`SELECT s.trade_day,COUNT(*) AS n FROM blue_research_signals_v1 s JOIN blue_research_signal_audit_v1 a ON a.trade_day=s.trade_day AND a.source_payload_sha256=s.source_payload_sha256 WHERE s.trade_day BETWEEN ? AND ? GROUP BY s.trade_day ORDER BY s.trade_day DESC`;
const alternative=`SELECT a.trade_day,a.row_count AS expected,(SELECT COUNT(*) FROM blue_research_signals_v1 s WHERE s.trade_day=a.trade_day AND s.source_payload_sha256=a.source_payload_sha256) AS n FROM blue_research_signal_audit_v1 a WHERE a.trade_day BETWEEN ? AND ? ORDER BY a.trade_day DESC`;
async function check(stage,sql,args=[],format=x=>({rows:x.length})){
 if(!/^(SELECT|EXPLAIN QUERY PLAN)\s/i.test(sql)||sql.includes(';'))throw Error('READ_ONLY_REQUIRED');
 let client,timer;const start=performance.now();log({stage,event:'start'});
 try{
  client=createClient({url,authToken,intMode:'string'});
  const out=await Promise.race([client.execute({sql,args}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('DEADLINE')),20000)})]);
  const result=format(out.rows);log({stage,event:'done',ms:Math.round(performance.now()-start),...result});return result;
 }catch(e){log({stage,event:'failed',ms:Math.round(performance.now()-start),kind:e instanceof Error&&e.message==='DEADLINE'?'TIMEOUT':'DB_ERROR'});return null;}
 finally{clearTimeout(timer);try{client?.close();}catch{}}
}
await check('connect','SELECT 1 AS ok');
await check('actual_indexes',`SELECT name,sql FROM sqlite_master WHERE type='index' AND tbl_name IN ('blue_research_signals_v1','blue_research_signal_audit_v1') ORDER BY name`,[],r=>({indexes:r.map(x=>({name:String(x.name),definition:x.sql==null?null:String(x.sql)}))}));
for(const [label,sql] of [['original',original],['alternative',alternative]])await check(label+'_plan','EXPLAIN QUERY PLAN '+sql,[day,day],r=>({plan:r.map(x=>String(x.detail))}));
const old=await check('original_count',original,[day,day],r=>({counts:r.map(x=>({day:String(x.trade_day),n:Number(x.n)}))}));
const next=await check('alternative_count',alternative,[day,day],r=>({counts:r.map(x=>({day:String(x.trade_day),n:Number(x.n)})),audit_matches:r.length===1&&Number(r[0].expected)===Number(r[0].n)}));
const parity=old&&next?JSON.stringify(old.counts)===JSON.stringify(next.counts):null;
log({event:'complete',parity,audit_matches:next?.audit_matches??null});
if(!old||!next||!parity||!next.audit_matches)process.exitCode=1;
