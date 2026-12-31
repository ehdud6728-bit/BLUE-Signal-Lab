import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {InvalidResearchQuery,tursoResearchDates,tursoResearchSearch,tursoResearchChart,
  tursoResearchCoverage,tursoPatternPulse,tursoExitStudyReport} from '../worker/src/turso-research.ts';

import {RECENT_ASOF,RECENT_RECOMMENDATIONS} from '../web/src/recent-pattern-data.ts';
import {matchedRecent,AUDITED_CONTEXT_MARKER,needsAuditedContext} from '../web/src/recent-match.ts';
import {contextTags} from '../worker/src/audited-ai-context.ts';
import {caseParams} from '../web/src/ai-case-selection.ts';
import {privateAiCases,InvalidAiCaseQuery} from '../worker/src/turso-private-ai-cases.ts';
import {persist} from '../tools/turso/private-ai-short-cases.mjs';
import {exploratorySearchTip} from '../web/src/exploratory-search-tip.ts';
const nextDay=new Date(Date.parse(RECENT_ASOF+'T00:00:00Z')+86400000).toISOString().slice(0,10);
const env={TURSO_DATABASE_URL:'libsql://unit.invalid',TURSO_AUTH_TOKEN:'dummy'};
const day='2026-11-18';
function setup({partial=false,backendError=false,wrongSource=false,additionalDays=false,
  publishedReport=false,unsafeReport=false,pathReport=false,invalidPath=false,recentCandles=false,recentCandleDay=nextDay,exactContext=false,researchTips=false,rhythmCharts=false,largeUniverse=false}={}){
  const db=new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE blue_research_signal_audit_v1 (
    trade_day TEXT,row_count INT,observed_stocks INT,signal_events INT,source_payload_sha256 TEXT);
    CREATE TABLE blue_research_signals_v1 (
    trade_day TEXT,code TEXT,run_id TEXT,signal_names TEXT,close_price INT,
    row_sha256 TEXT,source_payload_sha256 TEXT,record_json TEXT);
    CREATE TABLE blue_eod_daily_v1 (trade_day TEXT,code TEXT,high INT,low INT,open INT,close INT);
    CREATE TABLE blue_eod_ingest_audit_v1 (trade_day TEXT,row_count INT);`);
  const candles=(price)=>Array.from({length:180},(_,i)=>{
    const t=new Date(Date.parse(day+'T00:00:00Z')+(i-179)*86400000).toISOString().slice(0,10);
    const c=i===179?price:price+Math.round(300*Math.sin(i*Math.PI/5)+3*(i-179));
    return {t,o:c,h:c+1,l:c-1,c,v:1000};
  });
  const make=(code,price,names,extras,up)=>JSON.stringify({trade_day:day,code,
    run_id:'blue_market_20261118',signal_names:names,close_price:price,
    supply_distance_pct:3.1,extras,chart:{version:'R10_CHART_V1',asof:day,bars:rhythmCharts?candles(price):[{t:day,c:price}]},
    stats:{setups:[{label:'반등 패턴',horizons:{'10':{n:4,up_pct:up,
      median_return_pct:3,mean_return_pct:4,cases:[{signal_day:'2026-10-15'}]}}}]}});
  const rows=[
    ['005930',10000,'BB20,ENV20_LOWER_TOUCH',{
      name:'삼성전자',traded_amount_krw:'200000000000',rsi_gc:'true',
      ma20:'1000',ma40:'2000',ma60:'3000',ma50_cross:'true',ma60_cross:true,ma112_cross:'true',amount_ratio20:'3.4'},75],
    ['000660',20000,'BB30',{
      name:'SK하이닉스',traded_amount_krw:'300000000000',amount_ratio20:'1.4'},40],
  ];
  db.prepare(`INSERT INTO blue_research_signal_audit_v1 VALUES (?,?,?,?,?)`)
    .run(day,2,2660,3,'abc');
  for(const [code,close,names,extras,up] of rows.slice(0,partial?1:2)){
    db.prepare(`INSERT INTO blue_research_signals_v1 VALUES (?,?,?,?,?,?,?,?)`)
      .run(day,code,'blue_market_20261118',names,close,'hash',wrongSource&&code==='000660'?'wrong':'abc',
        make(code,close,names,extras,up));
  }
  if(largeUniverse){
    for(let i=0;i<403;i++){
      const code=String(300000+i);
      db.prepare('INSERT INTO blue_research_signals_v1 VALUES (?,?,?,?,?,?,?,?)')
        .run(day,code,'blue_market_20261118','BB20',10000,'hash','abc',make(code,10000,'BB20',{},75));
      db.prepare('INSERT INTO blue_eod_daily_v1 VALUES (?,?,?,?,?,?)').run(day,code,10200,9800,9900,10000);
    }
    db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES (?,?)').run(day,2660);
    db.prepare('UPDATE blue_research_signal_audit_v1 SET row_count=? WHERE trade_day=?').run(405,day);
  }
  if(researchTips){
    const valid={diagnostic_status:'R08_RESEARCH_EOD',slow_12_5_5_last_gc:day};
    const cases=[
      {...valid,slow_12_5_5_gc:true},
      {...valid,slow_12_5_5_gc:1},
      {...valid,slow_12_5_5_gc:'True'},
      {...valid,slow_12_5_5_gc:'true'},
      {...valid,slow_12_5_5_gc:'1'},
      {...valid,slow_12_5_5_gc:'TRUE'},
      {...valid,slow_12_5_5_gc:false},
      {...valid,slow_12_5_5_gc:true,slow_12_5_5_last_gc:'2026-11-17'},
      {...valid,slow_12_5_5_gc:true,diagnostic_status:'NO_PRICE_HISTORY'},
      {slow_12_5_5_gc:true},
      {...valid,slow_12_5_5_gc:['true']},
      {...valid,slow_12_5_5_gc:'1.0'}
    ];
    for(const [i,extras] of cases.entries()){
      const code=String(100000+i).padStart(6,'0');
      db.prepare('INSERT INTO blue_research_signals_v1 VALUES (?,?,?,?,?,?,?,?)')
        .run(day,code,'blue_market_20261118','BB20',10000,'hash','abc',make(code,10000,'BB20',extras,75));
    }
    db.prepare('UPDATE blue_research_signal_audit_v1 SET row_count=? WHERE trade_day=?').run(2+cases.length,day);
  }
  if(additionalDays){
    const dates=['2026-11-17','2026-11-16','2026-11-13','2026-11-12',
      '2026-11-11','2026-11-10','2026-11-09','2026-11-06','2026-11-05'];
    for(const [i,tradeDay] of dates.entries()){
      const recent=i<4,names=recent?'BB20,BB30':'BB30';
      db.prepare('INSERT INTO blue_research_signal_audit_v1 VALUES (?,?,?,?,?)')
        .run(tradeDay,2,2660,recent?4:3,'abc');
      db.prepare('INSERT INTO blue_research_signals_v1 VALUES (?,?,?,?,?,?,?,?)')
        .run(tradeDay,'005930','blue_market_test','BB20,ENV20_LOWER_TOUCH',10000,'hash','abc','{}');
      db.prepare('INSERT INTO blue_research_signals_v1 VALUES (?,?,?,?,?,?,?,?)')
        .run(tradeDay,'000660','blue_market_test',names,20000,'hash','abc','{}');
    }
  }
  db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES (?,?)').run('2026-11-19',2660);
  db.prepare('INSERT INTO blue_eod_daily_v1 (trade_day,code,high,low) VALUES (?,?,?,?)').run('2026-11-19','005930',11100,9000);
  if(recentCandles){
    const d=recentCandleDay;
    const fixtures=[['000001',100,120,80,90,100],['000002',100,105,80,90,100],['000003',100,null,null,null,null],['000004',100,120,80,90,101]];
    db.prepare('INSERT INTO blue_research_signal_audit_v1 VALUES (?,?,?,?,?)').run(d,fixtures.length,2660,fixtures.length,'abc');
    db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES (?,?)').run(d,2660);
    for(const [code,price,h,l,o,c] of fixtures){
      const record=JSON.parse(make(code,price,'ENV20_LOWER_TOUCH',{recent_candle_match:'forged'},75));
      record.trade_day=d;record.chart.asof=d;record.chart.bars=[{t:d,c:price}];
      db.prepare('INSERT INTO blue_research_signals_v1 VALUES (?,?,?,?,?,?,?,?)').run(d,code,'blue_market_'+d.replaceAll('-',''),'ENV20_LOWER_TOUCH',price,'hash','abc',JSON.stringify(record));
      if(h!==null)db.prepare('INSERT INTO blue_eod_daily_v1 VALUES (?,?,?,?,?,?)').run(d,code,h,l,o,c);
    }
  }
  if(exactContext){
    // Complete synthetic 21 audited observation days, not an exchange-calendar proof.
    const d=recentCandleDay;
    db.exec("ALTER TABLE blue_eod_daily_v1 ADD COLUMN amount INT; ALTER TABLE blue_eod_ingest_audit_v1 ADD COLUMN source TEXT DEFAULT 'KRX_TEST'; ALTER TABLE blue_eod_ingest_audit_v1 ADD COLUMN day_sha256 TEXT DEFAULT 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'");
    db.prepare('DELETE FROM blue_eod_daily_v1 WHERE trade_day<>?').run(d);
    db.prepare('DELETE FROM blue_eod_ingest_audit_v1 WHERE trade_day<>?').run(d);
    db.prepare('UPDATE blue_eod_ingest_audit_v1 SET row_count=1700 WHERE trade_day=?').run(d);
    db.prepare('UPDATE blue_research_signal_audit_v1 SET observed_stocks=1700 WHERE trade_day=?').run(d);
    db.prepare('UPDATE blue_eod_daily_v1 SET amount=CASE WHEN code=? THEN 40 ELSE 50 END WHERE trade_day=?').run('000001',d);
    const insert=db.prepare('INSERT INTO blue_eod_daily_v1 (trade_day,code,high,low,open,close,amount) VALUES(?,?,?,?,?,?,?)');
    db.exec('BEGIN');
    for(let j=0;j<=20;j++){
      const date=new Date(Date.parse(d+'T00:00:00Z')-j*86400000).toISOString().slice(0,10);
      if(j){
        db.prepare('INSERT INTO blue_eod_ingest_audit_v1 (trade_day,row_count) VALUES (?,1700)').run(date);
        for(const c of ['000001','000002','000003','000004'])insert.run(date,c,110,100,105,105,100);
      }
      const n=1700-Number(db.prepare('SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?').get(date).n);
      for(let k=0;k<n;k++)insert.run(date,String(100000+k),105,95,100,100,100);
    }
    db.exec('COMMIT');
  }
  if(publishedReport){
    db.exec(`CREATE TABLE blue_pattern_exit_reports_v1 (
      asof_day TEXT,report_json TEXT,report_sha256 TEXT)`);
    const report={schema:'BLUE_TURSO_PATTERN_EXIT_REPORT_V1',storage:'TURSO',
      asof_day:'2026-11-19',eod_audited_days:9,research_audited_days:5,
      short_and_long_windows:[5,10,20,60,120,250,500].map(sessions=>({sessions})),
      trading_calendar_verified:false,corporate_actions_verified:false,
      market_and_sector_benchmark_verified:false,
      investment_recommendation_enabled:unsafeReport,candidate_stocks:[],
      ...(pathReport?{observed_path_windows:[5,10,20,60].map(holding_sessions=>({
        holding_sessions,mature_signal_stock_days:3,pending_recent:2,
        excluded_missing_price_path:0,investment_recommendation_enabled:false,
        same_session_order_knowable:false,
        patterns:[{pattern:'BB20',n:3,median_max_gain_pct:7,
          median_max_loss_pct:-3,low_first_count:1,high_first_count:1,
          same_session_unresolved_count:invalidPath?10:1}]}))}:{}),};
    db.prepare('INSERT INTO blue_pattern_exit_reports_v1 VALUES (?,?,?)')
      .run('2026-11-19',JSON.stringify(report),'a'.repeat(64));
  }
  let closed=0;const calls=[];
  const factory=()=>({async execute(cmd){
    const sql=typeof cmd==='string'?cmd:cmd.sql,args=typeof cmd==='string'?[]:cmd.args;
    calls.push({sql,args});
    if(backendError)throw Error('Turso test offline');
    assert.match(sql,/^(?:WITH|SELECT)\b/i);
    return {rows:db.prepare(sql).all(...args)};
  },close(){closed++;db.close();}});
  return {factory,calls,get closed(){return closed;}};
}

test('dates are independently audited and require no D1',async()=>{
  const db=setup(),out=await tursoResearchDates(env,db.factory);
  assert.equal(out.latest,day);
  assert.equal(out.storage,'TURSO');
  assert.deepEqual(out.items[0],{day,matched_stocks:2,observed_stocks:2660,signal_events:3});
  assert.equal(db.closed,1);
  assert.equal(db.calls.length,1);
});

test('AI readiness is audit-ledger coverage only and does not invent history',async()=>{
  const db=setup(),out=await tursoResearchCoverage(env,db.factory);
  assert.equal(out.storage,'TURSO');
  assert.equal(out.status,'AUDIT_COUNTS_ONLY');
  assert.deepEqual(out.eod,{audited_days:1,first_day:'2026-11-19',
    last_day:'2026-11-19',declared_rows:2660});
  assert.equal(out.research.audited_days,1);
  assert.equal(out.readiness,'INSUFFICIENT_FOR_RECENT_EXIT_RESEARCH');
  assert.deepEqual(out.goals.rolling_windows,[5,10,20,60,120,250,500]);
  assert.equal(db.calls.length,2);
  assert.ok(db.calls.every(x=>!x.sql.includes('D1')&&!x.sql.includes('scan_requests')));
  assert.equal(db.closed,1);
});

test('recent five-day pulse reports audited pattern activity only, never profitability',async()=>{
  const db=setup(),out=await tursoPatternPulse(env,db.factory);
  assert.equal(out.storage,'TURSO');
  assert.equal(out.status,'PARTIAL_PATTERN_ACTIVITY');
  assert.equal(out.recent_days.length,1);
  assert.equal(out.prior_days.length,0);
  assert.equal(out.baseline_complete,false);
  assert.equal(out.outcomes_verified,false);
  assert.equal(out.patterns.length,3);
  assert.deepEqual(out.patterns.map(x=>x.name).sort(),['BB20','BB30','ENV20_LOWER_TOUCH']);
  assert.ok(out.patterns.every(x=>x.recent_occurrences===1&&x.relative_change_pct===null));
  assert.equal(db.calls.length,3);
  assert.ok(db.calls.every(x=>!x.sql.includes('ai_analysis_cache')));
  assert.equal(db.closed,1);
});

test('incomplete research rows are rejected before any pulse trend is returned',async()=>{
  const db=setup({partial:true});
  await assert.rejects(()=>tursoPatternPulse(env,db.factory),
    /TURSO_PULSE_INCOMPLETE_AUDITED_DAY/);
  assert.equal(db.closed,1);
});

test('five audited days compare to five previous audited days on normalized counts',async()=>{
  const db=setup({additionalDays:true}),out=await tursoPatternPulse(env,db.factory);
  assert.equal(out.status,'AUDITED_PATTERN_ACTIVITY');
  assert.equal(out.recent_days.length,5);
  assert.equal(out.prior_days.length,5);
  assert.equal(out.baseline_complete,true);
  assert.equal(out.session_continuity_verified,false);
  const bb20=out.patterns.find(p=>p.name==='BB20');
  assert.equal(bb20?.recent_occurrences,9);
  assert.equal(bb20?.previous_occurrences,5);
  assert.equal(bb20?.relative_change_pct,80);
  assert.equal(out.patterns[0].name,'BB20');
  assert.equal(db.calls.length,3);
  assert.equal(db.closed,1);
});

test('even with matching row counts a wrong audit source hash rejects the pulse',async()=>{
  const db=setup({wrongSource:true});
  await assert.rejects(()=>tursoPatternPulse(env,db.factory),
    /TURSO_PULSE_INCOMPLETE_AUDITED_DAY/);
  assert.equal(db.closed,1);
});

test('unpublished exit research has an honest, read-only Turso empty state',async()=>{
  const db=setup(),out=await tursoExitStudyReport(env,db.factory);
  assert.equal(out.status,'NOT_PUBLISHED');
  assert.equal(out.report,null);
  assert.equal(db.calls.length,1);
  assert.match(db.calls[0].sql,/sqlite_master/);
  assert.equal(db.closed,1);
});

test('published exploratory study is served without D1 and cannot contain active advice',async()=>{
  const db=setup({publishedReport:true}),out=await tursoExitStudyReport(env,db.factory);
  assert.equal(out.status,'EXPLORATORY_ONLY');
  assert.equal(out.report.asof_day,'2026-11-19');
  assert.equal(out.report.investment_recommendation_enabled,false);
  assert.equal(db.calls.length,2);
  assert.ok(db.calls.every(x=>!x.sql.includes('ai_analysis_cache')));
  assert.equal(db.closed,1);
  const unsafe=setup({publishedReport:true,unsafeReport:true});
  await assert.rejects(()=>tursoExitStudyReport(env,unsafe.factory),
    /INVALID_TURSO_EXIT_REPORT/);
  assert.equal(unsafe.closed,1);
});

test('old report remains readable; bounded new observed path report validates extrema ordering counts',async()=>{
 const okay=setup({publishedReport:true,pathReport:true});
 const out=await tursoExitStudyReport(env,okay.factory);
 assert.equal(out.report.observed_path_windows.length,4);
 assert.equal(out.report.observed_path_windows[0].patterns[0].low_first_count,1);
 assert.equal(okay.closed,1);
 const invalid=setup({publishedReport:true,pathReport:true,invalidPath:true});
 await assert.rejects(()=>tursoExitStudyReport(env,invalid.factory),/INVALID_TURSO_EXIT_REPORT/);
 assert.equal(invalid.closed,1);
});

test('all filters are evaluated before paging with exact historical chart setups',async()=>{
  const db=setup();
  const p=new URLSearchParams({mode:'single',date:day,signals:'BB20',gc:'rsi',
    tech:'inverse,ma50,ma60,ma112',tech_logic:'all',q:'삼성',min_amount_eok:'100',
    only_pattern:'1',min_pattern_up:'70',min_pattern_n:'3',sort:'recent',limit:'1'});
  const out=await tursoResearchSearch(env,p,db.factory);
  assert.equal(out.total,1);
  assert.equal(out.items[0].name,'삼성전자');
  assert.equal(out.items[0].extras.r159_pattern_up_10d,75);
  assert.equal(out.items[0].extras.r159_pattern_n_10d,4);
  assert.equal(out.items[0].signals[0],'BB20');
  assert.equal(db.calls.length,4);
  assert.equal(db.calls.every(c=>!c.sql.includes('삼성')),true);
  assert.equal(db.closed,1);
});

test('result pattern filter intersects original query before paging, with exact labels',async()=>{
 const query=async(q)=>{const db=setup();return tursoResearchSearch(env,new URLSearchParams({date:day,limit:'1',...q}),db.factory)};
 const original=await query({signals:'BB20,BB30'});
 assert.equal(original.total,2);
 const envOnly=await query({signals:'BB20,BB30',result_signals:'ENV20_LOWER_TOUCH'});
 assert.equal(envOnly.total,1);assert.equal(envOnly.items[0].code,'005930');assert.equal(envOnly.result_signals,'ENV20_LOWER_TOUCH');
 assert.equal((await query({signals:'BB30',result_signals:'ENV20_LOWER_TOUCH'})).total,0);
 assert.equal((await query({result_signals:'ENV20'})).total,0);
 assert.equal((await query({result_signals:'BB30,ENV20_LOWER_TOUCH'})).total,2);
 assert.equal((await query({result_signals:'BB20_LOWER'})).total,0);
 await assert.rejects(query({result_signals:'BB30,BB30'}),InvalidResearchQuery);
 await assert.rejects(query({result_signals:'BB30%'}),InvalidResearchQuery);
});
test('sort can rank only later independently audited EOD prices, marked incomplete',async()=>{
  const db=setup();
  const out=await tursoResearchSearch(env,new URLSearchParams({date:day,sort:'highest_gain'}),db.factory);
  assert.equal(out.total,2);
  assert.equal(out.items[0].code,'005930');
  assert.equal(out.items[0].observed_high_pct,11.00000000000001);
  assert.equal(out.high_complete,false);
});

test('an incomplete audit day fails closed instead of showing partial stock universe',async()=>{
  const db=setup({partial:true});
  await assert.rejects(()=>tursoResearchSearch(env,new URLSearchParams({date:day}),db.factory),
    /TURSO_RESEARCH_INCOMPLETE_AUDITED_DAY/);
  assert.equal(db.closed,1);
});

test('chart is served from the exact Turso research snapshot, without a D1 lookup',async()=>{
  const db=setup();
  const out=await tursoResearchChart(env,new URLSearchParams({date:day,code:'005930'}),db.factory);
  assert.equal(out.status,'READY');
  assert.equal(out.chart?.asof,day);
  assert.equal(out.chart?.bars.at(-1)?.c,10000);
  assert.equal(out.stats?.setups[0].label,'반등 패턴');
  assert.equal(db.closed,1);
  assert.equal(db.calls.length,2);
  assert.ok(db.calls.every(c=>!c.sql.includes('chart_snapshots')));
});

test('chart refuses incomplete days and missing symbols rather than using later data',async()=>{
  const partial=setup({partial:true});
  await assert.rejects(()=>tursoResearchChart(env,new URLSearchParams({date:day,code:'005930'}),partial.factory),
    /TURSO_RESEARCH_INCOMPLETE_AUDITED_DAY/);
  const missing=setup();
  const out=await tursoResearchChart(env,new URLSearchParams({date:day,code:'999999'}),missing.factory);
  assert.equal(out.status,'NOT_AVAILABLE');
  assert.equal(out.reason,'NO_SIGNAL_FOR_SYMBOL');
  assert.equal(missing.closed,1);
});

test('only an entirely unimported Turso research day allows D1 chart fallback',async()=>{
 const db=setup();
 const out=await tursoResearchChart(env,new URLSearchParams({date:'2026-11-17',code:'005930'}),db.factory);
 assert.equal(out.status,'NOT_AVAILABLE');
 assert.equal(out.reason,'DAY_NOT_IMPORTED');
 assert.equal(db.closed,1);
});

test('invalid queries, malformed source date, and injection never touch database',async()=>{
  const attempts=[{date:'2026-11-31'},{date:day,sort:'DROP TABLE'},
    {date:day,signals:'BAD'},{date:day,tech:'unlisted'},{date:day,page:'-1'},
    {date:day,min_pattern_n:'2'},{date:day,min_pattern_up:'88'},
    {date:day,run_id:'blue_market_20261118;--'}];
  const db=setup();
  for(const params of attempts){
    await assert.rejects(()=>tursoResearchSearch(env,new URLSearchParams(params),db.factory),InvalidResearchQuery);
  }
  assert.equal(db.calls.length,0);
  // Safe, parameterized LIKE escaping; even wildcards do not change query SQL.
  const escaped=await tursoResearchSearch(env,new URLSearchParams({date:day,q:"' OR 1=1 --%_"}),db.factory);
  assert.equal(escaped.total,0);
  assert.equal(db.calls.every(c=>!c.sql.includes('OR 1=1 --')),true);
});

test('missing secrets and Turso outage never trigger implicit D1 access',async()=>{
  const db=setup({backendError:true});
  await assert.rejects(()=>tursoResearchDates({...env,TURSO_AUTH_TOKEN:''},db.factory),
    /TURSO_RESEARCH_NOT_CONFIGURED/);
  assert.equal(db.calls.length,0);
  await assert.rejects(()=>tursoResearchDates(env,db.factory),/Turso test offline/);
  assert.equal(db.closed,1);
});

test('recent candle match requires exact audited OHLC, rejects missing and conflicting bars',async()=>{
 const db=setup({recentCandles:true});
 const out=await tursoResearchSearch(env,new URLSearchParams({date:nextDay}),db.factory);
 assert.equal(out.total,4);
 assert.deepEqual(out.items.filter(r=>r.extras.recent_candle_match).map(r=>r.code),['000001']);
 assert.equal(out.items.find(r=>r.code==='000001').extras.recent_candle_match,'ENV20_BULL_CLOSE_MID_20261123');
 assert.equal(db.closed,1);
});

test('research cutoff never marks historical candles as new observations by default',async()=>{
 const db=setup({recentCandles:true,recentCandleDay:RECENT_ASOF});
 const out=await tursoResearchSearch(env,new URLSearchParams({date:RECENT_ASOF}),db.factory);
 assert.ok(out.items.some(r=>r.code==='000001'));
 assert.ok(out.items.every(r=>!r.extras.recent_candle_match&&!r.extras.audited_candle_features));
 assert.equal(db.calls.some(c=>c.sql.includes('SELECT e.trade_day,e.code,e.open')),false);
 assert.equal(db.closed,1);
});
test('explicit retrospective summary retains exact candle checks at the research cutoff',async()=>{
 const db=setup({recentCandles:true,recentCandleDay:RECENT_ASOF});
 const out=await tursoResearchSearch(env,new URLSearchParams({date:RECENT_ASOF,ai_summary:'1'}),db.factory);
 assert.deepEqual(out.items.filter(r=>r.extras.recent_candle_match).map(r=>r.code),['000001']);
 assert.ok(out.items.find(r=>r.code==='000001').extras.audited_candle_features.includes('CLOSE_MID'));
 assert.equal(db.closed,1);
});

test('research tip filter exactly matches display predicate across pages and composes with existing conditions',async()=>{
 const p=new URLSearchParams({date:day,sort:'recent',limit:'100'});
 const all=await tursoResearchSearch(env,p,setup({researchTips:true}).factory);
 assert.equal(all.total,14);
 assert.equal(all.research_tip,'off');
 const expected=all.items.filter(r=>exploratorySearchTip(r.day,r.extras,false)).map(r=>r.code);
 assert.equal(expected.length,5);
 const found=[];
 for(let page=1;page<=4;page++){
   const query=new URLSearchParams({date:day,sort:'recent',limit:'2',page:String(page),research_tip:'stoch12_5_5_gc'});
   const out=await tursoResearchSearch(env,query,setup({researchTips:true}).factory);
   assert.equal(out.total,5);
   assert.equal(out.research_tip,'stoch12_5_5_gc');
   found.push(...out.items.map(r=>r.code));
 }
 assert.deepEqual(found,expected);
 const excluded=await tursoResearchSearch(env,new URLSearchParams({date:day,research_tip:'stoch12_5_5_gc',signals:'BB30'}),setup({researchTips:true}).factory);
 assert.equal(excluded.total,0);
});
test('unknown or repeated research tip parameter rejects rather than falling back',async()=>{
 for(const value of ['','unverified','stoch12_5_5_gc&research_tip=off']){
   const db=setup();
   await assert.rejects(()=>tursoResearchSearch(env,new URLSearchParams('date='+day+'&research_tip='+value),db.factory),InvalidResearchQuery);
   assert.equal(db.calls.length,0);
 }
});

test('returned search page rhythm is derived from archived chart without more SQL',async()=>{
 const p=new URLSearchParams({date:day});
 const plain=setup(),a=await tursoResearchSearch(env,p,plain.factory);
 const full=setup({rhythmCharts:true}),b=await tursoResearchSearch(env,p,full.factory);
 assert.deepEqual(a.items.map(x=>x.code),b.items.map(x=>x.code));
 assert.equal(full.calls.length,plain.calls.length);
 assert.ok(a.items.every(x=>x.extras.rhythm_observation_v1===undefined&&x.extras.observed_prior_closes_v1===undefined));
 assert.ok(b.items.every(x=>x.extras.observed_prior_closes_v1?.length===3&&x.extras.observed_prior_closes_v1.every(p=>p.day<x.day&&p.price>0)));
 assert.ok(b.items.every(x=>x.extras.observed_discovery_candles_v1?.length===11&&x.extras.observed_discovery_candles_v1.at(-1).c===x.close_price&&x.extras.observed_discovery_candles_v1.at(-1).t===x.day));
 assert.ok(a.items.every(x=>!x.extras.observed_discovery_candles_v1));
 assert.ok(b.items.every(x=>x.extras.rhythm_observation_v1?.structure?.asof===x.day));
 assert.ok(b.items.every(x=>x.extras.rhythm_observation_v1?.asof===x.day&&x.extras.rhythm_observation_v1?.baseline===x.close_price&&x.extras.rhythm_observation_v1?.capture==='DISPLAY'&&x.extras.rhythm_observation_v1?.version===2));
});

test('large AI-summary search retains exact page and charts without full chart transfer',async()=>{
 const p=new URLSearchParams({date:day,sort:'recent',ai_summary:'1',limit:'10',page:'2'});
 const db=setup({largeUniverse:true,rhythmCharts:true});
 const out=await tursoResearchSearch(env,p,db.factory);
 assert.equal(out.total,405);assert.equal(out.items.length,10);
 assert.equal(out.items[0].code,'300008');
 assert.ok(out.items.every(x=>x.extras.rhythm_observation_v1?.sampleDays));
 assert.equal(db.calls.filter(c=>c.sql.includes('SELECT e.trade_day,e.code,e.open')).length,3);
 assert.equal(db.calls.filter(c=>c.sql.includes('AS bars_json')).length,1);
 assert.ok(db.calls.some(c=>c.sql.includes("json_remove(record_json,'$.chart.bars')")));
 assert.equal(db.calls.find(c=>c.sql.includes('AS bars_json')).args.length,30);
 const ordinary=await tursoResearchSearch(env,new URLSearchParams({date:day,sort:'recent',limit:'10',page:'2'}),setup({largeUniverse:true,rhythmCharts:true}).factory);
 for(let i=0;i<out.items.length;i++){
  const x=out.items[i],y=ordinary.items[i];assert.equal(x.code,y.code);
  const {capturedAt:a,...rx}=x.extras.rhythm_observation_v1,{capturedAt:b,...ry}=y.extras.rhythm_observation_v1;
  assert.deepEqual(rx,ry);
 }
 assert.ok(Object.values(out.timing_ms).every(n=>Number.isFinite(n)&&n>=0));
});

test('ordinary basic page omits optional DB work without changing page identity',async()=>{
 const query={date:day,sort:'recent',limit:'10',page:'2'};
 const d=setup({largeUniverse:true,rhythmCharts:true}),base=await tursoResearchSearch(env,new URLSearchParams({...query,basic:'1'}),d.factory);
 assert.equal(base.basic,true);assert.equal(base.total,405);assert.equal(base.ai_count,null);
 assert.equal(base.items.length,10);assert.equal(d.calls.length,4);
 assert.ok(base.items.every(x=>!x.extras.rhythm_observation_v1&&!x.extras.audited_candle_features&&!x.extras.stock_card_classification&&!x.extras.observed_prior_closes_v1&&!x.extras.observed_discovery_candles_v1));
 const e=setup({largeUniverse:true,rhythmCharts:true}),full=await tursoResearchSearch(env,new URLSearchParams({...query,page_evidence:'1'}),e.factory);
 assert.equal(full.page_evidence,true);assert.equal(full.ai_count,null);
 assert.ok(base.items.every(x=>!x.extras.supply_contact_observation_v1));
 assert.ok(full.items.every(x=>x.extras.supply_contact_observation_v1?.day===x.day&&x.extras.supply_contact_observation_v1?.close===x.close_price));
 assert.ok(full.items.every(x=>['CONTACT','NO_CONTACT','NO_CONCENTRATION'].includes(x.extras.supply_contact_observation_v1.status)));
 assert.ok(full.items.every(x=>x.extras.observed_cloud_seed_v1?.day===x.day));
 assert.deepEqual(full.items.map(x=>[x.code,x.day,x.close_price,x.signals]),base.items.map(x=>[x.code,x.day,x.close_price,x.signals]));
 assert.ok(full.items.every(x=>x.extras.rhythm_observation_v1&&x.extras.audited_candle_features&&x.extras.observed_prior_closes_v1?.length===3));
 // A daily published recommendation snapshot can introduce an extended candidate.
 // This fixture intentionally lacks audit source/day_sha256 columns, so exactly
 // one attempted audit read per eligible date must fail closed, without any further read.
 const eligible=full.items.filter(x=>needsAuditedContext(x.signals,x.extras.audited_candle_features));
 const optionalDays=[...new Set(eligible.map(x=>x.day))].sort();
 const extra=e.calls.filter(c=>c.sql.includes('SELECT a.trade_day,a.row_count,a.source,a.day_sha256'));
 assert.deepEqual(extra.map(c=>c.args[0]).sort(),optionalDays);
 assert.equal(e.calls.length,5+optionalDays.length);
 assert.ok(eligible.every(x=>x.extras.audited_ai_context_status==='UNAVAILABLE'&&!x.extras.audited_candle_features.includes(AUDITED_CONTEXT_MARKER)));
 const candleArgs=e.calls.find(c=>c.sql.includes('SELECT e.trade_day,e.code,e.open')).args;
 assert.equal(candleArgs.length,1);assert.equal(JSON.parse(candleArgs[0]).length,10);
});
test('basic mode cannot silently change AI sorting or filtering',async()=>{
 for(const opts of [{sort:'recommended'},{ai_only:'1'},{ai_summary:'1'},{page_evidence:'1'},{include_classification:'1'}]){
  const d=setup();await assert.rejects(()=>tursoResearchSearch(env,new URLSearchParams({date:day,basic:'1',...opts}),d.factory),InvalidResearchQuery);
  assert.equal(d.calls.length,0);
 }
});
test('browser first page and enrichment are separated and bounded',async()=>{
 const {readFile}=await import('node:fs/promises');
 const s=await readFile(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 assert.ok(s.includes("useState<ResultSort>('recent')"));
 assert.ok(s.includes("if(fastPage)u.searchParams.set('basic','1')"));
 assert.ok(s.includes("source==='turso'&&!fastPage"));
 assert.ok(s.indexOf('setRows(d.items||[])')<s.indexOf("evidenceUrl.searchParams.set('page_evidence','1')"));
 assert.ok(s.includes('basis(e.items)!==key'));
 assert.ok(s.includes("serial!==searchVersion.current"));
 assert.ok(s.includes('setTimeout(()=>readController.abort(),30000)'));
 assert.ok(s.includes('상세 정보 조회 지연/실패 · 검색 결과 유지'));
});

/** G125: real SQLite search path + receipt validation + bound SQL. */
import {createHash} from 'node:crypto';
import {rotationSnapshot,rotationMatches,rotationPairs,rotationSql} from '../web/src/rotation-search.ts';
const rotNow=new Date('2026-11-19T00:30:00Z'),rotAt='2026-11-19T00:20:00Z',rotReceipt='2026-11-19';
function rotationFixture(){
 const hash='a'.repeat(64);
 const stock=(code,close,r5,r10)=>({code,name:code,close,r5,r10,amount:600000000,amount_ratio:2,signals:null});
 const g={code:'0002',name:'시험 업종',rs10:-2,momentum:1,previous_quadrant:'LAGGING',entry:'NEW_ENTRY',
   members:3,matched:3,eligible:3,membership_source:'KIS_MASTER_CODE',membership_reason:null,
   leaders:[stock('000660',20000,3,10)],followers:[stock('005930',10000,2,1),stock('000001',1000,1,0)]};
 return {schema:'BLUE_ROTATION_LEADERS_V1',receipt_day:rotReceipt,observed_at_utc:rotAt,
   master_receipt_day:rotReceipt,master_observed_at_utc:'2026-11-19T00:19:00Z',master_hashes:{KOSPI:hash,KOSDAQ:hash},
   trend_receipt_day:rotReceipt,trend_sha256:hash,day,reference5:'2026-11-11',reference10:'2026-11-04',
   signal_status:'MISSING',sector_limit:12,mapping_status:'COMPLETE',latest_trend_day:day,reference_basis:'EXACT_BENCHMARK_DATES',
   thresholds:{minimum_turnover_krw:500000000,leader_min_return10_pct:3,follower_return10_min_pct:-3,follower_return10_max_pct:3,follower_return5_max_pct:3,follower_min_turnover_ratio:1.2},
   markets:[{market:'KOSPI',improving:1,analyzed:1,master_members:3,matched_members:3,groups:[g]},
      {market:'KOSDAQ',improving:0,analyzed:0,master_members:0,matched_members:0,groups:[]} ]};
}
test('G125 exact day and close matching, stale receipt and superseded trend fail closed',()=>{
 const p={...rotationFixture(),status:'READY',stale_receipt:false,trend_superseded:false};
 const snap=rotationSnapshot(p,day,rotNow);
 assert.equal(snap.meta.status,'READY');
 assert.equal(rotationMatches(snap,day,'005930',10000)[0].role,'follower');
 assert.equal(rotationMatches(snap,day,'005930',10001).length,0);
 assert.equal(rotationMatches(snap,'2026-11-17','005930',10000).length,0);
 assert.equal(rotationPairs(snap,'leader').length,1);
 assert.equal(rotationPairs(snap,'follower').length,2);
 assert.equal(rotationPairs(snap,'new_entry').length,3);
 assert.equal(rotationSnapshot(p,'2026-11-17',rotNow).meta.status,'DATE_MISMATCH');
 for(const patch of [{stale_receipt:true},{trend_superseded:true},{latest_trend_day:'2026-11-19'},{mapping_status:'UNAVAILABLE'}])
  assert.equal(rotationSnapshot({...p,...patch},day,rotNow).meta.status,'UNAVAILABLE');
 assert.equal(rotationSql({meta:{status:'READY'},rows:[]},'follower').clause,'0=1');
});
function rotationDbFactory(regular,p=rotationFixture()){
 let first=true;
 return opts=>{
  if(!first)return regular(opts);
  first=false;
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE blue_rotation_leaders_v1 (receipt_day TEXT,observed_at_utc TEXT,payload_json TEXT,payload_sha256 TEXT); CREATE TABLE blue_market_trends_v1 (receipt_day TEXT,payload_sha256 TEXT)');
  const raw=JSON.stringify(p);
  db.prepare('INSERT INTO blue_rotation_leaders_v1 VALUES(?,?,?,?)').run(p.receipt_day,p.observed_at_utc,raw,createHash('sha256').update(raw).digest('hex'));
  db.prepare('INSERT INTO blue_market_trends_v1 VALUES(?,?)').run(p.receipt_day,p.trend_sha256);
  return {async execute(cmd){assert.match(cmd.sql,/^SELECT\b/);return {rows:db.prepare(cmd.sql).all(...cmd.args)};},close(){db.close();}};
 };
}
test('G125 optional card evidence leaves ordinary results intact; full-result role filter precedes paging',async(t)=>{
 t.mock.timers.enable({apis:['Date'],now:rotNow});
 const run=async(params,p=rotationFixture())=>{const base=setup();return tursoResearchSearch(env,new URLSearchParams({date:day,...params}),rotationDbFactory(base.factory,p));};
 const all=await run({rotation_observe:'1'});
 assert.equal(all.total,2);assert.equal(all.rotation_meta.status,'READY');
 assert.equal(all.items.find(x=>x.code==='005930').extras.rotation_search_v1[0].role,'follower');
 assert.equal(all.items.find(x=>x.code==='000660').extras.rotation_search_v1[0].role,'leader');
 const a=await run({rotation_filter:'follower',rotation_at:rotAt,limit:'1',basic:'1'});
 assert.equal(a.total,1);assert.equal(a.items[0].code,'005930');assert.equal(a.rotation_filter,'follower');
 const b=await run({rotation_filter:'follower',rotation_at:rotAt,limit:'1',page:'2'});
 assert.equal(b.total,1);assert.equal(b.items.length,0);
 const none=await run({rotation_filter:'follower',rotation_at:rotAt,signals:'BB30'});
 assert.equal(none.total,0);
 const wrong=rotationFixture();wrong.markets[0].groups[0].followers[0].close=10001;
 const mismatched=await run({rotation_filter:'follower',rotation_at:rotAt},wrong);
 assert.equal(mismatched.total,0);
 const old=await run({rotation_observe:'1'}, {...rotationFixture(),day:'2026-11-17',latest_trend_day:'2026-11-17'});
 assert.equal(old.total,2);assert.equal(old.rotation_meta.status,'DATE_MISMATCH');
});
test('G125 missing or changed receipt cannot silently broaden a selected filter',async(t)=>{
 t.mock.timers.enable({apis:['Date'],now:rotNow});
 const factory=rotationDbFactory(()=>{throw Error('unexpected search connection')});
 await assert.rejects(()=>tursoResearchSearch(env,new URLSearchParams({date:day,rotation_filter:'follower',rotation_at:'2026-11-19T00:00:00Z'}),factory),/ROTATION_SEARCH_RECEIPT_UNAVAILABLE/);
 for(const params of [{rotation_filter:'bad'},{rotation_filter:'follower'},{mode:'range',start:day,end:day,rotation_filter:'follower',rotation_at:rotAt}]){
  await assert.rejects(()=>tursoResearchSearch(env,new URLSearchParams({date:day,...params}),()=>{throw Error('unexpected connection')}),InvalidResearchQuery);
 }
});

test('audited AI amount ratio and previous return use exact session history, and missing data is not a match',()=>{
 const candidate={day:'2026-12-10',code:'000001',close:100};
 const audits=Array.from({length:21},(_,i)=>({day:new Date(Date.parse(candidate.day+'T00:00:00Z')-i*86400000).toISOString().slice(0,10),expected:1700,complete:true}));
 const rows=audits.map((a,i)=>({trade_day:a.day,code:candidate.code,close:i?105:100,amount:i?100:49}));
 const r=contextTags(candidate,audits,rows,'BROAD_WEAK');
 assert.equal(r.status,'READY');
 assert.deepEqual(r.tags,[AUDITED_CONTEXT_MARKER,'NEGATIVE','AMOUNT_5|LT_0_5','AMOUNT_10|LT_0_5','AMOUNT_20|LT_0_5','MARKET_BROAD_WEAK']);
 const boundary=rows.map((v,i)=>i?v:{...v,amount:50});
 assert.ok(contextTags(candidate,audits,boundary,null).tags.includes('AMOUNT_10|0_5_1'));
 const missing=contextTags(candidate,audits,rows.filter((_,i)=>i!==8),null);
 assert.equal(missing.status,'PARTIAL');assert.ok(missing.tags.includes('AMOUNT_5|LT_0_5'));
 assert.ok(!missing.tags.some(t=>t.startsWith('AMOUNT_10|')||t.startsWith('AMOUNT_20|')));
 assert.equal(contextTags({...candidate,close:101},audits,rows,null).status,'UNAVAILABLE');
 assert.equal(contextTags(candidate,[{...audits[0],complete:false},...audits.slice(1)],rows,null).status,'UNAVAILABLE');
 assert.equal(contextTags(candidate,audits,[...rows,rows[0]],null).status,'UNAVAILABLE');
});

test('confirmed AI-only and sort use audited compound features before pagination; provisional features do not expand',async(t)=>{
 const saved=RECENT_RECOMMENDATIONS.slice();
 t.after(()=>RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,...saved));
 const pat='ENV20_LOWER_TOUCH|BULL|AMOUNT_10|LT_0_5';
 RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,{pattern:pat,tier:'SHORT_RECOMMENDATION',group:'turnover_rankings',horizon_trading_days:3,positive_return_probability_pct:93.55});
 const db=setup({recentCandles:true,exactContext:true});
 const out=await tursoResearchSearch(env,new URLSearchParams({date:nextDay,ai_only:'1',sort:'recommended',limit:'1'}),db.factory);
 assert.equal(out.total,1);assert.equal(out.ai_count,1);
 assert.deepEqual(out.items.map(r=>r.code),['000001']);
 assert.equal(out.items[0].extras.audited_ai_context_status,'READY');
 const features=out.items[0].extras.audited_candle_features;
 assert.ok(features.includes('AMOUNT_10|LT_0_5'));
 assert.equal(matchedRecent(nextDay,['ENV20_LOWER_TOUCH'],features).length,1);
 assert.equal(matchedRecent(nextDay,['ENV20_LOWER_TOUCH'],features.filter(x=>x!==AUDITED_CONTEXT_MARKER)).length,0);
 assert.equal(matchedRecent(nextDay,['ENV20_LOWER_TOUCH'],[...features,'AMOUNT_10|0_5_1']).length,0);
 assert.equal(matchedRecent(nextDay,['ENV20_LOWER_TOUCH'],['BULL','AMOUNT_10|LT_0_5']).length,0);
 assert.equal(matchedRecent(nextDay,['BB20'],features).length,0);
 assert.equal(matchedRecent(RECENT_ASOF,['ENV20_LOWER_TOUCH'],features).length,0);
 assert.equal(out.ai_context_coverage.scope,'FILTERED_UNIVERSE');
 assert.equal(out.ai_context_coverage.ready,2);
 const selection={asof:RECENT_ASOF,group:'turnover_rankings',pattern:pat,horizon:3};
 const q=caseParams(selection);q.set('date',nextDay);q.set('ai_only','1');q.set('limit','1');
 const selected=await tursoResearchSearch(env,q,setup({recentCandles:true,exactContext:true}).factory);
 assert.deepEqual(selected.ai_case,selection);assert.equal(selected.total,1);assert.equal(selected.items[0].code,'000001');
 q.set('ai_case_h','5');await assert.rejects(()=>tursoResearchSearch(env,q,setup().factory),InvalidResearchQuery);
 const missing=await tursoResearchSearch(env,new URLSearchParams({date:nextDay,ai_only:'1'}),setup({recentCandles:true}).factory);
 assert.equal(missing.ai_count,0);assert.equal(missing.ai_context_coverage.unavailable,2);
});

test('private historical AI case route uses immutable published sample, rejects changes and missing storage',async(t)=>{
 const rec={group:'candle_rankings',pattern:'ENV20_LOWER_TOUCH|BULL',horizon_trading_days:3,tier:'SHORT_RECOMMENDATION',sample_count:2,distinct_stocks:2,distinct_signal_dates:2,positive_return_probability_pct:50,mean_return_pct:0,median_return_pct:0,min_return_pct:-10,max_return_pct:10};
 const saved=RECENT_RECOMMENDATIONS.slice();RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,rec);
 t.after(()=>RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,...saved));
 const sel={asof:RECENT_ASOF,group:rec.group,pattern:rec.pattern,horizon:3},q=caseParams(sel);
 const sqlite=new DatabaseSync(':memory:');t.after(()=>sqlite.close());
 const db={execute:async({sql,args})=>({rows:/^(SELECT|WITH)/.test(sql)?sqlite.prepare(sql).all(...args):(sqlite.prepare(sql).run(...args),[])}),close(){}};
 assert.equal((await privateAiCases(env,q,()=>db)).status,'NOT_CAPTURED');
 const ds=[10,9,8,7,6,5,4,3].map(n=>new Date(Date.parse(RECENT_ASOF+'T00:00:00Z')-n*86400000).toISOString().slice(0,10));
 const bars=ds.map((day,i)=>({day,open:[100,102,105,110,112,115,117,119][i],high:[101,103,106,111,113,116,118,120][i],low:[99,101,104,109,111,114,116,118][i],close:[100,102,105,110,112,115,117,119][i]}));
 const rows=[{code:'000001',day:ds[0],name:'A',market:'KOSPI',close:100,end_day:ds[3],end_close:110,path:bars.slice(0,4)},{code:'000002',day:ds[1],name:null,market:'KOSDAQ',close:100,end_day:ds[4],end_close:90,path:null}];
 const b={schema:'BLUE_PRIVATE_SHORT_CASES_V1',asof:RECENT_ASOF,window_start:ds[0],source_sha256:'a'.repeat(64),snapshot_sha256:'b'.repeat(64),groups:[{group:rec.group,pattern:rec.pattern,horizon:3,published:rec,rows}]};
 await persist(db,JSON.stringify(b),'apply');
 const d=await privateAiCases(env,q,()=>db);assert.equal(d.total,2);assert.deepEqual(d.selection,sel);
 assert.deepEqual(d.rows,[{...rows[0],display_name:'A',name_source:'SIGNAL_EOD',name_asof_day:rows[0].day},{...rows[1],display_name:null,name_source:'UNKNOWN',name_asof_day:null}]);
 const before=sqlite.prepare('SELECT * FROM blue_private_ai_short_cases_v1').get();
 q.set('include_followup','1');
 assert.deepEqual(await privateAiCases(env,q,()=>db),d); // no audit table: archived response still valid
 sqlite.exec('CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER); CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,market TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,PRIMARY KEY(trade_day,code));');
 const ia=sqlite.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?)'),ib=sqlite.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?)');
 for(const b of bars){ia.run(b.day,2000);ib.run(b.day,'000001','KOSPI',b.open,b.high,b.low,b.close);}
 const extended=await privateAiCases(env,q,()=>db);
 assert.deepEqual(extended.rows[0].followup,{basis:'AUDITED_POST_STUDY_V1',study_end_day:ds[3],study_end_close:110,bars:bars.slice(4)});
 assert.deepEqual(extended.rows[0].path,d.rows[0].path);assert.equal(extended.rows[1].followup,undefined);assert.equal(extended.snapshot,d.snapshot);
 assert.deepEqual(sqlite.prepare('SELECT * FROM blue_private_ai_short_cases_v1').get(),before);
 q.delete('include_followup');
 assert.deepEqual(await privateAiCases(env,q,()=>db),d);

 sqlite.exec("CREATE TABLE blue_symbol_directory_v1(code TEXT,market TEXT,name TEXT,asof_day TEXT)");
 const add=sqlite.prepare('INSERT INTO blue_symbol_directory_v1 VALUES(?,?,?,?)');
 add.run('000001','KOSPI','Do not replace A',RECENT_ASOF);
 add.run('000002','KOSPI','Wrong market',RECENT_ASOF);
 add.run('000002','KOSDAQ','Directory B',RECENT_ASOF);
 const named=await privateAiCases(env,q,()=>db);
 assert.equal(named.rows[0].display_name,'A');assert.equal(named.rows[1].display_name,'Directory B');assert.equal(named.rows[1].name_source,'SYMBOL_DIRECTORY');assert.equal(named.rows[1].name_asof_day,RECENT_ASOF);assert.equal(named.rows[1].name,null);
 assert.equal(named.snapshot,d.snapshot);assert.deepEqual(sqlite.prepare('SELECT * FROM blue_private_ai_short_cases_v1').get(),before);
 add.run('000002','KOSDAQ','Ambiguous B',RECENT_ASOF);
 assert.equal((await privateAiCases(env,q,()=>db)).rows[1].display_name,null);
 q.set('page','2');await assert.rejects(()=>privateAiCases(env,q,()=>db),InvalidAiCaseQuery);
 q.set('page','1');sqlite.exec("UPDATE blue_private_ai_short_cases_v1 SET payload_json='{}'");
 await assert.rejects(()=>privateAiCases(env,q,()=>db),/AI_CASE_HASH/);
});

test('confirmed AI filter options are positive counts from all matching stocks, not the current page or selected base',async(t)=>{
 const saved=RECENT_RECOMMENDATIONS.slice();
 t.after(()=>RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,...saved));
 const rec=(group,pattern,horizon_trading_days,up=80)=>({group,pattern,horizon_trading_days,tier:'SHORT_RECOMMENDATION',positive_return_probability_pct:up});
 const amount='ENV20_LOWER_TOUCH|BULL|AMOUNT_10|LT_0_5',bull='ENV20_LOWER_TOUCH|BULL',zero='ENV20_LOWER_TOUCH|BULL|AMOUNT_10|GE_3';
 RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,
  rec('turnover_rankings',amount,3,93.55),rec('candle_rankings',bull,3),rec('candle_rankings',bull,5),
  rec('turnover_rankings',zero,3),rec('rankings','ENV20_LOWER_TOUCH',5));
 const query=opts=>tursoResearchSearch(env,new URLSearchParams({date:nextDay,limit:'1',ai_facets:'1',...opts}),setup({recentCandles:true,exactContext:true}).factory);
 const all=await query({page_evidence:'1'});
 assert.equal(all.total,4);assert.equal(all.items.length,1);assert.equal(all.ai_count,2);
 assert.equal(all.ai_facets.base_count,4);assert.equal(all.ai_facets.ai_count,2);
 assert.equal(all.ai_facets.options.length,4);
 const count=(x,p,h)=>x.ai_facets.options.find(o=>o.selection.pattern===p&&o.selection.horizon===h)?.count??0;
 assert.equal(count(all,amount,3),1);assert.equal(count(all,bull,3),2);assert.equal(count(all,bull,5),2);
 assert.equal(count(all,zero,3),0);assert.equal(count(all,'ENV20_LOWER_TOUCH',5),2);
 const select=(pattern,group,horizon)=>Object.fromEntries(caseParams({asof:RECENT_ASOF,pattern,group,horizon}));
 const preset=select('ENV20_BULL','search_preset',3);
 const quick=await query({ai_only:'1',...preset});
 assert.equal(quick.total,2);assert.equal(quick.ai_count,2);assert.equal(quick.ai_case_unknown,2);
 assert.equal(quick.items.length,1);assert.deepEqual(quick.ai_facets,all.ai_facets);
 const quickPage2=await query({ai_only:'1',page:'2',...preset});
 assert.equal(quickPage2.total,2);assert.notEqual(quick.items[0].code,quickPage2.items[0].code);
 const quick28=await query({ai_only:'1',...select('RECENT28_D3','search_preset',3)});
 assert.equal(quick28.total,2);assert.deepEqual(quick28.ai_facets,all.ai_facets);
 const chosen=await query({ai_only:'1',...select(amount,'turnover_rankings',3)});
 assert.equal(chosen.total,1);assert.equal(chosen.ai_count,1);assert.equal(chosen.unfiltered_total,4);
 assert.deepEqual(chosen.ai_facets,all.ai_facets);
 const empty=await query({ai_only:'1',...select(zero,'turnover_rankings',3)});
 assert.equal(empty.total,0);assert.deepEqual(empty.ai_facets,all.ai_facets);
 const ai=await query({ai_only:'1',page:'2'});
 assert.equal(ai.total,2);assert.equal(ai.items.length,1);assert.deepEqual(ai.ai_facets,all.ai_facets);
 const name=await query({q:'000002'});
 assert.equal(name.total,1);assert.equal(name.ai_facets.base_count,1);assert.equal(name.ai_facets.ai_count,1);assert.equal(count(name,amount,3),0);
});

test('AI count-only query does not read chart payloads or page details and agrees with selected result',async(t)=>{
 const saved=RECENT_RECOMMENDATIONS.slice();
 t.after(()=>RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,...saved));
 const pattern='ENV20_LOWER_TOUCH|BULL|AMOUNT_10|LT_0_5';
 RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,{group:'turnover_rankings',pattern,horizon_trading_days:3,tier:'SHORT_RECOMMENDATION',positive_return_probability_pct:93.55});
 const db=setup({recentCandles:true,exactContext:true});
 const out=await tursoResearchSearch(env,new URLSearchParams({date:nextDay,ai_facets:'1',ai_facets_only:'1',limit:'1'}),db.factory);
 assert.equal(out.total,4);assert.equal(out.ai_count,1);assert.equal(out.ai_facets_only,true);assert.deepEqual(out.items,[]);
 assert.equal(out.ai_facets.options[0].count,1);assert.equal(out.ai_facets.base_count,4);
 assert.ok(db.calls.some(x=>x.sql.includes('AS record_asof')));
 assert.ok(db.calls.every(x=>!x.sql.includes('AS bars_json')&&!x.sql.includes('WITH requested(day,code,hash,source_hash)')&&!x.sql.includes("json_remove(record_json,'$.chart.bars') AS record_json")));
 const s=out.ai_facets.options[0].selection;
 const selected=await tursoResearchSearch(env,new URLSearchParams({date:nextDay,ai_facets:'1',ai_only:'1',...Object.fromEntries(caseParams(s)),limit:'1'}),setup({recentCandles:true,exactContext:true}).factory);
 assert.deepEqual(selected.ai_facets,out.ai_facets);assert.equal(selected.total,1);assert.equal(selected.items[0].code,'000001');
 const rankParams={date:nextDay,sort:'recommended',ai_summary:'1',limit:'4'};
 const legacyRank=await tursoResearchSearch(env,new URLSearchParams(rankParams),setup({recentCandles:true,exactContext:true}).factory);
 const narrowRank=await tursoResearchSearch(env,new URLSearchParams({...rankParams,ai_facets:'1'}),setup({recentCandles:true,exactContext:true}).factory);
 assert.deepEqual(narrowRank.items.map(x=>x.code),legacyRank.items.map(x=>x.code));
 assert.deepEqual(narrowRank.ai_facets,out.ai_facets);
 for(const invalid of [{ai_facets:'0'},{ai_only:'1'},{basic:'1'},{page_evidence:'1'},{include_classification:'1'},{g79_overlay:'1'},{sort:'recommended'}]){
  const q=new URLSearchParams({date:nextDay,ai_facets:'1',ai_facets_only:'1',...invalid});
  await assert.rejects(()=>tursoResearchSearch(env,q,setup().factory),InvalidResearchQuery);
 }
});

