import {test} from 'node:test';
import assert from 'node:assert/strict';
import {weeklyMatches,weeklyStrongSignals} from '../web/src/weekly-pattern-match.ts';
const dates=['2026-11-19','2026-11-20','2026-11-23','2026-11-24','2026-11-25'];
const row={pattern:'ENV20_LOWER_TOUCH|BULL|BODY_30_50',group:'detail_rankings',tier:'SHORT_RECOMMENDATION',n:50,wins:40,stocks:32,dates:5,up_pct:80,mean_pct:4,median_pct:3,baseline_n:100,baseline_up_pct:75,daily:dates.map(day=>({day,n:10,wins:8}))};
const data={status:'READY',asof:'2026-11-30',horizon:3,signal_days:dates,rows:[row]};
const match=(d=data,f=['BULL','BODY_30_50'],day='2026-12-01')=>weeklyMatches(d,'2026-11-30',day,['ENV20_LOWER_TOUCH'],f);
test('exact signal and candle conditions match',()=>{assert.equal(match().rows.length,1);assert.equal(match(data,['BULL','BODY_50_70']).rows.length,0);assert.equal(match(data,undefined,'2026-11-27').retrospective,true)});
test('stale, incomplete and unsupported results fail closed',()=>{assert.equal(match({...data,asof:'2026-11-27'}),null);assert.equal(match({...data,status:'INSUFFICIENT_COVERAGE'}),null);assert.equal(match({...data,rows:[{...row,pattern:'ENV20_LOWER_TOUCH|BULL|AMOUNT_5|1_1_5'}]}).rows.length,0)});
test('counts, tier and daily reconciliation enforced',()=>{assert.equal(match({...data,rows:[{...row,wins:42}]}).rows.length,0);assert.equal(match({...data,rows:[{...row,tier:'WATCH'}]}).rows.length,0);assert.equal(match({...data,rows:[{...row,daily:dates.map(day=>({day,n:10,wins:7}))}]}).rows.length,0)});
test('ambiguous candle cannot match and watch never outranks strong',()=>{assert.equal(match(data,['BULL','BEAR','BODY_30_50']).rows.length,0);const w={...row,pattern:'ENV20_LOWER_TOUCH',group:'rankings',tier:'WATCH',n:5,wins:5,stocks:5,up_pct:100,daily:dates.map(day=>({day,n:1,wins:1}))};assert.equal(match({...data,rows:[w,row]}).rows[0].tier,'SHORT_RECOMMENDATION')});

test('low or absent 28-day baseline is not a weekly filter',()=>{assert.equal(match({...data,rows:[{...row,baseline_n:8,baseline_up_pct:25}]}).rows.length,1);assert.equal(match({...data,rows:[{...row,baseline_n:0,baseline_up_pct:null}]}).rows.length,1)});
test('only exact strong standalone signal gets gold chip',()=>{const base={...row,pattern:'ENV20_LOWER_TOUCH',group:'rankings'};const get=rows=>weeklyStrongSignals({...data,rows},data.asof,'2026-12-01',['ENV20_LOWER_TOUCH','ENV20']);assert.equal(get([row]).size,0);assert.equal(get([base]).has('ENV20_LOWER_TOUCH'),true);assert.equal(get([base]).has('ENV20'),false);assert.equal(get([{...base,n:5,wins:5,stocks:5,up_pct:100,tier:'WATCH',daily:dates.map(day=>({day,n:1,wins:1}))}]).size,0)});

