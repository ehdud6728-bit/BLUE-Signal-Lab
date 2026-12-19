import test from 'node:test';
import assert from 'node:assert/strict';
import {outcomes} from './env20-f-outcome-core.mjs';
const sessions=['2026-12-17','2026-12-18','2026-12-21','2026-12-22'];
const bars=sessions.slice(1).map((day,i)=>({day,open:100,high:110+i,low:95-i,close:105+i}));
test('session horizons and separate entry prices',()=>{
 const e={day:sessions[0],price:100,kind:'CONFIRMED'};
 const r=outcomes(e,sessions,bars);
 assert.equal(r[1].end,'2026-12-22');assert.ok(Math.abs(r[1].ret-7)<1e-9);
 assert.ok(Math.abs(r[1].mfe-12)<1e-9);assert.ok(Math.abs(r[1].mae+7)<1e-9);
 assert.equal(r[2].status,'PENDING');
 assert.notEqual(outcomes({...e,kind:'PROVISIONAL',price:102},sessions,bars)[1].ret,r[1].ret);
});
test('missing day never shifts horizon',()=>assert.equal(outcomes({day:sessions[0],price:100,kind:'CONFIRMED'},sessions,bars.slice(1))[1].status,'MISSING'));
test('discontinuity and duplicate rejection',()=>{
 const e={day:sessions[0],price:100,kind:'CONFIRMED'};
 assert.equal(outcomes(e,sessions,[{...bars[0],open:150,high:160,close:155}])[0].status,'REVIEW');
 assert.throws(()=>outcomes(e,sessions,[bars[0],bars[0]]));
});


