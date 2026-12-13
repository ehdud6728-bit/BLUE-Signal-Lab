/** Q3 dated history and existing leader classifier, shadow only.
 * No production writes or new observations. KOSPI is alignment reference only.
 */
import {createClient} from '@libsql/client';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {parseCategory} from './market-rotation.mjs';
import {parseHistory,rotation,globalSummary} from './market-trends.mjs';
import {captureLeaders,masterMembership} from './rotation-leaders.mjs';
import {tursoDirectCachedToken} from './turso-direct.mjs';
const expectedCodes=['1006','1011','1013','1014','1019','1020','1021','1022','1023','1024','1025','1026','1027','1028','1029','1030','1031'];
const hash=s=>createHash('sha256').update(s).digest('hex');
const need=(v,c)=>{if(!v)throw Error(c)};
const kst=t=>new Date(t.getTime()+32400000).toISOString().slice(0,10);
const day=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
export function verifiedUniverse(parsed,master){
 need(parsed.sector_coverage.status==='COMPLETE_RESPONSE'&&JSON.stringify(parsed.sectors.map(s=>s.code).sort())===JSON.stringify(expectedCodes),'SHADOW_Q3_UNIVERSE_DRIFT');
 need(parsed.sectors.every(s=>{const p=masterMembership(master.rows,'KOSDAQ',s);return p.source==='KIS_MASTER_CODE'&&p.codes.size>0}),'SHADOW_Q3_MEMBERSHIP');
 return parsed.sectors;
}
export function buildTrend(sectors,series,base,reference,now,day){
 need(base.length>=27&&base.at(-1)?.day===day&&reference.benchmark.day===day,'SHADOW_BENCHMARK_DATE');
 need(JSON.stringify(base.slice(-27).map(x=>x.day))===JSON.stringify(reference.benchmark_days.slice(-27)),'SHADOW_BENCHMARK_CALENDAR');
 const rows=sectors.map(s=>{
  const history=series.get(s.code)||[],trend=rotation(history,base),previous=rotation(history,base.slice(0,-1));
  need(trend?.day===day&&previous?.day===base.at(-2).day,'SHADOW_INCOMPLETE_HISTORY');
  return {code:s.code,name:s.name,status:'AVAILABLE',reason:null,trend:{...trend,previous_day:previous.day,previous_quadrant:previous.quadrant}};
 });
 return {schema:'BLUE_ROTATION_TRENDS_V1',receipt_day:kst(now),observed_at_utc:now.toISOString(),markets:[{...reference,rows:[]},{market:'KOSDAQ',benchmark:globalSummary(base),benchmark_days:base.map(x=>x.day),rows}]};
}
// Intercept only the existing two trend reads; no synthetic row is persisted.
// Other queries must be SELECT, forwarded unchanged to the real read-only lane.
export function shadowFactory(trend,factory){
 const payload_json=JSON.stringify(trend),row={receipt_day:trend.receipt_day,observed_at_utc:trend.observed_at_utc,payload_json,payload_sha256:hash(payload_json)};
 return opts=>{
  const db=factory(opts);
  return {async execute(q){
   need(typeof q?.sql==='string'&&/^SELECT\b/.test(q.sql),'SHADOW_WRITE_BLOCKED');
   if(q.sql==='SELECT receipt_day FROM blue_market_trends_v1 WHERE receipt_day<=? ORDER BY receipt_day DESC LIMIT 7'){
    need(q.args[0]===row.receipt_day,'SHADOW_RECEIPT');return {rows:[{receipt_day:row.receipt_day}]};
   }
   if(q.sql==='SELECT receipt_day,observed_at_utc,payload_json,payload_sha256 FROM blue_market_trends_v1 WHERE receipt_day=?'){
    need(q.args[0]===row.receipt_day,'SHADOW_RECEIPT');return {rows:[row]};
   }
   need(!q.sql.includes('blue_market_trends_v1'),'SHADOW_UNEXPECTED_TREND_QUERY');
   return db.execute(q);
  },close(){db.close()}};
 };
}
async function test(){
 const d='2026-12-11',now=new Date('2026-12-13T11:00:00Z');
 const sectors=expectedCodes.map(code=>({code,name:code}));
 const master={rows:sectors.map(s=>({market:'KOSDAQ',code:'123456',sectors:[s.code]}))};
 const parsed={sectors,sector_coverage:{status:'COMPLETE_RESPONSE'}};
 assert.equal(verifiedUniverse(parsed,master).length,17);
 assert.throws(()=>verifiedUniverse({...parsed,sectors:sectors.slice(1)},master),/SHADOW_Q3_UNIVERSE_DRIFT/);
 assert.throws(()=>verifiedUniverse(parsed,{rows:[]}),/SHADOW_Q3_MEMBERSHIP/);
 const base=Array.from({length:27},(_,i)=>({day:new Date(Date.parse(d)-(26-i)*86400000).toISOString().slice(0,10),close:100+i}));
 const reference={market:'KOSPI',benchmark:globalSummary(base),benchmark_days:base.map(x=>x.day),rows:[{}]};
 const series=new Map(sectors.map(s=>[s.code,base]));
 const trend=buildTrend(sectors,series,base,reference,now,d);
 assert.equal(trend.markets[1].rows.length,17);assert.equal(trend.markets[0].rows.length,0);
 assert.throws(()=>buildTrend(sectors,new Map(),base,reference,now,d),/SHADOW_INCOMPLETE_HISTORY/);
 const db=shadowFactory(trend,()=>({execute:async()=>({rows:['real']}),close(){}}))({});
 assert.deepEqual((await db.execute({sql:'SELECT 1'})).rows,['real']);
 await assert.rejects(()=>db.execute({sql:'INSERT INTO x VALUES(1)'}),/SHADOW_WRITE_BLOCKED/);
 console.log('KOSDAQ_INDUSTRY_SHADOW_TESTS 8');
}
async function main(){
 if(process.argv.includes('--test'))return test();
 const [receipt,expectedDay,masterFile]=process.argv.slice(2);
 need(day(receipt)&&day(expectedDay)&&expectedDay<=receipt,'SHADOW_ARGS');
 const now=new Date(),hour=new Date(now.getTime()+32400000).getUTCHours();
 if(hour>=8&&hour<20){console.log('KOSDAQ_INDUSTRY_SHADOW',JSON.stringify({status:'OUTSIDE_RESEARCH_WINDOW',writes:0}));return;}
 const master=JSON.parse(await readFile(masterFile,'utf8')),env=process.env,opts={url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'};
 need(master.schema==='BLUE_KIS_STOCK_MASTER_V1'&&master.receipt_day===kst(now),'SHADOW_MASTER_DATE');
 const db=createClient(opts);let auth,reference,masterHashMatch;
 try{
  const read=async(table)=>{
   const r=await db.execute({sql:'SELECT payload_json,payload_sha256 FROM '+table+' WHERE receipt_day=?',args:[receipt]});
   need(r.rows.length===1&&hash(r.rows[0].payload_json)===r.rows[0].payload_sha256,'SHADOW_ORIGINAL_HASH');
   return {payload:JSON.parse(r.rows[0].payload_json),sha:r.rows[0].payload_sha256};
  };
  const l=await read('blue_rotation_leaders_v1'),t=await read('blue_market_trends_v1');
  need(l.payload.schema==='BLUE_ROTATION_LEADERS_V1'&&t.payload.schema==='BLUE_ROTATION_TRENDS_V1'&&l.payload.day===expectedDay&&l.payload.receipt_day===receipt&&t.payload.receipt_day===receipt&&l.payload.trend_receipt_day===receipt&&l.payload.trend_sha256===t.sha,'SHADOW_ORIGINAL_LINK');
  reference=t.payload.markets.find(m=>m.market==='KOSPI');
  masterHashMatch=['KOSPI','KOSDAQ'].every(m=>master.hashes[m]===l.payload.master_hashes[m]);
  auth=await tursoDirectCachedToken(db,env,now);
 }finally{db.close();}
 need(auth.token,'SHADOW_TOKEN_UNAVAILABLE');
 let calls=0;
 async function get(path,tr,params){
  need(calls<19,'SHADOW_CALL_CAP');if(calls++)await wait(1200);
  const url=new URL('https://openapi.koreainvestment.com:9443/uapi/domestic-stock/v1/quotations/'+path);
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  const response=await fetch(url,{headers:{authorization:'Bearer '+auth.token,appkey:env.KIS_APP_KEY,appsecret:env.KIS_APP_SECRET,tr_id:tr,custtype:'P'},signal:AbortSignal.timeout(15000)});
  need(response.ok&&!['M','F'].includes(response.headers.get('tr_cont')),'SHADOW_HTTP_OR_CONTINUATION');
  const b=await response.json();need(b.rt_cd==='0','SHADOW_PROVIDER_REJECTED');return b;
 }
 const category=await get('inquire-index-category-price','FHPUP02140000',{FID_COND_MRKT_DIV_CODE:'U',FID_INPUT_ISCD:'1001',FID_COND_SCR_DIV_CODE:'20214',FID_MRKT_CLS_CODE:'Q',FID_BLNG_CLS_CODE:'3'});
 const sectors=verifiedUniverse(parseCategory(category,'KOSDAQ','1001'),master);
 const start=new Date(Date.parse(expectedDay)-55*86400000).toISOString().slice(0,10);
 const history=async code=>parseHistory(await get('inquire-daily-indexchartprice','FHKUP03500100',{FID_COND_MRKT_DIV_CODE:'U',FID_INPUT_ISCD:code,FID_INPUT_DATE_1:start.replaceAll('-',''),FID_INPUT_DATE_2:expectedDay.replaceAll('-',''),FID_PERIOD_DIV_CODE:'D'}),code,start,expectedDay);
 const base=await history('1001'),series=new Map();
 for(const s of sectors)series.set(s.code,await history(s.code));
 const trend=buildTrend(sectors,series,base,reference,now,expectedDay);
 const r=await captureLeaders(env,{mode:'inspect',master,now,expectedDay,factory:shadowFactory(trend,createClient),lookup:async()=>({error:'SHADOW_NO_EXTERNAL_LOOKUP'})});
 console.log('KOSDAQ_INDUSTRY_SHADOW',JSON.stringify({status:'DESCRIPTIVE_ONLY',original_receipt:receipt,actual_receipt:kst(now),source_day:expectedDay,master_hash_match:masterHashMatch,kis_calls:calls,writes:0,industry_count:sectors.length,industry_trends:trend.markets[1].rows.map(s=>({code:s.code,name:s.name,...s.trend})),leader_summary:r.markets.find(m=>m.market==='KOSDAQ'),signal_status:r.signal_status,mapping_status:r.mapping_status,limits:['NO_ORIGINAL_ARCHIVE_CHANGE','KOSPI_ALIGNMENT_ONLY','CURRENT_MASTER_NOT_HISTORICAL_PROOF','NO_INDEPENDENT_KRX_INDEX_IDENTITY_PROOF','NO_STRATEGY_VALIDATION']}));
}
main().catch(e=>{console.error('KOSDAQ_INDUSTRY_SHADOW_FAILED',/^[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
