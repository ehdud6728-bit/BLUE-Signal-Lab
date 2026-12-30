import test from 'node:test';
import assert from 'node:assert/strict';
import {STOCK_FLOW_REFERENCE} from '../web/src/stock-flow-data.ts';
import {parseFlowReference,stockFlowEvidence} from '../web/src/stock-flow-reference.ts';
const day='2026-12-29';
const fixture=()=>({schema:'BLUE_FLOW_WEB_REFERENCE_V1',day,days:['2026-12-22','2026-12-23','2026-12-24','2026-12-28',day],observedAt:'2026-12-30T09:00:00Z',source:'KRX_VIA_PYKRX_1_2_9',sourceRun:1,sourceSha256:'a'.repeat(64),markets:['KOSPI','KOSDAQ'].map((market,i)=>({market,samples:2,overlapChecks:6,groups:[1,3,5].flatMap(horizon=>['institution','foreign_total'].map(actor=>{
 const code=i?'000002':'006400',checked={code,netKrw:1000*horizon,rank:1,checked:true};
 return {horizon,actor,eligible:100,known:80,boundaryTie:false,poolKnown:2,poolBoundaryTie:false,rows:[checked,{code:i?'000003':'010060',netKrw:500*horizon,rank:2,checked:false}],poolRows:[checked]};
}))}))});
test('current generated receipt validates independently of its publication date',()=>{assert.ok(parseFlowReference(STOCK_FLOW_REFERENCE));});
test('same day and confirmed only',()=>{
 const ref=parseFlowReference(fixture());assert.ok(ref);
 assert.equal(stockFlowEvidence(ref,'2026-12-28','006400',true),null);
 assert.equal(stockFlowEvidence(ref,'2026-12-30','006400',true),null);
 assert.equal(stockFlowEvidence(ref,day,'006400',false),null);
 const r=stockFlowEvidence(ref,day,'006400',true);
 assert.equal(r.values[0].both,true);assert.equal(r.values[0].institution.netKrw,1000);
 assert.equal(r.values[0].institution.observedRank,1);
});
test('unverified observed rank does not create confirmed amount or double-buy',()=>{
 const ref=parseFlowReference(fixture());
 const r=stockFlowEvidence(ref,day,'010060',true);
 assert.equal(r.values[0].institution,null);
 const missing=stockFlowEvidence(ref,day,'ZZZZZZ',true);
 assert.equal(missing.any,false);assert.equal(missing.both,false);
});
test('coverage and exact parity fail closed',()=>{
 const v=fixture();v.markets[0].groups[0].known=999999;assert.equal(parseFlowReference(v),null);
 const w=fixture();w.markets[0].groups[0].poolRows[0]={...w.markets[0].groups[0].poolRows[0],netKrw:999};assert.equal(parseFlowReference(w),null);
});
