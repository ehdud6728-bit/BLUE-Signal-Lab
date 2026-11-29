import assert from 'node:assert/strict';
import {test} from 'node:test';
import {gcEvidence,summarize} from './early-nov-stoch-gc.mjs';
import {evaluate} from './price-structure-10-20.mjs';
const calendar=Array.from({length:100},(_,i)=>new Date(Date.UTC(2026,7,1+i)).toISOString().slice(0,10));
const day=calendar[60],code='000001';
const bars=calendar.slice(0,61).map((t,i)=>({t,o:200-i,h:202-i,l:198-i,c:200-i}));
bars[60]={...bars[60],o:150,h:170,l:145,c:165};
const row={trade_day:day,code,chart:{asof:day,bars}};
const at=(d)=>{const b=bars.find(x=>x.t===d);return b?{open:b.o,high:b.h,low:b.l,close:b.c}:null};
test('same 61 bars and 21 audited overlap are required; gaps never become NO',()=>{
 const a=gcEvidence(row,calendar,at,calendar[40]);
 assert.notEqual(a.flag,'UNKNOWN');assert.equal(a.checked,21);
 assert.equal(gcEvidence(row,calendar,at,calendar[41]).flag,'UNKNOWN');
 assert.equal(gcEvidence(row,calendar,d=>d===calendar[50]?null:at(d),calendar[40]).flag,'UNKNOWN');
 assert.equal(gcEvidence({...row,chart:{...row.chart,bars:bars.slice(1)}},calendar,at,calendar[40]).flag,'UNKNOWN');
 assert.equal(gcEvidence({...row,chart:{...row.chart,price_adjusted:true}},calendar,at,calendar[40]).flag,'UNKNOWN');
});
test('known cohorts preserve unknown and incomplete rather than failures',()=>{
 const e={day,code,base:{market:'KOSPI',close:100}};
 const look=()=>({market:'KOSPI',open:100,high:115,low:90,close:98});
 const good=evaluate(e,calendar,look,5,'NEXT_OPEN');
 const x=summarize([{...e,flag:'YES',result:good},{...e,flag:'NO',result:{complete:false}},{...e,flag:'UNKNOWN',result:good}]);
 assert.equal(x.overall.n,3);assert.equal(x.overall.complete,2);
 assert.equal(x.yes.targets[15].hits,1);assert.equal(x.yes.outcome_summary.downside_targets[10].n,1);
 assert.equal(x.no.complete,0);assert.equal(x.no.targets[15].rate_pct,null);
 assert.equal(x.unknown.complete,1);
});
