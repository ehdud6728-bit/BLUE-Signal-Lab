/** Existing signal observation prices only; no new entry/exit/re-entry policy. */
const need=(x,m)=>{if(!x)throw Error(m)},pct=(p,b)=>100*(p/b-1),rate=(n,d)=>d?100*n/d:null;
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
const med=a=>{if(!a.length)return null;const s=[...a].sort((a,b)=>a-b);return (s[(s.length-1)>>1]+s[s.length>>1])/2};
const valid=b=>b&&[b.open,b.high,b.low,b.close].every(x=>Number.isSafeInteger(x)&&x>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&b.high>=b.low;
function observation(x,signal,cal,at){
 const i=cal.indexOf(signal.day),j=cal.indexOf(x.down_day);
 need(i>=j&&j>=0&&x.pre.hit.some(y=>y.day===signal.day)&&i<cal.indexOf(x.target_day??cal.at(-1)),'LOCATION_OBSERVATION_DAY');
 const bars=cal.slice(j,i+1).map(d=>at(d,x.code));
 need(bars.every(b=>valid(b)&&b.market===x.market),'LOCATION_PRIOR_BARS');
 const close=bars.at(-1).close,low=Math.min(...bars.map(b=>b.low)),next=at(cal[i+1],x.code);
 need(valid(next)&&next.market===x.market&&Math.abs(next.open/close-1)<.4,'LOCATION_NEXT_BAR');
 const p=next.open,results={};
 for(const h of [3,5]){
  const ds=cal.slice(i+1,i+1+h);
  if(ds.length<h){results[h]={complete:false,reason:'HORIZON_NOT_MATURE'};continue}
  let reason=null,prev=close;const path=[];
  for(const day of ds){
   const b=at(day,x.code);
   if(!b){reason='MISSING_BAR';break}
   if(b.market!==x.market){reason='MARKET_CHANGED';break}
   need(valid(b),'LOCATION_INVALID_BAR');
   if(Math.abs(b.open/prev-1)>=.4){reason='PRICE_DISCONTINUITY';break}
   path.push(b);prev=b.close;
  }
  if(reason){results[h]={complete:false,reason};continue}
  const max=Math.max(...path.map(b=>b.high)),min=Math.min(...path.map(b=>b.low)),exit=path.at(-1).close;
  const r={complete:true,return_pct:pct(exit,p),mfe:pct(max,p),mae:pct(min,p),hit15:100n*BigInt(max)>=115n*BigInt(p),down10:100n*BigInt(min)<=90n*BigInt(p)};
  need(Math.abs(r.return_pct-(exit-p)/p*100)<1e-8&&r.mae<=0&&r.mfe>=0&&r.mae<=r.return_pct+1e-8&&r.mfe>=r.return_pct-1e-8,'LOCATION_ARITHMETIC');
  results[h]=r;
 }
 return {code:x.code,market:x.market,discovery:x.discovery,original_entry:x.entry,down_day:x.down_day,original_outcome:x.type,signal_day:signal.day,names:signal.names,first_certain:x.pre.first_certain,prior_low:low,signal_close:close,entry_day:cal[i+1],entry:p,signal_close_above_known_low_pct:pct(close,low),entry_above_known_low_pct:pct(p,low),entry_vs_original_pct:pct(p,x.entry),opening_gap_pct:pct(p,close),original_target_remaining_pct:pct(x.entry*1.15,p),results};
}
function metrics(a,h){
 const ready=a.filter(x=>x.results[h].complete),r=ready.map(x=>x.results[h]),reasons={};
 for(const x of a.filter(x=>!x.results[h].complete)){const k=x.results[h].reason;reasons[k]=(reasons[k]??0)+1}
 const costs=[0,.3,.5].map(cost=>{
  const returns=r.map(x=>x.return_pct-cost),win=returns.filter(x=>x>0),loss=returns.filter(x=>x<0);
  const gain=win.reduce((s,v)=>s+v,0),lost=-loss.reduce((s,v)=>s+v,0);
  return {cost_pp:cost,mean:mean(returns),median:med(returns),positive:win.length,negative:loss.length,flat:returns.length-win.length-loss.length,win_pct:rate(win.length,returns.length),mean_win:mean(win),mean_loss:mean(loss),realized_reward_risk:win.length&&loss.length?mean(win)/(-mean(loss)):null,profit_factor:lost?gain/lost:null};
 });
 const avg=(arr,k)=>mean(arr.map(x=>x[k])),median=(arr,k)=>med(arr.map(x=>x[k]));
 return {n:a.length,stocks:new Set(a.map(x=>x.code)).size,dates:new Set(a.map(x=>x.signal_day)).size,mature:r.length,reasons,eligible:a.length-(reasons.HORIZON_NOT_MATURE??0),mature_stocks:new Set(ready.map(x=>x.code)).size,mean_signal_close_above_low:avg(a,'signal_close_above_known_low_pct'),median_signal_close_above_low:median(a,'signal_close_above_known_low_pct'),mean_entry_above_low:avg(a,'entry_above_known_low_pct'),median_entry_above_low:median(a,'entry_above_known_low_pct'),median_entry_vs_original:median(a,'entry_vs_original_pct'),median_open_gap:median(a,'opening_gap_pct'),mean_mfe:avg(r,'mfe'),median_mfe:median(r,'mfe'),mean_mae:avg(r,'mae'),median_mae:median(r,'mae'),hit15:r.filter(x=>x.hit15).length,down10:r.filter(x=>x.down10).length,hit15_pct:rate(r.filter(x=>x.hit15).length,r.length),down10_pct:rate(r.filter(x=>x.down10).length,r.length),costs};
}
const dedup=a=>{const seen=new Set();return [...a].sort((x,y)=>x.signal_day.localeCompare(y.signal_day)||x.code.localeCompare(y.code)||x.discovery.localeCompare(y.discovery)).filter(x=>{const k=x.signal_day+'|'+x.code;if(seen.has(k))return false;seen.add(k);return true})};
function groups(a,patternRows,h){
 const names=[...new Set(a.flatMap(x=>x.names))].sort();
 const groups=[['ALL_FIRST',a],['ENV40_FIRST_ANY',a.filter(x=>x.names.includes('ENV40'))],['ENV40_FIRST_SOLO',a.filter(x=>x.names.length===1&&x.names[0]==='ENV40')],['ENV40_FIRST_WITH_OTHER',a.filter(x=>x.names.length>1&&x.names.includes('ENV40'))],['FIRST_WITHOUT_ENV40',a.filter(x=>!x.names.includes('ENV40'))],['FIRST_ENV20_LOWER_TOUCH',a.filter(x=>x.names.includes('ENV20_LOWER_TOUCH'))],['FIRST_BB_LOWER_FAMILY',a.filter(x=>x.names.some(n=>/^BB(20|30|40)_LOWER/.test(n)))],...names.map(n=>['FIRST_SIGNAL:'+n,a.filter(x=>x.names.includes(n))])];
 const p=[...new Set(patternRows.map(x=>x.pattern))].sort().map(n=>['ACTUAL_FIRST_PATTERN_DATE:'+n,patternRows.filter(x=>x.pattern===n)]);
 return [...groups,...p].map(([name,g])=>({name,metrics:metrics(g,h),unique_code_signal_day:metrics(dedup(g),h)}));
}
export function priceLocation(cases,cal,at){
 const eligible=cases.filter(x=>['DOWN_BEFORE_UP','DOWN_ONLY'].includes(x.type)&&x.pre.status==='HIT');
 need(eligible.length===323&&eligible.every(x=>x.pre.first_certain)&&eligible.filter(x=>x.type==='DOWN_BEFORE_UP').length===20,'LOCATION_RECHECK_SCOPE');
 const first=eligible.map(x=>observation(x,x.pre.first_known,cal,at));
 need(first.filter(x=>x.names.includes('ENV40')).length===27,'LOCATION_ENV40_FIRST');
 const patternRows=eligible.flatMap(x=>[...new Set(x.pre.hit.flatMap(y=>y.names))].sort().map(pattern=>({...observation(x,x.pre.hit.find(y=>y.names.includes(pattern)),cal,at),pattern})));
 need(patternRows.filter(x=>x.pattern==='ENV40').length===32,'LOCATION_ENV40_ANY');
 const recent=x=>x.discovery>='2026-11-30';
 const rows=[];
 for(const [period,p] of [['ALL',()=>true],['ORIGINAL',x=>!recent(x)],['RECENT',recent]])for(const h of [3,5])rows.push({period,horizon:h,groups:groups(first.filter(p),patternRows.filter(p),h)});
 return {status:'EXISTING_SIGNAL_PRICE_LOCATION_OBSERVATION_ONLY',primary:'All 323 confirmed first reobservations, new next-open H5 outcomes, H3 secondary, actual pattern-date diagnostics separate',reobserved_events:323,rows,first_observations:first,pattern_observations:patternRows,limits_location:['Prior 323 reobservations are conditioned on complete original H5 and no earlier original +15% at signal close; not a prospective re-entry population. Both 20 old-target successes and 303 misses retained. No new signal or re-entry/stop/target policy.','Price location uses low between original first -10% day and observed signal close, not future low. H3/H5 from next-open; 12/11 cutoff. Missing and pending separate. Same ticker+signal date dedup sensitivity chooses earliest anchor before inspecting outcomes.','First signal groups may overlap. ENV40 first-day alone vs co-signal separate; actual first ENV40 date within prior observation window includes later ENV40. No attribution of earlier signal returns to later ENV40. No optimal threshold search.','Cost 0.3/0.5pp illustrative; payoff uses mean net winning / absolute mean net losing terminal returns, not stop-based reward/risk. MFE/MAE are separate path extrema, not realized payoff. No independent execution, corporate action, vendor, portfolio or blind OOS validation.']};
}
export function locationTests(){
 const cal=['a','b','c','d','e','f','g','h'],b=(open,high,low,close)=>({open,high,low,close,market:'KOSPI'});
 const bars=[b(100,101,99,100),b(100,103,89,92),b(92,99,90,96),b(100,110,97,105),b(105,115,101,110),b(110,112,105,108),b(108,111,105,107),b(107,110,104,106)];
 const at=d=>bars[cal.indexOf(d)],signal={day:'c',names:['ENV40']},x={code:'000001',market:'KOSPI',discovery:'a',entry:100,down_day:'b',target_day:null,type:'DOWN_ONLY',pre:{hit:[signal],first_known:signal,first_certain:true}};
 const r=observation(x,signal,cal,at);
 need(r.prior_low===89&&r.entry===100&&r.entry_day==='d'&&Math.abs(r.results[3].return_pct-8)<1e-8,'LOCATION_TEST_ENTRY');
 need(Math.abs(r.entry_above_known_low_pct-pct(100,89))<1e-8&&Math.abs(r.results[3].mae+3)<1e-8&&r.results[3].hit15,'LOCATION_TEST_RANGE');
 const short=observation(x,signal,cal.slice(0,7),at);need(short.results[3].complete&&!short.results[5].complete&&short.results[5].reason==='HORIZON_NOT_MATURE','LOCATION_TEST_PENDING');
 const m=metrics([r,short],5);need(m.n===2&&m.mature===1&&m.eligible===1&&m.costs[1].positive===1,'LOCATION_TEST_DENOMINATOR');
 need(dedup([r,{...r,discovery:'0'}]).length===1&&dedup([r,{...r,discovery:'0'}])[0].discovery==='0','LOCATION_TEST_DEDUP');
 need(groups([r],[{...r,pattern:'ENV40'}],3).find(x=>x.name==='ENV40_FIRST_SOLO').metrics.n===1,'LOCATION_TEST_SOLO');
 return 6;
}
