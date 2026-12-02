import test from 'node:test';
import assert from 'node:assert/strict';
import {fillLegacyPriceLines} from '../web/src/chart-price-lines.ts';
const sample=(n=100)=>Array.from({length:n},(_,i)=>({t:new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10),c:100+i,o:100+i}));
test('legacy fallback uses the correct shifted population band and SMA history',()=>{
 const raw=sample(),{bars,reconstructed}=fillLegacyPriceLines(raw);
 const last=bars.at(-1);
 for(const n of [20,30,40]){
  const mean=100+99-26-(n-1)/2,sd=Math.sqrt((n*n-1)/12);
  if(n!==40)assert.equal(last['bb'+n],Math.round((mean+2*sd)*100)/100);
  assert.equal(last['bb'+n+'Lower'],Math.round((mean-2*sd)*100)/100);
 }
 assert.equal(last.ma50,174.5);assert.equal(last.ma60,169.5);
 assert.equal(bars[54].bb30,undefined);assert.equal(typeof bars[55].bb30,'number');
 assert.equal(bars[58].ma60,undefined);assert.equal(typeof bars[59].ma60,'number');
 assert.equal(reconstructed.length,7);assert.equal(raw.at(-1).bb30,undefined);
 assert.deepEqual(fillLegacyPriceLines(raw.slice(0,80)).bars,bars.slice(0,80));
});
test('persisted numbers and explicit unknowns are never replaced; invalid history fails closed',()=>{
 const raw=sample();raw[99].bb30=123;raw[99].ma50=null;
 const last=fillLegacyPriceLines(raw).bars.at(-1);assert.equal(last.bb30,123);assert.equal(last.ma50,null);
 assert.equal(fillLegacyPriceLines(raw,false).bars.at(-2).bb30,undefined);
 const short=fillLegacyPriceLines(sample(40));assert.equal(short.reconstructed.length,0);
 const duplicate=sample();duplicate[99].t=duplicate[98].t;assert.equal(fillLegacyPriceLines(duplicate).reconstructed.length,0);
 const gap=sample();gap[90].o=400;assert.equal(fillLegacyPriceLines(gap).bars.at(-1).ma50,undefined);
});
