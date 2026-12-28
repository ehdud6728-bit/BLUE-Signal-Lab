import test from 'node:test';
import assert from 'node:assert/strict';
import {trustedParent,seal,validateReceipt,locateReceipt,alreadyPublished,locateRecoveryParent} from '../scripts/blue_eod_followup.mjs';
const repo='ehdud6728-bit/BLUE-Signal-Lab',day='2026-12-16',hash='a'.repeat(64);
const parent={id:123,head_repository:{full_name:repo},head_branch:'main',conclusion:'success',status:'completed',event:'schedule',path:'.github/workflows/blue_turso_daily_verified_eod_auto.yml'};
const event={repository:{full_name:repo},workflow_run:parent};
const manifest={format:'BLUE_TURSO_VERIFIED_EOD_RANGE_V1',start_day:day,end_day:day,total_rows:2654,days:[{day,rows:2654,source:'KRX_PYKRX_EXACT_DAY_VERIFIED',sha256:hash}]};
const g80={mode:'apply',scope:'single',end:day,expected:1,completed:1,results:[{day,status:'STORED_VERIFIED',observed:2654,source_day_sha256:hash}]};
const opts={target:day,run:123,event:'schedule',mode:'apply',signalSaved:false};
test('delayed parent date remains exact, not current date; strict KRX and G80 receipt',()=>{
 const r=seal(manifest,g80,opts);assert.deepEqual(validateReceipt(r,trustedParent(event)),r);assert.equal(r.day,day);assert.equal(r.signal_saved,false);
 for(const change of [{mode:'dry_run'},{target:'2026-12-17'}])assert.throws(()=>seal(manifest,g80,{...opts,...change}));
 assert.throws(()=>seal(manifest,{...g80,completed:0},opts));
 assert.throws(()=>validateReceipt({...r,run_id:'124'},parent));
 for(const change of [{head_branch:'feature'},{conclusion:'failure'},{event:'pull_request'},{head_repository:{full_name:'fork/BLUE-Signal-Lab'}}])assert.throws(()=>trustedParent({...event,workflow_run:{...parent,...change}}));
});
test('skip absent receipt, reject ambiguous or expired; do not replay published day',()=>{
 assert.equal(locateReceipt({artifacts:[],total_count:0}),false);
 const a={name:'BLUE_EOD_FOLLOWUP_RECEIPT',expired:false};
 assert.equal(locateReceipt({artifacts:[a],total_count:1}),true);
 assert.throws(()=>locateReceipt({artifacts:[a,a],total_count:2}));
 assert.throws(()=>locateReceipt({artifacts:[{...a,expired:true}],total_count:1}));
 assert.equal(alreadyPublished({asof:day},day),true);
 assert.equal(alreadyPublished({asof:'2026-12-15'},day),false);
});

test('recovery uses bounded trusted runs and receipts, skips dry runs without receipt',async()=>{
 const noReceipt={...parent,id:124,event:'workflow_dispatch'};
 const calls=[];
 const get=async path=>{
  calls.push(path);
  if(path.includes('/workflows/'))return {workflow_runs:[noReceipt,parent]};
  return path.includes('/123/')?{total_count:1,artifacts:[{name:'BLUE_EOD_FOLLOWUP_RECEIPT',expired:false}]}:{total_count:0,artifacts:[]};
 };
 assert.equal((await locateRecoveryParent(get)).id,123);
 assert.equal(calls.length,3);
 assert.match(calls[0],/branch=main&status=success&per_page=8$/);
 assert.equal(await locateRecoveryParent(async p=>p.includes('/workflows/')?{workflow_runs:[]}:{total_count:0,artifacts:[]}),null);
 await assert.rejects(locateRecoveryParent(async()=>({workflow_runs:[{...parent,head_branch:'fork'}]})),/UNTRUSTED_EOD_PARENT/);
 await assert.rejects(locateRecoveryParent(async()=>({workflow_runs:Array(9).fill(parent)})),/INVALID_RECOVERY_RUN_LIST/);
});
