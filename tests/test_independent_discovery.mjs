import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validIndependentDiscovery,independentDiscoveryLabel,preserveIndependentDuplicate,independentBasketLabel} from '../web/src/independent-discovery.ts';
import {appendTracked} from '../web/src/basket-tracking-limits.ts';
const day='2026-12-10',code='265740';
const e={version:1,kind:'EMA112',day,code,close:90,ema:100,amount:200000000,minAmountEok:1,range:'20',risingOnly:true,rising:true,approaching:true,priceChange5:5,gap:-10};
const w={version:1,kind:'WATERMELON',day,code,close:130,ema:100,amount:200000000,minAmountEok:1,color:'upper_red',state:'on',points:Array.from({length:11},(_,i)=>[i===10?130:90,120,100])};
test('G139 exact provenance, original day and baseline, JSON backup round trip',()=>{
 for(const x of [e,w]){
  assert.ok(validIndependentDiscovery(x,code,day,x.close));
  assert.deepEqual(JSON.parse(JSON.stringify(x)),x);
  assert.ok(validIndependentDiscovery(JSON.parse(JSON.stringify(x)),code,day,x.close));
  assert.ok(!validIndependentDiscovery(x,'000001',day,x.close));
  assert.ok(!validIndependentDiscovery(x,code,'2026-12-11',x.close));
  assert.ok(!validIndependentDiscovery(x,code,day,x.close+1));
  assert.ok(!validIndependentDiscovery({...x,minAmountEok:3},code,day,x.close));
  assert.ok(!validIndependentDiscovery({...x,day:'2026-02-30'},code,'2026-02-30',x.close));
 }
 assert.match(independentDiscoveryLabel(e),/EMA112/);assert.match(independentDiscoveryLabel(w),/상단 빨간색/);
 assert.ok(!validIndependentDiscovery({...e,range:'5'},code,day,90));
 assert.ok(!validIndependentDiscovery({...e,range:'10-20'},code,day,90));
 assert.ok(!validIndependentDiscovery({...e,gap:-5},code,day,90));
 assert.ok(!validIndependentDiscovery({...e,rising:false},code,day,90));
 assert.ok(!validIndependentDiscovery({...e,priceChange5:-1},code,day,90));
 assert.ok(!validIndependentDiscovery({...w,state:'maintain'},code,day,130));
 assert.ok(!validIndependentDiscovery({...w,color:'lower_green'},code,day,130));
 assert.ok(!validIndependentDiscovery({...w,points:w.points.slice(1)},code,day,130));
});
test('G139 first discovery preserved across duplicate taps and backup import',()=>{
 const a={id:'MANUAL:'+code+':'+day,code,day,baseline:90,signals:[],independentDiscovery:e};
 const b={...a,baseline:130,independentDiscovery:w};
 const old={id:a.id,code,day,baseline:89,signals:['BB40']};
 const saved=appendTracked([],a);
 assert.equal(appendTracked(saved,b),saved);
 assert.equal(preserveIndependentDuplicate(a,b),a);
 assert.equal(preserveIndependentDuplicate(a,old),a);
 assert.equal(preserveIndependentDuplicate(old,a),old);
 assert.equal(preserveIndependentDuplicate(undefined,a),undefined);
 assert.equal(preserveIndependentDuplicate(old,old),undefined);
 assert.equal(independentBasketLabel('saved'),'담김');
 assert.equal(independentBasketLabel('unsupported'),'코드 제한');
});
test('G139 both panels use verified result date and explicit manual queue; no synthetic signals',()=>{
 const main=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 const basket=readFileSync(new URL('../web/src/SmartBasket.tsx',import.meta.url),'utf8');
 for(const name of ['Ema112Research','WatermelonStateResearch']){
  const s=readFileSync(new URL('../web/src/'+name+'.tsx',import.meta.url),'utf8');
  assert.ok(s.includes('day:result.day,close_price:x.close,signals:[],independentDiscovery:evidence'));
  assert.ok(s.includes("if(status==='ready'&&verified)onAdd("));
 }
 assert.equal((main.match(/onAdd=\{addIndependentBasket\}/g)||[]).length,2);
 assert.ok(main.includes("enqueueBasket(item,{selectionOrigin:'SEARCH'})"));
 assert.ok(basket.includes('signals:independentDiscovery?[]:data.signals||[]'));
 assert.ok(basket.includes('preserveIndependentDuplicate(original,x)'));
 assert.ok(basket.includes('!x.discovery&&!x.independentDiscovery'));
 assert.ok(basket.includes('it.independentDiscovery?[]:discoveredSignals'));
 assert.ok(basket.includes('!x.independentDiscovery&&threshold!==null'));
 assert.ok(basket.includes('fetchComparedTursoOnly(items.filter(x=>x.discovery||x.independentDiscovery)'));
});
