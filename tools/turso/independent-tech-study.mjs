/** Read-only independent technical-signal cohort study.
 * All eligible stocks on verified full-market indicator dates, not search hits.
 * Only aggregated output; no price or raw indicator export.
 */
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
const sha=x=>createHash('sha256').update(x).digest('hex');
const need=(ok,reason)=>{if(!ok)throw Error(reason)};
const H=[1,3,5,10,20];
const CROSSES={RSI_GC:['rsi_gc','rsi','rsi_signal'],MACD_GC:['macd_gc','macd_12_26_9','macd_signal_9'],SLOW14_GC:['slow_14_3_3_gc','slow_14_3_3_k','slow_14_3_3_d'],SLOW12_GC:['slow_12_5_5_gc','slow_12_5_5_k','slow_12_5_5_d'],SLOW20_GC:['slow_20_12_12_gc','slow_20_12_12_k','slow_20_12_12_d'],MA112_CROSS:['ma112_cross','ma112'],MA224_CROSS:['ma224_cross','ma224']};
const BASE=['BB20','BB30','BB40','ENV20','ENV40','BB20_LOWER','BB30_LOWER','BB40_LOWER','BB20_ALT','BB30_ALT','BB40_ALT','BB20_LOWER_ALT','BB30_LOWER_ALT','BB40_LOWER_ALT','BB30_LOWER_RECLAIM','ENV20_LOWER_TOUCH'];
export function predicates(row){
 const out={};
 for(const p of BASE)out[p]=row.signal_names.includes(p);
 for(const [p,[flag,...fields]] of Object.entries(CROSSES))out[p]=typeof row.crosses[flag]==='boolean'&&fields.every(k=>Number.isFinite(row.indicators[k]))?row.crosses[flag]:null;
 const v=['ma20','ma40','ma60'].map(k=>row.indicators[k]);
 out.MA_INVERSE=v.every(x=>Number.isFinite(x)&&x>0)?v[0]<v[1]&&v[1]<v[2]:null;
 return out;
}
const round=x=>Math.round(x*1000)/1000;
function stats(v){
 const a=v.map(x=>x.ret).sort((a,b)=>a-b),n=a.length,w=a.filter(x=>x>0).length;
 return {n,wins:w,losses:a.filter(x=>x<0).length,stocks:new Set(v.map(x=>x.code)).size,dates:new Set(v.map(x=>x.day)).size,up_pct:n?round(100*w/n):null,mean_pct:n?round(a.reduce((s,x)=>s+x,0)/n):null,median_pct:n?round((a[Math.floor((n-1)/2)]+a[Math.floor(n/2)])/2):null};
}
export function summarize(days,prices,states,breadth){
 const names=[...BASE,...Object.keys(CROSSES),'MA_INVERSE'];
 const reports=[];
 for(const h of H){
  // Fixed calendar positions among audited EOD observations; no replacing missing dates.
  const matured=days.slice(0,Math.max(0,days.length-h));
  const windows=[['MATURE_AVAILABLE',matured],['RECENT_5',matured.slice(-5)],['PREVIOUS_5',matured.slice(-10,-5)]];
  for(const [window,wanted] of windows){
   const covered=wanted.filter(d=>states.has(d)),missing=wanted.filter(d=>!states.has(d));
   const rows=[];
   const ready=window==='MATURE_AVAILABLE'?covered.length>0:wanted.length===5&&missing.length===0;
   if(ready)for(const p of names){
    const samples=new Map([['ALL',[]]]),coverage={eligible:0,unknown:0,occurrences:0,missing_path:0};
    for(const day of covered){
     const i=days.indexOf(day);
     for(const row of states.get(day)){
      if(row.eligibility!=='ELIGIBLE')continue;
      coverage.eligible++;
      const match=predicates(row)[p];
      if(match===null){coverage.unknown++;continue}
      if(!match)continue;
      coverage.occurrences++;
      const path=days.slice(i+1,i+h+1).map(d=>prices.get(d)?.get(row.code));
      if(path.length!==h||path.some(x=>!x||x.market!==row.market)){coverage.missing_path++;continue}
      const ret=100*(path.at(-1).close/row.close_price-1);
      const e={day,code:row.code,ret};
      samples.get('ALL').push(e);
      const m=breadth.get(day+'|'+row.market);
      const regime=m&&m.matched5>=.8*m.universe&&m.matched5>0?(m.up5/m.matched5>=.6?'BROAD_UP':m.up5/m.matched5<=.4?'BROAD_WEAK':'MIXED'):'UNKNOWN';
      for(const key of [row.market,row.market+'|'+regime]){if(!samples.has(key))samples.set(key,[]);samples.get(key).push(e)}
     }
    }
    const all=stats(samples.get('ALL'));
    need(all.n+coverage.missing_path===coverage.occurrences,'INDICATOR_OUTCOME_COUNT');
    rows.push({signal:p,...coverage,...all,by_market:[...samples].filter(([k])=>k!=='ALL').map(([scope,v])=>({scope,...stats(v)}))});
   }
   reports.push({horizon:h,window,days:wanted,covered,missing,status:!ready?'INSUFFICIENT_COVERAGE':missing.length?'PARTIAL_OBSERVED_DATES_ONLY':'COMPUTED',rows});
  }
 }
 return reports;
}
export async function study(client,source){
 const {verifyIndicatorSnapshot}=await import('./indicator-snapshot-import.mjs');
 need(source.format==='BLUE_TURSO_EXIT_SOURCE_V1'&&source.audits_readback_verified===true,'INDICATOR_COMMON_SOURCE');
 need(Array.isArray(source.eod_days)&&source.eod_days.every(x=>Number.isSafeInteger(x.expected)&&x.expected>=1700&&x.expected===x.actual),'INDICATOR_COMMON_AUDIT');
 const days=source.eod_days.slice(-28).map(x=>x.day);
 need(days.length&&days.at(-1)===source.asof_day&&JSON.stringify(days)===JSON.stringify([...new Set(days)].sort()),'INDICATOR_DATES');
 const expected=new Map(source.eod_days.map(x=>[x.day,x.expected]));
 need(expected.size===source.eod_days.length,'INDICATOR_DUPLICATE_EOD_AUDIT');
 const tables=await client.execute("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_indicators_daily_v1','blue_indicators_audit_v1')");
 const report={schema:'BLUE_INDEPENDENT_TECH_STUDY_V1',asof:source.asof_day,days,coverage:[],windows:[],status:'NO_INDICATOR_TABLES',limits:['ELIGIBLE_FULL_MARKET_ONLY','CROSS_FLAGS_FROM_EXISTING_SCANNER_NOT_INDEPENDENTLY_RECOMPUTED','AUDITED_OBSERVATIONS_NOT_PROVEN_CONSECUTIVE_SESSIONS','NO_INDEPENDENT_PRICE_OR_CORPORATE_ACTION_PROOF','CLOSE_KNOWN_NOT_EXECUTED_ENTRY','NO_PROMOTION','MA_TO_UP_NOT_STORED','NO_RAW_ROWS_EXPORTED']};
 if(tables.rows.length!==2){report.coverage=days.map(day=>({day,status:'INDICATOR_TABLES_UNAVAILABLE'}));return report}
 const aud=await client.execute({sql:'SELECT trade_day,row_count,matched_stocks,source_payload_sha256,source_audit_sha256 FROM blue_indicators_audit_v1 WHERE trade_day BETWEEN ? AND ? ORDER BY trade_day',args:[days[0],days.at(-1)]});
 const audits=new Map(aud.rows.map(x=>[String(x.trade_day),x]));
 need(audits.size===aud.rows.length,'DUPLICATE_INDICATOR_AUDIT');
 const prices=new Map(),states=new Map();
 for(const day of days){
  const e=await client.execute({sql:'SELECT code,market,close FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',args:[day]});
  const map=new Map(e.rows.map(x=>[String(x.code),{market:String(x.market),close:Number(x.close)}]));
  need(map.size===e.rows.length&&map.size===expected.get(day)&&[...map].every(([c,x])=>/^[0-9A-Z]{6}$/.test(c)&&['KOSPI','KOSDAQ'].includes(x.market)&&Number.isSafeInteger(x.close)&&x.close>0),'INDICATOR_EOD_READBACK');
  prices.set(day,map);
  const a=audits.get(day);
  if(!a){report.coverage.push({day,status:'MISSING_INDICATOR_AUDIT'});continue}
  if(Number(a.row_count)!==map.size){report.coverage.push({day,status:'INDICATOR_EOD_COUNT_MISMATCH'});continue}
  const rows=[];let cursor='';
  for(;;){
   const q=await client.execute({sql:'SELECT code,close_price,record_json,row_sha256,source_payload_sha256 FROM blue_indicators_daily_v1 WHERE trade_day=? AND code>? ORDER BY code LIMIT 250',args:[day,cursor]});
   for(const x of q.rows){need(typeof x.code==='string'&&x.code>cursor,'INDICATOR_PAGE_ORDER');cursor=x.code;rows.push(x);need(rows.length<=map.size,'INDICATOR_ROW_OVERFLOW')}
   if(q.rows.length<250)break;
  }
  try{
   need(rows.every(x=>String(x.source_payload_sha256)===String(a.source_payload_sha256)&&sha(String(x.record_json))===String(x.row_sha256)),'INDICATOR_ROW_HASH');
   const payload=Buffer.from(rows.map(x=>String(x.record_json)+'\n').join(''),'utf8');
   // The importer stores no source label; source audit and payload hashes are
   // rechecked. KRX classification below denotes the importer contract only.
   const verified=verifyIndicatorSnapshot({format:'BLUE_TURSO_ALL_MARKET_INDICATORS_V1',day,row_count:Number(a.row_count),matched_stocks:Number(a.matched_stocks),source:'KRX_IMPORT_CONTRACT',source_audit_sha256:String(a.source_audit_sha256),payload_sha256:String(a.source_payload_sha256)},payload);
   need(verified.every((x,i)=>x.code===rows[i].code&&x.close_price===Number(rows[i].close_price)&&map.get(x.code)?.close===x.close_price&&map.get(x.code)?.market===x.market),'INDICATOR_CODE_PRICE_MARKET');
   states.set(day,verified);
   report.coverage.push({day,status:'HASH_AND_EOD_MATCH',rows:verified.length,eligible:verified.filter(x=>x.eligibility==='ELIGIBLE').length,payload_sha256:String(a.source_payload_sha256)});
  }catch{report.coverage.push({day,status:'INDICATOR_VALIDATION_FAILED'});}
 }
 const again=await client.execute({sql:'SELECT trade_day,row_count,matched_stocks,source_payload_sha256,source_audit_sha256 FROM blue_indicators_audit_v1 WHERE trade_day BETWEEN ? AND ? ORDER BY trade_day',args:[days[0],days.at(-1)]});
 need(JSON.stringify(again.rows)===JSON.stringify(aud.rows),'INDICATOR_AUDIT_CHANGED');
 const breadth=new Map((source.market_breadth_by_day||[]).map(x=>[x.day+'|'+x.scope,x]));
 report.windows=summarize(days,prices,states,breadth);
 report.status=states.size===days.length?'COMPUTED_NOT_PROMOTED':states.size?'PARTIAL_COVERAGE':'NO_VERIFIED_INDICATOR_DATES';
 return report;
}
async function main(){
 const {createClient}=await import('@libsql/client');
 const src=JSON.parse(await readFile(process.argv[2],'utf8'));
 const url=process.env.TURSO_DATABASE_URL,authToken=process.env.TURSO_AUTH_TOKEN;
 need(/^(libsql|https):\/\//.test(url||'')&&authToken,'INDICATOR_CONFIG');
 const db=createClient({url,authToken,intMode:'string'});
 try{const result=await study(db,src);await writeFile(process.argv[3],JSON.stringify(result,null,2)+'\n');console.log('BLUE_INDEPENDENT_TECH_STUDY',JSON.stringify({asof:result.asof,status:result.status,coverage:result.coverage,windows:result.windows.map(w=>({horizon:w.horizon,window:w.window,status:w.status,rows:w.rows.length}))}));}
 finally{db.close()}
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)main().catch(()=>{console.error('BLUE_INDEPENDENT_TECH_STUDY_FAILED');process.exitCode=1});
