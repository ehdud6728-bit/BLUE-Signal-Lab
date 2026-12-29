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
 assert.match(ui,/credentials:'include',cache:'no-store'/);assert.doesNotMatch(ui,/setInterval|localStorage|method:\s*['"]POST/);assert.match(ui,/JSON.stringify\(\{version:CLOSEBET_VERSION/);
});
