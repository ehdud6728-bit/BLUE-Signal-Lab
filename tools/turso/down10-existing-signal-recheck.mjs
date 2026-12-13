/** Read-only join to existing frozen search ledgers. No new signal or re-entry rule. */
import {priceLocation} from './reobserved-signal-price-location.mjs';
const need=(x,m)=>{if(!x)throw Error(m)};
const key=(d,c)=>d+'|'+c;
const pct=(a,b)=>100*(a/b-1),rate=(n,d)=>d?100*n/d:null;
const order=(a,b)=>a===null?'DOWN_ONLY':a>b?'DOWN_BEFORE_UP':a<b?'UP_BEFORE_DOWN':'SAME_DAY_UNKNOWN';
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
function scanWindow(days,code,lookup,covered,initial,at){
 const observations=days.map(day=>{
  if(!covered(day,code))return {day,state:'UNKNOWN',names:[]};
  const found=lookup.get(key(day,code)),names=found?.signalNames??[];
  need(Array.isArray(names),'RECHECK_SIGNAL_NAMES');
  return {day,state:names.length?'HIT':'NONE',names,repeat:names.filter(n=>initial.includes(n)),different:names.filter(n=>!initial.includes(n))};
 });
 const hit=observations.filter(x=>x.state==='HIT'),unknown=observations.filter(x=>x.state==='UNKNOWN');
 return {status:hit.length?'HIT':unknown.length?'UNKNOWN':days.length?'NONE':'NO_OPPORTUNITY',observations,hit,unknown_n:unknown.length,first_known:hit[0]??null,first_certain:hit.length>0&&!observations.slice(0,observations.indexOf(hit[0])).some(x=>x.state==='UNKNOWN')};
}
function inspect(e,cal,at,lookup,covered){
 const i=cal.indexOf(e.day),r=e.results[5];need(i>=0&&r?.complete&&r.down10,'RECHECK_EVENT');
 const days=cal.slice(i+1,i+6),bars=days.map(d=>at(d,e.code));need(days.length===5&&bars.every(b=>b&&b.market===e.market),'RECHECK_PATH');
 const p=bars[0].open;
 const first=(field,threshold,low)=>{const j=bars.findIndex(b=>low?100n*BigInt(b[field])<=BigInt(threshold)*BigInt(p):100n*BigInt(b[field])>=BigInt(threshold)*BigInt(p));return j<0?null:j};
 const down=first('low',90,true),up=first('high',115,false);
 need(down!==null&&(up!==null)===r.hit15&&Math.abs(pct(bars.at(-1).close,p)-r.return_pct)<1e-8&&Math.abs(pct(Math.min(...bars.map(b=>b.low)),p)-r.min_pct)<1e-8&&Math.abs(pct(Math.max(...bars.map(b=>b.high)),p)-r.max_pct)<1e-8,'RECHECK_BASELINE');
 const type=order(up,down),end=type==='DOWN_BEFORE_UP'?up:type==='DOWN_ONLY'?4:down;
 // A close-based search on the trigger day is observable only after that day's close.
 // Final H5 day has no remaining original-window next-open opportunity.
 const window=['DOWN_BEFORE_UP','DOWN_ONLY'].includes(type)?days.slice(down,end):[];
 const pre=scanWindow(window,e.code,lookup,covered,e.signalNames,at);
 const later=scanWindow(window.filter(d=>d!==days[down]),e.code,lookup,covered,e.signalNames,at);
 const after=scanWindow(days.slice(down,5),e.code,lookup,covered,e.signalNames,at);
 const hit=pre.first_known;
 let next=null;
 if(hit){
  const j=days.indexOf(hit.day)+1,b=bars[j];
  need(b&&j<5,'RECHECK_NEXT_OPEN');
  const future=bars.slice(j),entry=b.open;
  next={day:days[j],open:entry,original_target_price:p*1.15,original_target_remaining_pct:pct(p*1.15,entry),target_already_at_open:100n*BigInt(entry)>=115n*BigInt(p),remaining_close_pct:pct(bars.at(-1).close,entry),remaining_max_pct:pct(Math.max(...future.map(b=>b.high)),entry),remaining_min_pct:pct(Math.min(...future.map(b=>b.low)),entry),remaining_sessions:future.length};
 }
 return {code:e.code,market:e.market,discovery:e.day,initial_signals:e.signalNames,entry:p,down_day:days[down],target_day:up===null?null:days[up],down_index:down+1,up_index:up===null?null:up+1,type,pre,later,after,next};
}
function summarize(a){
 const statuses=w=>Object.fromEntries(['HIT','NONE','UNKNOWN','NO_OPPORTUNITY'].map(k=>[k,a.filter(x=>x[w].status===k).length]));
 const types=Object.fromEntries(['DOWN_BEFORE_UP','DOWN_ONLY','UP_BEFORE_DOWN','SAME_DAY_UNKNOWN'].map(k=>[k,a.filter(x=>x.type===k).length]));
 const groups=Object.fromEntries(Object.keys(types).map(k=>{
  const g=a.filter(x=>x.type===k),hits=g.filter(x=>x.pre.status==='HIT'),w=g.flatMap(x=>x.pre.observations);
  const signals=[...new Set(hits.flatMap(x=>x.pre.hit.flatMap(y=>y.names)))].sort().map(name=>({name,events:hits.filter(x=>x.pre.hit.some(y=>y.names.includes(name))).length,first_known_events:hits.filter(x=>x.pre.first_known.names.includes(name)).length}));
  const count=(field,pred)=>g.filter(x=>pred(x[field])).length;
  const next=hits.map(x=>x.next);
  return [k,{n:g.length,stocks:new Set(g.map(x=>x.code)).size,pre:Object.fromEntries(['HIT','NONE','UNKNOWN','NO_OPPORTUNITY'].map(s=>[s,g.filter(x=>x.pre.status===s).length])),strict_after_trigger:Object.fromEntries(['HIT','NONE','UNKNOWN','NO_OPPORTUNITY'].map(s=>[s,g.filter(x=>x.later.status===s).length])),any_through_H5:Object.fromEntries(['HIT','NONE','UNKNOWN','NO_OPPORTUNITY'].map(s=>[s,g.filter(x=>x.after.status===s).length])),known_slots:w.filter(x=>x.state!=='UNKNOWN').length,unknown_slots:w.filter(x=>x.state==='UNKNOWN').length,hit_slots:w.filter(x=>x.state==='HIT').length,hit_on_trigger:g.filter(x=>x.pre.hit.some(y=>y.day===x.down_day)).length,hit_same_pattern:g.filter(x=>x.pre.hit.some(y=>y.repeat.length)).length,hit_different_pattern:g.filter(x=>x.pre.hit.some(y=>y.different.length)).length,first_certain:count('pre',x=>x.first_certain),signals,next_open:{n:next.length,already_at_original_target:next.filter(x=>x.target_already_at_open).length,mean_remaining_target_pct:mean(next.map(x=>x.original_target_remaining_pct)),mean_remaining_close_pct:mean(next.map(x=>x.remaining_close_pct)),mean_remaining_max_pct:mean(next.map(x=>x.remaining_max_pct)),mean_remaining_min_pct:mean(next.map(x=>x.remaining_min_pct))}}];
 }));
 // Landmark risk-set: each close after trigger and before any first +15%,
 // compare observed signal vs observed no signal for later target within original H5.
 // One row per event/relative slot; groups use same remaining horizon at each slot.
 const riskset=[];
 for(let slot=1;slot<=4;slot++){
  const g=a.filter(x=>['DOWN_BEFORE_UP','DOWN_ONLY'].includes(x.type)).flatMap(x=>x.pre.observations.map((y,j)=>({x,y,slot:x.down_index+j}))).filter(x=>x.slot===slot);
  const c=state=>{const q=g.filter(x=>x.y.state===state),n=q.filter(x=>x.x.type==='DOWN_BEFORE_UP').length;return {n:q.length,later_target:n,rate_pct:rate(n,q.length)}};
  riskset.push({original_horizon_slot:slot,remaining_sessions:5-slot,signal:c('HIT'),no_signal:c('NONE'),unknown:c('UNKNOWN')});
 }
 return {n:a.length,types,groups,riskset};
}
export function recheck(original,recent,cal,at,sourceDays,prior=null){
 const all=[...original,...recent],lookup=new Map(all.map(e=>[key(e.day,e.code),e]));
 need(lookup.size===all.length&&original.length===3775&&recent.length===2863,'RECHECK_LEDGER_IDENTITY');
 const dates=new Set(sourceDays);need(dates.size===29,'RECHECK_LEDGER_DATES');
 const covered=(d,c)=>dates.has(d)&&!!at(d,c);
 const cohorts=[original,recent].map(es=>es.filter(e=>e.results[5].complete&&e.results[5].down10).map(e=>inspect(e,cal,at,lookup,covered)));
 const result=[...cohorts[0],...cohorts[1]];
 need(cohorts[0].length===997&&cohorts[1].length===281,'RECHECK_DOWN_COUNT');
 const s=summarize(result);need(s.types.DOWN_BEFORE_UP===49&&s.types.UP_BEFORE_DOWN===39&&s.types.SAME_DAY_UNKNOWN===12&&s.types.DOWN_ONLY===1178,'RECHECK_ORDER_PARITY');
 need(summarize(cohorts[0]).types.DOWN_BEFORE_UP===36&&summarize(cohorts[1]).types.DOWN_BEFORE_UP===13,'RECHECK_PERIOD_PARITY');
 const report={status:'EXISTING_SIGNAL_REOBSERVATION_ONLY',primary:'Existing ledger search after first -10% and strictly before first +15%, same original H5; no re-entry simulation',rows:[{period:'ALL',...s},{period:'ORIGINAL',...summarize(cohorts[0])},{period:'RECENT',...summarize(cohorts[1])}],coverage_days:[...dates].sort(),missing_signal_days:cal.filter(d=>d>='2026-11-02'&&!dates.has(d)),success_cases:result.filter(x=>x.type==='DOWN_BEFORE_UP'),limits_recheck:['Original dates are authenticated corrected historical replay, recent dates authenticated GLOBAL saved records. Not equivalent to live timestamp proof. No new signal computation. Missing date or ticker not observed is UNKNOWN, not NONE.','Signal on first -10% day counted only at close; strict later date sensitivity separate. Target day excluded from advance capture; H5 final day not eligible for next-open observation. Other three path-order groups separate. Down-only group has different opportunity duration; slot risk-set controls remaining horizon but not market or stock dependence.','First known subsequent signal may not be earliest if coverage unknown. Next-open price and remaining original H5 range are descriptive, not simulated re-entry, orders or risk-reward proof. No target-day lookahead in signal matching.','Overlapping events and repeated tickers; retrospective outcome-defined cases, not independent blind OOS. No policy selection or scanner change.']};
 if(!prior)return report;
 for(const k of ['rows','coverage_days','missing_signal_days','success_cases'])need(JSON.stringify(report[k])===JSON.stringify(prior[k]),'LOCATION_PRIOR_REPORT_PARITY');
 return {...priceLocation(result,cal,at),prior_recheck_rows:report.rows,coverage_days:report.coverage_days,missing_signal_days:report.missing_signal_days};
}
export function recheckTests(){
 const days=['a','b','c','d','e','f'],code='000001',bars=[{open:100,high:100,low:100,close:100},{open:100,high:105,low:89,close:92},{open:92,high:100,low:91,close:98},{open:98,high:116,low:96,close:110},{open:110,high:111,low:108,close:109},{open:109,high:110,low:106,close:108}].map(x=>({...x,market:'KOSPI'})),at=d=>bars[days.indexOf(d)],e={day:'a',code,market:'KOSPI',signalNames:['A'],results:{5:{complete:true,down10:true,hit15:true,return_pct:8,min_pct:-11,max_pct:16}}};
 const m=new Map([['b|000001',{signalNames:['A','B']}],['d|000001',{signalNames:['C']}]]);
 const x=inspect(e,days,at,m,()=>true);
 need(x.type==='DOWN_BEFORE_UP'&&x.pre.hit.length===1&&x.pre.first_known.day==='b'&&x.later.status==='NONE'&&x.after.hit.length===2,'RECHECK_TEST_BEFORE');
 need(x.next.day==='c'&&x.next.open===92&&x.pre.hit[0].repeat[0]==='A'&&x.pre.hit[0].different[0]==='B','RECHECK_TEST_NEXT');
 const y=inspect(e,days,at,new Map([['c|000001',{signalNames:['B']}]]),d=>d!=='b');
 need(y.pre.status==='HIT'&&!y.pre.first_certain&&y.pre.unknown_n===1,'RECHECK_TEST_UNKNOWN_FIRST');
 const z=inspect(e,days,at,new Map(),d=>d!=='b');need(z.pre.status==='UNKNOWN','RECHECK_TEST_UNKNOWN_NONE');
 need(summarize([x]).riskset[0].signal.later_target===1&&summarize([x]).riskset[1].no_signal.later_target===1,'RECHECK_TEST_LANDMARK');
 return 5;
}
