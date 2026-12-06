import test from 'node:test';
import assert from 'node:assert/strict';
import {TASKS,MAX_GETS,REPAIR_TASKS,capture,pageUrl,parsePage,collect} from './fvg-final-gate-capture.mjs';
const a=TASKS.find(t=>t.kind==='ADJUSTED'),r=TASKS.find(t=>t.kind==='RAW_WARMUP');
const raw=(date,vol='5')=>({stck_bsop_date:date,stck_oprc:'100',stck_hgpr:'110',stck_lwpr:'90',stck_clpr:'105',acml_vol:vol,acml_tr_pbmn:'525',prtt_rate:'0.20',flng_cls_code:'00',mod_yn:'Y',revl_issu_reas:'01'});
test('scope pinned, original and adjusted flags distinct',()=>{assert.equal(TASKS.filter(t=>t.kind==='ADJUSTED').length,110);assert.equal(TASKS.length,224);assert.equal(MAX_GETS,1231);assert.equal(new URL(pageUrl(a,a.end)).searchParams.get('FID_ORG_ADJ_PRC'),'0');assert.equal(new URL(pageUrl(r,r.end)).searchParams.get('FID_ORG_ADJ_PRC'),'1');assert.throws(()=>pageUrl({...a},a.end),/OUTSIDE_SCOPE/);});
test('metadata preserved and no-trade not usable',()=>{const x=parsePage({rt_cd:'0',output2:[raw(a.end,'0')]},a,a.end)[0];assert.equal(x.close,null);assert.equal(x.provider_close,105);assert.equal(x.prtt_rate,'0.20');assert.equal(x.mod_yn,'Y');});
test('identity and date invalid rejected',()=>{assert.throws(()=>parsePage({rt_cd:'0',output1:{stck_shrn_iscd:'999999'},output2:[]},a,a.end),/IDENTITY/);assert.throws(()=>parsePage({rt_cd:'0',output2:[raw('20260230')]},a,a.end),/DATE_ORDER/);assert.throws(()=>parsePage({rt_cd:'0',output2:[raw(a.end),raw(a.end)]},a,a.end),/DATE_ORDER/);});
test('rate limit halts, source failures explicit',()=>{assert.throws(()=>parsePage({msg_cd:'EGW00201'},a,a.end),/STOP_RATE_LIMIT/);assert.throws(()=>parsePage({rt_cd:'1'},a,a.end),/PROVIDER_REJECTED/);});
test('single page preserves proof and no missing-row fill',async()=>{const x=await collect(a,async(t,e)=>({rows:parsePage({rt_cd:'0',output2:[raw(e)]},t,e),sha:'a'.repeat(64)}));assert.equal(x.rows.length,1);assert.equal(x.pages.length,1);assert.equal(x.rows[0].date,'2026-11-27');});
test('pagination moves to calendar day before oldest, duplicate rejected',async()=>{let calls=0;const rows=Array.from({length:100},(_,i)=>{const d=new Date('2026-11-27T00:00:00Z');d.setUTCDate(d.getUTCDate()-i);return raw(d.toISOString().slice(0,10).replaceAll('-',''));});await assert.rejects(collect(a,async(t,e)=>{calls++;return {rows:parsePage({rt_cd:'0',output2:rows},t,e),sha:'b'.repeat(64)};}),/DATE_ORDER_SCOPE/);assert.equal(calls,2);});

import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('repair is limited to failed HYBE original warmup and three GETs',async()=>{
 const out=await mkdtemp(join(tmpdir(),'fvg-repair-'));
 let calls=0,reads=0;
 try{
  assert.equal(REPAIR_TASKS.length,1);
  const env={CONFIRM_FIXED_SCOPE:'true',KIS_APP_KEY:'key',KIS_APP_SECRET:'secret',TURSO_DATABASE_URL:'mock',TURSO_AUTH_TOKEN:'mock'};
  const s=await capture(out,env,{profile:'repair',getToken:async()=>{reads++;return 'mock'},pause:async()=>{},fetchFn:async(url,opt)=>{
   calls++;const q=new URL(url).searchParams;assert.equal(q.get('FID_INPUT_ISCD'),'352820');assert.equal(q.get('FID_ORG_ADJ_PRC'),'1');assert.equal(q.get('FID_INPUT_DATE_1'),'20231201');assert.equal(q.get('FID_INPUT_DATE_2'),'20240902');assert.equal(opt.method,'GET');
   return {ok:true,status:200,arrayBuffer:async()=>Buffer.from(JSON.stringify({rt_cd:'0',output2:[raw('20240902')]}))};
  }});
  assert.equal(s.status,'CAPTURED_AUDIT_REQUIRED');assert.equal(s.task_count,1);assert.equal(s.max_gets,3);assert.equal(calls,1);assert.equal(reads,1);
  const rejected=await capture(out,{}, {profile:'repair',getToken:async()=>assert.fail('token forbidden')});assert.equal(rejected.status,'FAIL_CLOSED');
 }finally{await rm(out,{recursive:true,force:true})}
});
