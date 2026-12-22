import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {VERSION,TABLE,run,summary,pathState,classifyDiscovery,observe,targetDay} from './env20-p2-forward.mjs';
const days=Array.from({length:75},(_,i)=>new Date(Date.UTC(2026,10,12+i)).toISOString().slice(0,10)); // synthetic labels only
const at=40, d0=days[at],code='000001',h='a'.repeat(64);
const clock=d=>new Date(d+'T13:45:00Z');
const calendar=d=>({source:'KRX_KOSPI_KOSDAQ_INDEX_CALENDAR',cutoff:d,start:days[0],sessions:days.filter(x=>x<=d)});
const values=[10000,10400,11000,10500,10400,10700,11200,11100,11400,11200,11000,10800,10900,11000,11100,10900];
function fixture({duplicate=false,missing=false}={}){
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,source TEXT,day_sha256 TEXT); CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,market TEXT,name TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,volume INTEGER,amount INTEGER,PRIMARY KEY(trade_day,code)); CREATE TABLE blue_research_signals_v1(trade_day TEXT,code TEXT,signal_names TEXT,source_payload_sha256 TEXT); CREATE TABLE blue_research_signal_audit_v1(trade_day TEXT,row_count INTEGER,observed_stocks INTEGER,signal_events INTEGER,source_payload_sha256 TEXT);');
 sql.exec('BEGIN');
 for(let i=0;i<days.length;i++){
  const day=days[i],close=values[i-at]??10000,open=i===at+5?10400:i===at+6?10700:close,high=Math.max(close,open)+100,low=Math.min(close,open)-100,amt=i===at||duplicate&&i===at+1?750:1000;
  sql.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?,?,?)').run(day,1700,'KRX_FIXTURE',h);
  sql.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?,?,?,?)').run(day,code,'KOSPI','fixture',open,high,low,close,i===at+5?150:100,amt);
  sql.prepare("WITH RECURSIVE nums(n) AS (SELECT 2 UNION ALL SELECT n+1 FROM nums WHERE n<1700) INSERT INTO blue_eod_daily_v1 SELECT ?,printf('%06d',n),'KOSPI','fixture',10000,10100,9900,10000,100,1000 FROM nums").run(day);
  const signal=i===at||duplicate&&i===at+1?1:0;
  if(signal)sql.prepare('INSERT INTO blue_research_signals_v1 VALUES(?,?,?,?)').run(day,code,'ENV20_LOWER_TOUCH',h);
  sql.prepare('INSERT INTO blue_research_signal_audit_v1 VALUES(?,?,?,?,?)').run(day,signal,1700,signal,h);
 }
 sql.exec('COMMIT');
 if(missing)sql.prepare('DELETE FROM blue_eod_daily_v1 WHERE trade_day=? AND code=?').run(days[at-5],code);
 const writes=[];
 return {sql,writes,execute:async({sql:s,args=[]})=>{const st=sql.prepare(s);
 if(/^SELECT/i.test(s))return {rows:st.all(...args)};
 writes.push(s);st.run(...args);return {rows:[]};}};
}
async function cap(db,i){const d=days[i];return run(db,{mode:'capture',target:d,calendar:calendar(d),now:clock(d)});}
test('path chronology +3% / -3% exact boundaries; no future D0 filtering',()=>{
 const b=[100,103,107,103,100].map((close,i)=>({close,day:days[i]}));assert.equal(pathState(b).p2,3);assert.equal(pathState(b.slice(0,3)).stage,'WAIT_P2');
 assert.equal(pathState([{close:100,day:days[0]}]).stage,'WAIT_FIRST_WAVE');
});
test('preview reads confirmed actual fixture, does not create/write ledger',async()=>{const db=fixture();const d=days[at+5],r=await run(db,{mode:'preview',target:d,calendar:calendar(d),now:clock(d)});const s=summary(r);
 assert.equal(s.decisions.CONFIRM,1);assert.equal(s.prospective,false);assert.equal(r.payload.preview_charts.length,1);assert.equal(r.payload.preview_charts[0].bars.length,26);assert.equal(r.payload.preview_charts[0].bars.at(-1).day,d);assert.equal(db.writes.length,0);assert.equal(s.current_discoveries.TARGET,undefined);db.sql.close();});
