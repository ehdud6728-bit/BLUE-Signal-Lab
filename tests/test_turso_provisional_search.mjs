import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {InvalidProvisionalQuery,provisionalCandleObservations,tursoProvisionalSearch}
  from '../worker/src/turso-provisional-search.ts';

const env={TURSO_DATABASE_URL:'libsql://test.invalid',TURSO_AUTH_TOKEN:'dummy'};
const now=new Date('2026-11-20T00:30:00.000Z');
function fixture({table=true,directory=false}={}){
  const db=new DatabaseSync(':memory:'),sql=[];
  db.exec(`CREATE TABLE blue_eod_ingest_audit_v1
    (trade_day TEXT PRIMARY KEY,row_count INTEGER);
    INSERT INTO blue_eod_ingest_audit_v1 VALUES('2026-11-19',2660);
    CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,high INTEGER,volume INTEGER,market TEXT DEFAULT 'KOSPI');`);
  const eod=db.prepare('INSERT INTO blue_eod_daily_v1(trade_day,code,high,volume) VALUES(?,?,?,?)');
  eod.run('2026-11-19','005930',71500,50000);
  eod.run('2026-11-19','000660',210000,12000);
  for(let i=2;i<2660;i++)eod.run('2026-11-19',String(100000+i),100,1);
  if(table){
    db.exec(`CREATE TABLE blue_kis_provisional_daily_v1 (
      trade_day TEXT,code TEXT,market TEXT,name TEXT,open INTEGER,high INTEGER,
      low INTEGER,close INTEGER,volume INTEGER,reference_day TEXT,
      observed_at_utc TEXT,date_basis TEXT,source TEXT);`);
    const insert=db.prepare(`INSERT INTO blue_kis_provisional_daily_v1 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    insert.run('2026-11-20','005930','J','삼성전자',71000,73000,70000,72500,123456,
      '2026-11-19','2026-11-20T00:29:00Z','COLLECTOR_KST_REGULAR_SESSION',
      'KIS_REST_INQUIRE_PRICE_PROVISIONAL');
    insert.run('2026-11-20','000660','J','SK하이닉스',200000,210000,198000,205000,9000,
      '2026-11-19','2026-11-20T00:28:00Z','KIS_REPORTED_TRADE_DATE',
      'KIS_REST_INQUIRE_PRICE_PROVISIONAL');
    // Different reference and non-KIS rows cannot masquerade as today's quote.
    insert.run('2026-11-20','123456','J','wrong-reference',10,12,9,11,100,
      '2026-11-18','2026-11-20T00:29:00Z','KIS_REPORTED_TRADE_DATE',
      'KIS_REST_INQUIRE_PRICE_PROVISIONAL');
    insert.run('2026-11-20','999999','J','wrong-source',10,12,9,11,100,
      '2026-11-19','2026-11-20T00:29:00Z','KIS_REPORTED_TRADE_DATE','UNVERIFIED');
  }
  if(directory){
    db.exec("CREATE TABLE blue_symbol_directory_v1(code TEXT PRIMARY KEY,name TEXT,market TEXT,asof_day TEXT); INSERT INTO blue_symbol_directory_v1 VALUES('005930','삼성전자','KOSPI','2026-11-19'),('000660','다른시장명','KOSDAQ','2026-11-19'); UPDATE blue_kis_provisional_daily_v1 SET name=code WHERE code IN ('005930','000660')");
  }
  const factory=()=>({async execute(command){
    const text=typeof command==='string'?command:command.sql;
    const args=typeof command==='string'?[]:command.args;
    sql.push(text);
    assert.match(text,/^\s*SELECT\b/i);
    return {rows:db.prepare(text).all(...args)};
  },close(){db.close();}});
  return {factory,sql};
}

test('same-day saved KIS prices are fast, read-only, and explicitly partial',async()=>{
  const f=fixture();
  const result=await tursoProvisionalSearch(env,new URLSearchParams({date:'2026-11-20'}),f.factory,now);
  assert.equal(result.data_status,'KIS_PARTIAL_PROVISIONAL');
  assert.equal(result.pattern_analysis,false);assert.equal(result.complete_market,false);
  assert.equal(result.reference_market_count,2660);assert.equal(result.observed_count,2);
  assert.equal(result.total,2);assert.equal(result.items.length,2);
  assert.equal(result.items[0].code,'005930');
  assert.equal(result.items[0].pattern_confirmed,false);
  assert.equal(result.observation_preview,true);
  assert.deepEqual(result.items[0].observations,
    ['UP_CANDLE','NEAR_HIGH','ABOVE_REFERENCE_HIGH','DOUBLE_REFERENCE_VOLUME']);
  assert.ok(f.sql.every(sql=>!/(?:INSERT|UPDATE|DELETE|D1|GITHUB_TOKEN|tokenP)/i.test(sql)));
});

test('name filter applies to the stored subset, without fabricating missing stocks',async()=>{
  const f=fixture();
  const result=await tursoProvisionalSearch(env,new URLSearchParams({date:'2026-11-20',q:'하이닉스'}),f.factory,now);
  assert.equal(result.observed_count,2);assert.equal(result.total,1);
  assert.equal(result.items[0].code,'000660');
});

test('directory fallback fixes code-only names and supports name filtering without cross-market matches',async()=>{
  const f=fixture({directory:true});
  const result=await tursoProvisionalSearch(env,new URLSearchParams({date:'2026-11-20'}),f.factory,now);
  assert.equal(result.items[0].name,'삼성전자');
  assert.equal(result.items[1].name,'000660');
  const named=await tursoProvisionalSearch(env,new URLSearchParams({date:'2026-11-20',q:'삼성'}),fixture({directory:true}).factory,now);
  assert.equal(named.total,1);assert.equal(named.items[0].code,'005930');
});
test('uninitialized provisional storage is an honest zero-coverage result',async()=>{
  const f=fixture({table:false});
  const result=await tursoProvisionalSearch(env,new URLSearchParams({date:'2026-11-20'}),f.factory,now);
  assert.equal(result.observed_count,0);assert.equal(result.items.length,0);
  assert.equal(result.complete_market,false);
});

test('previous dates, invalid paging, and injected query text are rejected',async()=>{
  for(const p of [{date:'2026-11-19'},{date:'2026-11-20',limit:'51'},
    {date:'2026-11-20',q:'ab\ncd'}]){
    await assert.rejects(()=>tursoProvisionalSearch(env,new URLSearchParams(p),undefined,now),
      InvalidProvisionalQuery);
  }
});

test('candle previews exclude full BLUE signals and require an audited baseline',async()=>{
  assert.deepEqual(provisionalCandleObservations({open:9,high:10,low:8,price:9,volume:200},null),[]);
  const f=fixture();
  const db=f.factory();
  // Baseline completeness is checked before the provisional table is read.
  assert.ok((await tursoProvisionalSearch(env,
    new URLSearchParams({date:'2026-11-20'}),()=>db,now)).observation_preview);
});

test('API route and PWA label provisional data separately from verified research',()=>{
  const api=readFileSync(new URL('../worker/src/index.ts',import.meta.url),'utf8');
  const web=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
  const card=readFileSync(new URL('../web/src/TursoProvisionalToday.tsx',import.meta.url),'utf8');
  assert.match(api,/\/api\/research\/provisional/);
  assert.match(web,/queryDate===todayKST\(\)&&provisionalWindowKST\(\)/);
  assert.match(web,/TursoProvisionalToday/);
  assert.match(card,/KIS 미확정 관측값/);
});

test('published provisional endpoint reads only promoted generation; EOD takes priority',async()=>{
  const {tursoPublishedProvisional}=await import('../worker/src/turso-published-provisional.ts');
  const db=new DatabaseSync(':memory:');
  try{
    db.exec("CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER); INSERT INTO blue_eod_ingest_audit_v1 VALUES('2026-11-19',2660); CREATE TABLE blue_provisional_pattern_head_v1(trade_day TEXT,reference_day TEXT,snapshot_id TEXT,latest_observed_utc TEXT,scan_asof_utc TEXT,row_count INTEGER,metadata_json TEXT); CREATE TABLE blue_provisional_pattern_rows_v1(snapshot_id TEXT,code TEXT,record_json TEXT,row_sha256 TEXT);");
    const day='2026-11-20',ref='2026-11-19',id='a'.repeat(64),at='2026-11-20T00:29:00Z';
    const factory=()=>({async execute(cmd){assert.match(cmd.sql,/^SELECT\b/);return {rows:db.prepare(cmd.sql).all(...cmd.args)};},close(){}});
    const query=q=>tursoPublishedProvisional(env,new URLSearchParams({date:day,...q}),factory,now);
    assert.equal((await query({})).data_status,'NOT_PUBLISHED');
    const meta={day,status:'KIS_PROVISIONAL',pattern_confirmed:false,scan_asof_utc:at,observed:3,eligible:2,
      quote_coverage:{reference:ref,turnoverAvailable:1},history_metadata:{reference:ref},audit:{matched_stocks:2}};
    db.prepare('INSERT INTO blue_provisional_pattern_head_v1 VALUES(?,?,?,?,?,?,?)').run(day,ref,id,at,at,2,JSON.stringify(meta));
    const row=(code,name,amount)=>JSON.stringify({code,name,market:'KOSPI',date:day,close:100,rsi:55.2,r159_pattern_up_10d:99,signals:code==='000660'?'ENV20,BB20':'ENV40',rsi_gc:code==='000660',ma50_cross:code==='000660',ma60_cross:code==='000660',ma112_cross:code==='000660',ma20:10,ma40:20,ma60:30,amount_ratio20:amount===null?null:2,observed_at_utc:at,
      provisional:true,pattern_confirmed:false,source:'KIS_PROVISIONAL',turnover_available:amount!==null,traded_amount_krw:amount});
    const insert=db.prepare('INSERT INTO blue_provisional_pattern_rows_v1 VALUES(?,?,?,?)');
    db.exec("CREATE TABLE blue_symbol_directory_v1(code TEXT PRIMARY KEY,name TEXT,market TEXT,asof_day TEXT); INSERT INTO blue_symbol_directory_v1 VALUES('000660','SK하이닉스','KOSPI','2026-11-19');");
    insert.run(id,'000660',row('000660','000660',100000000),'hash');
    insert.run(id,'005930',row('005930','삼성전자',null),'hash');
    insert.run('b'.repeat(64),'999999',row('999999','미공개',100),'hash');
    const result=await query({});
    assert.equal(result.data_status,'KIS_PROVISIONAL_PATTERNS');
    assert.equal(result.total,2);assert.equal(result.items[1].traded_amount_krw,null);
    assert.equal(result.items[0].traded_amount_krw,100000000);
    assert.equal(result.items[0].name,'SK하이닉스');
    assert.equal(result.items[0].extras.rsi,55.2);
    assert.equal(result.items[0].extras.traded_amount_krw,100000000);
    assert.equal(result.items[0].extras.r159_pattern_up_10d,undefined);
    assert.equal(result.items[1].extras.amount_ratio20,null);
    assert.equal((await query({q:'하이닉스'})).items[0].code,'000660');
    assert.deepEqual(result.items[0].signals,['ENV20','BB20']);
    assert.equal((await query({q:'삼성'})).items[0].code,'005930');
    assert.equal((await query({q:'%'})).total,0);
    assert.equal((await query({signals:'ENV20,ENV40',logic:'any'})).total,2);
    assert.equal((await query({signals:'ENV20,BB20',logic:'all'})).total,1);
    assert.equal((await query({signals:'ENV20,ENV40',logic:'all'})).total,0);
    assert.equal((await query({min_amount_eok:'1'})).total,1);
    assert.equal((await query({min_amount_eok:'2'})).total,0);
    assert.equal((await query({gc:'rsi',tech:'ma112,inverse',tech_logic:'all'})).total,1);
    assert.equal((await query({tech:'inverse'})).total,2);
    const pattern=await query({signals:'ENV20,ENV40',result_signals:'BB20'});
    assert.equal(pattern.total,1);assert.equal(pattern.items[0].code,'000660');assert.equal(pattern.result_signals,'BB20');
    assert.equal((await query({signals:'ENV40',result_signals:'BB20'})).total,0);
    assert.equal((await query({result_signals:'BB20_LOWER'})).total,0);
    assert.equal((await query({result_signals:'BB20,ENV40'})).total,2);
    await assert.rejects(query({result_signals:'BB20,BB20'}),InvalidProvisionalQuery);
    const cross=await query({tech:'ma50,ma60,ma112,inverse',tech_logic:'all'});
    assert.equal(cross.total,1);assert.equal(cross.items[0].extras.ma50_cross,1);
    assert.equal((await query({sort:'amount_decline'})).items[0].code,'000660');
    await assert.rejects(query({gc:'constructor'}),InvalidProvisionalQuery);
    await assert.rejects(query({min_amount_eok:'-1'}),InvalidProvisionalQuery);
    assert.equal((await query({page:'2'})).items.length,0);
    // EOD-only ingest is not a completed confirmed pattern search.
    db.exec("INSERT INTO blue_eod_ingest_audit_v1 VALUES('2026-11-20',2660); CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT); CREATE TABLE blue_research_signal_audit_v1(trade_day TEXT,row_count INT,observed_stocks INT,source_payload_sha256 TEXT); CREATE TABLE blue_research_signals_v1(trade_day TEXT,code TEXT,source_payload_sha256 TEXT);");
    assert.equal((await query({})).data_status,'KIS_PROVISIONAL_PATTERNS');
    db.exec("WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<2660) INSERT INTO blue_eod_daily_v1 SELECT '2026-11-20',printf('%06d',i) FROM seq");
    assert.equal((await query({})).data_status,'KIS_PROVISIONAL_PATTERNS');
    db.exec("INSERT INTO blue_research_signal_audit_v1 VALUES('2026-11-20',1,2660,'proof'); INSERT INTO blue_research_signals_v1 VALUES('2026-11-20','000660','wrong')");
    assert.equal((await query({})).data_status,'KIS_PROVISIONAL_PATTERNS');
    db.exec("UPDATE blue_research_signals_v1 SET source_payload_sha256='proof'");
    assert.equal((await query({})).data_status,'VERIFIED_EOD_AVAILABLE');
    db.exec("DELETE FROM blue_research_signals_v1; UPDATE blue_research_signal_audit_v1 SET row_count=0");
    assert.equal((await query({})).data_status,'VERIFIED_EOD_AVAILABLE');
    db.exec("DELETE FROM blue_research_signal_audit_v1");
    db.prepare('DELETE FROM blue_provisional_pattern_rows_v1 WHERE code=?').run('005930');
    await assert.rejects(query({}),/INVALID_PUBLISHED_PROVISIONAL/);
  }finally{db.close();}
});

test('main search requests published KIS snapshot before missing EOD fast path',()=>{
  const web=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
  assert.ok(web.indexOf("API+'/api/research/provisional-patterns'")<web.indexOf('// Fast path: a day later'));
  assert.match(web,/setTotal\(live\.total\)/);
  assert.match(web,/setRows\(live\.items\.map/);
  assert.doesNotMatch(web,/<TursoProvisionalPatterns\b/);
  assert.match(web,/className="stock-card"/);
  const header=readFileSync(new URL('../web/src/PriceCompareMini.tsx',import.meta.url),'utf8');
  const priceHeader=header.slice(header.indexOf('export function SearchPriceHeader'),header.indexOf('export default function PriceCompareMini'));
  assert.match(web,/<SearchPriceHeader[^>]+baseline=\{r\.close_price\}[^>]+provisional=\{r\.provisional\}/);
  assert.match(priceHeader,/provisional\?'KIS 잠정 관측가'/);
  assert.match(priceHeader,/const latest=!provisional&&/);
  assert.match(priceHeader,/className="search-price-value"><strong>[^<]*<\/strong>\{!provisional&&latest&&data!\.latest_day!==day\?difference/);
  assert.match(web,/canBasket=\(r:Signal\)=>\(!r\.provisional\|\|/);
  assert.match(web,/kind:'KIS_PROVISIONAL',observedAt/);
  assert.match(web,/rows\.some\(r=>r\.provisional\)/);
  assert.match(web,/activeProvisional\?\.limit\?\?100/);
});

test('KIS AI matches require exact stored candle, count and sort before paging',async(t)=>{
  const {tursoPublishedProvisional,provisionalCandleFeatures,tursoProvisionalDetail}=await import('../worker/src/turso-published-provisional.ts');
  const {RECENT_ASOF,RECENT_RECOMMENDATIONS}=await import('../web/src/recent-pattern-data.ts');
  // This integration test verifies query semantics, not the changing empirical
  // recommendation catalog. The generated 2026-12-03 catalog added a DOJI
  // recommendation, making all 12 previous fixture rows eligible.
  // Isolate the catalog in this serial test (separate test-file process), then restore it.
  const savedCatalog=RECENT_RECOMMENDATIONS.slice();
  t.after(()=>RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,...savedCatalog));
  const syntheticRecommendation={pattern:'ENV20_LOWER_TOUCH|BULL|BODY_30_50',tier:'SHORT_RECOMMENDATION',group:'detail_rankings',horizon_trading_days:3,positive_return_probability_pct:75};
  RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,syntheticRecommendation);
  const day=new Date(Date.parse(RECENT_ASOF+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  const at=day+'T01:00:00Z',clock=new Date(day+'T02:00:00Z'),id='c'.repeat(64);
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER); CREATE TABLE blue_provisional_pattern_head_v1(trade_day TEXT,reference_day TEXT,snapshot_id TEXT,latest_observed_utc TEXT,scan_asof_utc TEXT,row_count INTEGER,metadata_json TEXT); CREATE TABLE blue_provisional_pattern_rows_v1(snapshot_id TEXT,code TEXT,record_json TEXT,row_sha256 TEXT);');
    db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,2660)').run(RECENT_ASOF);
    const meta={day,status:'KIS_PROVISIONAL',pattern_confirmed:false,scan_asof_utc:at,observed:12,eligible:12,quote_coverage:{reference:RECENT_ASOF,turnoverAvailable:12},history_metadata:{reference:RECENT_ASOF},audit:{matched_stocks:12}};
    db.prepare('INSERT INTO blue_provisional_pattern_head_v1 VALUES(?,?,?,?,?,?,?)').run(day,RECENT_ASOF,id,at,at,12,JSON.stringify(meta));
    const insert=db.prepare('INSERT INTO blue_provisional_pattern_rows_v1 VALUES(?,?,?,?)');
    for(let i=1;i<=12;i++){
      const code=String(i).padStart(6,'0');
      const candle=i===12?{open:80,high:125,low:75,close:100}:{open:100,high:125,low:75,close:100};
      const detail={reference:RECENT_ASOF,chart:{asof:day,pattern_confirmed:false,data_frequency:'PROVISIONAL_DAILY',bars:[{t:day,o:candle.open,h:candle.high,l:candle.low,c:candle.close}]},stats:{asof:day,history_end:RECENT_ASOF,setups:i===12||i===11?[{label:'prior setup',horizons:{'10':{n:i===12?4:8,up_pct:75,mean_return_pct:3,median_return_pct:2,cases:[]}}}]:[]}};
      insert.run(id,code,JSON.stringify({code,name:code,market:'KOSPI',date:day,close:100,signals:'ENV20_LOWER_TOUCH',observed_at_utc:at,provisional_research:detail,
        provisional:true,pattern_confirmed:false,source:'KIS_PROVISIONAL',turnover_available:true,traded_amount_krw:100000000,kis_candle:candle}),'hash');
    }
    const factory=()=>({async execute(cmd){assert.match(cmd.sql,/^SELECT\b/);return {rows:db.prepare(cmd.sql).all(...cmd.args)};},close(){}});
    const query=q=>tursoPublishedProvisional(env,new URLSearchParams({date:day,...q}),factory,clock);
    assert.deepEqual(provisionalCandleFeatures({open:80,high:125,low:75,close:100},100),['BULL','BODY_30_50','CLOSE_MID']);
    assert.equal(provisionalCandleFeatures({open:80,high:125,low:75,close:99},100),null);
    const ordinary=await query({});
    assert.equal(ordinary.total,12);assert.equal(ordinary.ai_count,1);assert.equal(ordinary.items.length,10);
    assert.equal(ordinary.history_ready,true);
    assert.equal((await query({sort:'recommended',min_pattern_n:'3'})).items[0].code,'000012');
    const hot=await query({only_pattern:'1',min_pattern_n:'3',highlight_up:'70',sort:'recommended'});
    assert.equal(hot.total,2);assert.equal(hot.pattern_filter_applied,true);
    assert.equal(hot.items[0].extras.r159_pattern_n_10d,4);
    assert.equal(hot.items[0].extras.r159_pattern_up_10d,75);
    assert.equal((await query({only_pattern:'1',min_pattern_n:'8'})).total,1);
    const detail=await tursoProvisionalDetail(env,new URLSearchParams({date:day,code:'000012',snapshot_id:id}),factory,clock);
    assert.equal(detail.status,'READY');assert.equal(detail.chart.bars.at(-1).c,100);
    assert.equal((await tursoProvisionalDetail(env,new URLSearchParams({date:day,code:'000012',snapshot_id:'d'.repeat(64)}),factory,clock)).status,'NOT_AVAILABLE');
    const only=await query({ai_only:'1'});
    assert.equal(only.total,1);assert.equal(only.unfiltered_total,12);assert.equal(only.ai_only,true);
    assert.equal(only.items[0].code,'000012');
    assert.deepEqual(only.items[0].extras.provisional_candle_features,['BULL','BODY_30_50','CLOSE_MID']);
    assert.equal((await query({q:'000001',ai_only:'1'})).total,0);
    // Reproduce the catalog expansion that caused the real CI failure:
    // DOJI becomes a valid recommendation, so all twelve qualify.
    RECENT_RECOMMENDATIONS.push({pattern:'ENV20_LOWER_TOUCH|DOJI',tier:'SHORT_RECOMMENDATION',group:'candle_rankings',positive_return_probability_pct:72});
    const expanded=await query({ai_only:'1',sort:'recommended',min_pattern_n:'3'});
    assert.equal(expanded.total,12);assert.equal(expanded.ai_count,12);
    assert.equal(expanded.items.length,10);assert.equal(expanded.items[0].code,'000012');
    assert.equal((await query({q:'000001',ai_only:'1'})).total,1);
    RECENT_RECOMMENDATIONS.pop();
    const {caseParams}=await import('../web/src/ai-case-selection.ts');
    const selected={asof:RECENT_ASOF,group:'detail_rankings',pattern:syntheticRecommendation.pattern,horizon:3};
    const exact=q=>query({ai_only:'1',...Object.fromEntries(caseParams(selected)),...q});
    const chosen=await exact({});
    assert.deepEqual(chosen.ai_case,selected);assert.equal(chosen.total,1);assert.equal(chosen.items[0].code,'000012');assert.equal(chosen.ai_case_unknown,0);
    await assert.rejects(()=>exact({ai_case_h:'5'}),InvalidProvisionalQuery);
    // Only a validated prior-session history may add a provisional amount condition.
    db.exec("ALTER TABLE blue_eod_ingest_audit_v1 ADD COLUMN source TEXT DEFAULT 'KRX_TEST'; ALTER TABLE blue_eod_ingest_audit_v1 ADD COLUMN day_sha256 TEXT DEFAULT 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'; CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,close INTEGER,amount INTEGER); CREATE TABLE blue_research_signal_audit_v1(trade_day TEXT,observed_stocks INTEGER);");
    db.prepare("UPDATE blue_eod_ingest_audit_v1 SET row_count=1700 WHERE trade_day=?").run(RECENT_ASOF);
    db.prepare("INSERT INTO blue_research_signal_audit_v1 VALUES(?,1700)").run(RECENT_ASOF);
    const fill=db.prepare("INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?)");
    db.exec('BEGIN');
    for(let j=0;j<20;j++){
      const d=new Date(Date.parse(RECENT_ASOF+'T00:00:00Z')-j*86400000).toISOString().slice(0,10);
      if(j)db.prepare("INSERT INTO blue_eod_ingest_audit_v1(trade_day,row_count) VALUES(?,1700)").run(d);
      for(let i=1;i<=1700;i++)fill.run(d,String(i).padStart(6,'0'),105,300000000);
    }
    db.exec('COMMIT');
    const amountPattern='ENV20_LOWER_TOUCH|BULL|AMOUNT_10|LT_0_5';
    RECENT_RECOMMENDATIONS.push({group:'turnover_rankings',pattern:amountPattern,horizon_trading_days:3,tier:'SHORT_RECOMMENDATION',positive_return_probability_pct:93.55});
    const marketPattern='ENV20_LOWER_TOUCH|BULL|MARKET_BROAD_WEAK';
    RECENT_RECOMMENDATIONS.push({group:'detail_rankings',pattern:marketPattern,horizon_trading_days:3,tier:'SHORT_RECOMMENDATION',positive_return_probability_pct:83.54});
    const amountCase={...selected,group:'turnover_rankings',pattern:amountPattern};
    const selectedQuery=s=>query({ai_only:'1',...Object.fromEntries(caseParams(s))});
    const amountResult=await selectedQuery(amountCase);
    assert.equal(amountResult.total,1);assert.equal(amountResult.ai_case_unknown,0);
    assert.ok(amountResult.items[0].extras.provisional_candle_features.includes('PROVISIONAL_AI_CONTEXT_V1'));
    assert.ok(amountResult.items[0].extras.provisional_candle_features.includes('AMOUNT_10|LT_0_5'));
    assert.ok(!amountResult.items[0].extras.provisional_candle_features.some(x=>x.startsWith('MARKET_')));
    // Facets are built before pagination and include only positive counts.
    const facets=await query({ai_facets:'1'});
    assert.equal(facets.total,12);assert.equal(facets.items.length,10);
    assert.equal(facets.ai_facets.base_count,12);assert.equal(facets.ai_facets.ai_count,1);
    assert.equal(facets.ai_facets.options.length,2);
    assert.ok(facets.ai_facets.options.every(x=>x.count===1));
    assert.ok(!facets.ai_facets.options.some(x=>x.selection.pattern===marketPattern));
    const quick=await query({ai_facets:'1',ai_only:'1',...Object.fromEntries(caseParams({asof:RECENT_ASOF,group:'search_preset',pattern:'ENV20_BULL',horizon:3}))});
    assert.equal(quick.total,1);assert.equal(quick.items[0].code,'000012');assert.deepEqual(quick.ai_facets,facets.ai_facets);
    const quick28=await query({ai_facets:'1',ai_only:'1',...Object.fromEntries(caseParams({asof:RECENT_ASOF,group:'search_preset',pattern:'RECENT28_D3',horizon:3}))});
    assert.equal(quick28.total,1);assert.deepEqual(quick28.ai_facets,facets.ai_facets);
    const filtered=await query({ai_facets:'1',ai_only:'1',...Object.fromEntries(caseParams(amountCase))});
    assert.equal(filtered.total,1);assert.equal(filtered.items[0].code,'000012');
    assert.deepEqual(filtered.ai_facets,facets.ai_facets);
    const onlyMarket=await query({ai_facets:'1',ai_only:'1',...Object.fromEntries(caseParams({...selected,pattern:marketPattern}))});
    assert.equal(onlyMarket.total,0);assert.equal(onlyMarket.ai_case_unknown,1);
    assert.deepEqual(onlyMarket.ai_facets,facets.ai_facets);
    const marketResult=await selectedQuery({...selected,pattern:marketPattern});
    assert.equal(marketResult.total,0);assert.equal(marketResult.ai_case_unknown,1);
    db.prepare("DELETE FROM blue_eod_daily_v1 WHERE trade_day=? AND code=?").run(RECENT_ASOF,'000012');
    const unavailable=await selectedQuery(amountCase);
    assert.equal(unavailable.total,0);assert.equal(unavailable.ai_case_unknown,1);
    RECENT_RECOMMENDATIONS.pop();RECENT_RECOMMENDATIONS.pop();
    db.prepare("UPDATE blue_provisional_pattern_rows_v1 SET record_json=json_remove(record_json,'$.kis_candle') WHERE code=?").run('000012');
    const old=await query({ai_only:'1'});
    assert.equal(old.ai_count,null);assert.equal(old.ai_only,false);assert.equal(old.ai_evidence_count,11);
    db.prepare("UPDATE blue_provisional_pattern_rows_v1 SET record_json=json_remove(record_json,'$.provisional_research') WHERE code=?").run('000012');
    const legacy=await query({only_pattern:'1'});
    assert.equal(legacy.history_ready,false);assert.equal(legacy.pattern_filter_applied,false);assert.equal(legacy.total,12);
  }finally{db.close();}
});

test('today transition bypasses stale date gate, keeps Turso source and refreshes selected query',()=>{
 const web=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 assert.ok(web.includes("const source=todaySearch||confirmedReadOnly?'turso':patternBackend"));
 assert.ok(web.includes("if(live.data_status==='VERIFIED_EOD_AVAILABLE')confirmedTodayReady=true"));
 assert.ok(web.includes("if(!confirmedTodayReady&&queryMode==='single'"));
 // Optional research filter must additionally prohibit fallback to D1.
 assert.ok(web.includes("if(!selectedResearchTip&&!selectedWatermelon&&!selectedRotation&&!todaySearch&&!confirmedReadOnly&&source==='turso'&&r.status>=500&&querySort!=='recommended'&&!effectiveAiOnly)"));
 assert.ok(web.includes("if(!busy&&mode==='single'&&date===todayKST())void search(1,false)"));
});

test('completed Turso scan only rereads stored results and does not restart POST on stale search',()=>{
 const web=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 const req=web.slice(web.indexOf('async function requestTursoScan('),web.indexOf('// Only single-day missing results'));
 assert.ok(req.indexOf('tursoReadyDays.current.has(day)')<req.indexOf("API+'/api/research/request'"));
 assert.ok(req.includes('tursoRequestInFlight.current||tursoWatchDate===day'));
 assert.ok(req.includes('tursoReadyDays.current.add(day)'));
 assert.ok(req.includes('day,undefined,techFields,techLogic,undefined,true'));
 assert.ok(web.includes('let confirmedTodayReady=confirmedReadOnly'));
 assert.ok(web.includes('if(confirmedTodayReady){setStatus('));
 assert.ok(web.includes('if(cancelled||tursoReadyDays.current.has(tursoWatchDate))return'));
 assert.ok(web.includes('tursoWatchDate,undefined,techFields,techLogic,undefined,true'));
});

import {readSearchWithRecovery,searchFailureCode,describeSearchGatewayError} from '../web/src/search-read-recovery.ts';
test('search recovery preserves all parameters except optional display overlay',async()=>{
 const u=new URL('https://blue.example/api/research/search?mode=range&start=2026-11-01&end=2026-12-11&signals=BB20&only_pattern=1&min_pattern_n=3&basic=1&g79_overlay=1&page=2&watermelon=breakout');
 const urls=[],signal=new AbortController().signal;
 const x=await readSearchWithRecovery(u,signal,async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.credentials,'include');assert.equal(init.signal,signal);
  urls.push(new URL(url));return urls.length===1?Response.json({error:'GATEWAY_API_UNAVAILABLE'},{status:503}):Response.json({items:[]});
 });
 assert.equal(x.reduced,true);assert.equal(x.response.status,200);assert.equal(urls.length,2);
 assert.equal(u.searchParams.get('g79_overlay'),'1');assert.equal(urls[1].searchParams.get('g79_overlay'),'0');
 urls[1].searchParams.set('g79_overlay','1');assert.equal(urls[0].toString(),urls[1].toString());
});
test('search recovery fails closed for other codes, sources, auth and overload; keeps original error',async()=>{
 for(const [path,basic,overlay,status,code] of [
  ['/api/research/search','1','1',503,'GATEWAY_API_OVERLOADED'],
  ['/api/research/search','1','1',503,'GATEWAY_BINDING_UNAVAILABLE'],
  ['/api/research/search','1','1',503,'TURSO_RESEARCH_UNAVAILABLE'],
  ['/api/research/search','1','1',401,'ACCESS_REQUIRED'],
  ['/api/search','1','1',503,'GATEWAY_API_UNAVAILABLE'],
  ['/api/research/search','0','1',503,'GATEWAY_API_UNAVAILABLE'],
  ['/api/research/search','1','0',503,'GATEWAY_API_UNAVAILABLE']]){
  let calls=0;const u=new URL('https://blue.example'+path+'?basic='+basic+'&g79_overlay='+overlay);
  const r=await readSearchWithRecovery(u,new AbortController().signal,async()=>{calls++;return Response.json({error:code},{status})});
  assert.equal(calls,1);assert.equal(r.reduced,false);assert.equal(await searchFailureCode(r.response),code);assert.equal((await r.response.json()).error,code);
 }
 assert.match(describeSearchGatewayError('GATEWAY_API_UNAVAILABLE'),/API Worker/);
});

test('normal search retains exact selected AI condition in both sources and routes today from AI card',()=>{
 const web=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 const card=readFileSync(new URL('../web/src/AiPatternSymbols.tsx',import.meta.url),'utf8');
 const picker=readFileSync(new URL('../web/src/AiPatternPicker.tsx',import.meta.url),'utf8');
 assert.match(web,/<AiPatternPicker groups=\{aiPickerGroups\}/);
 assert.match(picker,/AI 패턴 필터/);
 assert.ok(web.includes("caseParams(chosenAiCase).forEach((v,k)=>u.searchParams.set(k,v))"));
 assert.ok(web.includes("caseParams(chosenAiCase).forEach((v,k)=>provisionalUrl.searchParams.set(k,v))"));
 assert.ok(web.includes("sameAiCase(live.ai_case,chosenAiCase)"));
 assert.ok(web.includes("sameAiCase(d.ai_case,chosenAiCase)"));
 assert.ok(web.includes("aiCaseRef.current"));
 assert.ok(web.includes("onSearchToday={searchAiToday}"));
 assert.ok(card.includes("당일 검색에 적용"));
});

test('AI pattern filter uses a full-width mobile control inside the existing briefing card',()=>{
 const web=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../web/src/ai-search-summary.css',import.meta.url),'utf8');
 const panel=web.slice(web.indexOf('className="ai-search-panel"'),web.indexOf('{searchReadStatus&&<small'));
 assert.match(panel,/className="ai-brief-compact"/);
 const picker=readFileSync(new URL('../web/src/AiPatternPicker.tsx',import.meta.url),'utf8');
 const pickerCss=readFileSync(new URL('../web/src/ai-pattern-picker.css',import.meta.url),'utf8');
 assert.match(panel,/<AiPatternPicker groups=\{aiPickerGroups\}/);
 assert.match(picker,/htmlFor="ai-pattern-filter-select"/);
 assert.match(picker,/<dialog ref=\{dialog\}/);
 assert.match(panel,/className="ai-pattern-filter-selected"/);
 assert.match(panel,/selectedKey=\{aiPickerKey\}/);
 assert.doesNotMatch(panel,/className="rc-filter"/);
 assert.match(pickerCss,/\.ai-pattern-filter \.ai-picker-trigger\s*\{[^}]*width:100%[^}]*min-height:48px[^}]*border-radius:11px/);
 assert.match(css,/\.ai-search-panel \.ai-pattern-filter-selected,[\s\S]*?white-space:normal;overflow-wrap:anywhere/);
});

test('mobile AI picker lists only server-verified positive counts and preserves the quick first page',()=>{
 const web=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 assert.ok(web.includes('const aiCaseOptions=(aiFacets?.options??[])'));
 assert.ok(web.includes("facetUrl.searchParams.set('ai_facets','1')"));
 assert.ok(web.includes("facetUrl.searchParams.set('ai_facets_only','1')"));
 assert.ok(!web.includes("evidenceUrl.searchParams.set('ai_facets','1')"));
 assert.ok(web.includes('AI 조건 다시 조회'));
 assert.ok(web.includes('aiFacetAbort.current?.abort()'));
 assert.ok(web.includes("provisionalUrl.searchParams.set('ai_facets','1')"));
 const picker=readFileSync(new URL('../web/src/AiPatternPicker.tsx',import.meta.url),'utf8');
 assert.ok(web.includes('ready={!!aiFacets} disabled={busy}'));
 assert.ok(picker.includes('disabled={disabled||!ready}'));
 assert.ok(picker.includes('{option.count.toLocaleString()}종목'));
 assert.ok(web.includes('setAiFacets(null)'));
 assert.ok(web.includes('AI_FACET_COUNT_CHANGED'));
 assert.ok(!web.includes('const aiCaseOptions=RECENT_RECOMMENDATIONS.filter'));
});

import {readTursoDatesWithRecovery,describeTursoDateFailure} from '../web/src/search-read-recovery.ts';
test('date API retries a transient 503 once after backoff and retains exact route',async()=>{
 for(const code of ['TURSO_EOD_UNAVAILABLE','GATEWAY_API_OVERLOADED','GATEWAY_API_RETRYABLE']){
  let calls=0,waits=0;
  const route='https://blue.example/api/eod/dates';
  const x=await readTursoDatesWithRecovery(route,async(url,init)=>{
   assert.equal(url,route);assert.equal(init.method,'GET');assert.equal(init.credentials,'include');assert.equal(init.cache,'no-store');
   return ++calls===1?Response.json({error:code},{status:503}):Response.json({storage:'TURSO',items:[{day:'2026-12-15',rows:2655}]});
  },async()=>{waits++;});
  assert.equal(calls,2);assert.equal(waits,1);assert.equal((await x.json()).items[0].day,'2026-12-15');
 }
});
test('date recovery is bounded and never retries auth or binding configuration errors',async()=>{
 for(const [status,code,expected] of [[503,'TURSO_RESEARCH_UNAVAILABLE',2],[503,'GATEWAY_BINDING_UNAVAILABLE',1],[401,'ACCESS_REQUIRED',1],[403,'ACCESS_REQUIRED',1],[503,'UNCLASSIFIED',1]]){
  let calls=0;const r=await readTursoDatesWithRecovery('/api/research/dates',async()=>{calls++;return Response.json({error:code},{status});},async()=>{});
  assert.equal(calls,expected);assert.equal(r.status,status);assert.equal((await r.clone().json()).error,code);
 }
 await assert.rejects(readTursoDatesWithRecovery('/api/search'),/INVALID_DATE_READ_ROUTE/);
 const r=Response.json({error:'GATEWAY_API_OVERLOADED'},{status:503});
 assert.match(await describeTursoDateFailure(r,'날짜 API'),/503.*GATEWAY_API_OVERLOADED/);
 assert.equal((await r.json()).error,'GATEWAY_API_OVERLOADED');
});
test('concurrent date reads share one request and each response remains readable; no persistent cache',async()=>{
 let calls=0,release;
 const blocker=new Promise(resolve=>{release=resolve});
 const get=async()=>{calls++;await blocker;return Response.json({latest:'2026-12-15'});};
 const a=readTursoDatesWithRecovery('/api/research/dates',get);
 const b=readTursoDatesWithRecovery('/api/research/dates',get);
 release();assert.equal((await (await a).json()).latest,'2026-12-15');assert.equal((await (await b).json()).latest,'2026-12-15');
 assert.equal(calls,1);await readTursoDatesWithRecovery('/api/research/dates',get);assert.equal(calls,2);
});
test('Turso recovery reloads pattern dates and only replaces an automatically chosen D1 date',()=>{
 const web=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 assert.ok(web.includes("readTursoDatesWithRecovery(API+'/api/eod/dates')"));
 assert.ok(web.includes("readTursoDatesWithRecovery(API+'/api/research/dates')"));
 assert.ok(web.includes("patternDatesInitialized.current=false;\n      setStorageMode('d1')"));
 assert.ok(web.includes("source==='turso'&&autoD1Date.current"));
 assert.ok(web.includes("autoD1Date.current=false;dateSelectionLocked.current=true;"));
 assert.ok(web.includes("if(!busy&&patternBackend==='d1'){void loadPatternDates();return;}"));
});

test('published provisional mini context keeps exact KIS anchor separate from EOD context',async()=>{
 const {makeProvisionalMiniContext}=await import('../worker/src/provisional-mini-context.ts');
 const {validatedContext,contextComparison}=await import('../web/src/mini-chart-context.ts');
 const {observedCandleWindow}=await import('../web/src/observed-candles.ts');
 const bars=Array.from({length:100},(_,i)=>({t:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),o:100,h:105,l:95,c:100}));
 const day=bars.at(-1).t,reference=bars.at(-2).t,candle={open:100,high:105,low:95,close:100};
 const raw={asof:day,data_frequency:'PROVISIONAL_DAILY',pattern_confirmed:false,bars};
 const ctx=makeProvisionalMiniContext(raw,candle,day,reference,100);
 assert.ok(ctx);assert.equal(validatedContext(ctx,day,100),null);assert.ok(validatedContext(ctx,day,100,true));
 const plot=observedCandleWindow(day,100,day,undefined,undefined,undefined,undefined,[],ctx,false,true);
 assert.equal(plot.candles.length,30);assert.equal(plot.after,0);assert.equal(plot.candles.at(-1).t,day);assert.ok(contextComparison(ctx,plot.candles).some(p=>p.upper!==null));
 assert.equal(observedCandleWindow(day,100,day,undefined,undefined,undefined,undefined,[],ctx),null);
 assert.equal(makeProvisionalMiniContext(raw,{...candle,high:106},day,reference,100),null);
 assert.equal(makeProvisionalMiniContext({...raw,price_adjusted:true},candle,day,reference,100),null);
 assert.equal(makeProvisionalMiniContext(raw,candle,day,'2026-01-01',100),null);
 const short=makeProvisionalMiniContext({...raw,bars:bars.slice(-60)},candle,day,reference,100);
 const small=observedCandleWindow(day,100,day,undefined,undefined,undefined,undefined,[],short,false,true);
 assert.ok(contextComparison(short,small.candles).every(p=>p.upper===null));
 const compact={...raw,bars:bars.slice(-60),mini_ohlc_prefix_v1:bars.slice(0,-60)};
 const expanded=makeProvisionalMiniContext(compact,candle,day,reference,100);
 assert.deepEqual(expanded,ctx);
 assert.equal(makeProvisionalMiniContext({...compact,mini_ohlc_prefix_v1:[...compact.mini_ohlc_prefix_v1,compact.bars[0]]},candle,day,reference,100),null);
});

test('prior rotation reuses one bounded immutable receipt and exact previous close; no future or wrong market match',async()=>{
 const {readPriorRotation,priorRotationEvidence}=await import('../worker/src/provisional-rotation-reference.ts');
 const {createHash}=await import('node:crypto');
 const reference='2026-11-19',day='2026-11-20',at='2026-11-19T12:00:00Z',recorded='2026-11-19T12:01:00Z',scan='2026-11-20T00:29:00Z';
 const payload={schema:'BLUE_ROTATION_LEADERS_V1',day:reference,receipt_day:reference,observed_at_utc:at,signal_status:'AUDITED',reference_basis:'EXACT_BENCHMARK_DATES',latest_trend_day:reference,mapping_status:'COMPLETE',markets:[{market:'KOSPI',groups:[{code:'1001',name:'반도체',entry:'NEW_ENTRY',rs10:-1,momentum:2,leaders:[{code:'000660',close:100,r5:2,r10:4,amount_ratio:1.4}],followers:[]}]},{market:'KOSDAQ',groups:[]}]};
 const raw=JSON.stringify(payload),row={receipt_day:reference,source_observed_at:at,recorded_at:recorded,payload_json:raw,payload_sha256:createHash('sha256').update(raw).digest('hex')};
 let calls=0;
 const db={async execute(cmd){calls++;assert.match(cmd.sql,/^SELECT.*LIMIT 9$/);assert.deepEqual(cmd.args,[reference,day]);return {rows:[row]}}};
 const a=await readPriorRotation(db,reference,day,scan);assert.ok(a);assert.equal(calls,1);
 assert.equal(priorRotationEvidence(a,reference,'000660','KOSPI',100,scan).status,'MATCHED');
 assert.equal(priorRotationEvidence(a,reference,'000660','KOSDAQ',100,scan).status,'PRICE_OR_MARKET_MISMATCH');
 assert.equal(priorRotationEvidence(a,reference,'000660','KOSPI',101,scan).status,'PRICE_OR_MARKET_MISMATCH');
 assert.equal(priorRotationEvidence(a,reference,'005930','KOSPI',100,scan).status,'NOT_LISTED');
 assert.equal(priorRotationEvidence(a,reference,'000660','KOSPI',100,'2026-11-19T11:00:00Z').status,'UNAVAILABLE');
 assert.equal(priorRotationEvidence(a,reference,'000660','KOSPI',null,scan).status,'UNAVAILABLE');assert.equal(calls,1);
 assert.equal(await readPriorRotation({execute:async()=>({rows:[{...row,payload_sha256:'bad'}]})},reference,day,scan),null);
 assert.equal(await readPriorRotation(db,reference,day,'2026-11-19T11:00:00Z'),null);
 assert.equal(await readPriorRotation({execute:async()=>{throw Error('missing table')}},reference,day,scan),null);
});
