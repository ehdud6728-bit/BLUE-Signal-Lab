import {test} from 'node:test';
import assert from 'node:assert/strict';
import {orderedObservedExtremes,observedPricePlot,priorObservedCloses} from '../web/src/observed-extremes.ts';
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

const complete={...sample,latest_price:120,latest_day:'2026-12-02'};
test('plot preserves observed values and calendar spacing, including discovery baseline',()=>{
 const q=observedPricePlot(complete,100,today);
 assert.deepEqual(q.points.map(p=>p.kind),['baseline','low','high','latest']);
 assert.equal(q.points[0].x,14);assert.equal(q.points.at(-1).x,306);
 assert.equal(q.points[1].x,14+292*3/12);
 assert.ok(Math.abs(q.points[1].ret+10)<1e-9);
 assert.equal(q.points[2].ret,25);assert.equal(q.segments.length,3);
 assert.equal(q.zeroY,q.points[0].y);
});
test('high-before-low changes temporal order, not price ranking',()=>{
 const q=observedPricePlot({...complete,period_low_day:'2026-11-30'},100,today);
 assert.deepEqual(q.points.map(p=>p.kind),['baseline','high','low','latest']);
 assert.ok(q.points[1].y<q.points[2].y);
});
test('same-day extremes and latest use identical x and only cross-date anchor connections',()=>{
 const q=observedPricePlot({...complete,period_low_day:today,period_high_day:today},100,today);
 assert.equal(q.sameDay,true);assert.equal(q.points.length,4);
 assert.equal(new Set(q.points.slice(1).map(p=>p.x)).size,1);
 assert.equal(q.segments.length,1);
 assert.equal(q.segments[0].to.kind,'latest');
 assert.equal(q.ranges.length,1);
 assert.equal(q.ranges[0].top,q.points.find(p=>p.kind==='high').y);
 assert.equal(q.ranges[0].bottom,q.points.find(p=>p.kind==='low').y);
 const mixed=observedPricePlot({...complete,latest_day:complete.period_high_day},100,today);
 assert.equal(mixed.sameDay,true);assert.equal(mixed.segments.length,2);
 assert.equal(mixed.segments.at(-1).to.kind,'latest');
 assert.ok(mixed.segments.every(s=>s.from.day<s.to.day));
});
test('missing extrema omitted, no chart with no later observation or invalid baseline',()=>{
 const q=observedPricePlot({day:sample.day,latest_price:100,latest_day:today},100,today);
 assert.equal(q.points.length,2);assert.equal(q.points[1].ret,0);assert.equal(q.points[1].y,q.zeroY);
 for(const v of [undefined,null,0,NaN,Infinity])assert.equal(observedPricePlot(complete,v,today),null);
 assert.equal(observedPricePlot({day:sample.day,latest_price:100,latest_day:sample.day},100,today),null);
 assert.equal(observedPricePlot({day:sample.day,latest_price:120,latest_day:'2026-12-03'},100,today),null);
 assert.equal(observedPricePlot({...complete,period_low:130},100,today),null);
});

test('actual reported Gaon Cable display regression: low then same-day high and latest',()=>{
 const q=observedPricePlot({day:'2026-11-30',period_low:244500,period_low_day:'2026-12-01',period_high:285000,period_high_day:today,latest_price:276500,latest_day:today},244000,today);
 assert.deepEqual(q.segments.map(s=>[s.from.kind,s.to.kind]),[['baseline','low'],['low','latest']]);
 assert.equal(q.ranges.length,1);
 assert.equal(q.ranges[0].x,306);
 assert.ok(q.points.find(p=>p.kind==='high').y<q.points.find(p=>p.kind==='latest').y);
});
test('same-day high and low without a latest quote have a range but no invented anchor',()=>{
 const q=observedPricePlot({...sample,period_low_day:sample.period_high_day},100,today);
 assert.equal(q.ranges.length,1);assert.equal(q.segments.length,0);
});

const bars=['2026-11-25','2026-11-26','2026-11-27','2026-11-30'].map((t,i)=>({t,o:100+i,h:105+i,l:98+i,c:101+i}));
test('prior close extraction anchors exactly to discovery day and baseline',()=>{
 const p=priorObservedCloses(bars,'2026-11-30',104);
 assert.deepEqual(p,bars.slice(0,3).map(x=>({day:x.t,price:x.c})));
 assert.deepEqual(priorObservedCloses(bars,'2026-11-30',105),[]);
 assert.deepEqual(priorObservedCloses(bars.slice(1),'2026-11-30',104),[]);
 assert.deepEqual(priorObservedCloses([...bars,{...bars[3],t:'2026-12-01'}],'2026-11-30',104),[]);
 assert.deepEqual(priorObservedCloses([bars[0],bars[0],...bars.slice(2)],'2026-11-30',104),[]);
 assert.deepEqual(priorObservedCloses([bars[0],bars[1],{...bars[2],h:1},bars[3]],'2026-11-30',104),[]);
 assert.deepEqual(priorObservedCloses([bars[0],bars[1],{...bars[2],o:50,l:49},bars[3]],'2026-11-30',104),[]);
});
test('prior points extend chart without changing zero return discovery baseline',()=>{
 const prior=priorObservedCloses(bars,'2026-11-30',104);
 const input={day:'2026-11-30',latest_day:today,latest_price:120};
 const q=observedPricePlot(input,104,today,prior);
 assert.deepEqual(q.points.map(p=>p.kind),['prior','prior','prior','baseline','latest']);
 assert.equal(q.firstDay,'2026-11-25');assert.equal(q.discoveryDay,'2026-11-30');
 assert.ok(q.discoveryX>14&&q.discoveryX<306);
 assert.equal(q.points[3].ret,0);assert.equal(q.points[3].y,q.zeroY);
 assert.equal(q.segments.length,4);
 assert.equal(observedPricePlot(input,104,today,[...prior.slice(0,2),{day:input.day,price:104}]).points.length,2);
 const noLater=observedPricePlot({day:input.day},104,today,prior);
 assert.equal(noLater.points.length,4);
});
