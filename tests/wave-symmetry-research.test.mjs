import test from 'node:test';import assert from 'node:assert/strict';import {priorObservation,nextState,summarize} from '../worker/wave-symmetry-research.mjs';
const b=(t,c,l)=>({t,c,l,o:c,h:c+1,v:100,blue:100,green:95});
const x=[b('a',98,96),b('b',104,99),b('c',112,110),b('d',108,106)];
test('causal equal period, exact ratio',()=>{let p=priorObservation(x);assert.equal(p.timeClass,'EQUAL');assert.equal(p.priceRatio,.5);assert.equal(p.priceSlow,true)});
test('discard previous contact and absent observed cross',()=>{assert.equal(priorObservation(x.map((v,i)=>i===2?{...v,l:99}:v)),null);assert.equal(priorObservation(x.slice(1)),null)});
test('future states separate and missing not negative',()=>{const p=x.at(-1);assert.equal(nextState(p,{previous:p,current:b('e',105,99)}),'RECLAIM');assert.equal(nextState(p,{previous:p,current:b('e',98,96)}),'FAIL');assert.equal(nextState(p,{previous:p,current:b('e',106,104)}),'NO_TOUCH');assert.equal(nextState(p,{previous:{...p,v:200},current:b('e',106,104)}),null)});
test('unknown follow excluded from rate',()=>{const p=priorObservation(x);const r=summarize([{...p,cohort:'A',code:'1',nextState:null},{...p,cohort:'A',code:'2',nextState:'RECLAIM'}]).find(x=>x.cohort==='A'&&x.key==='BASE');assert.equal(r.n,2);assert.equal(r.known,1);assert.equal(r.reclaimRate,100)});
