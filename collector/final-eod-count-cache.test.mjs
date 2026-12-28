import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {FinalEodCountCache,checkFinalEodCount} from './src/final-eod-count-cache.mjs';

const day='2026-12-28', digest='a'.repeat(64);
function fixture(){
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code INTEGER,PRIMARY KEY(trade_day,code));');
  db.prepare('WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<2600) INSERT INTO blue_eod_daily_v1 SELECT ?,i FROM n').run(day);
  let calls=0;
  const client={async execute({sql,args}){calls++;return {rows:db.prepare(sql).all(...args)};}};
  const cache=new FinalEodCountCache();
  const base={client,cache,database:'test-db',day,audit:{row_count:2600,source:'KRX',day_sha256:digest},nowMs:1000000};
  return {db,cache,check:(extra={})=>checkFinalEodCount({...base,...extra}),calls:()=>calls,base};
}
test('five successive one-minute ticks reuse only positive proof; expiry forces actual recount',async()=>{
  const f=fixture();
  try{
    for(let i=0;i<6;i++){
      const r=await f.check({nowMs:f.base.nowMs+i*60000});
      assert.deepEqual(r,{complete:true,kind:i===0||i===5?'VERIFIED':'CACHED'});
    }
    assert.equal(f.calls(),2);
  }finally{f.db.close();}
});
test('changed fingerprint, source, count, database, day and backwards clock do not hit',async()=>{
  const f=fixture();
  try{
    for(const extra of [{audit:{...f.base.audit,day_sha256:'b'.repeat(64)}},
      {audit:{...f.base.audit,source:'OTHER'}},{audit:{...f.base.audit,row_count:2601}},
      {database:'other-db'},{day:'2026-12-27'},{nowMs:999999}]){
      await f.check();
      const r=await f.check(extra);
      assert.equal(r.kind,'VERIFIED');
    }
  }finally{f.db.close();}
});
test('late row deletion is detected at expiry; mismatch never enters cache',async()=>{
  const f=fixture();
  try{
    await f.check();
    f.db.prepare('DELETE FROM blue_eod_daily_v1 WHERE code=1').run();
    assert.deepEqual(await f.check({nowMs:1300000}),{complete:false,kind:'VERIFIED'});
    assert.deepEqual(await f.check({nowMs:1300001}),{complete:false,kind:'VERIFIED'});
    assert.equal(f.calls(),3);
  }finally{f.db.close();}
});
test('missing or malformed digest, cache clear and cold isolate always recount',async()=>{
  const f=fixture();
  try{
    for(const extra of [{audit:{...f.base.audit,day_sha256:null}}, {audit:{...f.base.audit,day_sha256:'invalid'}},{cache:undefined}]){
      await f.check(extra);assert.equal((await f.check(extra)).kind,'VERIFIED');
    }
    await f.check();f.cache.clear();assert.equal((await f.check()).kind,'VERIFIED');
    assert.equal((await f.check({cache:new FinalEodCountCache()})).kind,'VERIFIED');
  }finally{f.db.close();}
});
test('failed verification never creates a proof',async()=>{
  const f=fixture();
  try{
    await assert.rejects(()=>f.check({client:{async execute(){throw Error('unavailable');}}}),/unavailable/);
    assert.equal((await f.check()).kind,'VERIFIED');
  }finally{f.db.close();}
});