import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {captureStart,trackConfirmed,summarize} from './env20-f-outcome-runner.mjs';
import {freezeProvisional} from './env20-f-provisional-capture.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
function sqlite(){
 const sql=new DatabaseSync(':memory:');
 return {sql,execute:async({sql:query,args=[]})=>{
   const s=sql.prepare(query);return {rows:/^SELECT/i.test(query)?s.all(...args):(s.run(...args),[])};
 }};
}
function audited(db,day,close=105){
 db.sql.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?,?,?)').run(day,1700,'KRX_TEST', 'a'.repeat(64));
 db.sql.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?)').run(day,'000001',100,110,95,close);
 db.sql.prepare("WITH RECURSIVE nums(n) AS (SELECT 2 UNION ALL SELECT n+1 FROM nums WHERE n<1700) INSERT INTO blue_eod_daily_v1 SELECT ?,printf('%06d',n),100,110,95,105 FROM nums").run(day);
}
function capture(db){
 const d=sessions[0],r={day:d,code:'000001',close:100,chart_risk:false,market_risk:false,state:'CLEAR'};
 const raw=JSON.stringify({day:d,rows:[r]});
 db.sql.exec('CREATE TABLE blue_env20_f_capture_v1(day TEXT PRIMARY KEY,payload_json TEXT,payload_sha256 TEXT)');
 db.sql.prepare('INSERT INTO blue_env20_f_capture_v1 VALUES(?,?,?)').run(d,raw,sha(raw));
}
function history(db){
 db.sql.exec('CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT,row_count INTEGER,source TEXT,day_sha256 TEXT); CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER)');
}
function plan(){
 return {cutoff:sessions.at(-1),calendar:{source:'KRX_KOSPI_KOSDAQ_INDEX_CALENDAR',start:'2026-12-01',cutoff:sessions.at(-1),sessions}};
}
test('whole missing audited session never shifts D+3; read-only leaves no table',async()=>{
 const db=sqlite();history(db);capture(db);audited(db,sessions[0]);audited(db,sessions[1]);audited(db,sessions[3]);
 assert.equal(await captureStart(db),sessions[0]);
 const r=await trackConfirmed(db,plan());
 assert.equal(r[0].status,'COMPLETE');
 assert.equal(r[1].status,'MISSING');
 assert.equal(r[1].end,sessions[3]);
 assert.equal(db.sql.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='blue_env20_f_outcome_v1'").get().n,0);
 assert.equal(summarize(r)['CONFIRMED:CLEAR:3'].missing,1);
 db.sql.close();
});
test('complete paths, frozen readback, separate provisional basis and statistics',async()=>{
 const db=sqlite();history(db);capture(db);sessions.forEach(d=>audited(db,d));
 const d=sessions[0],raw=JSON.stringify({day:d,code:'000001',close:102,chart_risk:true,market_risk:null,state:'RISK',observed_at:d+'T03:00:00Z'});
 db.sql.exec('CREATE TABLE blue_env20_f_provisional_capture_v1(day TEXT,code TEXT,payload_json TEXT,payload_sha256 TEXT)');
 db.sql.prepare('INSERT INTO blue_env20_f_provisional_capture_v1 VALUES(?,?,?,?)').run(d,'000001',raw,sha(raw));
 const res=await trackConfirmed(db,{...plan(),apply:true});
 assert.equal(res.filter(r=>r.status==='COMPLETE').length,4);
 assert.notEqual(res[0].ret,res[5].ret);
 assert.equal(db.sql.prepare('SELECT COUNT(*) n FROM blue_env20_f_outcome_v1').get().n,4);
 await trackConfirmed(db,{...plan(),apply:true});
 db.sql.exec("UPDATE blue_env20_f_outcome_v1 SET payload_sha256='bad'");
 await assert.rejects(trackConfirmed(db,{...plan(),apply:true}),/F_OUTCOME_CONFLICT/);
 db.sql.close();
});
test('capture hash and missing calendar proof fail closed',async()=>{
 const db=sqlite();history(db);capture(db);audited(db,sessions[0]);
 await assert.rejects(trackConfirmed(db,{cutoff:sessions[3]}),/F_CALENDAR_PROOF/);
 db.sql.exec("UPDATE blue_env20_f_capture_v1 SET payload_sha256='bad'");
 await assert.rejects(trackConfirmed(db,plan()),/F_CAPTURE_HASH/);
 db.sql.close();
});
test('freeze only first published provisional record and block bad readback',async()=>{
 const db=sqlite(),day='2026-12-17',code='000001',now=new Date(day+'T06:00:00Z');
 db.sql.exec('CREATE TABLE blue_provisional_pattern_head_v1(trade_day TEXT,snapshot_id TEXT,row_count INTEGER,metadata_json TEXT); CREATE TABLE blue_provisional_pattern_rows_v1(snapshot_id TEXT,code TEXT,record_json TEXT,row_sha256 TEXT)');
 const snap=(id,close,observed_at)=>{
  const f={day,observed_at,basis:'KIS_PROVISIONAL',amount_ratio20_exact:.75,chart_risk:true,market_risk:null,state:'RISK'};
  const raw=JSON.stringify({date:day,code,close,source:'KIS_PROVISIONAL',signals:'ENV20_LOWER_TOUCH',provisional:true,pattern_confirmed:false,observed_at_utc:observed_at,env20_f_observation_v1:f});
  db.sql.exec('DELETE FROM blue_provisional_pattern_head_v1');
  db.sql.prepare('INSERT INTO blue_provisional_pattern_head_v1 VALUES(?,?,?,?)').run(day,id,1,'{}');
  db.sql.prepare('INSERT INTO blue_provisional_pattern_rows_v1 VALUES(?,?,?,?)').run(id,code,raw,sha(raw));
  return {day,id,metadata:'{}',rows:[{code,raw,hash:sha(raw)}]};
 };
 const a=snap('a'.repeat(64),100,day+'T03:00:00Z');
 assert.equal((await freezeProvisional(db,a,{now})).inserted,1);
 assert.equal((await freezeProvisional(db,a,{now})).retained,1);
 const b=snap('b'.repeat(64),103,day+'T04:00:00Z');
 assert.equal((await freezeProvisional(db,b,{now})).retained,1);
 assert.equal(JSON.parse(db.sql.prepare('SELECT payload_json FROM blue_env20_f_provisional_capture_v1').get().payload_json).close,100);
 db.sql.exec("UPDATE blue_provisional_pattern_rows_v1 SET row_sha256='bad'");
 await assert.rejects(freezeProvisional(db,b,{now}),/F_PROVISIONAL_READBACK/);
 db.sql.close();
});
