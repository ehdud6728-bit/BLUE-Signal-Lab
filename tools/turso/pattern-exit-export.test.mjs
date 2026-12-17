import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {exportPatternExitSource} from './pattern-exit-export.mjs';

function fixture({missing=false,badHash=false,researchMismatch=false,marketJump=false,universe=1700,allSignals=false}={}){
  const db=new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE blue_eod_ingest_audit_v1 (
    trade_day TEXT,row_count INTEGER,source TEXT,day_sha256 TEXT);
    CREATE TABLE blue_eod_daily_v1 (
    trade_day TEXT,code TEXT,market TEXT,name TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,amount INTEGER,PRIMARY KEY(trade_day,code));
    CREATE TABLE blue_research_signal_audit_v1 (
    trade_day TEXT,row_count INTEGER,observed_stocks INTEGER,
    signal_events INTEGER,source_payload_sha256 TEXT);
    CREATE TABLE blue_research_signals_v1 (
    trade_day TEXT,code TEXT,signal_names TEXT,source_payload_sha256 TEXT);`);
  const rows=db.prepare('INSERT INTO blue_eod_daily_v1 VALUES (?,?,?,?,?,?,?,?,?)');
  const audit=db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES (?,?,?,?)');
  const researchAudit=db.prepare('INSERT INTO blue_research_signal_audit_v1 VALUES (?,?,?,?,?)');
  const signal=db.prepare('INSERT INTO blue_research_signals_v1 VALUES (?,?,?,?)');
  for(const [idx,day] of ['2026-11-18','2026-11-19'].entries()){
    audit.run(day,universe,'KRX_PYKRX_EXACT_DAY_VERIFIED','a'.repeat(64));
    researchAudit.run(day,allSignals?universe:1,researchMismatch&&idx?1800:universe,allSignals?universe:1,'b'.repeat(64));
    if(!allSignals)signal.run(day,idx?'000002':'000001','BB20',badHash?'c'.repeat(64):'b'.repeat(64));
    for(let i=1;i<=universe-(missing&&idx?1:0);i++){
      if(allSignals)signal.run(day,String(i).padStart(6,'0'),'BB20','b'.repeat(64));
      rows.run(day,String(i).padStart(6,'0'),i%2?'KOSPI':'KOSDAQ',`테스트종목${i}`,
        100,104,98,marketJump&&idx?102:101,1000000);
    }
  }
  const calls=[],pages=[];
  return {client:{async execute(cmd){const sql=typeof cmd==='string'?cmd:cmd.sql;
    const args=typeof cmd==='string'?[]:cmd.args;
    calls.push(sql);
    if(sql.includes('e.code>?'))pages.push(args);
    assert.match(sql.trim(),/^(?:SELECT|WITH)\b/i);
    return {rows:db.prepare(sql).all(...args)};
  }},calls,pages,db,close(){db.close();}};
}

test('plan makes no SQL calls or external writes',async()=>{
  assert.deepEqual(await exportPatternExitSource(null,{mode:'plan',sessions:500}),{
    status:'PLAN_ONLY',storage:'TURSO',turso_sql_queries:0,d1_sql_queries:0,
    requested_sessions:500});
});

test('audited EOD, hashes and matched signal rows make a bounded read-only study source',async()=>{
  const db=fixture();
  const x=await exportPatternExitSource(db.client,{mode:'study',sessions:5});
  assert.equal(x.format,'BLUE_TURSO_EXIT_SOURCE_V1');
  assert.equal(x.eod_days.length,2);
  assert.equal(x.signals.length,2);
  assert.equal(x.bars.length,4);
  assert.equal(x.bars[0].market,'KOSPI');
  assert.equal(x.bars[0].amount,1000000);
  assert.deepEqual(x.signals.map(s=>s.stock_name_at_signal),['테스트종목1','테스트종목2']);
  assert.equal(x.market_breadth_by_day.length,6);
  const second=x.market_breadth_by_day.find(x=>x.day==='2026-11-19'&&x.scope==='ALL');
  assert.deepEqual({universe:second.universe,matched1:second.matched1,
    up1:second.up1,down1:second.down1,matched5:second.matched5},
    {universe:1700,matched1:1700,up1:0,down1:0,matched5:0});
  assert.equal(x.audits_readback_verified,true);
  assert.equal(x.trading_calendar_verified,false);
  assert.equal(x.corporate_actions_verified,false);
  assert.ok(db.calls.length>=4);
  assert.ok(db.calls.every(sql=>!sql.includes('UPDATE ')&&!sql.includes('DELETE ')));
  db.close();
});

test('row count mismatches and mismatching research source hash refuse to export',async()=>{
  for(const options of [{missing:true},{badHash:true}]){
    const db=fixture(options);
    await assert.rejects(()=>exportPatternExitSource(db.client,{mode:'study',sessions:5}),
      /EXIT_EXPORT_(?:INCOMPLETE_EOD|UNVERIFIED_SIGNAL)/);
    db.close();
  }
});

test('whole-market and exchange breadth distinguish rising from flat audited closes',async()=>{
  const db=fixture({marketJump:true});
  const x=await exportPatternExitSource(db.client,{mode:'study',sessions:5});
  const get=scope=>x.market_breadth_by_day.find(r=>
    r.day==='2026-11-19'&&r.scope===scope);
  assert.deepEqual([get('ALL').up1,get('ALL').down1,get('ALL').matched1],
    [1700,0,1700]);
  assert.equal(get('KOSPI').up1,850);
  assert.equal(get('KOSDAQ').up1,850);
  assert.equal(get('ALL').matched5,0); // no fabricated five-day history
  assert.ok(db.calls.every(sql=>sql.trim().startsWith('SELECT')||
    sql.trim().startsWith('WITH')));
  db.close();
});

test('excludes historical partial-universe signal days, while retaining their verified future KRX bars',async()=>{
  const db=fixture({researchMismatch:true});
  const x=await exportPatternExitSource(db.client,{mode:'study',sessions:5});
  assert.deepEqual(x.research_excluded_days,[{
    day:'2026-11-19',reason:'RESEARCH_UNIVERSE_EOD_COUNT_MISMATCH',
    observed_stocks:1800,eod_stocks:1700,
  }]);
  assert.equal(x.research_audited_days,1);
  assert.deepEqual(x.signals.map(s=>s.day),['2026-11-18']);
  assert.equal(x.eod_days.length,2);
  assert.equal(x.bars.length,2); // November 19 remains an EOD observation for November 18 signals.
  assert.ok(db.calls.every(sql=>sql.trim().startsWith('SELECT')||
    sql.trim().startsWith('WITH')));
  db.close();
});

test('rejects unsupported windows without opening a database',async()=>{
  await assert.rejects(()=>exportPatternExitSource(null,{sessions:100,mode:'study'}),
    /INVALID_EXIT_EXPORT_MODE/);
});

test('indexed day cursor matches legacy candidate SQL across dense multi-page days without rescanning prefixes',async()=>{
 const f=fixture({universe:4101,allSignals:true});
 try{
  const x=await exportPatternExitSource(f.client,{mode:'study',sessions:5});
  const legacy=f.db.prepare(`SELECT e.trade_day AS day,e.code,e.market,e.open,e.high,e.low,e.close,e.amount
     FROM blue_eod_daily_v1 e WHERE e.trade_day BETWEEN ? AND ? AND e.code IN
     (SELECT DISTINCT s.code FROM blue_research_signals_v1 s WHERE s.trade_day IN (?,?))
     ORDER BY e.trade_day,e.code`).all('2026-11-18','2026-11-19','2026-11-18','2026-11-19').map(r=>({...r}));
  assert.deepEqual(x.bars,legacy);assert.equal(x.bars.length,8202);
  assert.deepEqual(f.pages.map(a=>a.slice(0,2)),[
    ['2026-11-18',''],['2026-11-18','002000'],['2026-11-18','004000'],
    ['2026-11-19',''],['2026-11-19','002000'],['2026-11-19','004000']]);
  assert.ok(f.calls.every(sql=>!sql.includes('OFFSET')));
  const plan=f.db.prepare('EXPLAIN QUERY PLAN SELECT code,close FROM blue_eod_daily_v1 WHERE trade_day=? AND code>? ORDER BY code LIMIT ?').all('2026-11-18','002000',2000);
  assert.ok(plan.some(r=>/SEARCH.*trade_day=\? AND code>\?/.test(r.detail)));
 }finally{f.close();}
});
test('day cursor fails closed on duplicate or missing rows in a page',async()=>{
 for(const corrupt of ['duplicate','missing']){
  const f=fixture({universe:2101});
  try{
   let changed=false;
   const client={async execute(cmd){const r=await f.client.execute(cmd);
    if(!changed&&typeof cmd!=='string'&&cmd.sql.includes('e.code>?')){
     changed=true;
     if(corrupt==='duplicate')r.rows[1]=r.rows[0];else r.rows.pop();
    }
    return r;
   }};
   await assert.rejects(()=>exportPatternExitSource(client,{mode:'study',sessions:5}),/EXIT_EXPORT_(?:BAD_BAR_KEY|INCOMPLETE_EOD)/);
  }finally{f.close();}
 }
});

test('single pass breadth exactly matches previous SQL on seven audited sessions, missing issuers, and market changes',async()=>{
 const f=fixture({marketJump:true});
 try{
  const days=['2026-11-20','2026-11-23','2026-11-24','2026-11-25','2026-11-26'];
  const audit=f.db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES (?,?,?,?)');
  const copy=f.db.prepare('INSERT INTO blue_eod_daily_v1 SELECT ?,code,market,name,open,high,low,close+?,amount FROM blue_eod_daily_v1 WHERE trade_day=?');
  for(const [i,day] of days.entries()){audit.run(day,1700,'KRX_PYKRX_EXACT_DAY_VERIFIED','a'.repeat(64));copy.run(day,i%3-1,'2026-11-19');}
  f.db.exec("UPDATE blue_eod_daily_v1 SET code='001701' WHERE trade_day='2026-11-24' AND code='001700'; UPDATE blue_eod_daily_v1 SET market='KOSDAQ' WHERE trade_day='2026-11-25' AND code='000001'");
  const expected=f.db.prepare(`WITH ordered AS (
      SELECT trade_day,
        LAG(trade_day,1) OVER (ORDER BY trade_day) AS prior1,
        LAG(trade_day,5) OVER (ORDER BY trade_day) AS prior5
      FROM blue_eod_ingest_audit_v1 WHERE trade_day BETWEEN ? AND ?
    ), priced AS (
      SELECT o.trade_day AS day,e.market,e.close AS current_close,
        p1.close AS prev1,p5.close AS prev5
      FROM ordered o JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day
      LEFT JOIN blue_eod_daily_v1 p1 ON p1.trade_day=o.prior1 AND p1.code=e.code
      LEFT JOIN blue_eod_daily_v1 p5 ON p5.trade_day=o.prior5 AND p5.code=e.code
    ), scoped AS (
      SELECT day,'ALL' AS scope,current_close,prev1,prev5 FROM priced
      UNION ALL
      SELECT day,market AS scope,current_close,prev1,prev5 FROM priced
    ) SELECT day,scope,COUNT(*) AS universe,
      SUM(CASE WHEN current_close<=0 THEN 1 ELSE 0 END) AS invalid_prices,
      SUM(CASE WHEN prev1>0 THEN 1 ELSE 0 END) AS matched1,
      SUM(CASE WHEN prev1>0 AND current_close>prev1 THEN 1 ELSE 0 END) AS up1,
      SUM(CASE WHEN prev1>0 AND current_close<prev1 THEN 1 ELSE 0 END) AS down1,
      SUM(CASE WHEN prev5>0 THEN 1 ELSE 0 END) AS matched5,
      SUM(CASE WHEN prev5>0 AND current_close>prev5 THEN 1 ELSE 0 END) AS up5,
      SUM(CASE WHEN prev5>0 AND current_close<prev5 THEN 1 ELSE 0 END) AS down5
    FROM scoped GROUP BY day,scope ORDER BY day,scope`).all('2026-11-18','2026-11-26').map(({invalid_prices,...rest})=>{assert.equal(invalid_prices,0);return {...rest};});
  const result=await exportPatternExitSource(f.client,{mode:'study',sessions:10});
  assert.deepEqual(result.market_breadth_by_day,expected);
  assert.equal(result.eod_days.length,7);
  assert.equal(result.market_breadth_by_day.find(x=>x.day==='2026-11-25'&&x.scope==='ALL').matched5,1700);
  assert.ok(f.calls.every(sql=>!sql.includes('LAG(')&&!sql.includes('FROM scoped')));
  assert.equal(f.pages.length,7);
 }finally{f.close();}
});
test('breadth remains complete when there are no eligible signals; invalid unselected closes fail closed',async()=>{
 const f=fixture();
 try{
  f.db.exec('DELETE FROM blue_research_signals_v1; UPDATE blue_research_signal_audit_v1 SET row_count=0,signal_events=0');
  const result=await exportPatternExitSource(f.client,{mode:'study',sessions:5});
  assert.equal(result.bars.length,0);assert.equal(result.market_breadth_by_day.length,6);
  f.db.exec("UPDATE blue_eod_daily_v1 SET close=0 WHERE trade_day='2026-11-19' AND code='001700'");
  await assert.rejects(()=>exportPatternExitSource(f.client,{mode:'study',sessions:5}),/EXIT_EXPORT_BAD_MARKET_BREADTH/);
 }finally{f.close();}
});

test('automatic exact-date guard avoids expensive reads on stale EOD or missing target signals',async()=>{
 const a=fixture();try{
  const expected={day:'2026-11-18',hash:'a'.repeat(64),rows:1700};
  assert.equal((await exportPatternExitSource(a.client,{mode:'study',sessions:5,expected})).status,'WAIT_EXACT_EOD_TARGET');
  assert.equal(a.calls.length,1);
  await assert.rejects(()=>exportPatternExitSource(a.client,{mode:'study',sessions:5,expected:{...expected,day:'2026-11-19',hash:'c'.repeat(64)}}),/TARGET_RECEIPT_MISMATCH/);
 }finally{a.close()}
 const b=fixture({researchMismatch:true});try{
  const result=await exportPatternExitSource(b.client,{mode:'study',sessions:5,expected:{day:'2026-11-19',hash:'a'.repeat(64),rows:1700}});
  assert.equal(result.status,'WAIT_EXACT_SIGNAL_AUDIT');assert.equal(b.calls.length,2);assert.equal(b.pages.length,0);
 }finally{b.close()}
 const c=fixture();try{
  const expected={day:'2026-11-19',hash:'a'.repeat(64),rows:1700};
  const result=await exportPatternExitSource(c.client,{mode:'study',sessions:5,expected});
  assert.equal(result.asof_day,expected.day);assert.equal(result.research_audited_dates.at(-1),expected.day);
 }finally{c.close()}
});
