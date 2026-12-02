import test from 'node:test';
import assert from 'node:assert/strict';
import {archivedDiscoveryCandles,observedCandleWindow} from '../web/src/observed-candles.ts';
const dates=Array.from({length:25},(_,i)=>new Date(Date.UTC(2026,10,1+i)).toISOString().slice(0,10));
const bars=dates.map((t,i)=>({t,o:100+i,h:104+i,l:98+i,c:101+i}));
const day=dates[10],base=bars[10].c,today=dates.at(-1);
const prior=archivedDiscoveryCandles(bars.slice(0,11),day,base);
const path=(n,missing=[])=>({basis:'AUDITED_STORED_SESSIONS',days:dates.slice(10,11+n),bars:bars.slice(10,11+n).filter((_,i)=>!missing.includes(i))});
test('short early history fills toward ten real candles; mature path retains three prior and ten after',()=>{
 assert.equal(prior.length,11);
 for(const [n,before,total] of [[0,9,10],[1,8,10],[3,6,10],[6,3,10],[10,3,14]]){
  const p=observedCandleWindow(day,base,today,prior,path(n));
  assert.equal(p.before,before);assert.equal(p.after,n);assert.equal(p.candles.length,total);
  assert.equal(p.candles.find(b=>b.offset===0).c,base);
  assert.equal(p.candles.at(-1).offset,n);
  assert.ok(p.candles.every((b,i)=>!i||b.x-p.candles[i-1].x===21));
 }
});
test('partial candles and missing audited dates are never fabricated or stretched',()=>{
 const p=observedCandleWindow(day,base,today,prior.slice(-2),path(4,[2]));
 assert.equal(p.before,1);assert.equal(p.after,3);assert.equal(p.missing,1);
 assert.deepEqual(p.candles.map(b=>b.offset),[-1,0,1,3,4]);
 assert.equal(p.candles[3].x-p.candles[2].x,42);
 assert.equal(observedCandleWindow(day,base,today,prior.slice(-1),null).candles.length,1);
});
test('reject future, duplicate, wrong anchor and sparse observation payloads',()=>{
 assert.equal(archivedDiscoveryCandles(bars,day,base).length,0);
 assert.equal(archivedDiscoveryCandles(prior,day,base+1).length,0);
 assert.equal(observedCandleWindow(day,base,today,[],{latest_price:120}),null);
 assert.equal(observedCandleWindow(day,base,day,[],path(2)),null);
 assert.equal(observedCandleWindow(day,base,today,[],{...path(2),bars:[bars[10],bars[10]]}),null);
 assert.equal(observedCandleWindow(day,base+1,today,[],path(2)),null);
 const conflict=path(2);conflict.bars[0]={...conflict.bars[0],o:base};
 assert.equal(observedCandleWindow(day,base,today,prior,conflict).before,0);
});
test('large price discontinuity stops the optional candle path without synthesizing later prices',()=>{
 const p=path(3);p.bars[2]={...p.bars[2],o:200,h:205,l:199,c:202};
 assert.equal(observedCandleWindow(day,base,today,prior,p).after,1);
});

test('sparse later ten-session window stays inside the plot without compressing missing days',()=>{
 const p=observedCandleWindow(day,base,today,prior,path(10,[1,2,3,4,5,6,7,8,9]));
 assert.equal(p.before,3);assert.equal(p.after,1);assert.equal(p.missing,9);
 assert.equal(p.candles.at(-1).offset,10);assert.ok(p.candles.at(-1).x<310);
});
