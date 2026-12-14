import test from 'node:test';
import assert from 'node:assert/strict';
import {asofStructure,longOutcome,summarizeLong,HISTORY} from './rotation-pattern-research-long.mjs';
const b=(c,open=c,high=Math.max(c,open)+1,low=Math.min(c,open)-1)=>({open,high,low,close:c});
test('source-day structure: two later bars required; history gap/missing stays unknown',()=>{
 const a=[...Array(60).fill(100),100,110,120,117,113,109,105,100,96,93,90,95,100,105,110,108,106,104,101,103,105].map(c=>b(c));
 assert.equal(a.length,HISTORY);
 const r=asofStructure(a);assert.equal(r.status,'KNOWN');assert.equal(r.pullback,'SHAPE');assert.ok(r.pullback_up_down_ratio>1&&r.pullback_ratio<1);
 assert.equal(asofStructure(a.slice(0,-1)).status,'UNKNOWN_HISTORY');
 assert.equal(asofStructure([b(100),...a.slice(0,-1)]).pullback,'NO_MATCH');
 const broken=[...a];broken[40]=undefined;assert.equal(asofStructure(broken).status,'UNKNOWN_HISTORY');
});
test('long path: target/stop order, ambiguity, costs, cutoff and invalid gap',()=>{
 const a=[b(105,100,130,90)];
 const r=longOutcome(a,1);assert.equal(r.order30,'SAME_DAY');assert.equal(r.hit30,1);assert.equal(r.prior_low30,0);assert.ok(Math.abs(r.end-4.75)<1e-9);
 assert.equal(longOutcome([b(98,100,103,89),b(120,98,130,97)],2).order30,'DOWN_FIRST');
 assert.equal(longOutcome([b(125,100,130,99),b(100,125,126,89)],2).order30,'UP_FIRST');
 assert.equal(longOutcome(a,2).status,'PENDING');
 assert.equal(longOutcome(a,1,'MISSING').status,'MISSING');
 assert.equal(longOutcome([b(100),b(150)],2).status,'SUSPICIOUS_GAP');
});
test('advance-pull-reclaim order uses close and strictly later bars',()=>{
 const p=[b(105,100),b(110),b(104),b(111)];
 const r=longOutcome(p,4);assert.equal(r.advance,1);assert.equal(r.pull,3);assert.equal(r.reclaim,4);assert.equal(r.phase,'PB_RECLAIM');assert.equal(r.pull_days,1);
 assert.equal(longOutcome(p.slice(0,3),3).phase,'PB_NO_RECLAIM');
 assert.equal(longOutcome(p.slice(0,2),2).phase,'ADVANCE_NO_PB');
});
test('same-day industry comparison deduplicates; delayed excluded; pending not zero',()=>{
 const row=(code,sector,shape,role='FOLLOWER')=>({code,market:'KOSPI',name:code,sector_code:sector,role,entry_type:'NEW_ENTRY',recorded_day:'2026-11-25',source_day:'2026-11-25',labels:[],structure:{status:'KNOWN',rebound:shape,pullback:'NO_MATCH'},long:{20:longOutcome(Array.from({length:20},(_,i)=>i===1&&shape==='FAST'?b(125,100,130,99):b(100)),20),40:{status:'PENDING'},60:{status:'PENDING'}}});
 const a=row('000001','0002','FAST'),a2={...a,sector_code:'0003'},c=row('000002','0002','SLOW'),conf={...row('000003','0002','FAST'),role:'LEADER'},conf2={...conf,role:'FOLLOWER'};
 const r=summarizeLong([a,a2,c,conf,conf2],[a]);const f=r.reports.find(x=>x.cohort==='ALIGNED'&&x.role==='FOLLOWER'&&x.group==='ALL'&&x.h===20);
 assert.equal(f.n,2);assert.equal(f.role_conflicts,1);
 const m=r.matched.find(x=>x.role==='FOLLOWER'&&x.group==='REBOUND_FAST'&&x.h===20);assert.equal(m.days,1);assert.equal(m.treat,1);assert.equal(m.control,1);assert.equal(m.hit30_lift_pp,100);
 const pending=r.reports.find(x=>x.cohort==='ALIGNED'&&x.role==='FOLLOWER'&&x.group==='ALL'&&x.h===60);assert.equal(pending.observed,0);assert.equal(pending.hit30,null);
 assert.ok(!r.reports.some(x=>x.cohort==='DELAYED'&&x.group==='REBOUND_FAST'));
});
