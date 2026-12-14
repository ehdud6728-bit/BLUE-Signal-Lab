import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {pathOutcome,candle,labelPatterns,dedup,study,summarize} from './rotation-pattern-research.mjs';
const b=(open=10000,high=10500,low=9700,close=10100,amount=100)=>({open,high,low,close,amount});
test('D20 path: same-day ambiguity, prior loss, exact threshold, missing, pending and gaps',()=>{
 assert.equal(pathOutcome([b(10000,11525,9500,11000)],1).state,'STABLE');
 assert.equal(pathOutcome([b(10000,11525,9499,11000)],1).state,'AMBIGUOUS');
 assert.equal(pathOutcome([b(10000,10500,9499,10000),b(10000,11525,9800,11200)],2).state,'AFTER_DROP');
 assert.equal(pathOutcome([b(10000,11524,9500,11000)],1).state,'MISS');
 assert.equal(pathOutcome([b()],2).status,'PENDING');
 assert.equal(pathOutcome([b(),undefined],2).status,'MISSING');
 assert.equal(pathOutcome([b(),b(16000,17000,15500,16500)],2).status,'SUSPICIOUS_GAP');
});
test('AI candle detail is source formula, turnover excludes current day',()=>{
 const d=b(10000,11000,9000,10800,49),prior=Array.from({length:20},()=>b(11000,11200,10000,11000,100));
 assert.equal(candle(d),'BULL');
 const labels=labelPatterns(['ENV20_LOWER_TOUCH'],d,prior);
 for(const k of ['BODY_30_50','NEGATIVE','AMOUNT_10|LT_0_5','AMOUNT_20|LT_0_5'])assert.ok(labels.includes('ENV20_LOWER_TOUCH|BULL|'+k));
 assert.ok(!labelPatterns(['ENV20_LOWER_TOUCH'],{...d,amount:50},prior).some(x=>x.includes('AMOUNT')));
 assert.equal(labelPatterns(null,d,prior),null);
});
test('pooled receipts dedup and cross-sector role conflict are separate',()=>{
 const row={recorded_day:'2026-11-25',source_day:'2026-11-25',market:'KOSPI',code:'000001',role:'LEADER',labels:['ENV20']};
 assert.equal(dedup([row,{...row,sector_code:'0002'}]).rows.length,1);
 assert.equal(dedup([row,{...row,role:'FOLLOWER'}]).conflicts,1);
});
test('SQLite read-only archived receipt, exact anchor, audited signal and no future data',async()=>{
 const db=new DatabaseSync(':memory:');
 const calendar=Array.from({length:24},(_,i)=>new Date(Date.UTC(2026,9,i+1)).toISOString().slice(0,10)),d=calendar[0],at=d+'T08:00:00Z',now=new Date(calendar.at(-1)+'T08:00:00Z');
 const raw=JSON.stringify({schema:'BLUE_ROTATION_LEADERS_V1',receipt_day:d,day:d,observed_at_utc:at,mapping_status:'COMPLETE',signal_status:'AUDITED',markets:[{market:'KOSPI',groups:[{code:'0002',name:'fixture',entry:'NEW_ENTRY',leaders:[{code:'000001',name:'fixture',close:10000,signals:['ENV20']}],followers:[{code:'000002',name:'fixture2',close:10000,signals:[]}]}]},{market:'KOSDAQ',groups:[]}]});
 const digest=createHash('sha256').update(raw).digest('hex'),source='a'.repeat(64);
 try{
  db.exec('CREATE TABLE blue_rotation_observations_v1(receipt_day TEXT,source_observed_at TEXT,payload_json TEXT,payload_sha256 TEXT,recorded_at TEXT);CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,source TEXT,day_sha256 TEXT);CREATE TABLE blue_eod_daily_v1(trade_day TEXT,market TEXT,code TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,amount INTEGER,PRIMARY KEY(trade_day,code));CREATE TABLE blue_research_signal_audit_v1(trade_day TEXT,row_count INTEGER,observed_stocks INTEGER,source_payload_sha256 TEXT);CREATE TABLE blue_research_signals_v1(trade_day TEXT,code TEXT,source_payload_sha256 TEXT,close_price INTEGER,signal_names TEXT)');
  db.prepare('INSERT INTO blue_rotation_observations_v1 VALUES(?,?,?,?,?)').run(d,at,raw,digest,at);
  db.prepare('INSERT INTO blue_research_signal_audit_v1 VALUES(?,?,?,?)').run(d,1,1700,source);
  db.prepare('INSERT INTO blue_research_signals_v1 VALUES(?,?,?,?,?)').run(d,'000001',source,10000,'ENV20');
  const put=db.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?,?)'),audit=db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?,?,?)');
  for(const t of calendar){
   if(t===calendar[22])continue; // an unused later audited-date hole
   audit.run(t,1700,'KRX_OPENAPI_EXACT_DAY_VERIFIED',source);
   for(let i=1;i<=1700;i++)put.run(t,'KOSPI',String(i).padStart(6,'0'),10000,t===calendar[1]&&i===1?11600:10500,9700,10000,100);
  }
  const readOnly={execute:async({sql,args})=>{assert.match(sql,/^SELECT /);return {rows:db.prepare(sql).all(...args)}}};
  const r=await study(readOnly,calendar,now);
  assert.equal(r.writes,0);assert.equal(r.archived_receipts,1);assert.equal(r.group_observations,2);assert.equal(r.unknown_signal,0);
  assert.equal(r.reports.find(x=>x.role==='LEADER'&&x.pattern==='ENV20'&&x.h===20).stable15_pct,100);
  assert.equal(r.reports.find(x=>x.role==='FOLLOWER'&&x.pattern==='NO_TECH'&&x.h===20).hit15_pct,0);
  assert.deepEqual(r.missing_calendar_days,[calendar[22]]);
  const extended=await study(readOnly,calendar,now,{long:true});
  assert.equal(extended.writes,0);
  assert.deepEqual(extended.reports,r.reports);
  assert.equal(extended.long_research.coverage.aligned,2);
  assert.equal(extended.long_research.coverage.aligned_history_known,0);
  assert.equal(extended.long_research.reports.find(x=>x.cohort==='ALIGNED'&&x.role==='LEADER'&&x.group==='ALL'&&x.h===20).observed,1);
  assert.equal(extended.long_research.reports.find(x=>x.cohort==='ALIGNED'&&x.role==='LEADER'&&x.group==='ALL'&&x.h===60).pending,1);
  // A receipt made one session later must not count the pre-recording spike.
  const later=calendar[1],laterAt=later+'T08:00:00Z',delayedRaw=JSON.stringify({...JSON.parse(raw),receipt_day:later,observed_at_utc:laterAt});
  db.prepare('UPDATE blue_rotation_observations_v1 SET receipt_day=?,source_observed_at=?,recorded_at=?,payload_json=?,payload_sha256=?').run(later,laterAt,laterAt,delayedRaw,createHash('sha256').update(delayedRaw).digest('hex'));
  const delayed=await study(readOnly,calendar,now);
  assert.equal(delayed.status,'NO_ALIGNED_COHORT');assert.equal(delayed.stale_candidates_excluded,2);assert.equal(delayed.delayed_cohort.group_observations,2);
  assert.equal(delayed.delayed_cohort.reports.find(x=>x.role==='LEADER'&&x.pattern==='ENV20'&&x.h===20).hit15_pct,0);
  assert.deepEqual(delayed.delayed_cohort.source_delay_sessions,[1]);
  db.prepare('UPDATE blue_rotation_observations_v1 SET receipt_day=?,source_observed_at=?,recorded_at=?,payload_json=?,payload_sha256=?').run(d,at,at,raw,digest);
  db.prepare('DELETE FROM blue_eod_ingest_audit_v1 WHERE trade_day=?').run(calendar[2]);
  const missing=await study(readOnly,calendar,now);assert.equal(missing.reports.find(x=>x.role==='LEADER'&&x.pattern==='ENV20'&&x.h===20).missing,1);
  db.prepare('UPDATE blue_research_signal_audit_v1 SET observed_stocks=1699').run();
  assert.equal((await study(readOnly,calendar,now)).unknown_signal,2);
 }finally{db.close()}
});