test('non-overlapping improvement reconstructs unique integer wins only',async()=>{
 const {previousWeeklyPeriod}=await import('../web/src/weekly-pattern-match.ts');
 const a={...row,n:30,wins:21,baseline_n:106,baseline_up_pct:61.32};
 const result=previousWeeklyPeriod(a);
 assert.equal(result.n,76);assert.equal(result.wins,44);assert.equal(result.improving,true);
 assert.equal(previousWeeklyPeriod({...a,baseline_n:30}),null);
 assert.equal(previousWeeklyPeriod({...a,baseline_n:106,baseline_up_pct:10}),null);
 assert.equal(previousWeeklyPeriod({...a,baseline_n:100000,baseline_up_pct:50}),null);
 assert.equal(previousWeeklyPeriod({...a,baseline_n:60,baseline_up_pct:70}).improving,false);
});
test('preset selection, exact candle membership, dedup and unknown counts',async()=>{
 const {RECENT_ASOF,RECENT_SESSIONS,RECENT_RECOMMENDATIONS}=await import('../web/src/recent-pattern-data.ts');
 const {WEEKLY_PATTERN_DATA}=await import('../web/src/weekly-pattern-data.ts');
 const {SEARCH_PRESETS,caseParams,selectedCase,matchesSelectedCase,buildAiFacets,readAiFacets,facetSelectionCount,publishedCase}=await import('../web/src/ai-case-selection.ts');
 const day=new Date(Date.parse(RECENT_ASOF+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 const preset=pattern=>({asof:RECENT_ASOF,group:'search_preset',pattern,horizon:3});
 const s=preset('ENV20_BULL'),sig=['ENV20_LOWER_TOUCH'];
 assert.equal(selectedCase(caseParams(s)),null);assert.equal(publishedCase(s),null);
 assert.deepEqual(selectedCase(caseParams(s),true),s);
 assert.equal(selectedCase(caseParams({...s,horizon:5}),true),null);
 for(const f of [['BULL'],['LONG_BULL']])assert.equal(matchesSelectedCase(s,day,sig,f),true);
 for(const f of [['DOJI'],['LOWER_WICK'],['BEAR'],['BULL','LONG_BULL'],null])assert.equal(matchesSelectedCase(s,day,sig,f),false);
 assert.equal(matchesSelectedCase(s,day,['ENV20'],['BULL']),false);
 const rows=[{code:'1',day,signals:sig,features:['BULL']},{code:'2',day,signals:sig,features:['LONG_BULL']},{code:'3',day,signals:sig,features:null},{code:'4',day,signals:sig,features:['DOJI']}];
 const facets=buildAiFacets(day,rows,true,null);
 assert.equal(facetSelectionCount(facets,s),2);assert.equal(facets.preset_options.find(x=>x.selection.pattern===s.pattern).unknown_count,1);
 assert.ok(readAiFacets(facets,day));assert.equal(readAiFacets({...facets,preset_options:[...facets.preset_options,facets.preset_options[0]]},day),null);
 assert.deepEqual(buildAiFacets(day,rows,true,s),facets);
 const saved=RECENT_RECOMMENDATIONS.slice();
 try{
 RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,{group:'candle_rankings',pattern:'ENV20_LOWER_TOUCH|BULL',tier:'SHORT_RECOMMENDATION',horizon_trading_days:5,positive_return_probability_pct:80});
 if(RECENT_SESSIONS===28){assert.equal(matchesSelectedCase(preset('RECENT28_D3'),day,sig,['BULL']),false);RECENT_RECOMMENDATIONS.push({...RECENT_RECOMMENDATIONS[0],horizon_trading_days:3});assert.equal(matchesSelectedCase(preset('RECENT28_D3'),day,sig,['BULL']),true);}
 }finally{RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,...saved);}
 const {validatedWeeklySnapshot,previousWeeklyPeriod}=await import('../web/src/weekly-pattern-match.ts');
 const weekly=validatedWeeklySnapshot(WEEKLY_PATTERN_DATA,RECENT_ASOF);
 if(weekly&&RECENT_SESSIONS===28&&selectedCase(caseParams(preset('RECENT5_D3')),true)){
 for(const r of weekly.rows){
  const [base,shape,detail]=r.pattern.split('|'),f=shape?[shape,...(detail?[detail]:[])]:['BULL'];
  // Compare the entire weekly union, since multiple published patterns can match one stock.
  const matched=weekly.rows.filter(x=>{const [b,a,d]=x.pattern.split('|');return b===base&&(!a||f.includes(a))&&(!d||f.includes(d));});
  assert.equal(matchesSelectedCase(preset('RECENT5_D3'),day,[base],f),matched.some(x=>x.tier==='SHORT_RECOMMENDATION'));
  assert.equal(matchesSelectedCase(preset('IMPROVING_D3'),day,[base],f),matched.some(x=>previousWeeklyPeriod(x)?.improving));
 }
 }
});

