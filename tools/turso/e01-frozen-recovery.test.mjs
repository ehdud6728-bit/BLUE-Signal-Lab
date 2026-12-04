import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyRecovery,frozenReader,RECIPIENT} from './e01-frozen-recovery.mjs';
import {sealTest} from './discovery-high15-case-seal.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
test('only exact frozen coverage, first batch and entire payload pass',()=>{
 const p={ranked:Array.from({length:500},(_,i)=>({rank:i+1,code:String(i).padStart(6,'0')}))};
 const r={selected:500,reference_day:'2026-12-03',full_days:12,partial_days:2,writes:0,coverage:[{day:'fixture'}],first_batch:[{code:'000000'}]};
 const e={reference_day:r.reference_day,coverage:hash(r.coverage),first:hash(r.first_batch),payload:hash(p)};
 assert.equal(verifyRecovery(r,p,e),JSON.stringify(p));
 assert.throws(()=>verifyRecovery({...r,coverage:[]},p,e),/COVERAGE_CHANGED/);
 assert.throws(()=>verifyRecovery({...r,first_batch:[]},p,e),/FIRST_BATCH_CHANGED/);
 assert.throws(()=>verifyRecovery(r,{ranked:p.ranked.toReversed()},e),/PAYLOAD_CHANGED/);
 assert.throws(()=>verifyRecovery({...r,writes:1},p,e),/COUNTS/);
});
test('late day omitted only for original missing audit; read-only guard',async()=>{
 let calls=0;const r=frozenReader({execute:q=>{calls++;return Promise.resolve({rows:[q.args[0]]})}});
 assert.deepEqual(await r.execute({sql:'SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',args:['2026-12-04']}),{rows:[]});
 assert.equal(calls,0);
 assert.throws(()=>r.execute({sql:'DELETE FROM x',args:[]}),/NON_SELECT/);
 assert.throws(()=>r.execute({sql:'SELECT a FROM x',args:['2026-12-04']}),/UNEXPECTED_LATE_DAY/);
 assert.deepEqual(await r.execute({sql:'SELECT a FROM x',args:['2026-12-03']}),{rows:['2026-12-03']});
 assert.equal(calls,1);
});
test('existing envelope encryption round trip and tamper rejection',()=>{
 assert.match(RECIPIENT,/^[0-9a-f]{64}$/);assert.equal(sealTest(),5);
});
