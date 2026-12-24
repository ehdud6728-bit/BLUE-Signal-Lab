import test from 'node:test';import assert from 'node:assert/strict';
import {measuredPath,observedRecross} from '../worker/entry-timing-research.mjs';
const slot=(offset,o,h,l,c,blue=100)=>({offset,day:'2026-12-'+String(offset).padStart(2,'0'),bar:{o,h,l,c,blue,green:95}});
test('later signal starts next open, not search-day close',()=>{const s=[slot(1,100,103,99,102),slot(2,110,120,109,115),slot(3,115,125,114,121)];assert.ok(Math.abs(measuredPath(s,1,2).ret-10)<1e-8)});
test('gap exits at open, signal open below stop not entered',()=>{const s=[slot(1,105,110,101,104),slot(2,90,99,88,95)];assert.equal(measuredPath(s,0,2,100).stopped,true);assert.ok(Math.abs(measuredPath(s,0,2,100).ret-100*(90/105-1))<1e-8);assert.equal(measuredPath(s,1,1,100).status,'OPEN_BELOW')});
test('missing slot never bridged',()=>assert.equal(measuredPath([slot(1,100,101,99,100),{offset:2,bar:null}],0,2).status,'INCOMPLETE'));
test('recross after failed D0, no missing line bridging',()=>{const row={state:'REPEAT_FAIL',bars:[{c:98,l:97,blue:100}],crossLow:95,follow:[slot(1,99,103,97,101)]};assert.equal(observedRecross(row).offset,1);assert.equal(observedRecross({...row,follow:[{offset:1,bar:null},...row.follow]}),null);assert.equal(observedRecross({...row,state:'WAVE_RECLAIM'}),null)});
