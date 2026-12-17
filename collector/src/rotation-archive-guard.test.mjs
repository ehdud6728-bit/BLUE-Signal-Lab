import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {preflight} from './rotation-archive-guard.mjs';
import {track} from './rotation-outcomes.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const days=['2026-12-11','2026-12-14','2026-12-15','2026-12-16'];
const calendar=days.map(day=>({day,close:day+'T06:30:00Z'}));
const at=new Date('2026-12-14T07:00:00Z'),d=days[1];
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,source TEXT,day_sha256 TEXT);CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT);CREATE TABLE blue_research_signal_audit_v1(trade_day TEXT,row_count INTEGER,observed_stocks INTEGER,signal_events INTEGER,source_payload_sha256 TEXT);CREATE TABLE blue_research_signals_v1(trade_day TEXT,source_payload_sha256 TEXT);CREATE TABLE blue_rotation_leaders_v1(receipt_day TEXT,observed_at_utc TEXT,payload_json TEXT,payload_sha256 TEXT)');
 db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?,?,?)').run(d,1700,'KRX_OPENAPI_EXACT_DAY_VERIFIED','a'.repeat(64));
 const put=db.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?)');for(let i=0;i<1700;i++)put.run(d,String(i).padStart(6,'0'));
 db.prepare('INSERT INTO blue_research_signal_audit_v1 VALUES(?,?,?,?,?)').run(d,1,1700,1,'b'.repeat(64));
 db.prepare('INSERT INTO blue_research_signals_v1 VALUES(?,?)').run(d,'b'.repeat(64));
 const data={schema:'BLUE_ROTATION_LEADERS_V1',receipt_day:d,day:d,observed_at_utc:at.toISOString(),mapping_status:'COMPLETE',signal_status:'AUDITED',markets:[{market:'KOSPI',groups:[{code:'0002',name:'fixture',entry:'NEW_ENTRY',leaders:[{code:'000001',name:'fixture',close:10000,signals:['ENV20']}],followers:[]}]},{market:'KOSDAQ',groups:[]}]};
 const raw=JSON.stringify(data);
 db.prepare('INSERT INTO blue_rotation_leaders_v1 VALUES(?,?,?,?)').run(d,at.toISOString(),raw,sha(raw));
 const client={execute:async({sql,args})=>{const s=db.prepare(sql);return /^SELECT /i.test(sql)?{rows:s.all(...args)}:{rows:[],rowsAffected:s.run(...args).changes};},close(){}};
 return {db,client,data};
}
test('latest completed exchange session gate: no stale EOD fallback, signal completeness, no writes',async()=>{
 const {db,client}=fixture();
 try{
  const readOnly={execute:async q=>{assert.match(q.sql,/^SELECT /);return client.execute(q)}};
  const a=await preflight(readOnly,calendar,at);
  assert.equal(a.status,'READY');assert.equal(a.expected_day,d);assert.equal(a.writes,0);
  const before=await preflight(readOnly,calendar,new Date('2026-12-14T04:00:00Z'));
  assert.equal(before.expected_day,days[0]);assert.equal(before.status,'EOD_NOT_READY');
  const next=await preflight(readOnly,calendar,new Date('2026-12-15T07:00:00Z'));
  assert.equal(next.expected_day,days[2]);assert.equal(next.status,'EOD_NOT_READY');
  db.prepare('UPDATE blue_research_signal_audit_v1 SET observed_stocks=1699').run();
  assert.equal((await preflight(readOnly,calendar,at)).status,'SIGNAL_NOT_READY');
 }finally{db.close()}
});
test('archive-only guard rejects wrong day, records immutable original once, and avoids report table',async()=>{
 const {db,client}=fixture(),env={TURSO_DATABASE_URL:'https://test.invalid',TURSO_AUTH_TOKEN:'fixture'},opts={mode:'apply',now:at,factory:()=>client,archiveOnly:true,expectedDay:d,expectedReceipt:d};
 try{
  await assert.rejects(track(env,{...opts,expectedDay:days[0]}),/ROTATION_EXPECTED_SNAPSHOT_REQUIRED/);
  await assert.rejects(track(env,{...opts,expectedReceipt:days[0]}),/ROTATION_RECEIPT_CHANGED/);
  const r=await track(env,opts);assert.equal(r.status,'ARCHIVED');assert.equal(r.candidates,1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='blue_rotation_outcomes_v1'").get().n,0);
  assert.equal((await preflight(client,calendar,at)).status,'ALREADY_ARCHIVED');
  const verify=await preflight(client,calendar,at,{allowArchived:true});assert.equal(verify.status,'READY');assert.equal(verify.already_archived,true);assert.equal(verify.writes,0);
  const again=await track(env,opts);assert.equal(again.status,'ALREADY_ARCHIVED');assert.equal(again.turso_writes,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM blue_rotation_observations_v1').get().n,1);
 }finally{db.close()}
});

test('automatic archive requires exact parent session and EOD receipt before collection',async()=>{
 const {db,client}=fixture();
 try{
  const parent={day:d,hash:'a'.repeat(64),rows:1700};
  assert.equal((await preflight(client,calendar,at,{parent})).status,'READY');
  let calls=0;
  const counted={execute:async q=>{calls++;return client.execute(q)}};
  const wrong=await preflight(counted,calendar,at,{parent:{...parent,day:days[0]}});
  assert.equal(wrong.status,'PARENT_NOT_LATEST_CLOSED_SESSION');assert.equal(calls,0);
  await assert.rejects(preflight(client,calendar,at,{parent:{...parent,hash:'c'.repeat(64)}}),/ROTATION_PARENT_EOD_MISMATCH/);
  await assert.rejects(preflight(client,calendar,at,{parent:{...parent,rows:1701}}),/ROTATION_PARENT_EOD_MISMATCH/);
  await assert.rejects(preflight(client,calendar,at,{parent:{...parent,day:''}}),/ROTATION_PARENT_PROOF_INVALID/);
  const late=await preflight(counted,calendar,new Date('2026-12-15T07:00:00Z'),{parent});assert.equal(late.status,'PARENT_NOT_LATEST_CLOSED_SESSION');assert.equal(calls,0);
 }finally{db.close()}
});