test('corner labels reuse exact preset membership and retain overlaps without extra recommendation',async()=>{
 const {RECENT_ASOF,RECENT_SESSIONS,RECENT_RECOMMENDATIONS}=await import('../web/src/recent-pattern-data.ts');
 const {WEEKLY_PATTERN_DATA}=await import('../web/src/weekly-pattern-data.ts');
 const {patternCornerLabels,selectedCase,caseParams,matchesSelectedCase}=await import('../web/src/ai-case-selection.ts');
 const {validatedWeeklySnapshot}=await import('../web/src/weekly-pattern-match.ts');
 const day=new Date(Date.parse(RECENT_ASOF+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 const keys=['RECENT28_D3','RECENT5_D3','IMPROVING_D3'];
 const cases=keys.map(pattern=>({asof:RECENT_ASOF,group:'search_preset',pattern,horizon:3}));
 const compare=(d,signals,features)=>assert.deepEqual(patternCornerLabels(d,signals,features).map(x=>x.key),cases.filter(c=>selectedCase(caseParams(c),true)&&matchesSelectedCase(c,d,signals,features)).map(c=>c.pattern));
 assert.deepEqual(patternCornerLabels(day,['ENV20_LOWER_TOUCH'],null),[]);
 assert.deepEqual(patternCornerLabels(day,['ENV20_LOWER_TOUCH'],['BULL','LONG_BULL']),[]);
 assert.deepEqual(patternCornerLabels('2026-02-30',['ENV20_LOWER_TOUCH'],['BULL']),[]);
 assert.deepEqual(patternCornerLabels(day,[],['BULL']),[]);
 const saved=RECENT_RECOMMENDATIONS.slice();
 try{
  RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,{group:'candle_rankings',pattern:'ENV20_LOWER_TOUCH|BULL',tier:'SHORT_RECOMMENDATION',horizon_trading_days:3,positive_return_probability_pct:80});
  compare(day,['ENV20_LOWER_TOUCH'],['BULL']);
  if(RECENT_SESSIONS===28)assert.ok(patternCornerLabels(day,['ENV20_LOWER_TOUCH'],['BULL']).some(x=>x.key==='RECENT28_D3'));
  const weekly=validatedWeeklySnapshot(WEEKLY_PATTERN_DATA,RECENT_ASOF);
  for(const r of weekly?.rows??[]){
   const [base,shape,detail]=r.pattern.split('|'),f=shape?[shape,...(detail?[detail]:[])]:['BULL'];
   compare(day,[base],f);compare(RECENT_ASOF,[base],f);
  }
  // Inject an existing weekly strong condition into the synthetic 28-day
  // catalog to verify simultaneous categories, never choosing only one.
  const strong=weekly?.rows.find(x=>x.tier==='SHORT_RECOMMENDATION');
  if(strong&&RECENT_SESSIONS===28&&selectedCase(caseParams(cases[1]),true)){
   const [base,shape,detail]=strong.pattern.split('|'),f=shape?[shape,...(detail?[detail]:[])]:['BULL'];
   RECENT_RECOMMENDATIONS.push({group:strong.group,pattern:strong.pattern,tier:'SHORT_RECOMMENDATION',horizon_trading_days:3,positive_return_probability_pct:80});
   const labels=patternCornerLabels(day,[base],f);
   assert.ok(labels.some(x=>x.key==='RECENT28_D3'));assert.ok(labels.some(x=>x.key==='RECENT5_D3'));
   compare(day,[base],f);
  }
 }finally{RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,...saved);}
});

test('ENV20 doji wick fixed boundaries, unknowns and comparison presets remain separate from AI recommendation',async()=>{
 const {dojiWickTag,dojiWickState}=await import('../web/src/doji-wick-observation.ts');
 const {RECENT_ASOF}=await import('../web/src/recent-pattern-data.ts');
 const {caseParams,selectedCase,matchesSelectedCase,buildAiFacets,readAiFacets,selectedCaseUnknown,facetSelectionCount,publishedCase}=await import('../web/src/ai-case-selection.ts');
 const day='2026-12-17',signals=['ENV20_LOWER_TOUCH'];
 const preset=pattern=>({asof:RECENT_ASOF,group:'search_preset',pattern,horizon:3});
 const conservative=preset('ENV20_DOJI_LT50'),balanced=preset('ENV20_DOJI_LT70'),normal=preset('ENV20_DOJI_LT90'),extreme=preset('ENV20_DOJI_GE90');
 assert.equal(selectedCase(caseParams(preset('ENV20_DOJI_GE70')),true),null);
 assert.equal(dojiWickTag(1000,1051,951,1000),'DOJI_WICK_30_50');
 assert.equal(dojiWickTag(1000,1050,950,1000),'DOJI_WICK_50_70');
 assert.equal(dojiWickTag(1000,1031,931,1000),'DOJI_WICK_50_70');
 assert.equal(dojiWickTag(1000,1030,930,1000),'DOJI_WICK_70_90');
 assert.equal(dojiWickTag(1000,1011,911,1000),'DOJI_WICK_70_90');
 assert.equal(dojiWickTag(1000,1010,910,1000),'DOJI_WICK_GE90');
 assert.equal(dojiWickTag(1000,1000,1000,1000),null);
 assert.equal(dojiWickTag(1000,1100,900,1050),null);
 assert.equal(dojiWickTag(1000,1010,900,1010),'DOJI_WICK_GE90');
 const rows=[['DOJI','DOJI_WICK_LT30'],['DOJI','DOJI_WICK_30_50'],['DOJI','DOJI_WICK_50_70'],['DOJI','DOJI_WICK_70_90'],['DOJI','DOJI_WICK_GE90'],['DOJI'],['DOJI','DOJI_WICK_GE90','DOJI_WICK_LT30'],['BULL'],null].map((features,i)=>({code:String(i),day,signals,features}));
 const facets=buildAiFacets(day,rows,true,null);
 for(const [s,n] of [[conservative,2],[balanced,3],[normal,4],[extreme,1]]){
   assert.deepEqual(selectedCase(caseParams(s),true),s);assert.equal(publishedCase(s),null);
   assert.equal(facetSelectionCount(facets,s),n);assert.equal(facets.preset_options.find(x=>x.selection.pattern===s.pattern).unknown_count,3);
   assert.equal(rows.filter(r=>matchesSelectedCase(s,day,signals,r.features)).length,n);
   assert.equal(selectedCaseUnknown(s,signals,['DOJI']),true);
   assert.equal(matchesSelectedCase(s,day,['ENV20'],rows[2].features),false);
 }
 assert.equal(dojiWickState(signals,['DOJI','DOJI_WICK_GE90']),'GE90');assert.ok(readAiFacets(facets,day));
});
