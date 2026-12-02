import {test} from 'node:test';
import assert from 'node:assert/strict';
import {orderedObservedExtremes} from '../web/src/observed-extremes.ts';
const today='2026-12-02';
const sample={day:'2026-11-20',period_high:125,period_high_day:'2026-11-27',period_high_source:'KRX_VERIFIED_EOD_HIGH',high_complete:true,period_low:90,period_low_day:'2026-11-23',period_low_source:'KRX_VERIFIED_EOD_LOW',low_complete:false};
test('low before high, preserve prices, provenance and coverage',()=>{
 const r=orderedObservedExtremes(sample,today);
 assert.deepEqual(r.rows.map(x=>x.kind),['low','high']);
 assert.equal(r.low.price,90);assert.equal(r.low.source,'KRX_VERIFIED_EOD_LOW');assert.equal(r.low.complete,false);assert.equal(r.high.complete,true);assert.equal(r.sameDay,false);
});
test('high before low',()=>assert.deepEqual(orderedObservedExtremes({...sample,period_low_day:'2026-11-30'},today).rows.map(x=>x.kind),['high','low']));
test('same day is explicitly indeterminate, deterministic display only',()=>{
 const r=orderedObservedExtremes({...sample,period_low_day:sample.period_high_day},today);
 assert.equal(r.sameDay,true);assert.deepEqual(r.rows.map(x=>x.kind),['high','low']);
});
test('missing, malformed, discovery-day and future extrema are not invented',()=>{
 for(const v of [null,undefined,'2026-11-20','2026-11-31','2026-12-03','2026-11-19']){
  const r=orderedObservedExtremes({...sample,period_low_day:v},today);
  assert.equal(r.low.price,null);assert.equal(r.low.day,null);assert.equal(r.rows[0].kind,'high');
 }
 assert.equal(orderedObservedExtremes({...sample,period_low:-1},today).low.price,null);
 assert.equal(orderedObservedExtremes({...sample,period_low:NaN},today).low.price,null);
 assert.equal(orderedObservedExtremes({...sample,period_high:null},today).rows[0].kind,'low');
 assert.equal(orderedObservedExtremes(undefined,today).rows.every(x=>x.price===null),true);
});
