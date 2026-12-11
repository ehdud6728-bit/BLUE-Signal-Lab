import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {ema112Query,ema112Metrics,ema112Within,readEma112} from '../worker/src/turso-ema112.ts';
import {allowedGatewayRequest} from '../worker/src/gateway-policy.mjs';
const day='2026-12-10';
const sha=s=>createHash('sha256').update(s).digest('hex');
const q=(opts={})=>new URLSearchParams({day,...opts});
test('G137 strict boundaries and five-bar approach',()=>{
 assert.equal(ema112Within(95,100,'5'),true);
 assert.equal(ema112Within(100,100,'20'),false);
 assert.equal(ema112Within(80,100,'20'),true);
 assert.equal(ema112Within(90,100,'10-20'),false);
 assert.equal(ema112Within(89,100,'10-20'),true);
 assert.equal(ema112Within(79.99,100,'20'),false);
 assert.equal(ema112Metrics(90,100,80,100).rising,true);
 assert.equal(ema112Metrics(80,90,80,100).rising,false);
 assert.equal(ema112Metrics(80,90,80,100).approaching,true);
 assert.equal(ema112Metrics(90,110,80,90).rising,false);
 for(const opts of [{range:'21'},{day:'2026-02-30'},{rising:'true'},{page:'0'},{min_amount_eok:'50001'},{unknown:'x'}])assert.throws(()=>ema112Query(q(opts)),/INVALID_EMA112_QUERY/);
 assert.throws(()=>ema112Query(new URLSearchParams('day='+day+'&day='+day)),/INVALID_EMA112_QUERY/);
});
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE blue_g80_overlay_v1(trade_day TEXT,code TEXT,close_price INTEGER,candidate INTEGER,payload_json TEXT,row_sha256 TEXT,PRIMARY KEY(trade_day,code));
 CREATE TABLE blue_g80_overlay_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,candidate_count INTEGER,observed INTEGER,source_day_sha256 TEXT,overlay_sha256 TEXT,version TEXT);
 CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,day_sha256 TEXT);
 CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,market TEXT,name TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,volume INTEGER,amount INTEGER,PRIMARY KEY(trade_day,code));`);
 const hashes=[];
 const insert=db.prepare('INSERT INTO blue_g80_overlay_v1 VALUES(?,?,?,?,?,?)'),eod=db.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?,?,?,?)');
 for(let i=0;i<1700;i++){
  const code=String(i+1).padStart(6,'0'),close=i<24?95:i===24?80:i===25?100:i===26?79:90;
  eod.run(day,code,'KOSDAQ','name'+code,close,close+1,close-1,close,1000,i===0?100000000:200000000);
  if(i>=27)continue;
  const bars=Array.from({length:11},(_,j)=>{
   const c=j===10?close:j===5?(i===0?close:close-5):close;
   const t=new Date(Date.UTC(2026,11,10-10+j)).toISOString().slice(0,10);
   return {t,o:c,h:c+1,l:c-1,c,v:1000,blue:120,green:100,legacy:110,active:c-1>100,ripe:false,short:false,narrow:false,doji:false,quiet:false};
  });
  const p=JSON.stringify({code,day,close,candidate:false,bars});
  const hash=sha(p);insert.run(day,code,close,0,p,hash);hashes.push([code,hash]);
 }
 db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?,?)').run(day,1700,'proof');
 db.prepare('INSERT INTO blue_g80_overlay_audit_v1 VALUES(?,?,?,?,?,?,?)').run(day,27,0,1700,'proof',sha(JSON.stringify(hashes)),'G80_OVERLAY_V1');
 const calls=[];
 const c={execute:async v=>{const sql=typeof v==='string'?v:v.sql;calls.push(sql);assert.match(sql.trim(),/^SELECT/i);return {rows:db.prepare(sql).all(...(typeof v==='string'?[]:v.args||[]))}}};
 return {db,c,calls};
}
test('G137 independent full eligible universe, no signal table, counts, paging and exact range',async()=>{
 const {db,c,calls}=fixture();
 try{
  const r=await readEma112(c,q());assert.equal(r.total,25);assert.equal(r.eligible,27);assert.equal(r.observed,1700);assert.equal(r.items.length,20);assert.equal(r.items[0].code,'000001');assert.equal(r.items[0].rising,false);
  const page=await readEma112(c,q({page:'2'}));assert.equal(page.items.length,5);assert.equal(page.items.at(-1).code,'000025');
  assert.equal((await readEma112(c,q({range:'10-20'}))).total,1);
  assert.equal((await readEma112(c,q({rising:'1'}))).total,24);
  assert.equal((await readEma112(c,q({min_amount_eok:'2'}))).total,24);
  assert.equal((await readEma112(c,q({min_amount_eok:'3'}))).total,0);
  assert.ok(calls.every(s=>!s.includes('blue_research_signals')));
 }finally{db.close()}
});
test('G137 missing scope, altered hash, anchor mismatch and partial EOD fail closed',async()=>{
 for(const [sql,pattern] of [
  ['DELETE FROM blue_g80_overlay_audit_v1',/G80_OVERLAY_NOT_COLLECTED/],
  ["UPDATE blue_g80_overlay_v1 SET row_sha256='"+'b'.repeat(64)+"' WHERE code='000001'",/G137_OVERLAY_DIGEST/],
  ["UPDATE blue_g80_overlay_v1 SET payload_json=json_set(payload_json,'$.bars[9].v',1001) WHERE code='000001'",/G137_PAGE_HASH/],
  ["UPDATE blue_eod_daily_v1 SET close=94 WHERE code='000001'",/G137_ANCHOR_MISMATCH/],
  ["DELETE FROM blue_eod_daily_v1 WHERE code='001700'",/G137_EOD_COUNT/]]){
  const {db,c}=fixture();try{db.exec(sql);await assert.rejects(()=>readEma112(c,q()),pattern)}finally{db.close()}
 }
});
test('G137 gateway allows GET only',()=>{
 const url='https://blue-signal-lab.ehdud6728.workers.dev/api/research/ema112';
 assert.equal(allowedGatewayRequest(new Request(url)),true);
 assert.equal(allowedGatewayRequest(new Request(url,{method:'POST',headers:{Origin:'https://blue-signal-lab.ehdud6728.workers.dev'}})),false);
});

test('G140 EMA112 bounded page limit',()=>{assert.equal(ema112Query(q()).limit,20);assert.equal(ema112Query(q({limit:'100'})).limit,100);assert.throws(()=>ema112Query(q({limit:'101'})));});
