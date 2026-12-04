import test from 'node:test';
import assert from 'node:assert/strict';
import {responseMatchesSearchScope,provisionalMatchesDay,compactSearchDate,showConfirmedFallback,provisionalSearchSummary} from '../web/src/search-date-scope.ts';
const day='2026-11-30',today='2026-12-01';
const scope={mode:'single',start:day,end:day};
const result={...scope,data_status:'AVAILABLE',items:[{day,code:'005930'}],daily_counts:[{day}]};
test('confirmed results must match request and ledger dates',()=>{
 assert.equal(responseMatchesSearchScope(result,scope),true);
 assert.equal(responseMatchesSearchScope(result,{mode:'single',start:today,end:today}),false);
 assert.equal(responseMatchesSearchScope({...result,items:[{day:today}]},scope),false);
 assert.equal(responseMatchesSearchScope({...result,daily_counts:[{day:today}]},scope),false);
 assert.equal(responseMatchesSearchScope({...result,items:[{day,provisional:true}]},scope),false);
 assert.equal(responseMatchesSearchScope({...result,data_status:'NOT_IMPORTED',items:[],daily_counts:[]},scope),true);
 assert.equal(responseMatchesSearchScope({...result,data_status:'NOT_IMPORTED'},scope),false);
});
test('range can omit unimported dates but cannot return rows outside range or unaudited dates',()=>{
 const s={mode:'range',start:'2026-11-26',end:today};
 const r={...result,...s};
 assert.equal(responseMatchesSearchScope(r,s),true);
 assert.equal(responseMatchesSearchScope({...r,items:[{day:'2026-11-27'}]},s),false);
 assert.equal(responseMatchesSearchScope({...r,daily_counts:[{day},{day}]},s),false);
});
test('provisional response header and observation must match the Korean trading date',()=>{
 const item={observed_at_utc:'2026-12-01T01:00:00Z'};
 assert.equal(provisionalMatchesDay({day:today,items:[item]},today),true);
 assert.equal(provisionalMatchesDay({day:today,items:[{...item,day}]},today),false);
 assert.equal(provisionalMatchesDay({day:today,items:[{observed_at_utc:'2026-11-30T05:00:00Z'}]},today),false);
 assert.equal(provisionalMatchesDay({day,items:[]},today),false);
 assert.equal(provisionalMatchesDay({day:today,items:[]},today),true);
});

test('quick date shows complete short year/month/day without changing ISO search dates',()=>{
 assert.equal(compactSearchDate('2026-12-02'),'26.12.02');
 assert.equal(compactSearchDate('2027-01-02'),'27.01.02');
 assert.equal(compactSearchDate('2028-02-29'),'28.02.29');
 for(const bad of ['',null,'2026-02-29','2026-13-01','26.12.02'])assert.equal(compactSearchDate(bad),'날짜 선택');
 assert.equal(responseMatchesSearchScope(result,scope),true);
});
test('all three quick date fields use native ISO value and a separate short visual label',async()=>{
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 const component=await readFile(new URL('../web/src/QuickSearchDate.tsx',import.meta.url),'utf8');
 const css=await readFile(new URL('../web/src/r1599-pattern-filters.css',import.meta.url),'utf8');
 for(const [value,handler] of [['date','chooseDate'],['start','chooseStart'],['end','chooseEnd']]){
  assert.ok(main.includes('<QuickSearchDate value={'+value+'}'));
  assert.ok(main.includes('onChange={'+handler+'}/>'));
 }
 assert.match(component,/type="date" aria-label=\{label\} value=\{value\}/);
 assert.match(component,/onChange\(e.currentTarget.value\)/);
 assert.match(component,/aria-hidden="true">\{compactSearchDate\(value\)\}/);
 assert.match(css,/minmax\(88px,1.35fr\) minmax\(0,1fr\) minmax\(0,.8fr\)/);
});

test('valid same-day provisional zero and nonzero results never offer previous date fallback',()=>{
 const v={mode:'single',date:'2026-12-04',today:'2026-12-04',latest:'2026-12-03',dataStatus:'',hasProvisional:true};
 assert.equal(showConfirmedFallback(v),false);
 assert.equal(showConfirmedFallback({...v,dataStatus:'NOT_IMPORTED'}),false);
 assert.equal(showConfirmedFallback({...v,hasProvisional:false}),false);
 assert.equal(showConfirmedFallback({...v,hasProvisional:false,dataStatus:'NOT_IMPORTED'}),true);
 assert.equal(showConfirmedFallback({...v,hasProvisional:false,dataStatus:'NOT_IMPORTED',latest:null}),false);
 assert.equal(showConfirmedFallback({...v,hasProvisional:false,dataStatus:'NOT_IMPORTED',latest:undefined}),false);
 assert.equal(showConfirmedFallback({...v,hasProvisional:false,dataStatus:'NOT_IMPORTED',latest:v.date}),false);
 assert.equal(showConfirmedFallback({...v,hasProvisional:false,dataStatus:'NOT_IMPORTED',mode:'range'}),false);
 assert.equal(provisionalSearchSummary(v.date,0),'2026-12-04 KIS 잠정 검색 완료 (0건)');
 assert.equal(provisionalSearchSummary(v.date,8),'2026-12-04 KIS 잠정 검색 완료 (8건)');
});
test('search UI distinguishes provisional result date and confirmed latest day',async()=>{
 const {readFile}=await import('node:fs/promises');
 const main=await readFile(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 assert.ok(main.includes('showConfirmedFallback({mode,date,today:todayKST(),latest,dataStatus,hasProvisional:!!activeProvisional})'));
 assert.ok(main.includes('검색 결과: ${activeProvisional.day} · KIS 잠정'));
 assert.ok(main.includes('provisionalSearchSummary(live.day,live.total)'));
 assert.ok(main.includes('if(latest&&showConfirmedFallback({mode,date,today:todayKST(),latest,dataStatus,hasProvisional:!!activeProvisional}))void search(1,false,gcFields,gcLogic,latest)'));
 assert.ok(main.includes('조건 적용 전 검출'));
 assert.ok(main.includes('현재 조건 {activeProvisional.total.toLocaleString()}'));
});
