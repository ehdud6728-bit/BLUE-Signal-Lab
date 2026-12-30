import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedCandleFeatures,exactConditionMatch,selectStockResearch} from '../web/src/stock-research-reference.ts';
const asof='2026-11-24',base='ENV20_LOWER_TOUCH',signals=[base],features=['BULL','BODY_30_50','CLOSE_MID'];
const row=(pattern,n=40)=>({pattern,group:'detail_rankings',horizon:3,n,dates:6,stocks:20});
const profile=(pattern,feature,value,status='INSUFFICIENT_HOLDOUT')=>({pattern,window:28,horizon:3,outcome:'CLOSE',target_pct:10,feature,value,status,train:{n:40},holdout:{n:0}});
const args={day:'2026-11-25',asof,signals,features,profit:{asof,rows:[row(base,200),row(base+'|BULL|BODY_30_50',40),row(base+'|BULL|CLOSE_MID',70),row(base+'|BULL|AMOUNT_5|2_3',90)]},profiles:{asof,rows:[profile(base+'|BULL|BODY_30_50','CLOSE_POSITION','CLOSE_MID'),profile(base,'AMOUNT_5','2_3'),profile(base,'CLOSE_POSITION','CLOSE_HIGH')]}};
test('exact base and candle compound, never unsupported extra conditions',()=>{
 const f=verifiedCandleFeatures(features);
 assert.equal(exactConditionMatch(base+'|BULL|CLOSE_MID',signals,f),true);
 assert.equal(exactConditionMatch(base+'|BULL|CLOSE_HIGH',signals,f),false);
 assert.equal(exactConditionMatch(base+'|BULL|MARKET_BROAD_WEAK',signals,f),false);
 assert.equal(exactConditionMatch(base+'|AMOUNT_5|2_3',signals,f),false);
 assert.equal(exactConditionMatch(base+'|BULL',[],f),false);
});
test('choose representative by specificity then sample count, not returns',()=>{
 const r=selectStockResearch(args);
 assert.equal(r.profits.length,1);
 assert.equal(r.profits[0].pattern,base+'|BULL|CLOSE_MID');
 assert.equal(r.high.length,1);
 assert.equal(r.high[0].status,'INSUFFICIENT_HOLDOUT');
});
test('missing or contradictory features never infer matches',()=>{
 for(const features of [null,[],['BULL','BEAR','CLOSE_MID']]){
  const r=selectStockResearch({...args,features});
  assert.equal(r.profits[0].pattern,base);
  assert.equal(r.high.length,0);
 }
 const r=selectStockResearch({...args,features:['BULL','CLOSE_LOW','CLOSE_HIGH']});
 assert.equal(r.high.length,0);
});
test('stale study and retrospective separation',()=>{
 assert.equal(selectStockResearch({...args,day:asof}).profits.length,0);
 assert.equal(selectStockResearch({...args,day:asof,allowRetrospective:true}).retrospective,true);
 assert.equal(selectStockResearch({...args,day:'2026-11-31'}).profits.length,0);
 assert.equal(selectStockResearch({...args,profit:{...args.profit,asof:'2026-11-23'}}).profits.length,0);
});

test('representative feature choice does not favor positive holdout direction',()=>{
 const precise={...profile(base+'|BULL|BODY_30_50','CLOSE_POSITION','CLOSE_MID','HOLDOUT_DISAGREES'),train:{n:80},holdout:{n:40}};
 const broad=profile(base,'CLOSE_POSITION','CLOSE_MID','HOLDOUT_AGREES_EXPLORATORY');
 const r=selectStockResearch({...args,profiles:{asof,rows:[broad,precise]}});
 assert.equal(r.high.length,1);
 assert.equal(r.high[0].status,'HOLDOUT_DISAGREES');
});


