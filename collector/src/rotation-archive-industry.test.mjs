import test from 'node:test';
import assert from 'node:assert/strict';
import {completedCutoff,guardedQ3,completeProof} from './rotation-archive-industry.mjs';
import {captureTrends} from './market-trends.mjs';
const pairs=[['1006','일반서비스'],['1011','유통'],['1013','운송·창고'],['1014','금융'],['1019','음식료·담배'],['1020','섬유·의류'],['1021','종이·목재'],['1022','출판·매체복제'],['1023','화학'],['1024','제약'],['1025','비금속'],['1026','금속'],['1027','기계·장비'],['1028','전기·전자'],['1029','의료·정밀기기'],['1030','운송장비·부품'],['1031','기타제조']];
const day='2026-12-14',now=new Date(day+'T07:00:00Z');
const master={schema:'BLUE_KIS_STOCK_MASTER_V1',receipt_day:day,hashes:{KOSPI:'a'.repeat(64),KOSDAQ:'b'.repeat(64)},rows:pairs.map(([s],i)=>({market:'KOSDAQ',code:String(i+1).padStart(6,'0'),sectors:[s]}))};
const context={expectedDay:day,expectedReceipt:day,master,calendar:['2026-12-11',day,'2026-12-15'].map(day=>({day,close:day+'T06:30:00Z'}))};
const category={market:'KOSDAQ',sector_coverage:{status:'COMPLETE_RESPONSE'},sectors:pairs.map(([code,name])=>({code,name}))};
test('explicit current-day cutoff is allowed only after last completed session',()=>{
 assert.equal(completedCutoff(context,now),day);
 assert.throws(()=>completedCutoff(context,new Date(day+'T06:00:00Z')),/ARCHIVE_SOURCE_NOT_CLOSED/);
 assert.throws(()=>completedCutoff({...context,expectedDay:'2026-12-11'},now),/ARCHIVE_SOURCE_NOT_CLOSED/);
});
test('Q3 exact codes names and nonempty direct master membership; drift fails closed',()=>{
 assert.equal(guardedQ3(category,master).sectors.length,17);
 assert.throws(()=>guardedQ3({...category,sectors:category.sectors.slice(1)},master),/ARCHIVE_Q3_UNIVERSE_DRIFT/);
 assert.throws(()=>guardedQ3({...category,sectors:[{...category.sectors[0],name:'다른 지수'},...category.sectors.slice(1)]},master),/ARCHIVE_Q3_NAME_DRIFT/);
 assert.throws(()=>guardedQ3(category,{rows:[]}),/ARCHIVE_Q3_MEMBERSHIP/);
});
test('proof is complete only for every distinct group with both independent checks passing',()=>{
 const request={day,groups:pairs.map(([code])=>({code}))};
 const proof={day,status:'PASS',groups:pairs.map(([code])=>({code,history:'PASS',membership:'PASS'}))};
 assert.equal(completeProof(proof,request),true);
 assert.equal(completeProof({...proof,groups:proof.groups.slice(1)},request),false);
 assert.equal(completeProof({...proof,groups:[{...proof.groups[0],membership:'MISMATCH'},...proof.groups.slice(1)]},request),false);
});
function fixture(){
 const calls=[],queries=[];
 const priceRows=Array.from({length:27},(_,i)=>({stck_bsop_date:new Date(Date.parse(day)-(26-i)*86400000).toISOString().slice(0,10).replaceAll('-',''),bstp_nmix_prpr:String(100+i)}));
 const api=async u=>{
  calls.push({path:u.pathname,params:Object.fromEntries(u.searchParams)});
  const code=u.searchParams.get('FID_INPUT_ISCD');
  let body;
  if(u.pathname.includes('overseas-price'))body={rt_cd:'0',output1:{stck_shrn_iscd:code},output2:[{stck_bsop_date:'20261210',ovrs_nmix_prpr:'100'},{stck_bsop_date:'20261211',ovrs_nmix_prpr:'101'}]};
  else if(u.pathname.includes('inquire-index-category-price')){
   const entries=code==='1001'?pairs:[['0005','음식료·담배']];
   body={rt_cd:'0',output1:{bstp_nmix_prpr:'100',bstp_nmix_prdy_ctrt:'1'},output2:entries.map(([c,n])=>({bstp_cls_code:c,hts_kor_isnm:n,bstp_nmix_prpr:'100',bstp_nmix_prdy_ctrt:'1'}))};
  }else body={rt_cd:'0',output1:{bstp_cls_code:code},output2:priceRows};
  return new Response(JSON.stringify(body));
 };
 return {calls,queries,opts:{now,archiveContext:context,fetchFn:api,wait:async()=>{},token:async()=>({token:'fixture'}),factory:()=>({execute(q){queries.push(q);throw Error('unexpected write or read')},close(){}}),verifyArchive:async request=>({day:request.day,status:'UNVERIFIED',groups:[]})}};
}
const env={TURSO_DATABASE_URL:'libsql://test.invalid',TURSO_AUTH_TOKEN:'fixture'};
test('guarded verify checks full Q3 and same-day history without DB mutation',async()=>{
 const f=fixture();
 const r=await captureTrends(env,{...f.opts,mode:'inspect'});
 assert.equal(r.markets[1].attempted,17);assert.equal(r.markets[1].available,17);
 assert.equal(r.archive_source.expected_day,day);assert.equal(r.archive_source.krx_q3_proof,false);assert.equal(r.turso_writes,0);
 const q=f.calls.find(c=>c.params.FID_MRKT_CLS_CODE==='Q');assert.equal(q.params.FID_BLNG_CLS_CODE,'3');
 assert.ok(f.calls.filter(c=>c.path.includes('inquire-daily-indexchartprice')).every(c=>c.params.FID_INPUT_DATE_2==='20261214'));
 assert.equal(f.queries.length,0);
});
test('guarded apply rejects unverified cross-source proof before any production write',async()=>{
 const f=fixture();
 await assert.rejects(()=>captureTrends(env,{...f.opts,mode:'apply'}),/ARCHIVE_KRX_PROOF_REQUIRED/);
 assert.equal(f.queries.length,0);
});
