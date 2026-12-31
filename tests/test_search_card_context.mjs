import test from 'node:test';
import assert from 'node:assert/strict';
import {searchCardContext} from '../web/src/search-card-context.ts';
import {signalGeometry} from '../web/src/stock-linked-context.ts';
import {makeSupplyContactObservation} from '../web/src/supply-contact-observation.ts';
import {makeMiniCloudSeed} from '../web/src/mini-ichimoku.ts';
const bars=Array.from({length:141},(_,i)=>({t:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:i<120?110:100,h:i<120?112:101,l:i<120?108:99,c:i<120?110:100,v:100}));
bars[124]={...bars[124],h:114,v:700};
const day=bars.at(-1).t,close=100;
const obs=makeSupplyContactObservation(bars,day,close);
const chart={basis:'AUDITED_CONTEXT_V1',day,days:bars.slice(-106).map(b=>b.t),bars:bars.slice(-106),card_context_v1:{day,close,extras:{supply_contact_observation_v1:obs,observed_cloud_seed_v1:makeMiniCloudSeed(bars,day,close),observed_discovery_candles_v1:bars.slice(-11),stock_card_classification:{asof:day,industry:'테스트'}}}};
const data={code:'000001',day,chart_context_v1:chart};
const row={code:'000001',day,close_price:close,extras:{}};
test('exact chart fallback hydrates absent card observations and cloud without changing source',()=>{
 const x=searchCardContext(row,data);
 assert.equal(x.supply_contact_observation_v1.status,'CONTACT');assert.equal(x.supply_contact_observation_v1.contact.ratio,7);
 assert.ok(signalGeometry(x,day,close,true).cloud);
 assert.equal(x.stock_card_classification.industry,'테스트');assert.deepEqual(row.extras,{});
});
test('wrong code, day, price or provisional never borrows evidence',()=>{
 for(const d of [{...data,code:'000002'},{...data,day:'2026-01-01'}, {...data,chart_context_v1:{...chart,bars:chart.bars.map(b=>b.t===day?{...b,c:99}:b)}}])assert.deepEqual(searchCardContext(row,d),{});
 assert.deepEqual(searchCardContext({...row,provisional:true},data),{});
 const v=searchCardContext({...row,close_price:101},data);assert.deepEqual(v,{});
});
test('missing or invalid discovery price never attaches supplemental evidence',()=>{
 const extras={marker:'unchanged'};
 for(const close_price of [null,0,-1,NaN,Infinity])assert.deepEqual(searchCardContext({...row,close_price,extras},data),extras);
});
test('original valid contact wins; no temporary replacement of excluded corporate action status',()=>{
 const original={...obs,contact:{...obs.contact,ratio:9}};
 assert.equal(searchCardContext({...row,extras:{supply_contact_observation_v1:original}},data).supply_contact_observation_v1.contact.ratio,9);
 const bad=makeSupplyContactObservation(bars,day,close,true);
 const x=searchCardContext({...row,extras:{supply_contact_observation_v1:bad}},data);
 assert.equal(x.supply_contact_observation_v1.status,'PRICE_BASIS_REVIEW');assert.equal(x.observed_cloud_seed_v1,undefined);
});
test('old API chart-only valid context still restores cloud, not fabricated contact',()=>{
 const x=searchCardContext(row,{...data,chart_context_v1:{...chart,card_context_v1:undefined}});
 assert.ok(signalGeometry(x,day,close,true).cloud);assert.equal(x.supply_contact_observation_v1,undefined);
});
import {DatabaseSync} from 'node:sqlite';
import {readMiniContexts} from '../worker/src/mini-chart-context.ts';
test('actual SQLite batched chart route recovers 141-bar signal archive even with only 106 audited EOD days',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(`CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,day_sha256 TEXT);
   CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,market TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,volume INTEGER,PRIMARY KEY(trade_day,code));
   CREATE TABLE blue_research_signals_v1(trade_day TEXT,code TEXT,record_json TEXT,source_payload_sha256 TEXT,PRIMARY KEY(trade_day,code));
   CREATE TABLE blue_research_signal_audit_v1(trade_day TEXT PRIMARY KEY,source_payload_sha256 TEXT);`);
  const a=db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?,?)'),p=db.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?,?)');
  for(const b of bars.slice(-106)){a.run(b.t,1700,'a'.repeat(64));for(const code of ['000001','000002'])p.run(b.t,code,'KOSPI',b.o,b.h,b.l,b.c,b.v);}
  const rec={code:'000001',trade_day:day,close_price:close,chart:{asof:day,bars}};
  db.prepare('INSERT INTO blue_research_signals_v1 VALUES(?,?,?,?)').run(day,'000001',JSON.stringify(rec),'b'.repeat(64));
  db.prepare('INSERT INTO blue_research_signal_audit_v1 VALUES(?,?)').run(day,'b'.repeat(64));
  const calls=[];const c={execute:async q=>{const sql=typeof q==='string'?q:q.sql;calls.push(sql);return {rows:db.prepare(sql).all(...(typeof q==='string'?[]:q.args))}}};
  const m=await readMiniContexts(c,[{code:'000001',day},{code:'000002',day}],day);
  const tech=m.get('000001:'+day),ind=m.get('000002:'+day);
  assert.equal(tech.days.length,106);assert.equal(tech.card_context_v1.extras.supply_contact_observation_v1.status,'CONTACT');
  assert.equal(ind.card_context_v1.extras.supply_contact_observation_v1.status,'HISTORY_SHORT');
  assert.ok(tech.card_context_v1.extras.observed_cloud_seed_v1);
  assert.equal(calls.filter(x=>x.includes('JOIN blue_research_signals_v1')).length,1);
  // Expand audited EOD to 141 rows, independent candidate now has real evidence too.
  for(const b of bars.slice(0,35)){a.run(b.t,1700,'a'.repeat(64));for(const code of ['000001','000002'])p.run(b.t,code,'KOSPI',b.o,b.h,b.l,b.c,b.v);}
  const m2=await readMiniContexts(c,[{code:'000002',day}],day);
  assert.equal(m2.get('000002:'+day).card_context_v1.extras.supply_contact_observation_v1.status,'CONTACT');
  rec.chart.bars=structuredClone(bars);rec.chart.bars.at(-1).h+=1;
  db.prepare('UPDATE blue_research_signals_v1 SET record_json=? WHERE code=?').run(JSON.stringify(rec),'000001');
  const m3=await readMiniContexts(c,[{code:'000001',day}],day);
  assert.equal(m3.get('000001:'+day).card_context_v1.extras.supply_contact_observation_v1.status,'CONTACT'); // EOD fallback, not mismatched archived candle
 }finally{db.close()}
});
