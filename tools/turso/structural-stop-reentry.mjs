/** Read-only fixed-cohort structural invalidation and existing-signal reentry. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {bundle} from './direction-research.mjs';
import {loadDays} from './pre-discovery-path.mjs';
const ROOT='output/direction',need=(x,m)=>{if(!x)throw Error(m)},pct=(a,b)=>100*(a/b-1),mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null,med=a=>{const b=[...a].sort((x,y)=>x-y);return b.length?(b[(b.length-1)>>1]+b[b.length>>1])/2:null};
const COST=.3,methods=['SIGNAL_LOW','PRIOR10_LOW','PRIOR20_LOW','MA5','MA10','MA20','ATR14'];
const modes=['TOUCH','CLOSE_NEXT_OPEN'];
const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-6;
export function history(e,cal,at,i,n){
 if(i<n-1)return null;const a=cal.slice(i-n+1,i+1).map(d=>at(d,e.code));
 return a.every((b,j)=>b&&b.market===e.market&&(!j||Math.abs(b.open/a[j-1].close-1)<.4))?a:null;
}
export function level(e,cal,at,i,method){
 const b=at(cal[i],e.code);if(!b)return null;
 if(method==='SIGNAL_LOW')return b.low;
 if(method==='PRIOR10_LOW'||method==='PRIOR20_LOW'){const a=history(e,cal,at,i-1,method==='PRIOR10_LOW'?10:20);return a?Math.floor(Math.min(...a.map(x=>x.low))*.995):null}
 if(method.startsWith('MA')){const a=history(e,cal,at,i,Number(method.slice(2)));return a?Math.floor(mean(a.map(x=>x.close))*.995):null}
 const a=history(e,cal,at,i,15);if(!a)return null;
 const tr=a.slice(1).map((x,j)=>Math.max(x.high-x.low,Math.abs(x.high-a[j].close),Math.abs(x.low-a[j].close)));
 return Math.floor(b.close-2.5*mean(tr));
}
export function trade(path,begin,end,stop,mode){
 const entry=path[begin].open;need(stop>0&&stop<entry&&begin<=end,'STOP_INVALID_TRADE');
 for(let i=begin;i<=end;i++){
  const b=path[i];
  if(mode==='TOUCH'){
   if(b.open<=stop||b.low<=stop)return {entry,entry_i:begin,exit:b.open<=stop?b.open:stop,exit_i:i,reason:b.open<=stop?'STOP_GAP':'STOP_TOUCH',stop};
  }else if(b.close<=stop&&i<end)return {entry,entry_i:begin,exit:path[i+1].open,exit_i:i+1,trigger_i:i,reason:'STOP_CLOSE_NEXT_OPEN',stop};
 }
 return {entry,entry_i:begin,exit:path[end].close,exit_i:end,reason:'HORIZON_CLOSE',stop,final_close_breach:mode==='CLOSE_NEXT_OPEN'&&path[end].close<=stop};
}
const net=t=>pct(t.exit,t.entry)-COST;
export function replay(e,cal,at,events,observed,universe,h,method,mode){
 const i=cal.indexOf(e.day),signal=at(e.day,e.code),days=cal.slice(i+1,i+1+h),path=days.map(d=>at(d,e.code)),end=h-1;
 need(signal&&path.length===h&&path.every(Boolean),'STOP_PATH_MISSING');
 const stop=level(e,cal,at,i,method),entry=path[0].open;
 if(stop===null||stop<=0)return {status:'UNKNOWN_LEVEL'};
 if(stop>=signal.close||stop>=entry)return {status:'INVALID_ENTRY_LEVEL'};
 const t=trade(path,0,end,stop,mode),hold=pct(path[end].close,entry)-COST,stopped=t.reason!=='HORIZON_CLOSE',after=path.slice(t.exit_i+1);
 const first=net(t),result={status:'OK',first:t,hold,stop_only:first,stop_distance_pct:pct(stop,entry),stopped,after_low:stopped&&after.length?pct(Math.min(...after.map(x=>x.low)),t.exit):null,after_high:stopped&&after.length?pct(Math.max(...after.map(x=>x.high)),t.exit):null,post_stop_recovered_entry:stopped&&after.some(b=>b.high>=entry),reentry_status:stopped?'NO_SIGNAL_BEFORE_END':'NOT_STOPPED',reentry:null,skipped_reentry:0,combined:first};
 if(!stopped)return result;
 // A new signal must be after the completed exit day. No same-session sequencing assumption.
 for(let k=t.exit_i+1;k<end;k++){
  const d=days[k];if(!observed.has(d)||!universe[d]?.includes(e.code)){result.reentry_status='UNOBSERVED_SCAN';result.combined=null;break}
  const next=events.get(d+'|'+e.code);if(!next)continue;
  const nextStop=level(next,cal,at,i+1+k,method);
  if(nextStop===null||nextStop<=0){result.reentry_status='UNKNOWN_REENTRY_LEVEL';result.combined=null;break}
  if(nextStop>=path[k].close||nextStop>=path[k+1].open){result.skipped_reentry++;continue}
  const t2=trade(path,k+1,end,nextStop,mode);result.reentry_status='REENTERED';result.reentry={signal_day:d,signalNames:next.signalNames,same_pattern:next.signalNames.some(x=>e.signalNames.includes(x)),trade:t2,net:net(t2)};
  result.combined=100*((1+first/100)*(1+net(t2)/100)-1);break;
 }
 return result;
}
export function outcome(e,h,cal,at){
 const i=cal.indexOf(e.day),days=cal.slice(i+1,i+1+h),path=days.map(d=>at(d,e.code)),b=e.results[h];
 need(i>=0&&days.length===h&&path.every((x,j)=>x&&x.market===e.market&&Math.abs(x.open/(j?path[j-1].close:at(e.day,e.code).close)-1)<.4),'STOP_FROZEN_PATH');
 const entry=path[0].open,peak=Math.max(...path.map(x=>x.high)),low=Math.min(...path.map(x=>x.low));
 const a=path.findIndex(x=>100n*BigInt(x.high)>=115n*BigInt(entry)),z=path.findIndex(x=>100n*BigInt(x.low)<=90n*BigInt(entry));
 need(near(b.return_pct,pct(path.at(-1).close,entry))&&near(b.max_pct,pct(peak,entry))&&near(b.min_pct,pct(low,entry))&&b.hit15===(a>=0)&&b.down10===(z>=0)&&b.first15===(a<0?null:a+1)&&b.firstDown10===(z<0?null:z+1),'STOP_FROZEN_PARITY');
 const order=a>=0&&z>=0?(a===z?'SAME_SESSION':z<a?'DOWN_FIRST':'UP_FIRST'):'NEITHER_OR_ONE';
 return {entry,entry_day:days[0],peak,peak_day:days[path.findIndex(x=>x.high===peak)],low,low_day:days[path.findIndex(x=>x.low===low)],terminal:path.at(-1).close,terminal_day:days.at(-1),return_pct:b.return_pct,max_pct:b.max_pct,min_pct:b.min_pct,first15_day:a<0?null:days[a],firstDown10_day:z<0?null:days[z],label:b.label,order};
}
function summarize(rows){
 const ok=rows.filter(r=>r.x.status==='OK'),stop=ok.filter(r=>r.x.stopped),known=ok.filter(r=>r.x.combined!==null),re=known.filter(r=>r.x.reentry_status==='REENTERED');
 const stats=values=>({n:values.length,mean:mean(values),median:med(values),profit:values.filter(x=>x>0).length,loss:values.filter(x=>x<0).length});
 return {total:rows.length,eligible:ok.length,stocks:new Set(ok.map(r=>r.e.code)).size,dates:new Set(ok.map(r=>r.e.day)).size,unknown_level:rows.filter(r=>r.x.status==='UNKNOWN_LEVEL').length,invalid_entry_level:rows.filter(r=>r.x.status==='INVALID_ENTRY_LEVEL').length,stop_count:stop.length,stop_gap:stop.filter(r=>r.x.first.reason==='STOP_GAP').length,stop_distance:stats(ok.map(r=>r.x.stop_distance_pct)),paired_hold:stats(ok.map(r=>r.x.hold)),stop_only:stats(ok.map(r=>r.x.stop_only)),stop_minus_hold:stats(ok.map(r=>r.x.stop_only-r.x.hold)),stopped_then_recovered_entry:stop.filter(r=>r.x.post_stop_recovered_entry).length,post_stop_low:stats(stop.map(r=>r.x.after_low).filter(x=>x!==null)),post_stop_high:stats(stop.map(r=>r.x.after_high).filter(x=>x!==null)),reentry_status:Object.fromEntries(['NOT_STOPPED','NO_SIGNAL_BEFORE_END','UNOBSERVED_SCAN','UNKNOWN_REENTRY_LEVEL','REENTERED'].map(k=>[k,ok.filter(r=>r.x.reentry_status===k).length])),reentry_count:re.length,reentry_second_stop:re.filter(r=>r.x.reentry.trade.reason!=='HORIZON_CLOSE').length,reentry_trade_net:stats(re.map(r=>r.x.reentry.net)),combined:stats(known.map(r=>r.x.combined)),combined_paired_hold:stats(known.map(r=>r.x.hold)),combined_minus_hold:stats(known.map(r=>r.x.combined-r.x.hold)),combined_minus_stop_only:stats(known.map(r=>r.x.combined-r.x.stop_only)),small_sample:new Set(ok.map(r=>r.e.code)).size<30||new Set(ok.map(r=>r.e.day)).size<3};
}
function caseCategory(o){return o.order==='DOWN_FIRST'?'DOWN_THEN_TARGET':o.order==='UP_FIRST'?'TARGET_THEN_DOWN':o.order==='SAME_SESSION'?'AMBIGUOUS':o.label==='TARGET_MET_PROFIT'?'SUCCESS':o.label==='TARGET_MISSED_LOSS'?'FAILURE':o.label==='TARGET_MET_LOSS'?'TARGET_THEN_LOSS':o.label==='TARGET_MISSED_PROFIT'?'MODEST_PROFIT':'OTHER'}
function examples(a,h,cal,at,events,observed,universe){
 const categories=['SUCCESS','FAILURE','DOWN_THEN_TARGET','TARGET_THEN_DOWN','TARGET_THEN_LOSS','MODEST_PROFIT','AMBIGUOUS'],out=[];
 for(const category of categories){
  const group=a.filter(r=>caseCategory(r.o)===category).sort((x,y)=>x.o.return_pct-y.o.return_pct||x.e.day.localeCompare(y.e.day)||x.e.code.localeCompare(y.e.code));
  const center=(group.length-1)/2,chosen=new Set();
  for(const r of group.map((r,j)=>({r,d:Math.abs(j-center)})).sort((x,y)=>x.d-y.d).map(x=>x.r)){
   if(chosen.has(r.e.code))continue;chosen.add(r.e.code);
   const e=r.e,i=cal.indexOf(e.day),sig=at(e.day,e.code);
   out.push({category,category_n:group.length,period:e.period,horizon:h,day:e.day,code:e.code,name:sig.name||null,market:e.market,market_trend:e.features.CONTEXT_FLOW.market_trend.v,signals:e.signalNames,outcome:r.o,price_path:cal.slice(Math.max(0,i-10),i+1+h).map(day=>{const b=at(day,e.code);return b?{day,open:b.open,high:b.high,low:b.low,close:b.close,amount:b.amount}:null}),prior10_touch:replay(e,cal,at,events,observed,universe,h,'PRIOR10_LOW','TOUCH'),prior10_close:replay(e,cal,at,events,observed,universe,h,'PRIOR10_LOW','CLOSE_NEXT_OPEN')});
   if(chosen.size===2)break;
  }
 }
 // Fixed reference policy already in existing UI; include representative stop and reentry benefits/harm.
 for(const mode of modes){
  const pool=a.map(r=>({...r,x:replay(r.e,cal,at,events,observed,universe,h,'PRIOR10_LOW',mode)})).filter(r=>r.x.status==='OK'&&r.x.stopped);
  const predicates={STOP_HELPED:r=>r.x.stop_only>r.x.hold,STOP_HARMED:r=>r.x.stop_only<r.x.hold,REENTRY_HELPED:r=>r.x.reentry_status==='REENTERED'&&r.x.combined>r.x.stop_only,REENTRY_HARMED:r=>r.x.reentry_status==='REENTERED'&&r.x.combined<r.x.stop_only};
  for(const [category,flag] of Object.entries(predicates)){
   const delta=r=>category.startsWith('REENTRY')?r.x.combined-r.x.stop_only:r.x.stop_only-r.x.hold;
   const group=pool.filter(flag).sort((x,y)=>delta(x)-delta(y)||x.e.day.localeCompare(y.e.day)||x.e.code.localeCompare(y.e.code));
   if(!group.length)continue;const r=group[Math.floor((group.length-1)/2)],e=r.e,i=cal.indexOf(e.day),sig=at(e.day,e.code),days=cal.slice(i+1,i+1+h);
   const dated=t=>({...t,entry_day:days[t.entry_i],exit_day:days[t.exit_i],trigger_day:t.trigger_i===undefined?null:days[t.trigger_i]});
   out.push({category,category_n:group.length,selection:'MEDIAN_PAIRED_DELTA',method:'PRIOR10_LOW',mode,period:e.period,horizon:h,day:e.day,code:e.code,name:sig.name||null,market:e.market,market_trend:e.features.CONTEXT_FLOW.market_trend.v,signals:e.signalNames,outcome:r.o,policy:{...r.x,first:dated(r.x.first),reentry:r.x.reentry?{...r.x.reentry,trade:dated(r.x.reentry.trade)}:null},paired_delta_pct:delta(r),price_path:cal.slice(Math.max(0,i-10),i+1+h).map(day=>{const b=at(day,e.code);return b?{day,open:b.open,high:b.high,low:b.low,close:b.close,amount:b.amount}:null})});
  }
 }
 return out;
}
async function run(){
 const b=await bundle(),all=await loadDays(b),cal=b.calendar,at=(d,c)=>all.get(d)?.get(c),events=new Map(b.events.map(e=>[e.day+'|'+e.code,e])),observed=new Set(b.sources.map(s=>s.day)),rows=[],cases=[];
 need(observed.size===19&&b.sources.every(s=>b.events.filter(e=>e.day===s.day).length===s.n),'STOP_SCAN_SCOPE');
 for(const period of ['EARLY','LATE'])for(const h of [5,10]){
  const a=b.events.filter(e=>e.period===period&&e.results[h].complete).map(e=>({e,o:outcome(e,h,cal,at)}));
  if(!a.length)continue;
  cases.push(...examples(a,h,cal,at,events,observed,b.universe));
  const patterns=['ALL',...new Set(a.flatMap(r=>r.e.signalNames))];
  for(const pattern of patterns)for(const regime of ['ALL','DOWN','UP','MIXED','UNKNOWN']){
   const g=a.filter(r=>(pattern==='ALL'||r.e.signalNames.includes(pattern))&&(regime==='ALL'||(r.e.features.CONTEXT_FLOW.market_trend.v??'UNKNOWN')===regime));if(!g.length)continue;
   for(const method of methods)for(const mode of modes){
    const evaluated=g.map(r=>({...r,x:replay(r.e,cal,at,events,observed,b.universe,h,method,mode)}));
    rows.push({period,horizon:h,pattern,regime,method,mode,...summarize(evaluated)});
   }
  }
 }
 const report={schema:'BLUE_STRUCTURAL_STOP_REENTRY_V1',source_digest:createHash('sha256').update(JSON.stringify(b)).digest('hex'),source_events:b.events.length,cutoff:b.cutoff,source:'FROZEN_CORRECTED_REPLAY_NOT_LIVE_DISCOVERIES',methods,modes,cost_pct_per_round_trip:COST,rows,cases,writes:0,limits:['Original hash-verified 40-day KRX paths and 19 reconstructed scan sessions. Same-day duplicate signals are one event; cases selected at category median (up to two distinct stocks), not recommendations or evidence of generalization.','Predeclared signal-time fixed price levels; prior10/20 low and MA5/10/20 minus 0.5% (same buffer as existing prior10/MA20), ATR14 simple true range x2.5, signal low unbuffered. No level at/above signal close or entry; excluded, not a realized cash trade.','Touch assumes level fill unless worse opening gap; close breach executed next open only within horizon. Same-session high/low order unknown; post-exit extremes use later sessions only. No stop on final close assumed executable at that close.','Reenter at next open after a later observed qualifying existing scanner signal, one attempt actually entered, apply same structural rule and stop mode; use shared original terminal day, no fresh horizon or lookahead. Unknown scan/level censors combined result; all comparisons paired on same eligible observations.','Cost is assumed 0.3 percentage points each round trip, compounded on reentry, not actual fill/fees; no intraday/tick validation, smaller corporate actions may remain. Overlapping signals, short calendar, no independent holdout.','No new signals, no optimization or promotion, no production writes. Only bounded stock-specific examples; no full raw export.']};
 await mkdir(join(ROOT,'public'),{recursive:true});await writeFile(join(ROOT,'public','STRUCTURAL_STOP_REENTRY.json'),JSON.stringify(report));
 console.log('BLUE_STRUCTURAL_STOP_REENTRY',JSON.stringify({events:b.events.length,rows:rows.length,cases:cases.length,verified_days:all.size,writes:0}));
}
function test(){
 const path=[{open:100,low:89,high:101,close:95},{open:94,low:80,high:100,close:85},{open:82,low:81,high:120,close:115}];
 need(trade(path,0,2,90,'TOUCH').exit===90,'STOP_TOUCH_TEST');
 need(trade(path,0,2,90,'CLOSE_NEXT_OPEN').exit===82,'STOP_CLOSE_TEST');
 need(trade(path,1,2,90,'TOUCH').exit===90,'STOP_NEXT_ENTRY_TEST');
 need(trade(path,0,2,80,'CLOSE_NEXT_OPEN').exit===115,'STOP_HOLD_TEST');
 const gap=[path[0],{...path[1],open:70,low:60}];need(trade(gap,0,1,85,'TOUCH').exit===70,'STOP_GAP_TEST');
 const cal=['2026-11-02','2026-11-03','2026-11-04','2026-11-05','2026-11-06'],e={code:'A',market:'KOSPI',day:cal[0],signalNames:['S']},e2={...e,day:cal[2]};
 const bars=[{open:100,high:110,low:90,close:100},{open:100,high:101,low:89,close:95},{open:95,high:98,low:84,close:96},{open:97,high:106,low:94,close:105},{open:105,high:120,low:100,close:115}].map(x=>({...x,market:'KOSPI'}));
 const at=(d,c)=>bars[cal.indexOf(d)],events=new Map([[cal[0]+'|A',e],[cal[2]+'|A',e2]]),obs=new Set(cal),u=Object.fromEntries(cal.map(d=>[d,['A']]));
 const x=replay(e,cal,at,events,obs,u,4,'SIGNAL_LOW','TOUCH');
 need(x.stopped&&x.reentry_status==='REENTERED'&&x.reentry.trade.entry_i===2&&near(x.combined,100*((1+x.stop_only/100)*(1+x.reentry.net/100)-1)),'STOP_REENTRY_TEST');
 const y=replay(e,cal,at,events,new Set([cal[0],cal[1],cal[3]]),u,4,'SIGNAL_LOW','TOUCH');need(y.combined===null&&y.reentry_status==='UNOBSERVED_SCAN','STOP_UNKNOWN_SCAN_TEST');
 const z=summarize([{e,x},{e,x:y},{e,x:{status:'INVALID_ENTRY_LEVEL'}}]);need(z.total===3&&z.eligible===2&&z.reentry_count===1&&z.combined.n===1&&z.paired_hold.n===2,'STOP_SUMMARY_TEST');
 need(caseCategory({order:'DOWN_FIRST'})==='DOWN_THEN_TARGET','STOP_CATEGORY_TEST');
 console.log('BLUE_STRUCTURAL_STOP_TESTS 9');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)(async()=>{if(process.argv.includes('--test'))test();else await run()})().catch(e=>{console.error('BLUE_STRUCTURAL_STOP_FAILED',JSON.stringify({name:e.name,reason:/^[A-Z_0-9]+$/.test(e.message)?e.message:'SANITIZED',frames:String(e.stack??'').split('\n').slice(1).map(l=>l.match(/(?:structural-stop-reentry|pre-discovery-path|direction-research)\.mjs:\d+:\d+/)?.[0]).filter(Boolean).slice(0,6)}));process.exitCode=1});
