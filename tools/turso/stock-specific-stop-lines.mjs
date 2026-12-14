/** Stock-specific stop price audit. Explicitly approved stop-only scope; no re-entry. */
import {riskPath,POLICIES,simulate} from './fixed-risk-reward.mjs';
const need=(x,m)=>{if(!x)throw Error(m)},pct=(a,b)=>100*(a/b-1),close=(a,b)=>Math.abs(a-b)<1e-8;
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const median=a=>{if(!a.length)return null;const s=[...a].sort((a,b)=>a-b);return (s[(s.length-1)>>1]+s[s.length>>1])/2};
const valid=b=>b&&[b.open,b.high,b.low,b.close,b.amount].every(v=>Number.isSafeInteger(v)&&v>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close);
const ENV='ENV20_LOWER_TOUCH';
const METHODS=['SIGNAL_LOW','CONFIRMED_PIVOT_LOW_2_2','RISING_TWO_PIVOT_SUPPORT','REPEAT_KNOWN_LOW','AMOUNT_BULL10_LOW','AMOUNT_BULL10_OPEN','AMOUNT_BULL10_BODY_MID','MA5','MA10','MA20','ENV20_LOWER','ATR14_2_5'];
const fixed=POLICIES.find(p=>p.id==='S5_TIME'),fixed2=POLICIES.find(p=>p.id==='S5_R2');
function history(e,cal,at,i,n){
 if(i+1<n)return null;
 const a=cal.slice(i+1-n,i+1).map(d=>at(d,e.code));
 return a.length===n&&a.every(b=>valid(b)&&b.market===e.market)&&a.slice(1).every((b,j)=>Math.abs(b.open/a[j].close-1)<.4)?a:null;
}
function levels(e,cal,at){
 const i=cal.indexOf(e.day),b=at(e.day,e.code);need(i>=0&&valid(b)&&b.market===e.market,'STOP_LINE_ANCHOR');
 const a20=history(e,cal,at,i,20),a10=history(e,cal,at,i,10),a5=history(e,cal,at,i,5),a15=history(e,cal,at,i,15);
 const out=Object.fromEntries(METHODS.map(k=>[k,null]));
 out.SIGNAL_LOW={price:b.low,source_day:e.day};
 if(e.known_low!==undefined){const j=cal.indexOf(e.down_day);need(j>=0&&j<=i,'STOP_LINE_REPEAT_LOW_DAY');const a=history(e,cal,at,i,i-j+1);need(a&&Math.min(...a.map(b=>b.low))===e.known_low,'STOP_LINE_REPEAT_LOW_PARITY');out.REPEAT_KNOWN_LOW={price:e.known_low,source_day:a.filter(b=>b.low===e.known_low).at(-1).day,confirmed_day:e.day,source:'minimum from first down10 day through reobservation close'};}
 const bull=a10?.filter(x=>x.close>x.open).sort((x,y)=>y.amount-x.amount||y.day.localeCompare(x.day))[0];
 if(bull){for(const [k,v] of [['LOW',bull.low],['OPEN',bull.open],['BODY_MID',(bull.open+bull.close)/2]])out['AMOUNT_BULL10_'+k]={price:v,source_day:bull.day,amount:bull.amount}}
 for(const [n,a] of [[5,a5],[10,a10],[20,a20]])if(a)out['MA'+n]={price:mean(a.map(x=>x.close)),source_day:e.day};
 if(a20){
  out.ENV20_LOWER={price:out.MA20.price*.8,source_day:e.day};
  const piv=[];for(let j=a20.length-3;j>=2;j--)if([-2,-1,1,2].every(k=>a20[j].low<a20[j+k].low))piv.push(j);
  if(piv.length){const j=piv[0];out.CONFIRMED_PIVOT_LOW_2_2={price:a20[j].low,source_day:a20[j].day,confirmed_day:a20[j+2].day};}
  if(piv.length>=2){const [j,k]=piv;if(a20[j].low>a20[k].low){const slope=(a20[j].low-a20[k].low)/(j-k);out.RISING_TWO_PIVOT_SUPPORT={price:a20[j].low+slope*(19-j),source_day:a20[j].day,confirmed_day:a20[j+2].day,older_day:a20[k].day,older_low:a20[k].low,newer_low:a20[j].low,slope_per_session:slope};}}
 }
 if(a15){
  const tr=a15.slice(1).map((x,j)=>Math.max(x.high-x.low,Math.abs(x.high-a15[j].close),Math.abs(x.low-a15[j].close)));
  out.ATR14_2_5={price:b.close-2.5*mean(tr),source_day:e.day};
 }
 const highs=a20?a20.slice(2,-2).filter((x,j)=>[-2,-1,1,2].every(k=>x.high>a20[j+2+k].high)).map(x=>({price:x.high,day:x.day})):null;
 return {levels:out,signal_close:b.close,resistance_candidates:highs,history20:!!a20};
}
function exit(path,stop,target,order='STOP_FIRST'){
 const p=path[0].open;
 for(let i=0;i<path.length;i++){
  const b=path[i];
  if(b.open<=stop)return {ret:pct(b.open,p),reason:'STOP_GAP',day:i+1};
  if(target!==null&&b.open>=target)return {ret:pct(target,p),reason:'TARGET',day:i+1};
  const s=b.low<=stop,t=target!==null&&b.high>=target;
  if(s&&t)return {ret:pct(order==='STOP_FIRST'?stop:target,p),reason:order==='STOP_FIRST'?'STOP':'TARGET',day:i+1,ambiguous:true};
  if(s)return {ret:pct(stop,p),reason:'STOP',day:i+1};
  if(t)return {ret:pct(target,p),reason:'TARGET',day:i+1};
 }
 return {ret:pct(path.at(-1).close,p),reason:'TIME',day:path.length};
}
function caseRow(e,h,cal,at){
 const l=levels(e,cal,at),p=riskPath(e.day,e.code,e.market,cal,at,h),old=e.results[h];
 need(old&&old.complete===!!p.path,'STOP_LINE_MATURITY');
 if(!p.path){need(old.reason===p.reason,'STOP_LINE_REASON');return {code:e.code,name:at(e.day,e.code)?.name??null,day:e.day,market:e.market,signals:e.signalNames,anchor:e.anchor??e.day,period:e.period,reason:p.reason,levels:l.levels}}
 need(close(p.close,old.return_pct)&&close(p.max,old.max_pct??old.mfe)&&close(p.min,old.min_pct??old.mae)&&(p.hit15!==null)===old.hit15&&(p.down10!==null)===old.down10,'STOP_LINE_BASELINE');
 if(e.entry!==undefined)need(p.entry===e.entry,'STOP_LINE_ENTRY');
 const entry=p.entry,stop5=simulate(p.path,fixed),rr5=simulate(p.path,fixed2);
 const resistance=l.resistance_candidates?.filter(x=>x.price>entry).sort((a,b)=>a.price-b.price||b.day.localeCompare(a.day))[0]??null;
 const lines={};
 for(const k of METHODS){
  const a=l.levels[k];
  if(!a){lines[k]={state:'UNKNOWN_LEVEL'};continue}
  if(a.price<=0||a.price>=l.signal_close){lines[k]={...a,state:'INVALID_SIGNAL_LEVEL'};continue}
  if(a.price>=entry){lines[k]={...a,state:'OPEN_AT_OR_BELOW_STOP'};continue}
  const risk=entry-a.price,target=entry+2*risk;
  const time=exit(p.path,a.price,null),r2=exit(p.path,a.price,target),r2alt=exit(p.path,a.price,target,'TARGET_FIRST');
  lines[k]={...a,state:'OK',risk_pct:100*risk/entry,planned_resistance_R:resistance?(resistance.price-entry)/risk:null,target2:target,time,r2,r2alt,stop_then15:time.reason.startsWith('STOP')&&p.hit15!==null&&p.hit15>time.day,stop_then15_same_day:time.reason.startsWith('STOP')&&p.hit15===time.day};
 }
 return {code:e.code,name:at(e.day,e.code)?.name??null,day:e.day,anchor:e.anchor??e.day,market:e.market,signals:e.signalNames,period:e.period,entry,signal_close:l.signal_close,hold:p.close,mfe:p.max,mae:p.min,hit15:p.hit15,stop5:stop5.return_pct,rr5:rr5.return_pct,resistance,lines,path:p.path.map(b=>({day:b.day,open:b.open,high:b.high,low:b.low,close:b.close}))};
}
function perf(a){
 const win=a.filter(v=>v>0),loss=a.filter(v=>v<0),g=win.reduce((s,v)=>s+v,0),l=-loss.reduce((s,v)=>s+v,0);
 return {n:a.length,mean:mean(a),median:median(a),wins:win.length,losses:loss.length,flat:a.length-win.length-loss.length,win_pct:a.length?100*win.length/a.length:null,pf:l?g/l:null,realized_R:win.length&&loss.length?mean(win)/(-mean(loss)):null,worst:a.length?Math.min(...a):null,loss10:a.filter(v=>v<=-10).length};
}
function daily(a,fn){
 const m=new Map();for(const x of a){if(!m.has(x.day))m.set(x.day,[]);m.get(x.day).push(fn(x))}
 const ds=[...m].map(([day,v])=>({day,n:v.length,mean:mean(v)}));
 return {dates:ds.length,positive_days:ds.filter(x=>x.mean>0).length,equal_day_mean:mean(ds.map(x=>x.mean)),exclude_nov06:mean(a.filter(x=>x.day!=='2026-11-06').map(fn))};
}
function method(a,k){
 const mature=a.filter(x=>!x.reason),ok=mature.filter(x=>x.lines[k].state==='OK'),states={};
 for(const x of mature){const s=x.lines[k].state;states[s]=(states[s]??0)+1}
 const risk=ok.map(x=>x.lines[k].risk_pct),net=(x,p,c)=>x.lines[k][p].ret-c;
 const results={};
 for(const mode of ['time','r2']){
  const f=x=>net(x,mode,.3),base=x=>(mode==='time'?x.stop5:x.rr5)-.3;
  results[mode]={net:perf(ok.map(f)),cost05:perf(ok.map(x=>net(x,mode,.5))),same_sample_hold:perf(ok.map(x=>x.hold-.3)),same_sample_fixed5:perf(ok.map(base)),delta_hold:mean(ok.map(x=>f(x)-(x.hold-.3))),delta_fixed5:mean(ok.map(x=>f(x)-base(x))),cash_invalid_zero:mean(mature.map(x=>x.lines[k].state==='OK'?f(x):0)),stop_n:ok.filter(x=>x.lines[k][mode].reason.startsWith('STOP')).length,gap_n:ok.filter(x=>x.lines[k][mode].reason==='STOP_GAP').length,ambiguous_n:ok.filter(x=>x.lines[k][mode].ambiguous).length,target_first_mean:mode==='r2'?mean(ok.map(x=>net(x,'r2alt',.3))):null,mean_net_R:mean(ok.map(x=>f(x)/x.lines[k].risk_pct)),median_net_R:median(ok.map(x=>f(x)/x.lines[k].risk_pct)),daily:daily(ok,f)};
 }
 return {method:k,states,valid:ok.length,stocks:new Set(ok.map(x=>x.code)).size,median_risk_pct:median(risk),mean_risk_pct:mean(risk),risk_buckets:[risk.filter(v=>v<=3).length,risk.filter(v=>v>3&&v<=5).length,risk.filter(v=>v>5&&v<=7).length,risk.filter(v=>v>7&&v<=10).length,risk.filter(v=>v>10).length],resistance_known:ok.filter(x=>x.lines[k].planned_resistance_R!==null).length,median_planned_resistance_R:median(ok.map(x=>x.lines[k].planned_resistance_R).filter(x=>x!==null)),stop_then15:ok.filter(x=>x.lines[k].stop_then15).length,stop_then15_same_day:ok.filter(x=>x.lines[k].stop_then15_same_day).length,stopped_would_profit:ok.filter(x=>x.lines[k].time.reason.startsWith('STOP')&&x.hold>.3).length,results};
}
function summarize(name,a){
 const ready=a.filter(x=>!x.reason),reasons={};for(const x of a.filter(x=>x.reason))reasons[x.reason]=(reasons[x.reason]??0)+1;
 return {name,total:a.length,mature:ready.length,reasons,baseline:perf(ready.map(x=>x.hold-.3)),fixed5:perf(ready.map(x=>x.stop5-.3)),fixed5_r2:perf(ready.map(x=>x.rr5-.3)),methods:METHODS.map(k=>method(a,k))};
}
export function stopLineStudy(original,recent,location,cal,at,collect=null){
 const all=[...original,...recent],key=x=>x.day+'|'+x.code;
 need(all.length===6638&&new Set(all.map(key)).size===all.length,'STOP_LINE_LEDGER');
 const rep=location.pattern_observations.filter(x=>x.pattern===ENV).map(x=>({day:x.signal_day,code:x.code,market:x.market,anchor:x.discovery,period:x.discovery<'2026-11-30'?'ORIGINAL':'RECENT',entry:x.entry,known_low:x.prior_low,down_day:x.down_day,signalNames:x.names,results:x.results}));
 need(rep.length===154,'STOP_LINE_REPEAT');
 const rows=[],detail=[],examples=[];
 for(const h of [3,5]){
  const a=all.map(e=>caseRow(e,h,cal,at)),r=rep.map(e=>caseRow(e,h,cal,at));
  if(h===5)need(r.filter(x=>!x.reason).length===152&&close(mean(r.filter(x=>!x.reason).map(x=>x.hold-.3)),9.45647789616126),'STOP_LINE_REPEAT_PARITY');
  const seen=new Set(),u=[...r].sort((x,y)=>x.anchor.localeCompare(y.anchor)).filter(x=>{if(seen.has(key(x)))return false;seen.add(key(x));return true});
  const env=a.filter(x=>x.signals.includes(ENV)),names=[...new Set(a.flatMap(x=>x.signals))].sort();
  const groups=[['ALL',a],['ALL_ORIGINAL',a.filter(x=>x.day<'2026-11-30')],['ALL_RECENT',a.filter(x=>x.day>='2026-11-30')],['ENV20_REPEAT',r],['ENV20_REPEAT_UNIQUE',u],['ENV20_REPEAT_RECENT',r.filter(x=>x.period==='RECENT')],['ENV20_ORIGINAL',env.filter(x=>x.day<'2026-11-30')],['ENV20_RECENT',env.filter(x=>x.day>='2026-11-30')],...names.map(n=>['SIGNAL:'+n,a.filter(x=>x.signals.includes(n))])];
  rows.push({horizon:h,groups:groups.map(([n,g])=>summarize(n,g))});
  if(h===5){
   if(collect)collect(a,r);
   detail.push(...r);
   for(const [group,g] of [['ENV20_REPEAT',r],['ALL',a]]){
    for(const k of METHODS){
     const ok=g.filter(x=>!x.reason&&x.lines[k].state==='OK');
     for(const [outcome,q] of [['POSITIVE',ok.filter(x=>x.lines[k].time.ret>.3)],['NON_POSITIVE',ok.filter(x=>x.lines[k].time.ret<=.3)]]){
      if(!q.length)continue;
      const t=median(q.map(x=>x.lines[k].risk_pct)),x=[...q].sort((x,y)=>Math.abs(x.lines[k].risk_pct-t)-Math.abs(y.lines[k].risk_pct-t)||x.day.localeCompare(y.day)||x.code.localeCompare(y.code))[0];
      examples.push({group,method:k,outcome,group_n:q.length,case:x});
     }
    }
   }
  }
 }
 return {status:'STOCK_SPECIFIC_STOP_LINES_RESEARCH_ONLY',primary:'H5 ENV20 repeat and all ENV20 observations; paired stop-only vs fixed5 and HOLD; 2R sensitivity, no optimized winner',methods:METHODS,rows,repeat_detail:detail,examples,limits_stop:['User explicitly resumed stop-line research, not automatic re-entry. No old combined stop/re-entry strategy executed, no new scanner, ranking or trading. Fixed prior levels from signal close, no future pivot confirmation; 20-day window missing => UNKNOWN.','Raw signal low, strict 2-left/2-right latest confirmed pivot, straight support through latest two confirmed rising pivots (simple research proxy, not previous trendline algorithm), reobservation known low, largest traded-amount bullish candle in last 10 sessions (research proxy, not supplied strategy), raw MA5/10/20, ENV20 lower = SMA20 x0.8, ATR14 simple TR x2.5. No buffers optimized; theoretical fractional price, no KRX tick rounding.','Stop at or above signal close or next open is invalid; compare all mature cases and same valid samples. Cash invalid zero is illustrative, not portfolio return. Target2 = 2 times actual initial risk. Next-open entry and gap stop at open; same day stop first, target-first sensitivity, target gap at target. No intraday execution proof.','Nearest confirmed swing high above entry within prior 20 bars is a resistance proxy, not proven target, missing when none. Realized payoff and net R separate; extreme tiny risk can inflate R.','Historical original/recent split is not blind OOS, repeated events, date dependence and partial maturity. Separate same-date weights, Nov6 exclusion, repeat dedup. No independent data vendor, corporate action or real execution validation.']};
}
export function stopLineTests(){
 const b=(day,open,high,low,close)=>({day,open,high,low,close,amount:1000,market:'KOSPI'});
 const a=[b('a',100,115,94,108)];
 need(exit(a,95,110).reason==='STOP'&&exit(a,95,110).ambiguous&&exit(a,95,110,'TARGET_FIRST').reason==='TARGET','STOP_LINE_TEST_AMBIGUITY');
 need(exit([b('a',100,103,97,100),b('b',90,95,88,93)],95,null).reason==='STOP_GAP','STOP_LINE_TEST_GAP');
 need(close(exit(a,90,null).ret,8),'STOP_LINE_TEST_TIME');
 const cal=Array.from({length:21},(_,i)=>String(i).padStart(2,'0')),bars=cal.map((d,i)=>b(d,100,105,i===15?90:98,101));
 const e={day:'19',code:'000001',market:'KOSPI'},at=d=>bars[cal.indexOf(d)],l=levels(e,cal,at);
 need(l.levels.CONFIRMED_PIVOT_LOW_2_2.source_day==='15'&&l.levels.CONFIRMED_PIVOT_LOW_2_2.confirmed_day==='17','STOP_LINE_TEST_PIVOT');
 need(levels({...e,day:'16'},cal,at).levels.CONFIRMED_PIVOT_LOW_2_2===null,'STOP_LINE_TEST_UNKNOWN');
 need(close(l.levels.ENV20_LOWER.price,80.8)&&l.levels.AMOUNT_BULL10_OPEN.price===100,'STOP_LINE_TEST_LEVELS');
 need(perf([1,-2]).pf===.5&&perf([1,-2]).realized_R===.5,'STOP_LINE_TEST_PF');
 const two=cal.map((d,i)=>b(d,100,105,i===8?85:i===15?90:98,101));const tr=levels(e,cal,d=>two[cal.indexOf(d)]);need(close(tr.levels.RISING_TWO_PIVOT_SUPPORT.price,90+5/7*4)&&tr.levels.RISING_TWO_PIVOT_SUPPORT.older_day==='08','STOP_LINE_TEST_TREND');
 return 8;
}
