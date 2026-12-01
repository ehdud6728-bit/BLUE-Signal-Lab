import {test} from 'node:test';
import assert from 'node:assert/strict';
import {predicates,summarize} from './independent-tech-study.mjs';
const days=Array.from({length:8},(_,i)=>'2026-11-'+String(i+1).padStart(2,'0'));
const stock=(code,extra={})=>({code,market:'KOSDAQ',close_price:100,eligibility:'ELIGIBLE',signal_names:[],crosses:{rsi_gc:true},indicators:{rsi:52,rsi_signal:50},...extra});
test('separate base signal and independent cross, unknown not false',()=>{
 const x=predicates(stock('000001'));
 assert.equal(x.RSI_GC,true);assert.equal(x.ENV20,false);assert.equal(x.MACD_GC,null);assert.equal(x.MA_INVERSE,null);
 assert.equal(predicates(stock('000001',{indicators:{rsi:52,rsi_signal:null}})).RSI_GC,null);
});
test('include non-search stocks, exclude ineligible and incomplete paths; no missing-date substitution',()=>{
 const prices=new Map(days.map((d,i)=>[d,new Map([['000001',{market:'KOSDAQ',close:i===0?100:110}],['000002',{market:'KOSDAQ',close:90}]])]));
 const states=new Map(days.slice(0,5).map(d=>[d,[stock('000001'),stock('000002',{crosses:{rsi_gc:true},eligibility:'SUSPICIOUS_GAP'}),stock('000003')]]));
 let out=summarize(days,prices,states,new Map());
 const week=out.find(x=>x.horizon===3&&x.window==='RECENT_5');
 assert.equal(week.status,'COMPUTED');
 const r=week.rows.find(x=>x.signal==='RSI_GC');
 assert.deepEqual([r.eligible,r.occurrences,r.n,r.missing_path,r.wins],[10,10,5,5,5]);
 assert.equal(week.rows.find(x=>x.signal==='ENV20').n,0);
 states.delete(days[2]);out=summarize(days,prices,states,new Map());
 const blocked=out.find(x=>x.horizon===3&&x.window==='RECENT_5');
 assert.equal(blocked.status,'INSUFFICIENT_COVERAGE');assert.deepEqual(blocked.missing,[days[2]]);assert.equal(blocked.rows.length,0);
});
test('market changes and missing flags do not create outcomes',()=>{
 const prices=new Map(days.map(d=>[d,new Map([['000001',{market:'KOSPI',close:110}]])]));
 const states=new Map(days.slice(0,5).map(d=>[d,[stock('000001')]]));
 const row=summarize(days,prices,states,new Map()).find(x=>x.horizon===3&&x.window==='RECENT_5').rows.find(x=>x.signal==='RSI_GC');
 assert.equal(row.n,0);assert.equal(row.missing_path,5);assert.equal(row.up_pct,null);
});
