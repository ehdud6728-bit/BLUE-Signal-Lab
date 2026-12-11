import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {exploratorySearchTip,SEARCH_TIP_EVIDENCE,SEARCH_TIP_REPLICATION} from '../web/src/exploratory-search-tip.ts';
const day='2026-11-30';
const extras={slow_12_5_5_gc:true,slow_12_5_5_last_gc:day,diagnostic_status:'R08_RESEARCH_EOD'};
test('only exact-day EOD scanner signal displays a research tip',()=>{
 assert.equal(exploratorySearchTip(day,extras,false)?.title,'연구 중 · Stoch 12·5·5 GC');
 for(const flag of [true,1,'1','true','True'])assert.ok(exploratorySearchTip(day,{...extras,slow_12_5_5_gc:flag},false));
 for(const flag of [false,0,'0','false',null,undefined,'yes',2])assert.equal(exploratorySearchTip(day,{...extras,slow_12_5_5_gc:flag},false),null);
});
test('missing, wrong-day, provisional and unsupported source do not display',()=>{
 assert.equal(exploratorySearchTip(day,undefined,false),null);
 assert.equal(exploratorySearchTip(day,{...extras,slow_12_5_5_last_gc:'2026-11-27'},false),null);
 assert.equal(exploratorySearchTip(day,extras,true),null);
 assert.equal(exploratorySearchTip(day,{...extras,diagnostic_status:'NO_PRICE_HISTORY'},false),null);
 assert.equal(exploratorySearchTip(day,{...extras,diagnostic_status:undefined},false),null);
});
test('historical results are retrospective and 10 sessions are not mature',()=>{
 assert.equal(exploratorySearchTip(day,extras,false)?.retrospective,false);
 assert.equal(exploratorySearchTip('2026-11-27',{...extras,slow_12_5_5_last_gc:'2026-11-27'},false)?.retrospective,true);
 const e=SEARCH_TIP_EVIDENCE;
 assert.equal(e.yes+e.no+e.unknown,e.observed);
 assert.equal(e.mature10,0);
 assert.equal(e.yesHit15,9);assert.equal(e.noHit15,71);
 assert.equal(e.yesDown10,11);assert.equal(e.noDown10,270);
});
test('only search card display wiring, no promotion or provisional match',()=>{
 const main=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 assert.equal(main.match(/<ExploratorySearchTip day=\{r\.day\} extras=\{r\.extras\} provisional=\{r\.provisional\}\/>/g)?.length,2);
 const component=readFileSync(new URL('../web/src/ExploratorySearchTip.tsx',import.meta.url),'utf8');
 assert.match(component,/전체 우위 미재현/);
 assert.match(component,/초기 기간 10일 미성숙/);
 assert.match(component,/11월 초 재검증/);
 assert.match(component,/5일 최고수익 평균/);
});

test('research tip selection travels to full server search and cannot silently fall back',()=>{
 const main=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 assert.match(main,/researchTipOnlyRef\.current=next;setResearchTipOnly\(next\)/);
 assert.match(main,/u\.searchParams\.set\('research_tip',researchTip\)/);
 assert.match(main,/!selectedResearchTip&&!selectedWatermelon&&!selectedRotation&&!todaySearch&&!confirmedReadOnly/);
 assert.match(main,/d\.research_tip!==researchTip/);
 assert.match(main,/if\(selectedResearchTip\|\|selectedWatermelon\)throw Error\('연구 중 패턴 필터는 확정 일봉 전용/);
 assert.match(main,/연구 중 패턴 필터 적용/);
 assert.match(main,/const visibleRows=rows\.filter\(r=>!r\.provisional\|\|activeProvisional!==null\)/);
});

test('separate replication records non-reproduction without changing filter predicate',()=>{
 const r=SEARCH_TIP_REPLICATION;
 assert.equal(r.status,'NOT_REPRODUCED_OVERALL');
 for(const x of [r.five,r.ten]){
  assert.equal(x.yes+x.no+x.unknown,x.observed);
  assert.ok(x.yesPeak<x.noPeak);
  assert.ok(x.yesHit15/x.yes<x.noHit15/x.no);
 }
 assert.equal(r.five.yesDown10,91);assert.equal(r.five.noDown10,483);
 assert.equal(r.ten.yesDown10,129);assert.equal(r.ten.noDown10,786);
 assert.equal(r.parityKnown,1988);assert.equal(r.parityMismatch,0);
 assert.ok(exploratorySearchTip(day,extras,false));
});
