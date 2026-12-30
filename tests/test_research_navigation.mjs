import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RESEARCH_NAV,researchGroupFor,researchGroupTarget} from '../web/src/research-navigation.ts';
test('all original destinations, forward observation and independent entry search retained exactly once and reachable',()=>{
 const tabs=RESEARCH_NAV.flatMap(g=>g.items.map(x=>x.tab));
 assert.deepEqual([...tabs].sort(),['center','closebet','combined','entrypoint','highreturn','market','overview','p2forward','profit','radar','ranking','recommend']);
 assert.equal(RESEARCH_NAV.length,4);
 assert.equal(researchGroupFor('entrypoint').id,'patterns');
 assert.equal(researchGroupTarget('patterns','entrypoint'),'entrypoint');
 assert.equal(RESEARCH_NAV.find(g=>g.id==='patterns').items.find(x=>x.tab==='entrypoint').label,'타점 검색');
 const main=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 assert.match(main,/aiResearchTab===\"entrypoint\"\?<EntryPointSearch\b/);
 assert.match(main,/aiResearchTab===\"closebet\"\?<ClosebetObservation\b/);
 for(const g of RESEARCH_NAV)for(const x of g.items){assert.equal(researchGroupFor(x.tab).id,g.id);assert.equal(researchGroupTarget(g.id,x.tab),x.tab)}
 assert.equal(researchGroupTarget('patterns','center'),'recommend');assert.equal(researchGroupTarget('market','profit'),'market');
 assert.equal(researchGroupTarget('management','radar'),'overview');assert.equal(researchGroupTarget('bad','ranking'),'ranking');
});
test('summary prioritizes published results; existing evidence panels and all ranking rows remain reachable',()=>{
 const s=readFileSync(new URL('../web/src/ResearchCenter.tsx',import.meta.url),'utf8'),r=readFileSync(new URL('../web/src/RecentPatternRanking.tsx',import.meta.url),'utf8'),nav=readFileSync(new URL('../web/src/ResearchNavigation.tsx',import.meta.url),'utf8');
 assert.ok(s.indexOf('핵심 상승 관찰 조건')<s.indexOf('<RhythmForwardResearch/>'));
 for(const x of ['<RhythmForwardResearch/>','<ForwardMarketResearch/>','<ForwardSymbolLookup/>','<PrivateResearchCases/>'])assert.equal(s.split(x).length,2);
 assert.match(r,/filtered\.slice\(0,limit\)/);assert.match(r,/setLimit\(v=>v\+12\)/);assert.match(nav,/aria-pressed/);
});

import {CLOSEBET_VERSION,kstDay,makeClosebetQuery,readClosebetPage} from '../web/src/closebet-observation.ts';
const closebetDay='2026-12-29', closebetNow=new Date('2026-12-29T06:20:00Z'), snapshot='a'.repeat(64);
const closebetFixture=()=>{
 const days=Array.from({length:20},(_,i)=>'2026-12-'+String(i+9).padStart(2,'0'));
 const bars=[...days.map(t=>({t,o:95,h:100,l:90,c:95})),{t:closebetDay,o:99,h:112,l:96,c:105}];
 const item={code:'123456',name:'fixture',price:105,signals:['BB20'],observed_at_utc:'2026-12-29T06:10:00Z',provisional:true,pattern_confirmed:false,turnover_available:true,traded_amount_krw:350e8,extras:{ma20:99,ma40:101,ma60:105,amount_ratio20:2,provisional_snapshot_id:snapshot,provisional_mini_context_v1:{basis:'PROVISIONAL_STORED_V1',day:closebetDay,reference_day:'2026-12-28',bars}}};
 return {storage:'TURSO',day:closebetDay,page:1,limit:10,total:1,pattern_confirmed:false,complete_market:false,data_status:'KIS_PROVISIONAL_PATTERNS',snapshot_id:snapshot,scan_asof_utc:'2026-12-29T06:12:00Z',reference_day:'2026-12-28',observed_count:2000,matched_count:50,items:[item]};
};
const observe=(p=closebetFixture())=>readClosebetPage(p,closebetDay,1,closebetNow,300);
test('closebet observation only: exact published page, prior-bar comparison, missing context is null',()=>{
 const p=observe(),r=p.rows[0];
 assert.equal(CLOSEBET_VERSION,'closebet-observation-v1');assert.equal(p.status,'KIS_PROVISIONAL_PATTERNS');assert.equal(r.kind,'BREAKOUT_WATCH');
 assert.equal(r.turnoverEok,350);assert.equal(r.historyBars,21);assert.equal(r.prior20High,100);assert.equal(r.prior20Low,90);assert.equal(r.prevHigh,100);assert.equal(r.inverse,true);
 assert.ok(Math.abs(r.highPullbackPct-(105-112)/112*100)<1e-12);
 assert.ok(Math.abs(r.prior20HighDistancePct-(100-105)/105*100)<1e-12);
 assert.ok(Math.abs(r.changePct-(105-95)/95*100)<1e-12);
 assert.equal(r.closePositionPct,56.25);assert.equal(r.stale,false);
 assert.equal(r.flow,null);assert.equal(r.marketContext,null);assert.equal(r.actualSupply,null);
});
test('closebet: equality is not a breakout; missing chart is unknown; stale observation flagged',()=>{
 const a=closebetFixture();a.items[0].extras.ma20=105;assert.equal(observe(a).rows[0].kind,'REBOUND_WATCH');
 const b=closebetFixture();b.items[0].extras.provisional_mini_context_v1.bars.shift();assert.equal(observe(b).rows[0].kind,'INSUFFICIENT_HISTORY');assert.equal(observe(b).rows[0].prior20High,null);
 const c=closebetFixture();c.items[0].extras.provisional_mini_context_v1.bars.at(-1).c=999;assert.equal(observe(c).rows[0].historyBars,0);assert.equal(observe(c).rows[0].changePct,null);
 const d=closebetFixture();d.items[0].observed_at_utc='2026-12-29T05:55:00Z';assert.equal(observe(d).rows[0].stale,true);
});
test('closebet: mismatch, future observation, duplicate, insufficient turnover and confirmed rows fail closed',()=>{
 for(const mutate of [
  p=>p.day='2026-12-28',p=>p.complete_market=true,p=>p.items[0].pattern_confirmed=true,
  p=>p.items[0].extras.provisional_snapshot_id='b'.repeat(64),p=>p.items[0].observed_at_utc='2026-12-29T06:13:00Z',
  p=>{p.items.push(p.items[0]);p.total=2},p=>p.items[0].turnover_available=false,p=>p.items[0].traded_amount_krw=1,
  p=>p.total=2,p=>p.scan_asof_utc='2026-12-29T06:21:00Z'
 ]){const p=closebetFixture();mutate(p);assert.throws(()=>observe(p));}
});
test('closebet: absence/EOD cannot silently recreate candidates',()=>{
 for(const status of ['NOT_PUBLISHED','VERIFIED_EOD_AVAILABLE']){
  const p={...closebetFixture(),data_status:status,total:0,items:[]};
  assert.equal(observe(p).status,status);assert.deepEqual(observe(p).rows,[]);
  assert.throws(()=>observe({...p,items:closebetFixture().items}));
 }
});
test('closebet: manual, bounded query reuses only existing read route, no AI/rank/store parameters',()=>{
 const u=makeClosebetQuery('https://example.invalid',closebetDay,'fixture',300,1);
 assert.equal(u.pathname,'/api/research/provisional-patterns');assert.equal(u.searchParams.get('min_amount_eok'),'300');assert.equal(u.searchParams.get('sort'),'recent');assert.equal(u.searchParams.has('ai_only'),false);
 assert.throws(()=>makeClosebetQuery('https://example.invalid',closebetDay,'',0,1));assert.throws(()=>makeClosebetQuery('https://example.invalid',closebetDay,'',300,1001));
 assert.equal(kstDay(new Date('2026-12-28T15:00:00Z')),closebetDay);
 const ui=readFileSync(new URL('../web/src/ClosebetObservation.tsx',import.meta.url),'utf8');
 assert.match(ui,/credentials:'include',cache:'no-store'/);assert.doesNotMatch(ui,/setInterval|localStorage|method:\s*['"]POST/);assert.match(ui,/JSON.stringify\(\{version:query.scope/);
});


import {DatabaseSync} from 'node:sqlite';
import {closebetParams,closebetLiveRead} from '../worker/src/closebet-live-read.ts';
import {makeClosebetRawQuery,readClosebetRawPage,candleFacts,closebetReview} from '../web/src/closebet-observation.ts';
test('raw closebet SQL: exact receipt evidence, post-close coverage, turnover sort, prior history, no pattern dependency',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
 db.exec(`CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT,row_count INTEGER);
 CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,name TEXT,market TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,amount INTEGER,PRIMARY KEY(trade_day,code));
 CREATE TABLE blue_kis_provisional_daily_v1(trade_day TEXT,reference_day TEXT,market TEXT,code TEXT,name TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,volume INTEGER,observed_at_utc TEXT,source TEXT,date_basis TEXT);
 CREATE TABLE blue_kis_live_quotes_r141(trade_date TEXT,market TEXT,code TEXT,received_at_utc TEXT,payload_json TEXT);`);
 const ref='2026-12-28', day=closebetDay;
 for(let d=9;d<=28;d++){
  const dt='2026-12-'+String(d).padStart(2,'0');
  db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES (?,1700)').run(dt);
  db.prepare("WITH RECURSIVE nums(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM nums WHERE i<1700) INSERT INTO blue_eod_daily_v1 SELECT ?, printf('%06d',i), 'fixture'||i,'KOSPI',96,100,90,95,10000000000 FROM nums").run(dt);
 }
 // One candidate lacks a past session; current reference remains complete.
 db.exec("DELETE FROM blue_eod_daily_v1 WHERE code='000002' AND trade_day='2026-12-09'");
 const daily='KIS_REST_INQUIRE_DAILY_PRICE_PROVISIONAL';
 const insert=(i,at,amount,mutate=null,withReceipt=true)=>{
  const code=String(i).padStart(6,'0');
  db.prepare('INSERT INTO blue_kis_provisional_daily_v1 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(day,ref,'J',code,code,99,112,96,105,123,at,daily,'KIS_REPORTED_TRADE_DATE');
  const p={code,trade_date_kst:day,received_at_utc:at,reported_trade_date:'20261229',source:'KIS_REST_INQUIRE_DAILY_PRICE',is_confirmed_daily:false,price:105,open:99,high:112,low:96,accumulated_volume:123,accumulated_amount_krw:amount};
  if(mutate)mutate(p);
  if(withReceipt)db.prepare('INSERT INTO blue_kis_live_quotes_r141 VALUES (?,?,?,?,?)').run(day,'J',code,at,JSON.stringify(p));
 };
 insert(1,'2026-12-29T06:31:00Z',350e8);insert(2,'2026-12-29T06:32:00Z',600e8);
 insert(3,'2026-12-29T06:29:00Z',999e8);insert(4,'2026-12-29T06:33:00Z',null);
 insert(5,'2026-12-29T06:34:00Z',90e8);insert(6,'2026-12-29T06:34:00Z',999e8,p=>p.price=999);
 insert(7,'2026-12-29T06:34:00Z',999e8,null,false);
 const run=async(sql,args)=>db.prepare(sql).all(...args);
 const now=new Date('2026-12-29T06:40:00Z'),args={minEok:300,page:1};
 const result=await closebetLiveRead(run,day,ref,1700,'',args,now);
 assert.equal(result.raw_count,7);assert.equal(result.observed_count,4);assert.equal(result.turnover_available_count,3);assert.equal(result.total,2);
 assert.equal((await closebetLiveRead(run,day,ref,1700,'',{...args,structure:'ABOVE_PREV_HIGH'},now)).total,2);
 assert.equal((await closebetLiveRead(run,day,ref,1700,'',{...args,structure:'REJECTED_PREV_HIGH'},now)).total,0);
 assert.equal((await closebetLiveRead(run,day,ref,1700,'',{...args,structure:'LONG_UPPER_WICK'},now)).total,2);
 assert.equal((await closebetLiveRead(run,day,ref,1700,'',{...args,structure:'GAP_UP'},now)).total,2);
 assert.throws(()=>readClosebetRawPage({...result,structure:'REJECTED_PREV_HIGH'},day,1,now,300,'REJECTED_PREV_HIGH'));
 assert.equal((await closebetLiveRead(run,day,ref,1700,'',{...args,minEok:500},now)).total,1);
 assert.deepEqual(result.items.map(x=>x.code),['000002','000001']);
 const page=readClosebetRawPage(result,day,1,now,300);
 const screened=await closebetLiveRead(run,day,ref,1700,'',{...args,selection:'RESEARCH'},now);
 assert.equal(screened.screened_count,2);assert.equal(screened.price_gate_count,2);assert.equal(screened.history_missing_count,1);
 assert.equal(screened.total,1);assert.equal(screened.items[0].code,'000001');assert.equal(screened.items[0].candidate_kind,'BREAKOUT20');
 const screenedPage=readClosebetRawPage(screened,day,1,now,300,'ALL','RESEARCH');assert.equal(screenedPage.rows[0].candidateKind,'BREAKOUT20');
 assert.equal(screenedPage.rows[0].chartBars.length,21);
 assert.equal(screenedPage.rows[0].chartBars.at(-1).a,350e8);
 const bad=structuredClone(screened);bad.items[0].chart_bars[20].c=104;
 assert.throws(()=>readClosebetRawPage(bad,day,1,now,300,'ALL','RESEARCH'),/미니차트/);
 assert.match(closebetReview({...screenedPage.rows[0],closePositionPct:49,highPullbackPct:-13,candle:{...screenedPage.rows[0].candle,upperLongerThanBody:true}},day).assessment,/긴 윗꼬리/);
 assert.match(closebetReview({...screenedPage.rows[0],closePositionPct:97,candle:{...screenedPage.rows[0].candle,upperLongerThanBody:false}},day).assessment,/상승을 보장하지/);
 assert.throws(()=>readClosebetRawPage({...screened,items:[{...screened.items[0],candidate_kind:'RECOVER_MA20'}]},day,1,now,300,'ALL','RESEARCH'));
 db.exec("UPDATE blue_eod_daily_v1 SET high=120 WHERE code='000001' AND trade_day='2026-12-10'");
 const recover=await closebetLiveRead(run,day,ref,1700,'',{...args,selection:'RESEARCH'},now);
 assert.equal(recover.items[0].candidate_kind,'RECOVER_MA20');assert.equal(readClosebetRawPage(recover,day,1,now,300,'ALL','RESEARCH').rows[0].candidateKind,'RECOVER_MA20');
 db.exec("UPDATE blue_eod_daily_v1 SET amount=40000000000 WHERE code='000001'");
 assert.equal((await closebetLiveRead(run,day,ref,1700,'',{...args,selection:'RESEARCH'},now)).total,0);
 db.exec("UPDATE blue_eod_daily_v1 SET amount=10000000000,high=100 WHERE code='000001'");
 assert.equal(page.rows[0].prior20High,null);assert.equal(page.rows[1].prior20High,100);assert.equal(page.rows[1].amountRatio20,3.5);assert.equal(page.rows[1].ma20,95.5);
 assert.equal(page.rows[1].inverse,null);assert.deepEqual(page.rows[1].signals,[]);
 assert.equal((await closebetLiveRead(run,day,ref,1700,'fixture1',args,now)).total,1);
 db.exec("CREATE TABLE blue_symbol_directory_v1(code TEXT PRIMARY KEY,name TEXT,market TEXT,asof_day TEXT); UPDATE blue_eod_daily_v1 SET name=code WHERE code IN ('000001','000002'); INSERT INTO blue_symbol_directory_v1 VALUES ('000001','테스트전자','KOSPI','2026-12-28'),('000002','잘못된시장','KOSDAQ','2026-12-28')");
 const named=await closebetLiveRead(run,day,ref,1700,'테스트전자',args,now);
 assert.equal(named.items[0].name,'테스트전자');assert.equal(named.raw_count,7);
 assert.equal((await closebetLiveRead(run,day,ref,1700,'잘못된시장',args,now)).total,0);
 db.exec("UPDATE blue_symbol_directory_v1 SET asof_day='2026-12-30' WHERE code='000001'; UPDATE blue_kis_provisional_daily_v1 SET name='수신종목' WHERE code='000001'");
 assert.equal((await closebetLiveRead(run,day,ref,1700,'테스트전자',args,now)).total,0);
 assert.equal((await closebetLiveRead(run,day,ref,1700,'수신종목',args,now)).items[0].name,'수신종목');
 assert.equal(closebetReview(page.rows[1],day).isPostClose,true);
 assert.match(closebetReview(page.rows[1],day).priceStructure,/전일 고가 상회 유지/);
 assert.match(closebetReview(page.rows[0],day).missing,/판단 보류/);
 assert.equal((await closebetLiveRead(run,day,ref,1700,'%',args,now)).total,0);
 const early=await closebetLiveRead(run,day,ref,1700,'',args,new Date('2026-12-29T06:29:30Z'));
 assert.equal(early.observed_count,1);assert.equal(early.items[0].code,'000003');
 const earlyCandidate=await closebetLiveRead(run,day,ref,1700,'',{...args,selection:'RESEARCH'},new Date('2026-12-29T06:29:30Z'));
 assert.equal(earlyCandidate.total,1);
 db.exec("UPDATE blue_kis_provisional_daily_v1 SET observed_at_utc='2026-12-29T06:10:00Z' WHERE code='000003'; UPDATE blue_kis_live_quotes_r141 SET received_at_utc='2026-12-29T06:10:00Z',payload_json=json_set(payload_json,'$.received_at_utc','2026-12-29T06:10:00Z') WHERE code='000003'");
 const stale=await closebetLiveRead(run,day,ref,1700,'',{...args,selection:'RESEARCH'},new Date('2026-12-29T06:29:30Z'));
 assert.equal(stale.screened_count,1);assert.equal(stale.price_gate_count,0);assert.equal(stale.total,0);
 assert.equal((await closebetLiveRead(run,day,ref,1700,'',{...args,page:2},now)).items.length,0);
 assert.throws(()=>readClosebetRawPage({...result,observed_count:8},day,1,now,300));
 // Rejected high filters operate on the entire eligible set before pagination.
 db.exec("UPDATE blue_kis_provisional_daily_v1 SET close=100 WHERE code='000002'; UPDATE blue_kis_live_quotes_r141 SET payload_json=json_set(payload_json,'$.price',100) WHERE code='000002'");
 const rejected=await closebetLiveRead(run,day,ref,1700,'',{...args,structure:'REJECTED_PREV_HIGH'},now);
 assert.equal(rejected.total,1);assert.equal(rejected.observed_count,4);assert.equal(rejected.items[0].code,'000002');
 assert.equal(readClosebetRawPage(rejected,day,1,now,300,'REJECTED_PREV_HIGH').rows[0].candle.priorHighState,'UNKNOWN');
 for(let i=10;i<=21;i++)insert(i,'2026-12-29T06:35:00Z',1000e8+i);
 const paged=await closebetLiveRead(run,day,ref,1700,'',{...args,structure:'ABOVE_PREV_HIGH',page:2},now);
 assert.equal(paged.total,13);assert.equal(paged.items.length,3);assert.equal(paged.items.at(-1).code,'000001');
 const researchPage2=await closebetLiveRead(run,day,ref,1700,'',{...args,selection:'RESEARCH',page:2},now);
 assert.equal(researchPage2.total,13);assert.equal(researchPage2.items.length,3);assert.equal(researchPage2.items.at(-1).code,'000001');
 for(let i=30;i<=430;i++)insert(i,'2026-12-29T06:35:00Z',1000e8+i);
 const tooMany=await closebetLiveRead(run,day,ref,1700,'',{...args,selection:'RESEARCH'},now);
 assert.equal(tooMany.candidate_status,'LIMIT_EXCEEDED');assert.equal(tooMany.total,0);assert.ok(tooMany.price_gate_count>400);assert.deepEqual(tooMany.items,[]);
 assert.equal(readClosebetRawPage(tooMany,day,1,now,300,'ALL','RESEARCH').candidateStatus,'LIMIT_EXCEEDED');
 db.exec("INSERT INTO blue_kis_live_quotes_r141 SELECT * FROM blue_kis_live_quotes_r141 WHERE code='000001'");
 await assert.rejects(closebetLiveRead(run,day,ref,1700,'',args,now),/INVALID_CLOSEBET_COUNTS/);
 }finally{db.close()}
});
test('raw route: manual bounded query; no writes or ranking side effects',()=>{
 const u=makeClosebetRawQuery('https://example.invalid',closebetDay,'',300,2);
 assert.equal(u.pathname,'/api/research/provisional');assert.equal(u.searchParams.get('view'),'closebet');assert.deepEqual(closebetParams(u.searchParams),{minEok:300,page:2,structure:'ALL',selection:'ALL'});
 assert.equal(closebetParams(new URLSearchParams('min_amount_eok=99&page=1')),null);
});

test('price structure: exact boundary, wick geometry, unknown lookback and parameter allowlist',()=>{
 assert.equal(closebetParams(new URLSearchParams('min_amount_eok=300&structure=evil')),null);
 assert.equal(makeClosebetRawQuery('https://example.invalid',closebetDay,'',500,1,'GAP_UP').searchParams.get('structure'),'GAP_UP');
 assert.equal(candleFacts(100,95,105,90,98,100).priorHighState,'REJECTED');
 assert.equal(candleFacts(100,95,100,90,98,100).priorHighState,'NOT_ABOVE');
 assert.equal(candleFacts(101,95,105,90,98,100).priorHighState,'ABOVE');
 assert.equal(candleFacts(100,100,100,100,100,null).upperWickShare,null);
 assert.equal(candleFacts(100,100,100,100,100,null).priorHighState,'UNKNOWN');
 assert.equal(candleFacts(105,99,112,96,95,100).upperLongerThanBody,true);
});

test('closebet evidence UI displays actual mini-chart and source-specific unknowns',()=>{
 const ui=readFileSync(new URL('../web/src/ClosebetObservation.tsx',import.meta.url),'utf8');
 const chart=readFileSync(new URL('../web/src/ClosebetMiniChart.tsx',import.meta.url),'utf8');
 assert.match(ui,/<ClosebetMiniChart r=\{r\}/);
 assert.match(ui,/review.sourceChecks.map/);
 assert.match(chart,/r.chartBars/);
 assert.match(chart,/미니차트 표시 보류/);
 assert.match(chart,/실제 매물대가 아닙니다/);
});

import {closebetPhase} from '../web/src/closebet-observation.ts';
test('phase uses only observed bars, matches frozen v45 A/B/C/FRESH, missing or anomalous stays unknown',()=>{
 const day='2026-12-29';
 const make=(prices)=>({price:prices.at(-1),chartBars:prices.map((c,i)=>({t:'2026-12-'+String(i+9).padStart(2,'0'),o:c,h:c,l:c,c,a:1e9}))});
 const base=Array(18).fill(100);
 assert.equal(closebetPhase(make([...base,112,111,110]),day).kind,'B_CONSOLIDATION');
 assert.equal(closebetPhase(make([...base,112,112,110]),day).kind,'A_FIRST_DECLINE');
 assert.equal(closebetPhase(make([...base,112,111,113]),day).kind,'C_CONTINUATION');
 assert.equal(closebetPhase(make([...base,112,111,125]),day).kind,'FRESH_IMPULSE');
 const b=closebetPhase(make([...base,112,111,110]),day);
 assert.equal(b.pullLow,110);assert.equal(b.impulseLow,112);assert.equal(b.priorPeak,112);
 assert.equal(closebetPhase(make(Array(21).fill(100)),day).kind,'NO_IMPULSE');
 assert.equal(closebetPhase(make([...base,112,111,170]),day).kind,'UNKNOWN');
 assert.equal(closebetPhase({price:100},day).kind,'UNKNOWN');
 assert.equal(closebetPhase(make([...base,112,111,110]),'2026-12-28').kind,'UNKNOWN');
});
test('integration preserves research selection and uses explicit non-trading context labels',()=>{
 const main=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 const ui=readFileSync(new URL('../web/src/ClosebetObservation.tsx',import.meta.url),'utf8');
 assert.match(main,/B30 하단 상향 돌파\(1\.8·20\)/);
 assert.match(main,/아래→위 돌파/);
 assert.match(ui,/StockCardClassification code=\{r.code\}/);
 assert.match(ui,/종목 기관·외국인 순매수 및 시장 내 순위/);
 assert.match(ui,/익일 강제 매도 또는 한 달 자동 보유 조건이 아닙니다/);
 assert.match(ui,/수평 관찰 기준/);
});
