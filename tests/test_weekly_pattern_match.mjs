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