test('strict same-day, freeze D0 and P2+2 confirmation, next open and exact endpoints',async()=>{
 const db=fixture();const a=await cap(db,at);assert.equal(a.payload.discoveries[0].status,'TARGET');assert.equal(a.payload.observations[0].stage,'WAIT_FIRST_WAVE');const replay=await cap(db,at);assert.equal(replay.retained,true);
 const p=await cap(db,at+3);assert.equal(p.payload.observations[0].stage,'P2');
 const c=await cap(db,at+5);assert.equal(c.payload.observations[0].decision,'CONFIRM');assert.equal(c.payload.observations[0].features.above_high2,true);
 const o=await cap(db,at+8);assert.equal(o.payload.outcomes.length,1);assert.equal(o.payload.outcomes[0].entry,10700);assert.equal(o.payload.outcomes[0].end_close,11400);assert.equal(o.payload.outcomes[0].horizon,'P2_PLUS5');assert.ok(Math.abs(o.payload.outcomes[0].ret-100*(11400/10700-1))<1e-10);
 const q=await cap(db,at+15);assert.equal(q.payload.outcomes.length,1);assert.equal(q.payload.outcomes[0].horizon,'D0_PLUS15');
 assert.equal(db.sql.prepare('SELECT COUNT(*) n FROM '+TABLE).get().n,5);assert.ok(db.writes.every(s=>s.includes(TABLE)));db.sql.close();
});
test('capture disallows retrospective clock and pre-close',async()=>{const db=fixture();await assert.rejects(run(db,{mode:'capture',target:d0,calendar:calendar(d0),now:clock(days[at+1])}),/P2_CAPTURE_CLOCK/);await assert.rejects(run(db,{mode:'capture',target:d0,calendar:calendar(d0),now:new Date(d0+'T00:00:00Z')}),/P2_CAPTURE_CLOCK/);assert.equal(db.writes.length,0);db.sql.close();});
test('missing exact audited history -> UNKNOWN, not zero or exclusion as valid',async()=>{const db=fixture({missing:true});const r=await cap(db,at);assert.equal(r.payload.discoveries[0].status,'UNKNOWN_HISTORY');assert.equal(r.payload.observations.length,0);db.sql.close();});
test('no legacy D0 capture means no retroactive decision',async()=>{const db=fixture();const r=await cap(db,at+5);assert.equal(r.payload.observations.length,0);assert.equal(r.payload.outcomes.length,0);db.sql.close();});
test('revised D0 evidence prevents later decision',async()=>{const db=fixture();await cap(db,at);db.sql.prepare('UPDATE blue_eod_daily_v1 SET amount=760 WHERE trade_day=? AND code=?').run(d0,code);const r=await cap(db,at+5);assert.equal(r.payload.observations[0].stage,'SOURCE_CHANGED_OR_MISSING');assert.equal(r.payload.outcomes.length,0);db.sql.close();});
test('corruption and missing signal receipts fail closed',async()=>{const db=fixture();await cap(db,at);db.sql.prepare('UPDATE '+TABLE+' SET payload_sha256=?').run('b'.repeat(64));await assert.rejects(cap(db,at+5),/P2_LEDGER_HASH/);db.sql.close();const d=fixture();d.sql.prepare('DELETE FROM blue_research_signal_audit_v1 WHERE trade_day=?').run(d0);await assert.rejects(cap(d,at),/P2_CURRENT_SIGNAL_AUDIT/);assert.equal(d.writes.length,0);d.sql.close();});
test('outcome can be observed late only from immutable decision, exact horizon not shifted',async()=>{const db=fixture();await cap(db,at);await cap(db,at+5);const r=await cap(db,at+10);assert.equal(r.payload.outcomes[0].end,days[at+8]);assert.equal(r.payload.outcomes[0].observed,days[at+10]);db.sql.close();});

test('D0+15 missed session allows exact late outcome through D0+20; expired paths not reclassified',async()=>{const db=fixture();await cap(db,at);await cap(db,at+5);const r=await cap(db,at+17);assert.equal(r.payload.observations.length,0);assert.equal(r.payload.outcomes.length,2);assert.equal(r.payload.outcomes.find(x=>x.horizon==='D0_PLUS15').end,days[at+15]);assert.equal(summary(r).recent_capture_cohorts.CONFIRM.D0_PLUS15.complete,1);db.sql.close();});
