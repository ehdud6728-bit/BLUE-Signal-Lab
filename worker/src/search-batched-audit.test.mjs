import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyBatchedDay} from './search-batched-audit.mjs';
const day='2026-11-27',hash='a'.repeat(64);
function fixture({n=80,expected=n,mismatch=false,changed=false,duplicate=false}={}){
 const rows=Array.from({length:n},(_,i)=>({code:String(i+1).padStart(6,'0'),source_payload_sha256:mismatch&&i===41?'b'.repeat(64):hash}));
 if(duplicate)rows[1].code=rows[0].code;
 let auditCalls=0;
 return {async execute({sql,args}){
  assert.match(sql,/^SELECT /);assert.ok(!sql.includes(';'));assert.equal(args[0],day);
  if(sql.includes('audit_v1'))return {rows:[{row_count:expected,source_payload_sha256:changed&&++auditCalls>1?'b'.repeat(64):hash}]};
  assert.equal(args[2],40);return {rows:rows.filter(x=>x.code>args[1]).slice(0,args[2])};
 }};
}
test('all 80 rows verified, including final empty page',async()=>{const out=await verifyBatchedDay({day,client:fixture()});assert.equal(out.verified,80);assert.equal(out.batches,3);});
test('late hash mismatch, missing or extra rows, duplicate and audit change fail closed',async()=>{
 for(const opts of [{mismatch:true},{expected:81},{expected:79},{duplicate:true},{changed:true}])await assert.rejects(verifyBatchedDay({day,client:fixture(opts)}));
});
test('timeout fails closed',async()=>{await assert.rejects(verifyBatchedDay({day,timeoutMs:5,client:{execute:()=>new Promise(()=>{})}}),/BATCH_READ_FAILED/);});
