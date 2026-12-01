import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectPrior} from '../scripts/blue_r10_auto_prior.mjs';
const run=(id,conclusion='success',head_branch='main')=>({id,status:'completed',conclusion,head_branch});
const artifact=(expired=false)=>({name:'BLUE_R10_FORWARD_EVIDENCE',expired});
test('latest successful main evidence only',()=>assert.equal(selectPrior([run(3,'failure'),run(2),run(1)],new Map([[2,[artifact()]],[1,[artifact()]]])),'2'));
test('no initial evidence is not a reset',()=>assert.equal(selectPrior([],new Map()),''));
test('successful no-op without artifact skipped',()=>assert.equal(selectPrior([run(2),run(1)],new Map([[2,[]],[1,[artifact()]]])),'1'));
test('expired latest evidence never falls back',()=>assert.throws(()=>selectPrior([run(2),run(1)],new Map([[2,[artifact(true)]],[1,[artifact()]]])),/EXPIRED/));
test('ambiguous or missing lookup fails closed',()=>{
 assert.throws(()=>selectPrior([run(1)],new Map()),/LOOKUP/);
 assert.throws(()=>selectPrior([run(1)],new Map([[1,[artifact(),artifact()]]])),/AMBIGUOUS/);
});
