import {test} from 'node:test';
import assert from 'node:assert/strict';
import {select} from '../scripts/blue_rhythm_forward_prior.mjs';
const run=id=>({id,status:'completed',conclusion:'success',head_branch:'main',event:'workflow_dispatch'});
const artifact={name:'EVIDENCE',expired:false};
const api=(runs,a,j)=>async p=>{
 if(p.includes('/workflows/'))return {workflow_runs:runs,total_count:runs.length};
 const id=Number(p.match(/runs\/(\d+)/)[1]);
 return p.includes('/artifacts')?{artifacts:a[id]||[],total_count:(a[id]||[]).length}:{jobs:[{steps:[{name:'Capture',conclusion:j[id]}]}],total_count:1};
};
test('valid latest main artifact and skipped no-op',async()=>assert.equal(await select(api([run(3),run(2)],{2:[artifact]},{3:'skipped'}),'x','EVIDENCE','Capture','4'),'2'));
test('missing successful capture and expired evidence fail closed',async()=>{
 await assert.rejects(select(api([run(3),run(2)],{2:[artifact]},{3:'success'}),'x','EVIDENCE','Capture','4'),/MISSING/);
 await assert.rejects(select(api([run(3),run(2)],{3:[{...artifact,expired:true}],2:[artifact]},{}),'x','EVIDENCE','Capture','4'),/EXPIRED/);
});
test('empty initial and ignored PR runs',async()=>assert.equal(await select(api([{...run(3),event:'pull_request'}],{},{}),'x','EVIDENCE','Capture','4'),''));
