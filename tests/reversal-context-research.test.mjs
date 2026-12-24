import test from 'node:test';import assert from 'node:assert/strict';import {origin,confirm,sourceEvent} from '../worker/reversal-context-research.mjs';
const bar=(t,c,l,h=c+2,blue=100)=>({t,c,l,h,o:c,v:100,blue,green:95});
test('contact motion isolates price and line',()=>{assert.equal(origin(bar('a',110,108),bar('b',107,99)), 'PRICE_ONLY');assert.equal(origin(bar('a',110,108),bar('b',112,109,114,110)),'LINE_ONLY')});
const r=()=>({code:'000001',state:'RETOUCH_FAIL',crossDay:'b',bars:[bar('a',99,97),bar('b',105,99),bar('c',115,109),bar('d',99,97)],follow:[{offset:1,bar:bar('e',103,99)},{offset:2,bar:bar('f',106,102)}]});
test('first causal confirmation not later maximum',()=>{const e=sourceEvent(r());const x=confirm(e,new Map());assert.equal(x.confirmation,'e');assert.equal(x.delay,1);assert.equal(x.lowerNew,true);assert.equal(x.amountContract,null)});
test('missing line prevents bridging',()=>{const z=r();z.follow[0].bar.blue=null;assert.equal(confirm(sourceEvent(z),new Map()).status,'CENSORED')});
test('no fixed % rule, actual upper-red requires line over green',()=>{const z=r();z.follow[0].bar.green=110;assert.equal(confirm(sourceEvent(z),new Map()).upperActive,false)});
