import test from 'node:test';
import assert from 'node:assert/strict';
import {parseKisIndexMinute,getKisIndexQuote} from '../src/core.mjs';
const received=new Date('2026-12-18T03:02:30Z');
function fixture(market='KOSPI'){
 return {rt_cd:'0',output1:{hts_kor_isnm:market==='KOSPI'?'코스피':'코스닥',prdy_nmix:'2000.00'},output2:[
  {stck_bsop_date:'20261218',stck_cntg_hour:'120100',bstp_nmix_prpr:'2050.12'},
  {stck_bsop_date:'20261218',stck_cntg_hour:'120200',bstp_nmix_prpr:'2060.25'},
  {stck_bsop_date:'20261218',stck_cntg_hour:'120300',bstp_nmix_prpr:'9999.00'},
  {stck_bsop_date:'20261217',stck_cntg_hour:'120200',bstp_nmix_prpr:'9999.00'}]};
}
test('KIS official minute path, exact query, most recent nonfuture minute',async()=>{
 let call;
 const r=await getKisIndexQuote({KIS_APP_KEY:'test',KIS_APP_SECRET:'test'},'test','KOSDAQ',async (url,init)=>{
  call={url,init};return new Response(JSON.stringify(fixture('KOSDAQ')));
 },()=>received);
 assert.equal(call.url.pathname,'/uapi/domestic-stock/v1/quotations/inquire-time-indexchartprice');
 assert.equal(call.url.searchParams.get('FID_INPUT_ISCD'),'1001');
 assert.equal(call.url.searchParams.get('FID_PW_DATA_INCU_YN'),'N');
 assert.equal(call.init.headers.tr_id,'FHKUP03500200');
 assert.equal(r.value,2060.25);
 assert.equal(r.tick_at_utc,'2026-12-18T03:02:00.000Z');
 assert.equal(r.previous_close,2000);
 assert.equal(r.source,'KIS_INDEX_MINUTE_PROOF');
});
test('reject stale, foreign-market, old-date, malformed, and duplicate conflict',()=>{
 const d=fixture();
 assert.throws(()=>parseKisIndexMinute(d,'KOSDAQ',received),/KIS_INDEX_MARKET_IDENTITY/);
 assert.throws(()=>parseKisIndexMinute(d,'KOSPI',new Date('2026-12-18T03:06:30Z')),/KIS_INDEX_NO_CURRENT_MINUTE/);
 assert.throws(()=>parseKisIndexMinute(d,'KOSPI',new Date('2026-12-19T03:02:30Z')),/KIS_INDEX_SESSION_INVALID/);
 d.output2.push({...d.output2[1],bstp_nmix_prpr:'2060.26'});
 assert.throws(()=>parseKisIndexMinute(d,'KOSPI',received),/KIS_INDEX_CONFLICTING_MINUTE/);
 assert.throws(()=>parseKisIndexMinute({rt_cd:'0',output1:d.output1},'KOSPI',received),/KIS_INDEX_RESPONSE_INVALID/);
});
