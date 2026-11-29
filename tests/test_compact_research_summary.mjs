import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compactResearchSummary} from '../web/src/compact-research-summary.ts';
import {synthesizeStockResearch} from '../web/src/stock-research-synthesis.ts';
const p={pattern:'ENV20_LOWER_TOUCH|BULL|CLOSE_MID',horizon:3,n:102,dates:11,stocks:98,up_pct:83.3,median_pct:8.36,mean_pct:7,profit_factor:2,payoff_ratio:1.5,worst_5pct_mean_pct:-13.10,min_pct:-18.39,calculation_audit:'RECOMPUTED_MATCH'};
const h={pattern:p.pattern,feature:'CANDLE',value:'BULL',status:'INSUFFICIENT_HOLDOUT'};
test('short Korean summary keeps actual historical scope, downside, and follow-up limits',()=>{
 const s=synthesizeStockResearch([p],[h],null,null,null);
 const r=compactResearchSummary(s,[p],[h],true,false);
 assert.equal(r.title,'과거 성과 양호');assert.equal(r.pattern,'엔벨20 하단 터치 · 일반 양봉 · 종가가 캔들 중간');
 assert.equal(r.scope,'3일 종가 · 102건');assert.equal(r.up,'83.3%');assert.equal(r.median,'+8.36%');
 assert.match(r.risk,/-13\.10%.*-18\.39%/);assert.match(r.limits,/사후 참고.*후속 표본 부족/);
});
test('mixed evidence cannot become positive only or choose highest observed return',()=>{
 const loss={...p,pattern:'ENV40',median_pct:-4,up_pct:30,worst_5pct_mean_pct:-20,min_pct:-30};
 const s=synthesizeStockResearch([loss,p],[],null,null,null);
 const r=compactResearchSummary(s,[loss,p],[],false,true);
 assert.equal(r.title,'연구 결과 엇갈림');assert.equal(r.median,'-4.00%');assert.match(r.scope,/대표 1\/2/);assert.match(r.risk,/-30\.00%/);assert.match(r.limits,/장중 잠정/);
});
test('unknown evidence does not invent metrics or a favorable verdict',()=>{
 const r=compactResearchSummary(synthesizeStockResearch([],[],null,null,null),[],[],false,false);
 assert.equal(r.title,'판단 자료 부족');assert.equal(r.up,null);assert.equal(r.risk,null);
});
test('full original evidence remains behind a separately collapsed details control',()=>{
 const s=readFileSync(new URL('../web/src/StockResearchReference.tsx',import.meta.url),'utf8');
 assert.match(s,/className="sr-brief"/);assert.match(s,/<details className="sr-full-evidence"/);
 assert.ok(s.indexOf('className="sr-brief"')<s.indexOf('className="sr-full-evidence"'));
 assert.ok(s.indexOf('className="sr-full-evidence"')<s.indexOf('synthesis.positive.map'));
});