import {buildProfitabilityIndex,selectProfitabilityEvidence,matchProfitability,profitabilityFamily} from '../web/src/profitability-evidence.ts';
const eRow=(pattern,group='rankings',horizon=3,n=40)=>({pattern,group,horizon,n,dates:6,stocks:20});
const marker='AUDITED_AI_CONTEXT_V1';
test('extended conditions require exact exclusive audited source tags',()=>{
 const amount=eRow(base+'|BULL|AMOUNT_20|GE_3','turnover_rankings');
 const market=eRow(base+'|BROAD_WEAK','market_rankings');
 const ret=eRow(base+'|BULL|NEGATIVE','detail_rankings');
 const f=['BULL',marker,'AMOUNT_20|GE_3','MARKET_BROAD_WEAK','NEGATIVE'];
 assert.equal(matchProfitability(amount,f),'MATCH');
 assert.equal(matchProfitability(market,f),'MATCH');
 assert.equal(matchProfitability(ret,f),'MATCH');
 assert.equal(matchProfitability(amount,f,true),'UNKNOWN');
 assert.equal(matchProfitability(amount,f.filter(x=>x!==marker)),'UNKNOWN');
 assert.equal(matchProfitability(amount,[...f,'PROVISIONAL_AI_CONTEXT_V1']),'UNKNOWN');
 assert.equal(matchProfitability(amount,[...f,'AMOUNT_20|2_3']),'UNKNOWN');
 assert.equal(matchProfitability(market,[...f,'MARKET_MIXED']),'UNKNOWN');
 assert.equal(matchProfitability(ret,[...f,'UP_0_2']),'UNKNOWN');
 assert.equal(matchProfitability(amount,['BEAR',marker,'AMOUNT_20|GE_3']),'MISMATCH');
 assert.equal(matchProfitability(eRow(base+'|BULL|GE_3','turnover_rankings'),f),'UNSUPPORTED');
});
test('same family grouped, all rows retained, horizons separated, no outcome sorting',()=>{
 const a=eRow('BB30_LOWER','rankings',3,90);
 const b={...eRow('BB30_LOWER_ALT|BULL','candle_rankings',3,40),mean_pct:-99};
 const c={...eRow('BB30_LOWER|BULL','candle_rankings',3,70),mean_pct:1};
 const d=eRow('BB30_LOWER_ALT|BULL','candle_rankings',20,80);
 const hidden=eRow('BB30_LOWER|BULL|AMOUNT_20|GE_3','turnover_rankings');
 const no=eRow('BB30_LOWER|BEAR','candle_rankings');
 const low=eRow('BB30_LOWER','rankings',1,10);
 const index=buildProfitabilityIndex({asof,rows:[a,b,c,d,hidden,no,low,b]});
 const input={day:'2026-11-25',asof,signals:['BB30_LOWER','BB30_LOWER_ALT','BB30_LOWER'],features:['BULL']};
 const r=selectProfitabilityEvidence(index,input);
 assert.equal(r.groups.length,2);
 assert.deepEqual(r.groups[0].rows,[c,b,a]);
 assert.equal(r.groups[0].representative,c);
 assert.equal(r.groups[1].horizon,20);
 assert.deepEqual(r.counts.get(3),{matched:3,unknown:1,mismatch:1,unsupported:0});
 assert.equal(profitabilityFamily('BB30_LOWER_RECLAIM'),'BB30_LOWER');
 assert.equal(selectProfitabilityEvidence(index,{...input,day:asof,provisional:true}).groups.length,0);
 assert.equal(selectProfitabilityEvidence(index,{...input,asof:'2026-11-23'}).groups.length,0);
 assert.equal(selectProfitabilityEvidence(index,{...input,day:'2026-11-31'}).groups.length,0);
});
test('no cross-family borrowing or contradictory candle inference',()=>{
 const r=eRow(base+'|BULL|BODY_30_50','detail_rankings');
 assert.equal(matchProfitability(r,['BULL','BEAR','BODY_30_50']),'UNKNOWN');
 assert.equal(matchProfitability(r,['BULL','BODY_30_50','BODY_50_70']),'UNKNOWN');
 assert.equal(matchProfitability(r,['BULL','BODY_50_70']),'MISMATCH');
 assert.equal(selectProfitabilityEvidence(buildProfitabilityIndex({asof,rows:[r]}),{...args,signals:['ENV20']}).groups.length,0);
});
