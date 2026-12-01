/** Direct Turso diagnostic for the actual deployed search function.
 * Read only, bounded, no secrets, no stock data or payloads in logs. */
import {createClient} from '@libsql/client/web';
import {tursoResearchSearch} from './turso-research.ts';

const day=process.env.SEARCH_DIAG_DAY||'2026-11-27';
const url=process.env.TURSO_DATABASE_URL||'',authToken=process.env.TURSO_AUTH_TOKEN||'';
if(!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day||!url||!authToken)throw Error('DIAGNOSTIC_CONFIG_INVALID');
const env={TURSO_DATABASE_URL:url,TURSO_AUTH_TOKEN:authToken};
const log=(record:Record<string,unknown>)=>console.log('BLUE_SEARCH_DIAG '+JSON.stringify(record));
function classify(sql:string){
 if(/^SELECT 1 AS ok/i.test(sql))return 'connect';
 if(/sqlite_master/i.test(sql))return 'classification_table';
 if(/blue_stock_card_classification_v1/i.test(sql))return 'classification_rows';
 if(/AS bars_json/i.test(sql))return 'page_charts';
 if(/SELECT e.trade_day,e.code,e.open/i.test(sql))return 'candles';
 if(/SELECT COUNT\(\*\) AS n FROM verified/i.test(sql))return 'filtered_count';
 if(/SELECT run_id,code,day,signal_names/i.test(sql))return 'page_rows';
 if(/COUNT\(\*\) AS n[\s\S]*GROUP BY s.trade_day/i.test(sql))return 'audit_recount';
 if(/SELECT trade_day,row_count,observed_stocks,signal_events/i.test(sql))return 'audit_dates';
 return 'other_read';
}
async function run(mode:'basic'|'evidence'){
 let sequence=0;
 const start=performance.now();
 const factory=(args:{url:string;authToken:string;intMode:'string'})=>{
  const client=createClient(args);
  const execute=async (cmd:Parameters<typeof client.execute>[0])=>{
   const sql=typeof cmd==='string'?cmd:cmd.sql;
   if(!/^(SELECT|WITH)\s/i.test(sql)||/;/.test(sql))throw Error('DIAGNOSTIC_READ_ONLY_REQUIRED');
   const stage=classify(sql),id=++sequence,t=performance.now();
   log({mode,id,stage,event:'start'});
   let timer:ReturnType<typeof setTimeout>|undefined;
   try{
    const out=await Promise.race([client.execute(cmd),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('SQL_DEADLINE')),25000);})]);
    log({mode,id,stage,event:'done',ms:Math.round(performance.now()-t),rows:out.rows.length});
    return out;
   }catch(e){
    log({mode,id,stage,event:'failed',ms:Math.round(performance.now()-t),kind:e instanceof Error&&e.message==='SQL_DEADLINE'?'TIMEOUT':'DB_ERROR'});
    throw Error('DIAGNOSTIC_QUERY_FAILED');
   }finally{if(timer)clearTimeout(timer);}
  };
  return {execute,close:()=>client.close()};
 };
 const connection=factory({url,authToken,intMode:'string'});
 try{await connection.execute('SELECT 1 AS ok');}finally{connection.close();}
 const params=new URLSearchParams({date:day,sort:'recent',min_amount_eok:'300',highlight_up:'80',min_pattern_n:'8',limit:'100',page:'1',...(mode==='basic'?{basic:'1'}:{page_evidence:'1',include_classification:'1'})});
 log({mode,event:'search_start',day,amount_eok:300,limit:100});
 const out=await tursoResearchSearch(env,params,factory);
 log({mode,event:'search_done',ms:Math.round(performance.now()-start),total:out.total,items:out.items.length,status:out.data_status,timing_ms:out.timing_ms});
 if(out.data_status!=='AVAILABLE')throw Error('DIAGNOSTIC_DAY_NOT_AVAILABLE');
 return out.items.map(x=>JSON.stringify([x.day,x.code,x.close_price,x.signals]));
}
try{
 const basic=await run('basic');
 const evidence=await run('evidence');
 const match=JSON.stringify(basic)===JSON.stringify(evidence);
 log({event:'complete',page_identity_match:match});
 if(!match)process.exitCode=1;
}catch{log({event:'diagnostic_failed'});process.exitCode=1;}
