import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {compact,publish} from './rhythm-forward-ui-publish.mjs';
import {validRhythmReport} from '../../web/src/rhythm-forward-report.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
async function fixture(root,empty=false){
 const day='2026-12-03',later=['2026-12-04','2026-12-07','2026-12-08','2026-12-09'],calendar=empty?['2026-12-02']:['2026-12-02',day,...later];
 const obs=[],out=[];
 if(!empty)for(const d of calendar.slice(1))for(let i=1;i<=550;i++){
  const code=String(i).padStart(6,'0'),active=d===day&&i<=2;
  obs.push({day:d,code,state:active?'ELIGIBLE':'MISSING',capture:d===day?'SAME_DAY_EOD':'REPLAY',issued_at:d===day?day+'T23:00:00+09:00':later.at(-1)+'T23:00:00+09:00',...(active?{anchor:'H',reaction_type:i===1?'BOTH':'BASE_ONLY',market:'KOSPI',age:4,move:-5}:{})});
  if(active)out.push({day:d,code,next_status:'MATURE',next_pivot:i===1,next_confirm_day:later.at(-1),wait_status:i===1?'EVENT':'OPEN',wait:1,pivot_actual:i===1?later[0]:null,pivot_confirm:i===1?later.at(-1):null});
 }
 const files={'observations.jsonl':obs.map(x=>JSON.stringify(x)).join('\n'),'outcomes.jsonl':out.map(x=>JSON.stringify(x)).join('\n')};
 const audit={status:'COMPUTED_RESEARCH_ONLY',version:'STAGE5_FORWARD_V1',frozen_start:day,run_id:'123',source_run:'456',writes_to_db:0,cohort:550,asof:calendar.at(-1),issued_at:calendar.at(-1)+'T23:30:00+09:00',calendar,core_sha256:'a'.repeat(64),observations:obs.length,eligible:out.length,mature:out.length,same_day:out.length,replay:0,file_sha256:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,sha(v)]))};
 for(const [k,v] of Object.entries({...files,'audit.json':JSON.stringify(audit)}))await writeFile(join(root,k),v);
}
test('actual independent aggregation from synthetic immutable ledger and empty initialization',async()=>{
 const root=await mkdtemp(join(tmpdir(),'rhythm-'));try{
  await fixture(root);const r=await compact(root,'123');assert.ok(validRhythmReport(r));assert.equal(r.coverage.length,5);assert.equal(r.groups.find(x=>x.capture==='SAME_DAY_EOD'&&x.anchor==='H'&&x.group==='BOTH').rate,100);
  assert.equal(r.matched.find(x=>x.capture==='SAME_DAY_EOD'&&x.anchor==='H'&&x.other==='BASE_ONLY').diff_pp,100);
  assert.ok(!JSON.stringify(r).includes('000001'));assert.equal(validRhythmReport({...r,groups:r.groups.map((v,i)=>i?v:{...v,rate:37})}),false);
  await writeFile(join(root,'outcomes.jsonl'),'bad');await assert.rejects(compact(root,'123'),/HASH/);
  await fixture(root,true);const empty=await compact(root,'123');assert.equal(empty.coverage.length,0);assert.ok(empty.groups.every(x=>x.rate===null&&x.n===0));
 }finally{await rm(root,{recursive:true,force:true})}
});
test('inspect no DB access; separate aggregate table readback, stale write rejected',async()=>{
 const root=await mkdtemp(join(tmpdir(),'rhythm-'));const db=new DatabaseSync(':memory:');let calls=0;
 try{await fixture(root);const r=await compact(root,'123');const client={async execute(q){calls++;const sql=typeof q==='string'?q:q.sql,args=q.args??[];const p=db.prepare(sql);return {rows:sql.startsWith('SELECT')?p.all(...args):(p.run(...args),[])}}};
 assert.equal((await publish(client,r)).writes,0);assert.equal(calls,0);assert.equal((await publish(client,r,{apply:true})).status,'PUBLISHED_READBACK_MATCH');
 assert.equal((await publish(client,r,{apply:true})).status,'PUBLISHED_READBACK_MATCH');
 await assert.rejects(publish(client,{...r,issued_at:r.asof+'T23:01:00+09:00',research_run:'789'},{apply:true}),/READBACK/);
 assert.deepEqual(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x=>x.name),['blue_rhythm_forward_ui_v1']);
 }finally{db.close();await rm(root,{recursive:true,force:true})}
});
