/** Bounded read-only KIS category source diagnostic. No capture or ranking changes. */
import {createClient} from '@libsql/client';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {parseCategory} from './market-rotation.mjs';
import {masterMembership} from './rotation-leaders.mjs';
import {tursoDirectCachedToken} from './turso-direct.mjs';
const variants=[['KOSPI','0001','K','0'],['KOSDAQ','1001','Q','0'],['KOSDAQ','1001','Q','1'],['KOSDAQ','1001','Q','2'],['KOSDAQ','1001','Q','3']];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
export function summarize(body,master,market,code,cls,continuation){
 const parsed=parseCategory(body,market,code);
 const rows=parsed.sectors.map(s=>{
  const proof=masterMembership(master.rows,market,s);
  return {code:s.code,name:s.name,master_matches:proof.codes.size,master_match_type:proof.source};
 });
 return {market,category:cls,status:continuation?'PARTIAL_PAGE':'RESPONSE_PARSED',coverage:parsed.sector_coverage,master_matched:rows.filter(s=>s.master_matches>0).length,rows};
}
export async function probe(master,env,{now=new Date(),getToken,fetchFn=fetch,sleep=wait}={}){
 const hour=new Date(now.getTime()+32400000).getUTCHours();
 if(hour>=8&&hour<20)return {status:'OUTSIDE_RESEARCH_WINDOW',requests:0,writes:0};
 if(master.schema!=='BLUE_KIS_STOCK_MASTER_V1'||!Array.isArray(master.rows)||master.rows.length>10000)throw Error('PROBE_MASTER_INVALID');
 const auth=await getToken();
 if(!auth.token)return {status:auth.status,requests:0,writes:0};
 const results=[];let requests=0,stop=null;
 for(const [market,code,marketCls,cls] of variants){
  try{
   if(requests)await sleep(1100);
   const url=new URL('https://openapi.koreainvestment.com:9443/uapi/domestic-stock/v1/quotations/inquire-index-category-price');
   for(const [k,v] of Object.entries({FID_COND_MRKT_DIV_CODE:'U',FID_INPUT_ISCD:code,FID_COND_SCR_DIV_CODE:'20214',FID_MRKT_CLS_CODE:marketCls,FID_BLNG_CLS_CODE:cls}))url.searchParams.set(k,v);
   requests++;
   const response=await fetchFn(url,{headers:{authorization:'Bearer '+auth.token,appkey:env.KIS_APP_KEY,appsecret:env.KIS_APP_SECRET,tr_id:'FHPUP02140000',custtype:'P'},signal:AbortSignal.timeout(15000)});
   if(!response.ok){stop='HTTP_'+response.status;break;}
   const body=await response.json();
   if(body?.rt_cd!=='0'){stop='PROVIDER_REJECTED';break;}
   try{results.push(summarize(body,master,market,code,cls,['M','F'].includes(response.headers.get('tr_cont'))));}
   catch{results.push({market,category:cls,status:'PARSE_REJECTED'});}
  }catch{stop='NETWORK_OR_PARSE_FAILURE';break;}
 }
 return {status:stop??'DESCRIPTIVE_ONLY',requests,writes:0,master_receipt_day:master.receipt_day,results,limits:['CURRENT_MASTER_ONLY','NO_INDEX_IDENTITY_PROOF','NO_PAGINATION','NO_TOKEN_ISSUANCE','NO_PRODUCTION_CHANGE']};
}
async function test(){
 const master={schema:'BLUE_KIS_STOCK_MASTER_V1',rows:[{market:'KOSDAQ',code:'123456',sectors:['1002']}]};
 const body={rt_cd:'0',output1:{bstp_nmix_prpr:'100',bstp_nmix_prdy_ctrt:'1'},output2:[{bstp_cls_code:'1002',hts_kor_isnm:'테스트',bstp_nmix_prpr:'100',bstp_nmix_prdy_ctrt:'2'},{bstp_cls_code:'9999',hts_kor_isnm:'기타',bstp_nmix_prpr:'100',bstp_nmix_prdy_ctrt:'2'}]};
 assert.equal(summarize(body,master,'KOSDAQ','1001','3',false).master_matched,1);
 assert.equal(summarize(body,master,'KOSDAQ','1001','3',true).status,'PARTIAL_PAGE');
 const now=new Date('2026-12-13T11:00:00Z'),calls=[];
 const r=await probe(master,{}, {now,getToken:async()=>({token:'fixture'}),sleep:async()=>{},fetchFn:async u=>{calls.push(u.searchParams.get('FID_BLNG_CLS_CODE'));return {ok:true,headers:new Headers(),json:async()=>body}}});
 assert.deepEqual(calls,['0','0','1','2','3']);assert.equal(r.writes,0);
 const s=await probe(master,{}, {now,getToken:async()=>({token:'fixture'}),sleep:async()=>{},fetchFn:async()=>({ok:false,status:429})});
 assert.equal(s.requests,1);assert.equal(s.status,'HTTP_429');
 const off=await probe(master,{}, {now:new Date('2026-12-13T01:00:00Z'),getToken:()=>{throw Error('must not call')}});
 assert.equal(off.requests,0);
 console.log('ROTATION_CATEGORY_PROBE_TESTS 7');
}
async function main(){
 if(process.argv.includes('--test'))return test();
 const master=JSON.parse(await readFile(process.argv[2],'utf8'));
 const env=process.env,db=createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{console.log('ROTATION_CATEGORY_SOURCE_PROBE',JSON.stringify(await probe(master,env,{getToken:()=>tursoDirectCachedToken(db,env,new Date())})));}
 finally{db.close();}
}
main().catch(()=>{console.error('ROTATION_CATEGORY_PROBE_FAILED');process.exitCode=1});
