import test from 'node:test';import assert from 'node:assert/strict';
import {observedFeatures,path,summarize} from '../worker/pullback-context-research.mjs';
const b=(t,c,l,v=100)=>({t,c,o:c,h:c+3,l,v,blue:100,green:95});
const row=()=>({state:'WAVE_RECLAIM',code:'000001',crossDay:'a',crossLow:99,bars:[b('z',99,97),b('a',104,99,400),b('b',115,108,600),b('c',110,106,200),b('d',103,99,90)],follow:[1,2,3,4,5].map(offset=>({offset,bar:b('f',110,105)}))});
test('pre-touch features use only through prior session',()=>{const r=row(),a=observedFeatures(r);assert.equal(a.features.volContract,true);assert.equal(a.features.wave,true);r.bars.at(-1).v=99999;const q=observedFeatures(r);assert.equal(q.features.volContract,true);assert.equal(q.features.touchVolContract,false);assert.equal(q.features.rangeContract,a.features.rangeContract)});
test('unknown volume not counted as noncontraction',()=>{const r=row();r.bars[3].v=null;assert.equal(observedFeatures(r).features.volContract,null)});
test('missing cross history unknown',()=>{const r=row();r.crossDay='missing';assert.equal(observedFeatures(r).status,'HISTORY_MISSING')});
test('gap and D5 unavailable never become zero',()=>{const r=row();r.follow[2].bar=null;const e=observedFeatures(r);assert.equal(path(e),null);assert.equal(summarize([e]).find(x=>x.feature==='wave'&&x.lane==='ALL').n5,0)});
test('previous contact is excluded, not a first test',()=>{const r=row();r.bars[3].l=100;assert.throws(()=>observedFeatures(r),/PARITY/)});
