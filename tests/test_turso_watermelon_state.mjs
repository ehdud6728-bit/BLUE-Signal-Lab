import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {watermelonStateQuery,readWatermelonState} from '../worker/src/turso-watermelon-state.ts';
import {watermelonFlags,watermelonObservation,WATERMELON_COLORS,WATERMELON_STATES} from '../web/src/watermelon-state.ts';
import {allowedGatewayRequest} from '../worker/src/gateway-policy.mjs';
const day='2026-12-10',sha=s=>createHash('sha256').update(s).digest('hex'),q=(opts={})=>new URLSearchParams({day,...opts});
test('G138 exact G111 inequalities, lower red independent, bounded state transitions',()=>{
 assert.deepEqual(watermelonFlags([110,100,100]),{upper_green:false,upper_red:false,lower_red:true});
 assert.deepEqual(watermelonFlags([105,110,100]),{upper_green:true,upper_red:false,lower_red:false});
 assert.deepEqual(watermelonFlags([110,110,100]),{upper_green:true,upper_red:false,lower_red:false});
 assert.deepEqual(watermelonFlags([110,100,90]),{upper_green:true,upper_red:true,lower_red:true});
 const path=Array.from({length:11},()=>[80,100,90]);path[10]=[110,100,90];
 assert.deepEqual(watermelonObservation(path,'upper_red'),{on:true,maintain:false,off:false,reappear:false,active:true});
 path[2]=[110,100,90];assert.equal(watermelonObservation(path,'upper_red').reappear,true);
 path[9]=[110,100,90];path[10]=[110,100,105];
 assert.equal(watermelonObservation(path,'upper_red').off,true);assert.equal(watermelonObservation(path,'lower_red').maintain,true);
 assert.throws(()=>watermelonObservation(path.slice(1),'upper_red'),/INVALID_POINTS/);
 for(const opts of [{color:'lower_green'},{state:'first'},{day:'2026-02-30'},{page:'0'},{min_amount_eok:'50001'},{extra:'1'}])assert.throws(()=>watermelonStateQuery(q(opts)),/INVALID_WATERMELON_STATE_QUERY/);
 assert.throws(()=>watermelonStateQuery(new URLSearchParams('day='+day+'&day='+day)),/INVALID_WATERMELON_STATE_QUERY/);
});
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE blue_g80_overlay_v1(trade_day TEXT,code TEXT,close_price INTEGER,candidate INTEGER,payload_json TEXT,row_sha256 TEXT,PRIMARY KEY(trade_day,code));
 CREATE TABLE blue_g80_overlay_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,candidate_count INTEGER,observed INTEGER,source_day_sha256 TEXT,overlay_sha256 TEXT,version TEXT);
 CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,day_sha256 TEXT);
 CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,market TEXT,name TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,volume INTEGER,amount INTEGER,PRIMARY KEY(trade_day,code));`);
 const hashes=[],expected=[];
 const insert=db.prepare('INSERT INTO blue_g80_overlay_v1 VALUES(?,?,?,?,?,?)'),eod=db.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?,?,?,?)');
 for(let i=0;i<1700;i++){
  const code=String(i+1).padStart(6,'0'),amount=(i%3+1)*100000000;
  if(i>=60){eod.run(day,code,'KOSDAQ',code,90,91,89,90,1000,amount);continue}
  const bars=Array.from({length:11},(_,j)=>{
   // high precision pair would collapse under json_extract -> json_array conversion
   const green=100.12345678901234,blue=i%6===5?100.12345678901235:120.12345678901234;
   const active=i%6===0?j===10:i%6===1?j>=9:i%6===2?j===9:i%6===3?j===2||j===10:i%6===4?false:j===10;
   const c=active?130:90,t=new Date(Date.UTC(2026,11,10-10+j)).toISOString().slice(0,10);
   return {t,o:c,h:c+1,l:c-1,c,v:1000,blue,green,legacy:150,active:c-1>green,ripe:c>blue,short:false,narrow:false,doji:false,quiet:false};
  });
  const b=bars.at(-1),p=JSON.stringify({code,day,close:b.c,candidate:false,bars}),hash=sha(p);
  insert.run(day,code,b.c,0,p,hash);hashes.push([code,hash]);eod.run(day,code,'KOSDAQ','name'+code,b.o,b.h,b.l,b.c,b.v,amount);
  expected.push({code,amount,points:bars.map(b=>[b.c,b.blue,b.green])});
 }
 db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?,?)').run(day,1700,'proof');
 db.prepare('INSERT INTO blue_g80_overlay_audit_v1 VALUES(?,?,?,?,?,?,?)').run(day,60,0,1700,'proof',sha(JSON.stringify(hashes)),'G80_OVERLAY_V1');
 const calls=[];
 const c={execute:async v=>{const sql=typeof v==='string'?v:v.sql;calls.push(sql);assert.match(sql.trim(),/^SELECT/i);return {rows:db.prepare(sql).all(...(typeof v==='string'?[]:v.args||[]))}}};
 return {db,c,calls,expected};
}
test('G138 independent search across all eligible records, full paging, precision and 15 combinations',async()=>{
 const {db,c,calls,expected}=fixture();
 try{
 for(const color of WATERMELON_COLORS)for(const state of WATERMELON_STATES){
  const want=expected.filter(x=>watermelonObservation(x.points,color)[state]).sort((a,b)=>b.amount-a.amount||a.code.localeCompare(b.code));
  for(let page=1;page<=Math.max(1,Math.ceil(want.length/20));page++){
   const r=await readWatermelonState(c,q({color,state,page:String(page)}));
   assert.equal(r.total,want.length);assert.equal(r.eligible,60);assert.equal(r.observed,1700);
   assert.deepEqual(r.items.map(x=>x.code),want.slice((page-1)*20,page*20).map(x=>x.code));
  }
 }
 assert.equal((await readWatermelonState(c,q({min_amount_eok:'4'}))).total,0);
 assert.ok(calls.every(s=>!s.includes('blue_research_signals')));
 }finally{db.close()}
});
test('G138 rejects missing proof, bad digest, malformed price, page payload tamper, partial EOD',async()=>{
 for(const [sql,pattern] of [
  ['DELETE FROM blue_g80_overlay_audit_v1',/G80_OVERLAY_NOT_COLLECTED/],
  ["UPDATE blue_g80_overlay_v1 SET row_sha256='"+'b'.repeat(64)+"' WHERE code='000001'",/G138_OVERLAY_DIGEST/],
  ["UPDATE blue_g80_overlay_v1 SET payload_json=json_set(payload_json,'$.bars[9].v',1001) WHERE code='000006'",/G138_PAGE_HASH/],
  ["UPDATE blue_g80_overlay_v1 SET payload_json=json_set(payload_json,'$.bars[3].blue','123') WHERE code='000001'",/G138_INVALID_POINTS/],
  ["UPDATE blue_eod_daily_v1 SET close=94 WHERE code='000001'",/G138_ANCHOR_MISMATCH/],
  ["DELETE FROM blue_eod_daily_v1 WHERE code='001700'",/G138_EOD_COUNT/]]){
  const {db,c}=fixture();try{db.exec(sql);await assert.rejects(()=>readWatermelonState(c,q({state:'active'})),pattern)}finally{db.close()}
 }
});
test('G138 gateway GET only',()=>{
 const url='https://blue-signal-lab.ehdud6728.workers.dev/api/research/watermelon-state';
 assert.equal(allowedGatewayRequest(new Request(url)),true);
 assert.equal(allowedGatewayRequest(new Request(url,{method:'POST',headers:{Origin:'https://blue-signal-lab.ehdud6728.workers.dev'}})),false);
});

test('G140 watermelon bounded batch returns proof and all matches',async()=>{const {db,c,expected}=fixture();try{const r=await readWatermelonState(c,q({state:'active',limit:'100'}));assert.equal(r.limit,100);assert.match(r.overlay_sha256,/^[a-f0-9]{64}$/);assert.equal(r.items.length,expected.filter(x=>watermelonObservation(x.points,'upper_green').active).length);assert.throws(()=>watermelonStateQuery(q({limit:'101'})));}finally{db.close()}});

test('G141 independent name fallback exact code/market and chart payload on batch only',async()=>{
 const {db,c}=fixture();try{
  db.exec("CREATE TABLE blue_symbol_directory_v1(code TEXT,market TEXT,name TEXT,asof_day TEXT); UPDATE blue_eod_daily_v1 SET name=code WHERE code IN ('000001','000002'); INSERT INTO blue_symbol_directory_v1 VALUES('000001','KOSDAQ','확인된 이름','2026-12-11'),('000002','KOSPI','다른 시장','2026-12-11')");
  const r=await readWatermelonState(c,q({state:'active',limit:'100'}));
  const x=r.items.find(x=>x.code==='000001'),y=r.items.find(x=>x.code==='000002');
  assert.equal(x.name,'확인된 이름');assert.equal(x.name_asof,'2026-12-11');assert.equal(x.g80_overlay.code,x.code);assert.equal(x.g80_overlay.bars.length,11);assert.equal(y.name,y.code);
 }finally{db.close()}
});
