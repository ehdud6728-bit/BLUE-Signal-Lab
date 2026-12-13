/** ENV20 lower touch risk-budget sensitivity. Existing observations only. */
import {POLICIES,riskPath,riskStats,simulate} from './fixed-risk-reward.mjs';
const need=(x,m)=>{if(!x)throw Error(m)};
const ENV='ENV20_LOWER_TOUCH',KEY=x=>x.day+'|'+x.code;
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return (s[(s.length-1)>>1]+s[s.length>>1])/2};
const near=(a,b)=>Math.abs(a-b)<1e-8;
function unique(a){
 const map=new Map();
 for(const x of [...a].sort((a,b)=>a.day.localeCompare(b.day)||a.code.localeCompare(b.code)||a.anchor.localeCompare(b.anchor)))if(!map.has(KEY(x)))map.set(KEY(x),x);
 return [...map.values()];
}
function prepare(x,h,cal,at){
 const p=riskPath(x.day,x.code,x.market,cal,at,h),r=x.results[h];
 need(r&&r.complete===!!p.path,'ENV_RR_MATURITY');
 if(!p.path){need(p.reason===r.reason,'ENV_RR_MISSING_REASON');return {...x,reason:p.reason}}
 need(near(p.close,r.return_pct)&&near(p.max,r.max_pct??r.mfe)&&near(p.min,r.min_pct??r.mae)&&(p.hit15!==null)===r.hit15&&(p.down10!==null)===r.down10,'ENV_RR_PATH_PARITY');
 if(x.entry!==undefined)need(x.entry===p.entry,'ENV_RR_ENTRY_PARITY');
 return {...x,...p};
}
function stability(a,p){
 const grouped=new Map();
 for(const x of a){
  const net=simulate(x.path,p,'STOP_FIRST').return_pct-.3;
  if(!grouped.has(x.day))grouped.set(x.day,[]);
  grouped.get(x.day).push(net);
 }
 const daily=[...grouped].sort(([a],[b])=>a.localeCompare(b)).map(([day,v])=>({day,n:v.length,mean:mean(v),median:median(v),positive:v.filter(x=>x>0).length}));
 const n=a.length,total=daily.reduce((s,x)=>s+x.n*x.mean,0);
 const leave=daily.filter(x=>n>x.n).map(x=>({excluded_day:x.day,remaining:n-x.n,mean:(total-x.n*x.mean)/(n-x.n)}));
 const stress=leave.find(x=>x.excluded_day==='2026-11-06')??null;
 return {days:daily.length,positive_days:daily.filter(x=>x.mean>0).length,equal_day_mean:mean(daily.map(x=>x.mean)),equal_day_median:median(daily.map(x=>x.mean)),leave_one_day_min:leave.length?leave.reduce((a,b)=>a.mean<=b.mean?a:b):null,leave_one_day_max:leave.length?leave.reduce((a,b)=>a.mean>=b.mean?a:b):null,exclude_nov06:stress,daily};
}
function summarize(a){
 const mature=a.filter(x=>x.path),reasons={};
 for(const x of a.filter(x=>!x.path))reasons[x.reason]=(reasons[x.reason]??0)+1;
 const policies=POLICIES.map(p=>{
  const r=riskStats(mature,p,.3,'STOP_FIRST'),s=riskStats(mature,p,.5,'STOP_FIRST'),t=riskStats(mature,p,.3,'TARGET_FIRST');
  const st=stability(mature,p);
  need(near(r.mean??0,st.daily.length?st.daily.reduce((s,x)=>s+x.n*x.mean,0)/mature.length:0),'ENV_RR_DAILY_PARITY');
  return {...r,stress_cost_0_5_mean:s.mean,stress_cost_0_5_pf:s.profit_factor,target_first_mean:t.mean,target_first_pf:t.profit_factor,stability:st};
 });
 return {n:a.length,eligible:a.length-(reasons.HORIZON_NOT_MATURE??0),mature:mature.length,reasons,stocks:new Set(mature.map(x=>x.code)).size,dates:new Set(mature.map(x=>x.day)).size,policies};
}
// Disjoint ticker/date groups, common observed signal date x market, same horizon.
// Weight=min cell counts, descriptive only. No causal interpretation.
function matched(repeat,other,p){
 const group=a=>{const m=new Map();for(const x of a.filter(x=>x.path)){const k=x.day+'|'+x.market,v=simulate(x.path,p).return_pct-.3;if(!m.has(k))m.set(k,[]);m.get(k).push(v)}return m};
 const a=group(unique(repeat)),b=group(unique(other)),cells=[];
 for(const [k,v] of a){const w=b.get(k);if(w?.length)cells.push({cell:k,n_repeat:v.length,n_other:w.length,weight:Math.min(v.length,w.length),repeat_mean:mean(v),other_mean:mean(w),delta:mean(v)-mean(w)})}
 const weight=cells.reduce((s,x)=>s+x.weight,0);
 return {policy:p.id,cells,weight,matched_repeat_mean:weight?cells.reduce((s,x)=>s+x.weight*x.repeat_mean,0)/weight:null,matched_other_mean:weight?cells.reduce((s,x)=>s+x.weight*x.other_mean,0)/weight:null,delta_pp:weight?cells.reduce((s,x)=>s+x.weight*x.delta,0)/weight:null};
}
export function envStudy(original,recent,location,cal,at){
 const all=[...original,...recent],ledger=new Map(all.map(e=>[KEY(e),e]));
 need(ledger.size===6638&&location.pattern_observations.length===447,'ENV_RR_LEDGER');
 const rep=location.pattern_observations.filter(x=>x.pattern===ENV).map(x=>({day:x.signal_day,code:x.code,market:x.market,anchor:x.discovery,entry:x.entry,results:x.results,known_low:x.prior_low}));
 need(rep.length===154&&unique(rep).length===145,'ENV_RR_REPEAT_COUNT');
 const allEnv=all.filter(x=>x.signalNames.includes(ENV)).map(x=>({...x,anchor:x.day}));
 const repeatKeys=new Set(rep.map(KEY));
 need(rep.every(x=>ledger.get(KEY(x))?.signalNames.includes(ENV)),'ENV_RR_SIGNAL_PARITY');
 const other=allEnv.filter(x=>!repeatKeys.has(KEY(x)));
 const paired=rep.filter(x=>ledger.get(x.anchor+'|'+x.code)?.signalNames.includes(ENV));
 const rows=[];
 for(const h of [3,5]){
  const a=rep.map(x=>prepare(x,h,cal,at)),b=other.map(x=>prepare(x,h,cal,at)),c=allEnv.map(x=>prepare(x,h,cal,at));
  const pairs=unique(paired).map(x=>({repeat:prepare(x,h,cal,at),anchor:prepare({...ledger.get(x.anchor+'|'+x.code),anchor:x.anchor},h,cal,at)}));
  const both=pairs.filter(x=>x.repeat.path&&x.anchor.path);
  const cohorts=[['REPEAT_ALL',a],['REPEAT_UNIQUE_CODE_DAY',unique(a)],['REPEAT_ORIGINAL_ANCHOR',a.filter(x=>x.anchor<'2026-11-30')],['REPEAT_RECENT_ANCHOR',a.filter(x=>x.anchor>='2026-11-30')],['ALL_LEDGER_ENV',c],['OTHER_LEDGER_ENV',b],['PAIRED_REPEAT',both.map(x=>x.repeat)],['PAIRED_ANCHOR',both.map(x=>x.anchor)]];
  const groups=cohorts.map(([name,g])=>({name,...summarize(g)}));
  if(h===5){const g=groups[0],u=groups[1],base=g.policies[0];need(g.n===154&&g.mature===152&&u.mature===143&&near(base.mean,9.45647789616126)&&base.stability.days===17&&base.stability.exclude_nov06.remaining===104,'ENV_RR_PINNED_BASELINE')}
  rows.push({horizon:h,groups,paired:{total:pairs.length,complete:both.length,mean_repeat_minus_anchor_hold:mean(both.map(x=>x.repeat.close-x.anchor.close))},matched:[POLICIES[0],POLICIES.find(x=>x.id==='S5_R2')].map(p=>matched(a,b,p))});
 }
 return {status:'ENV20_LOWER_FIXED_RISK_SENSITIVITY_ONLY',primary:'Existing ENV20 repeat observations H5, S5_R2 vs HOLD; 13 unchanged policies, no winner optimization',events:all.length,repeated:rep.length,rows,limits_env:['Repeat population fixed to prior 154 pattern observations, conditional on original complete H5 and reobservation before original target. Not a prospective re-entry strategy. Other ledger ENV is NOT first-ever signal; excludes same ticker/date repeat keys, may include other prior observations. Paired anchor subset is conditional on later reobservation; not causal.','Same prior next-open and fixed 3/5/7/10 percent stops, time exit or 2R/3R; no structural stop or automatic re-entry. Costs 0.3/0.5pp. Gap/ambiguous handling unchanged. Exact prior location output and path parity required.','Daily equal weight and all leave-one-date-out sensitivity, Nov6 stress explicitly reported. Overlapping dates/stocks, retrospective multiple comparisons. Same day/market matched comparisons only common cells, small sample. Recent holdout insufficient. No independent vendor, corporate action, tick size, execution or account equity validation.']};
}
export function envTests(){
 const bars=[{open:100,high:104,low:97,close:102},{open:102,high:111,low:99,close:110}];
 const a={code:'000001',day:'2026-11-06',anchor:'2026-11-02',market:'KOSPI',path:bars,close:10,hit15:null};
 const b={...a,code:'000002',day:'2026-11-09',path:[{open:100,high:101,low:89,close:90}],close:-10};
 need(unique([a,{...a,anchor:'2026-11-03'}]).length===1,'ENV_TEST_DEDUP');
 const hold=stability([a,b],POLICIES[0]);
 need(hold.days===2&&hold.positive_days===1&&near(hold.equal_day_mean,-.3)&&near(hold.exclude_nov06.mean,-10.3),'ENV_TEST_DAILY');
 const s=summarize([a,b,{...b,code:'000003',path:null,reason:'HORIZON_NOT_MATURE'}]);need(s.n===3&&s.eligible===2&&s.mature===2&&near(s.policies[0].mean,-.3),'ENV_TEST_PENDING');
 const m=matched([a],[{...b,day:a.day}],POLICIES[0]);need(m.weight===1&&near(m.delta_pp,20),'ENV_TEST_MATCH');
 need(matched([a],[b],POLICIES[0]).weight===0,'ENV_TEST_NO_OVERLAP');
 return 5;
}
