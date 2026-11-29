import assert from 'node:assert/strict';
import {test} from 'node:test';
import {gcEvidence,summarize,gcStructureFeatures,gcStructureSummary,GC_STRUCTURE_KEYS} from './early-nov-stoch-gc.mjs';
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

test('GC structure uses prior audited data only, treats missing and supply estimates separately',()=>{
 const look=d=>{if(d>day)throw Error('FUTURE_READ');const b=at(d);return b?{...b,market:'KOSPI',amount:100+calendar.indexOf(d)}:null};
 const base={market:'KOSPI',close:165};
 const f=gcStructureFeatures(row,calendar,look,calendar[40],base);
 assert.equal(f.prior_lower_high_and_low,'YES');
 assert.equal(f.amount_recovery_prior5_vs_previous5,'YES');
 assert.equal(f.upper_supply_room_ge8_or_absent,'UNKNOWN');
 const missing=gcStructureFeatures(row,calendar,d=>d===calendar[50]?null:look(d),calendar[40],base);
 assert.ok(GC_STRUCTURE_KEYS.every(k=>missing[k]==='UNKNOWN'));
 const supply=gcStructureFeatures({...row,extras:{supply_strength_method:'DAILY_HL_UNIFORM_120_V2',supply_profile_status:'NO_UPPER_CONCENTRATION'}},calendar,look,calendar[40],base);
 assert.equal(supply.upper_supply_room_ge8_or_absent,'YES');
});
test('within-pattern cohorts conserve unknown, incomplete, hits and terminal losses',()=>{
 const e={day,code,base:{market:'KOSPI',close:100},signalNames:['BB20_LOWER']};
 const result=evaluate(e,calendar,()=>({market:'KOSPI',open:100,high:115,low:90,close:98}),5,'NEXT_OPEN');
 const rows=gcStructureSummary([{...e,flag:'YES',result,gcStructure:{prior_lower_high_and_low:'YES'}},{...e,flag:'YES',result:{complete:false},gcStructure:{prior_lower_high_and_low:'NO'}},{...e,flag:'NO',result},{...e,flag:'UNKNOWN',result}]);
 const g=rows.find(r=>r.scope==='BB20_LOWER_GC');
 assert.equal(g.baseline.n,2);assert.equal(g.baseline.complete,1);assert.equal(g.features[0].yes.targets[15].hits,1);assert.equal(g.features[0].yes.outcome_summary.loss.n,1);assert.equal(g.features[0].no.complete,0);
 assert.equal(rows.find(r=>r.scope==='BB20_LOWER_NO_GC').features[0].unknown.n,1);
 assert.equal(rows.find(r=>r.scope==='BB20_LOWER_UNKNOWN_GC').baseline.n,1);
});
