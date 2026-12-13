/** Fixed risk-budget comparison and post-drawdown observation. RESEARCH ONLY.
 * No structural stop, re-entry rule, order, or scanner changes. */
const need=(x,m)=>{if(!x)throw Error(m)};
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const pct=(p,e)=>100*(p/e-1),rate=(n,d)=>d?100*n/d:null;
const quant=(a,p)=>{if(!a.length)return null;const s=[...a].sort((a,b)=>a-b),i=(s.length-1)*p,j=Math.floor(i);return s[j]+(s[Math.min(j+1,s.length-1)]-s[j])*(i-j)};
export const POLICIES=[{id:'HOLD',stop:0,r:0},...[3,5,7,10].flatMap(stop=>[0,2,3].map(r=>({id:'S'+stop+(r?'_R'+r:'_TIME'),stop,r})))];
const valid=b=>b&&[b.open,b.high,b.low,b.close].every(x=>Number.isSafeInteger(x)&&x>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close);
const lo=(x,p,k)=>100n*BigInt(x)<=BigInt(100-k)*BigInt(p);
const hi=(x,p,k)=>100n*BigInt(x)>=BigInt(100+k)*BigInt(p);
const first=(path,p,k,lower)=>{const i=path.findIndex(b=>lower?lo(b.low,p,k):hi(b.high,p,k));return i<0?null:i+1};
export function simulate(path,policy,order='STOP_FIRST'){
 need(path.length>0&&path.every(valid),'RR_INVALID_PATH');
 need(['STOP_FIRST','TARGET_FIRST'].includes(order),'RR_INVALID_ORDER');
 const p=path[0].open,{stop,r}=policy,t=stop*r,lower=p*(100-stop)/100,upper=p*(100+t)/100;
 const finish=(i,price,reason,ambiguous=false)=>({exit_day:i+1,return_pct:pct(price,p),reason,ambiguous,exit_price:price});
 for(let i=0;i<path.length&&stop;i++){
  const b=path[i];
  if(lo(b.open,p,stop))return finish(i,b.open,'STOP_OPEN_GAP');
  if(t&&hi(b.open,p,t))return finish(i,upper,'TARGET_OPEN_CONSERVATIVE');
  const s=lo(b.low,p,stop),u=t>0&&hi(b.high,p,t);
  if(s&&u)return order==='STOP_FIRST'?finish(i,lower,'STOP',true):finish(i,upper,'TARGET',true);
  if(s)return finish(i,lower,'STOP');
  if(u)return finish(i,upper,'TARGET');
 }
 return finish(path.length-1,path.at(-1).close,'TIME');
}
function getPath(day,code,market,cal,at,h){
 const i=cal.indexOf(day);need(i>=0,'RR_CALENDAR');
 const days=cal.slice(i+1,i+1+h);if(days.length<h)return {reason:'HORIZON_NOT_MATURE'};
 const base=at(day,code);need(valid(base)&&base.market===market,'RR_BASE');
 let prev=base.close;const path=[];
 for(const d of days){
  const b=at(d,code);
  if(!b)return {reason:'MISSING_BAR'};
  if(b.market!==base.market)return {reason:'MARKET_CHANGED'};
  need(valid(b),'RR_BAR');
  if(Math.abs(b.open/prev-1)>=.4)return {reason:'PRICE_DISCONTINUITY'};
  path.push({...b,day:d});prev=b.close;
 }
 const p=path[0].open;
 return {path,entry:p,close:pct(path.at(-1).close,p),max:pct(Math.max(...path.map(b=>b.high)),p),min:pct(Math.min(...path.map(b=>b.low)),p),hit15:first(path,p,15,false),down10:first(path,p,10,true)};
}
function stats(a,policy,cost,order){
 const sims=a.map(x=>({x,s:simulate(x.path,policy,order)})),net=sims.map(x=>x.s.return_pct-cost),wins=net.filter(x=>x>0),losses=net.filter(x=>x<0);
 const gain=wins.reduce((s,v)=>s+v,0),loss=-losses.reduce((s,v)=>s+v,0);
 const stopped=sims.filter(x=>x.s.reason.startsWith('STOP')),hits=sims.filter(x=>x.s.reason.startsWith('TARGET'));
 return {policy:policy.id,stop_pct:policy.stop||null,target_pct:policy.r?policy.stop*policy.r:null,cost_pp:cost,order,n:a.length,wins:wins.length,losses:losses.length,flat:a.length-wins.length-losses.length,
  win_pct:rate(wins.length,a.length),loss_pct:rate(losses.length,a.length),mean:mean(net),median:quant(net,.5),p05:quant(net,.05),worst:net.length?Math.min(...net):null,
  mean_win:mean(wins),mean_loss:mean(losses),realized_reward_risk:losses.length&&wins.length?mean(wins)/(-mean(losses)):null,profit_factor:loss?gain/loss:null,mean_R:policy.stop&&net.length?mean(net)/policy.stop:null,
  terminal_loss10:net.filter(v=>v<=-10).length,stop_n:stopped.length,target_n:hits.length,time_n:sims.filter(x=>x.s.reason==='TIME').length,
  gap_stop_n:stopped.filter(x=>x.s.reason==='STOP_OPEN_GAP').length,stop_beyond_budget_n:stopped.filter(x=>x.s.return_pct< -policy.stop-1e-8).length,ambiguous_n:sims.filter(x=>x.s.ambiguous).length,
  stop_then_first15_later:stopped.filter(({x,s})=>x.hit15!==null&&x.hit15>s.exit_day).length,
  stop_and_first15_same_day:stopped.filter(({x,s})=>x.hit15===s.exit_day).length,
  avoided_terminal_loss10:stopped.filter(({x,s})=>x.close-cost<=-10&&s.return_pct-cost>-10).length,
  stopped_then_would_close_profit:stopped.filter(({x,s})=>x.close-cost>0&&s.return_pct-cost<0).length,
  mean_delta_vs_hold:mean(sims.map(({x,s})=>s.return_pct-x.close)),mean_hold_days:mean(sims.map(x=>x.s.exit_day))};
}
const describe=a=>({n:a.length,mean:mean(a),p05:quant(a,.05),p25:quant(a,.25),median:quant(a,.5),p75:quant(a,.75),p95:quant(a,.95)});
function recovery(ready,cal,at){
 const a=ready.filter(x=>x.down10!==null);
 const ordering={down_before_up:0,up_before_down:0,same_session_unknown:0,down_only:0};
 for(const x of a){const k=x.hit15===null?'down_only':x.down10<x.hit15?'down_before_up':x.down10>x.hit15?'up_before_down':'same_session_unknown';ordering[k]++}
 // Descriptive price observation from the close of the first day reaching -10%.
 // No execution / re-entry policy; close of trigger day known only after close.
 const rows=[1,3,5].map(h=>{
  const ok=[],reasons={};for(const x of a){
   const d=x.path[x.down10-1].day,y=getPath(d,x.e.code,x.e.market,cal,at,h);
   if(!y.path){reasons[y.reason]=(reasons[y.reason]??0)+1;continue}
   const p=at(d,x.e.code).close,old=x.entry;
   const path=y.path,peak=Math.max(...path.map(b=>b.high)),low=Math.min(...path.map(b=>b.low));
   ok.push({ret:pct(path.at(-1).close,p),peak:pct(peak,p),low:pct(low,p),recovered:peak>=old,additional10:lo(low,p,10),original15:hi(peak,old,15)});
  }
  return {horizon:h,trigger_n:a.length,complete:ok.length,reasons,close_reference_return:describe(ok.map(x=>x.ret)),peak:describe(ok.map(x=>x.peak)),low:describe(ok.map(x=>x.low)),recovered_original_entry:ok.filter(x=>x.recovered).length,additional10_below_trigger_close:ok.filter(x=>x.additional10).length,original_target15_reached:ok.filter(x=>x.original15).length,positive_close:ok.filter(x=>x.ret>0).length};
 });
 return {trigger:'FIRST_DAILY_LOW_AT_OR_BELOW_90_PERCENT_OF_ORIGINAL_NEXT_OPEN',ordering,rows,limits:'Restricted to original fully observed H5 paths. Follow-up anchored to trigger-day close, not an executable entry. Subsequent sessions only; no same-day lookahead. Counts are descriptive, not a new re-entry rule.'};
}
export function study(events,cal,at,h){
 const ready=[],reasons={};let pending=0;
 for(const e of events){
  const a=getPath(e.day,e.code,e.market,cal,at,h),old=e.results[h];
  need(old&&old.complete===!!a.path,'RR_BASELINE_MATURITY');
  if(!a.path){need(old.reason===a.reason,'RR_BASELINE_REASON');reasons[a.reason]=(reasons[a.reason]??0)+1;if(a.reason==='HORIZON_NOT_MATURE')pending++;continue}
  need(Math.abs(a.close-old.return_pct)<1e-8&&Math.abs(a.max-old.max_pct)<1e-8&&Math.abs(a.min-old.min_pct)<1e-8&&(a.hit15!==null)===old.hit15&&(a.down10!==null)===old.down10,'RR_BASELINE_OUTCOME');
  ready.push({e,...a});
 }
 const firstStock=new Set(),keys=new Set([...events].sort((a,b)=>a.day.localeCompare(b.day)||a.code.localeCompare(b.code)).filter(e=>{if(firstStock.has(e.code))return false;firstStock.add(e.code);return true}).map(e=>e.day+'|'+e.code));
 const cohorts=[['ALL',ready],['FIRST_STOCK',ready.filter(x=>keys.has(x.e.day+'|'+x.e.code))],['AMOUNT10_RISK',ready.filter(x=>x.e.features?.TECH_AMOUNT?.current_amount_vs_prior10?.v==='7')],['RANGE10_RISK',ready.filter(x=>x.e.features?.PRICE?.prior10_range_width?.v==='4')],['ENV20_LOWER_TOUCH',ready.filter(x=>x.e.signalNames.includes('ENV20_LOWER_TOUCH'))]];
 const successes=ready.filter(x=>x.hit15!==null);
 const prior=successes.map(x=>Math.min(0,...x.path.slice(0,x.hit15-1).map(b=>pct(b.low,x.entry))));
 const inclusive=successes.map((x,i)=>Math.min(prior[i],pct(x.path[x.hit15-1].low,x.entry)));
 return {horizon:h,total:events.length,eligible:events.length-pending,mature:ready.length,reasons,baseline:{mean:mean(ready.map(x=>x.close)),hit15:successes.length,down10:ready.filter(x=>x.down10!==null).length,both:ready.filter(x=>x.hit15!==null&&x.down10!==null).length},
  before15:{prior_sessions_low:describe(prior),including_target_day_low:describe(inclusive),budget:[3,5,7,10].map(k=>({stop_pct:k,prior_cross:successes.filter(x=>x.path.slice(0,x.hit15-1).some(b=>lo(b.low,x.entry,k))).length,including_hit_day_cross:successes.filter(x=>x.path.slice(0,x.hit15).some(b=>lo(b.low,x.entry,k))).length}))},
  cohorts:cohorts.map(([name,a])=>({name,n:a.length,stocks:new Set(a.map(x=>x.e.code)).size,dates:new Set(a.map(x=>x.e.day)).size,policies:POLICIES.map(p=>({...stats(a,p,.3,'STOP_FIRST'),gross_mean:stats(a,p,0,'STOP_FIRST').mean,stress_0_5_mean:stats(a,p,.5,'STOP_FIRST').mean,stress_0_5_pf:stats(a,p,.5,'STOP_FIRST').profit_factor,target_first_mean:p.r?stats(a,p,.3,'TARGET_FIRST').mean:null,target_first_pf:p.r?stats(a,p,.3,'TARGET_FIRST').profit_factor:null}))})),
  post_down10_observation:h===5?recovery(ready,cal,at):null};
}
export function rrStudy(original,recent,cal,at){
 const rows=[];
 for(const [period,a,hs] of [['ORIGINAL_ALL',original,[3,5,10]],['ORIGINAL_EARLY',original.filter(e=>e.period==='EARLY'),[5]],['ORIGINAL_LATE',original.filter(e=>e.period==='LATE'),[5]],['RECENT',recent,[1,3,5]]])for(const h of hs)rows.push({period,...study(a,cal,at,h)});
 const old=rows.find(r=>r.period==='ORIGINAL_ALL'&&r.horizon===5),nw=rows.find(r=>r.period==='RECENT'&&r.horizon===5);
 need(original.length===3775&&recent.length===2863&&old.mature===3763&&nw.mature===1479&&old.baseline.hit15===792&&old.baseline.down10===997&&old.baseline.both===73&&nw.baseline.hit15===190&&nw.baseline.down10===281&&nw.baseline.both===27,'RR_PINNED_BASELINE');
 return {status:'FIXED_RISK_BUDGET_SENSITIVITY_ONLY',primary:'S5_R2 / H5 vs HOLD; all other policies descriptive sensitivity, no winner selection',rows,limits:['Only prior known search events, same next-open entry; fixed stop 3/5/7/10 percent, time exit or 2R/3R. No structural stop/re-entry. All levels theoretical fractional prices, no KRX tick rounding, liquidity or queue fill proof. Gap through stop filled at open, target gap conservatively at target, both touched after open stop first; target-first sensitivity. Complete paths only.','Fixed cost assumptions 0.3/0.5pp, no independent corporate-action/source validation or portfolio sizing. Overlapping events and dates; not independent blind OOS. No selection of best parameters from recent period.','Post-down10 follow-up is descriptive only, not re-entry. Trigger known at day close; reference close, next 1/3/5 sessions, pending separate. No same-day ordering assumption.']};
}
export function rrTests(){
 const b=(open,high,low,close)=>({open,high,low,close}),p=POLICIES.find(x=>x.id==='S5_R2');
 const a=[b(100,111,94,105)];need(simulate(a,p).return_pct<-4.99&&simulate(a,p).ambiguous&&simulate(a,p,'TARGET_FIRST').return_pct>9.99,'RR_TEST_BOTH');
 need(simulate([b(100,103,97,100),b(90,95,88,94)],p).reason==='STOP_OPEN_GAP','RR_TEST_GAP_STOP');
 need(simulate([b(100,105,97,101),b(112,115,94,100)],p).reason==='TARGET_OPEN_CONSERVATIVE','RR_TEST_GAP_TARGET');
 need(simulate([b(100,109,96,103)],p).reason==='TIME','RR_TEST_TIME');
 need(simulate([b(100,111,94,105)],POLICIES[0]).exit_price===105,'RR_TEST_HOLD');
 need(simulate([b(100,104,95,100)],p).reason==='STOP'&&simulate([b(100,110,96,100)],p).reason==='TARGET','RR_TEST_EQUAL_BOUNDARY');
 const cal=['a','b','c','d','e','f','g','h','i','j','k'],bars=[b(100,101,99,100),b(100,104,89,92),b(92,120,91,110),b(110,111,108,109),b(109,111,108,110),b(110,111,108,110),...Array(5).fill(b(110,111,108,110))].map(x=>({...x,market:'KOSPI'}));
 const at=d=>bars[cal.indexOf(d)],x=getPath('a','000001','KOSPI',cal,at,5),e={day:'a',code:'000001',market:'KOSPI',signalNames:[],results:{5:{complete:true,return_pct:x.close,max_pct:x.max,min_pct:x.min,hit15:true,down10:true}}};
 const out=study([e],cal,at,5);need(out.post_down10_observation.ordering.down_before_up===1&&out.post_down10_observation.rows[0].complete===1&&out.post_down10_observation.rows[0].recovered_original_entry===1,'RR_TEST_OBSERVATION');
 need(out.before15.budget[0].prior_cross===1&&out.cohorts[0].policies.find(x=>x.policy==='S5_R2').stop_then_first15_later===1,'RR_TEST_MISSED_UPSIDE');
 const z=study([{...e,day:'k',results:{5:{complete:false,reason:'HORIZON_NOT_MATURE'}}}],cal,at,5);need(z.eligible===0&&z.mature===0&&z.reasons.HORIZON_NOT_MATURE===1,'RR_TEST_PENDING');
 return 9;
}

// Reuse unchanged authenticated price path and fixed-policy statistics in ENV20 observation study.
export {getPath as riskPath,stats as riskStats};
