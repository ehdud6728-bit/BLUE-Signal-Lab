/** Context diagnostics of frozen stop lines; no new search, re-entry or optimized thresholds. */
const need=(x,m)=>{if(!x)throw Error(m)};
const pct=(a,b)=>100*(a/b-1),mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
const med=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return (s[(s.length-1)>>1]+s[s.length>>1])/2};
const near=(a,b)=>Math.abs(a-b)<1e-8;
const METHODS=['SIGNAL_LOW','REPEAT_KNOWN_LOW','AMOUNT_BULL10_LOW','AMOUNT_BULL10_OPEN','AMOUNT_BULL10_BODY_MID','CONFIRMED_PIVOT_LOW_2_2','RISING_TWO_PIVOT_SUPPORT'];
const key=x=>x.day+'|'+x.code;
function dedup(a){
 const seen=new Set();return [...a].sort((x,y)=>x.anchor.localeCompare(y.anchor)||x.day.localeCompare(y.day)||x.code.localeCompare(y.code)).filter(x=>{if(seen.has(key(x)))return false;seen.add(key(x));return true});
}
const valid=b=>b&&[b.open,b.high,b.low,b.close,b.amount].every(v=>Number.isSafeInteger(v)&&v>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&b.high>=b.low;
function history(x,cal,at,start,end){
 if(start<0||end<start)return null;
 const a=cal.slice(start,end+1).map(d=>at(d,x.code));
 return a.length===end-start+1&&a.every(b=>valid(b)&&b.market===x.market)&&a.slice(1).every((b,j)=>Math.abs(b.open/a[j].close-1)<.4)?a:null;
}
function describeContext(x,l,cal,at){
 const i=cal.indexOf(x.day),j=cal.indexOf(l.source_day);
 need(i>=j&&j>=0,'STOP_CONTEXT_SOURCE_DAY');
 const between=history(x,cal,at,j,i),prior=history(x,cal,at,j-5,j-1),extended=history(x,cal,at,j-5,i);
 const b=at(l.source_day,x.code),base=at(x.day,x.code);
 need(valid(b)&&valid(base)&&base.close===x.signal_close,'STOP_CONTEXT_SOURCE_BAR');
 const ratio=extended&&prior?b.amount/mean(prior.map(y=>y.amount)):null;
 const after=between?.slice(1)??null;
 return {age:i-j,source_open:b.open,source_close:b.close,source_low:b.low,source_high:b.high,source_amount:b.amount,source_body_pct:pct(b.close,b.open),source_amount_vs_prev5:ratio,signal_amount_vs_source:base.amount/b.amount,post_source_mean_amount_ratio:after?.length?mean(after.map(z=>z.amount))/b.amount:null,post_source_low_touches:after?after.filter(z=>z.low<=l.price).length:null,post_source_close_below:after?after.filter(z=>z.close<=l.price).length:null,known_resistance_R:l.planned_resistance_R,signal_body_pct:pct(base.close,base.open)};
}
// Signal-day price level stays fixed. A close breach only permits next-session open.
export function closeExit(path,stop){
 const entry=path[0].open;
 for(let i=0;i<path.length;i++){
  if(path[i].close<=stop){
   if(i+1===path.length)return {ret:pct(path[i].close,entry),reason:'TIME_FINAL_BREACH',day:i+1,trigger_day:i+1};
   return {ret:pct(path[i+1].open,entry),reason:'CLOSE_NEXT_OPEN',day:i+2,trigger_day:i+1};
  }
 }
 return {ret:pct(path.at(-1).close,entry),reason:'TIME',day:path.length};
}
function observe(x,k,cal,at){
 const l=x.lines[k],context=describeContext(x,l,cal,at),c=closeExit(x.path,l.price),t=l.time;
 const stopped=t.reason.startsWith('STOP'),after=stopped?x.path.slice(t.day):[];
 // Subsequent sessions only; same-session highs do not imply a post-stop recovery.
 const hit15=after.some(b=>100n*BigInt(b.high)>=115n*BigInt(x.entry)),down10=after.some(b=>100n*BigInt(b.low)<=90n*BigInt(x.entry));
 return {code:x.code,name:x.name,day:x.day,anchor:x.anchor,market:x.market,signals:x.signals,period:x.period,entry:x.entry,stop:l.price,source_day:l.source_day,risk:l.risk_pct,hold:x.hold,fixed5:x.stop5,touch:t,close_exit:c,stopped,after_sessions:after.length,after15:hit15,after10:down10,after_both:hit15&&down10,hold_positive:x.hold>.3,...context};
}
function performance(a,f,c=.3){
 const v=a.map(x=>f(x)-c),w=v.filter(x=>x>0),l=v.filter(x=>x<0),gain=w.reduce((s,x)=>s+x,0),loss=-l.reduce((s,x)=>s+x,0);
 return {n:v.length,mean:mean(v),median:med(v),wins:w.length,losses:l.length,flat:v.length-w.length-l.length,pf:loss?gain/loss:null,payoff:w.length&&l.length?mean(w)/(-mean(l)):null,worst:v.length?Math.min(...v):null,loss10:v.filter(x=>x<=-10).length};
}
function summarize(a){
 const touch=x=>x.touch.ret,close=x=>x.close_exit.ret,ds=new Map();
 for(const x of a){if(!ds.has(x.day))ds.set(x.day,[]);ds.get(x.day).push(x)}
 const d=[...ds].map(([day,v])=>({day,n:v.length,touch:mean(v.map(x=>touch(x)-.3)),close:mean(v.map(x=>close(x)-.3)),hold:mean(v.map(x=>x.hold-.3)),fixed5:mean(v.map(x=>x.fixed5-.3))}));
 const stopped=a.filter(x=>x.stopped),later=stopped.filter(x=>x.after_sessions>0);
 return {n:a.length,stocks:new Set(a.map(x=>x.code)).size,days:d.length,median_risk:med(a.map(x=>x.risk)),touch:performance(a,touch),close:performance(a,close),hold:performance(a,x=>x.hold),fixed5:performance(a,x=>x.fixed5),cost05_touch:performance(a,touch,.5),cost05_close:performance(a,close,.5),close_minus_touch:mean(a.map(x=>close(x)-touch(x))),touch_minus_fixed:mean(a.map(x=>touch(x)-x.fixed5)),touch_stop:stopped.length,touch_gap:stopped.filter(x=>x.touch.reason==='STOP_GAP').length,close_stop:a.filter(x=>x.close_exit.reason==='CLOSE_NEXT_OPEN').length,final_breach:a.filter(x=>x.close_exit.reason==='TIME_FINAL_BREACH').length,stopped_with_later_sessions:later.length,stopped_later15:later.filter(x=>x.after15).length,stopped_later10:later.filter(x=>x.after10).length,stopped_later_both:later.filter(x=>x.after_both).length,stopped_would_profit:stopped.filter(x=>x.hold_positive).length,day_equal_touch:mean(d.map(x=>x.touch)),day_equal_close:mean(d.map(x=>x.close)),day_equal_fixed5:mean(d.map(x=>x.fixed5)),exclude_nov06:performance(a.filter(x=>x.day!=='2026-11-06'),touch)};
}
function bins(a,field,edges){
 const split=Array.from({length:edges.length+1},()=>[]),unknown=[];
 for(const x of a){const v=x[field];if(v===null||v===undefined||!Number.isFinite(v)){unknown.push(x);continue}let i=edges.findIndex(t=>v<t);split[i<0?edges.length:i].push(x)}
 return [...split.map((v,i)=>({lower:i?edges[i-1]:null,upper:edges[i]??null,...summarize(v)})),{unknown:true,...summarize(unknown)}];
}
export function contextStudy(a,r,cal,at){
 const env=a.filter(x=>x.signals.includes('ENV20_LOWER_TOUCH'));
 const cohorts=[['ENV20_REPEAT',r],['ENV20_REPEAT_UNIQUE',dedup(r)],['ENV20_REPEAT_RECENT',r.filter(x=>x.period==='RECENT')],['ENV20_ORIGINAL',env.filter(x=>x.day<'2026-11-30')],['ENV20_RECENT',env.filter(x=>x.day>='2026-11-30')],['ALL',a]];
 const rows=[],detail=[];
 for(const [group,g] of cohorts)for(const k of METHODS){
  const mature=g.filter(x=>!x.reason),ok=mature.filter(x=>x.lines[k].state==='OK'),q=ok.map(x=>observe(x,k,cal,at)),states={};
  for(const x of mature){const s=x.lines[k].state;states[s]=(states[s]??0)+1}
  const fields=[['age',[1,3,6]],['risk',[3,5,7,10]],['known_resistance_R',[1,2,3]],['post_source_low_touches',[1]],['post_source_close_below',[1]]];
  if(k.startsWith('AMOUNT_BULL10'))fields.push(['source_amount_vs_prev5',[1,2,5,10]],['source_body_pct',[2,5,10]],['signal_amount_vs_source',[.5,1,2]],['post_source_mean_amount_ratio',[.5,1]]);
  const strat=fields.map(([field,edges])=>({field,edges,rows:bins(q,field,edges)}));
  for(const z of strat)need(z.rows.reduce((s,x)=>s+x.n,0)===q.length,'STOP_CONTEXT_BIN_COUNT');
  const basic=summarize(q);
  if(group==='ENV20_REPEAT'&&k==='AMOUNT_BULL10_LOW')need(q.length===25&&near(basic.touch.mean,9.066396187624603)&&near(basic.fixed5.mean,3.0947494658756614),'STOP_CONTEXT_BASELINE');
  if(group==='ENV20_REPEAT_UNIQUE'&&k==='AMOUNT_BULL10_LOW')need(q.length===22,'STOP_CONTEXT_UNIQUE');
  rows.push({group,method:k,total:g.length,mature:mature.length,states,basic,strat});
  if(group==='ENV20_REPEAT')detail.push({method:k,cases:q});
 }
 return {status:'STOP_LINE_CONTEXT_OBSERVATION_ONLY',primary:'H5 same valid cases; fixed candidate prices, touch vs close breach next open; separate diagnostics only',rows,detail,limits_context:['All candidate prices and prior study H5 cases preserved; no automatic method selection or new scanner or re-entry. Group and bins overlap; date/stock dependence, short retrospective samples.','Amount ratio is candidate candle amount / mean of its preceding five verified sessions. Missing data is UNKNOWN, not zero. Age and touches use only dates <= signal day. Source for rising support is latest confirmed pivot; touches counted against frozen signal-day level, not historical moving line. Descriptive bins are not filters.','Close breach executed next open only within original H5. Final close breach cannot execute next open within H5, terminal time exit separately. Later-session +15/-10 relative to original entry; no same-day recovery inference.','No independent vendor/corporate action/tick/actual execution validation; no portfolio sizing. Costs 0.3/0.5pp assumed.']};
}
export function contextTests(){
 const path=[{open:100,high:104,low:94,close:97},{open:97,high:101,low:90,close:94},{open:91,high:101,low:89,close:99}];
 const c=closeExit(path,95);need(c.reason==='CLOSE_NEXT_OPEN'&&c.day===3&&near(c.ret,-9),'STOP_CONTEXT_CLOSE_GAP');
 need(closeExit(path.slice(0,2),95).reason==='TIME_FINAL_BREACH','STOP_CONTEXT_FINAL');
 need(closeExit(path.slice(0,1),95).reason==='TIME','STOP_CONTEXT_TOUCH_NOT_CLOSE');
 const r={code:'1',anchor:'a',day:'b',touch:{ret:1,reason:'TIME'},close_exit:{ret:1,reason:'TIME'},hold:1,fixed5:1,risk:3};
 need(dedup([r,{...r,anchor:'c'}]).length===1,'STOP_CONTEXT_DEDUP');
 const q=bins([{...r,v:1},{...r,v:null}],'v',[1]);need(q[0].n===0&&q[1].n===1&&q[2].n===1,'STOP_CONTEXT_BINS');
 return 5;
}
