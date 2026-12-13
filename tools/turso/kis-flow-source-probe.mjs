/** Bounded read-only KIS historical investor source probe. Never issues tokens. */
import {createClient} from '@libsql/client';
import {tursoDirectCachedToken} from '../../collector/src/turso-direct.mjs';
import {pathToFileURL} from 'node:url';
const BASE='https://openapi.koreainvestment.com:9443/uapi/domestic-stock/v1/quotations/';
const CODES=['005930','000660','247540'],DATES=['20261102','20261126'];
const need=(ok,c)=>{if(!ok)throw Error(c)};
const ints=x=>typeof x==='string'&&/^-?\d+$/.test(x)&&Number.isSafeInteger(Number(x))?Number(x):typeof x==='number'&&Number.isSafeInteger(x)?x:null;
const keys=['frgn_ntby_qty','orgn_ntby_qty','prsn_ntby_qty','etc_ntby_qty','frgn_ntby_tr_pbmn','orgn_ntby_tr_pbmn','prsn_ntby_tr_pbmn','etc_ntby_tr_pbmn'];
export function inspectRows(body,anchor){
 need(Array.isArray(body?.output2)&&body.output2.length>0,'KIS_FLOW_EMPTY');
 const rows=body.output2,dates=rows.map(r=>r.stck_bsop_date);
 need(dates.every(d=>typeof d==='string'&&/^20\d{6}$/.test(d)&&d<=anchor&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6))))&&new Set(dates).size===dates.length,'KIS_FLOW_DATE');
 const q=rows.filter(r=>keys.slice(0,4).every(k=>ints(r[k])!==null));
 const a=rows.filter(r=>keys.slice(4).every(k=>ints(r[k])!==null));
 return {rows:rows.length,first:dates.slice().sort()[0],last:dates.slice().sort().at(-1),anchor_present:dates.includes(anchor),quantity_complete:q.length,amount_complete:a.length,quantity_balanced:q.filter(r=>keys.slice(0,4).reduce((s,k)=>s+ints(r[k]),0)===0).length,amount_balanced_raw:a.filter(r=>keys.slice(4).reduce((s,k)=>s+ints(r[k]),0)===0).length,amount_unit:'NOT_VERIFIED',research_eligible:false};
}
export async function probe(client,env,{now=new Date(),fetchFn=fetch,tokenFn=tursoDirectCachedToken,sleep=ms=>new Promise(r=>setTimeout(r,ms)),targets=DATES.flatMap(anchor=>CODES.map(code=>({anchor,code})))}={}){
 const kst=new Date(now.getTime()+9*3600000),hour=kst.getUTCHours();
 // Historical research never competes with daytime collector.
 if(hour<20&&hour>=8)return {status:'OUTSIDE_RESEARCH_WINDOW',requests:0,writes:0};
 const t=await tokenFn(client,env,now);if(!t.token)return {status:t.status,requests:0,writes:0};
 need(Array.isArray(targets)&&targets.length===6&&new Set(targets.map(t=>t.code+'|'+t.anchor)).size===6&&targets.every(t=>/^[0-9A-Z]{6}$/.test(t.code)&&DATES.includes(t.anchor)),'KIS_FLOW_TARGETS');
 const results=[];let requests=0,stopped=null;
 for(const {anchor,code} of targets){
  try{
   const qs=new URLSearchParams({FID_COND_MRKT_DIV_CODE:'J',FID_INPUT_ISCD:code,FID_INPUT_DATE_1:anchor,FID_ORG_ADJ_PRC:'',FID_ETC_CLS_CODE:''});
   requests++;const response=await fetchFn(BASE+'investor-trade-by-stock-daily?'+qs,{headers:{authorization:'Bearer '+t.token,appkey:env.KIS_APP_KEY,appsecret:env.KIS_APP_SECRET,tr_id:'FHPTJ04160001',custtype:'P'},signal:AbortSignal.timeout(10000)});
   if(response.status===429)throw Error('KIS_RATE_LIMIT');if([401,403].includes(response.status))throw Error('KIS_AUTH');if(!response.ok)throw Error('KIS_HTTP');
   const b=await response.json();if(b.rt_cd!=='0'){if(b.msg_cd==='EGW00201')throw Error('KIS_RATE_LIMIT');if(b.msg_cd==='EGW00123')throw Error('KIS_AUTH');throw Error('KIS_PROVIDER_REJECTED')}
   results.push({anchor,...inspectRows(b,anchor),continuation:response.headers.get('tr_cont')==='M'||response.headers.get('tr_cont')==='F'});
  }catch(e){const status=['KIS_RATE_LIMIT','KIS_AUTH','KIS_HTTP','KIS_PROVIDER_REJECTED','KIS_FLOW_EMPTY','KIS_FLOW_DATE'].includes(e.message)?e.message:'KIS_NETWORK_OR_PARSE';results.push({anchor,status});if(['KIS_RATE_LIMIT','KIS_AUTH','KIS_HTTP','KIS_NETWORK_OR_PARSE'].includes(status)){stopped=status;break}}
  await sleep(1000)
 }
 const anchors=results.filter(r=>r.anchor_present).length;
 return {status:stopped??(anchors===6?'SHAPE_PROBE_COMPLETE':'PARTIAL_OR_UNAVAILABLE'),requests,anchors,results,writes:0,limitations:['BOUNDED_SIX_REQUESTS','NO_PAGINATION_IN_PROBE','NO_KRX_PARITY','AMOUNT_UNIT_UNVERIFIED','NO_TOKEN_ISSUANCE']};
}
async function test(){
 const row={stck_bsop_date:'20261102',...Object.fromEntries(keys.map((k,i)=>[k,String([3,2,-4,-1,30,20,-40,-10][i])]))};
 const a=inspectRows({output2:[row]},'20261102');need(a.anchor_present&&a.quantity_balanced===1&&a.amount_balanced_raw===1&&!a.research_eligible,'TEST');
 let fail=false;try{inspectRows({output2:[row,row]},'20261102')}catch{fail=true}need(fail,'TEST');
 fail=false;try{inspectRows({output2:[row]},'20261101')}catch{fail=true}need(fail,'TEST');
 const targets=Array.from({length:6},(_,i)=>({code:String(i+1).padStart(6,'0'),anchor:'20261102'})),calls=[];
 const r=await probe(null,{}, {now:new Date('2026-12-13T13:00:00Z'),targets,tokenFn:async()=>({token:'fixture'}),sleep:async()=>{},fetchFn:async url=>{calls.push(new URL(url).searchParams.get('FID_INPUT_ISCD'));return new Response(JSON.stringify({rt_cd:'0',output2:[row]}))}});
 need(r.requests===6&&r.anchors===6&&JSON.stringify(calls)===JSON.stringify(targets.map(t=>t.code)),'TEST_TARGETS');
 let invalid=false;try{await probe(null,{}, {now:new Date('2026-12-13T13:00:00Z'),targets:[...targets,targets[0]],tokenFn:async()=>({token:'fixture'}),fetchFn:()=>{throw Error('unexpected call')}})}catch(e){invalid=e.message==='KIS_FLOW_TARGETS'}need(invalid,'TEST_CAP');
 console.log('BLUE_KIS_FLOW_PROBE_TESTS 5')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv.includes('--test'))await test();else (async()=>{const env=process.env,c=createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});try{const r=await probe(c,env);console.log('BLUE_KIS_FLOW_PROBE',JSON.stringify(r))}finally{c.close()}})().catch(()=>{console.error('BLUE_KIS_FLOW_PROBE_FAILED');process.exitCode=1})
}
