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
