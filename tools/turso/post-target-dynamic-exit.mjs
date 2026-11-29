/** Frozen exploratory post-target policies. EOD signals execute at next open; no DB writes. */
function need(x,m){if(!x)throw Error(m)}
function mean(a){return a.length?a.reduce((s,v)=>s+v,0)/a.length:null}
function median(a){const s=[...a].sort((a,b)=>a-b);return s.length?(s[(s.length-1)>>1]+s[s.length>>1])/2:null}
function closeBelowMA(day,code,market,n,calendar,at){
 const i=calendar.indexOf(day);if(i<n-1)return null;
 const a=calendar.slice(i-n+1,i+1).map(d=>at(d,code));
 if(a.length!==n||a.some(b=>!b||b.market!==market||!Number.isSafeInteger(b.close)||b.close<=0||!Number.isSafeInteger(b.open)||b.open<=0))return null;
 if(a.some((b,i)=>i&&Math.abs(b.open/a[i-1].close-1)>=.4))return null;
 return BigInt(n)*BigInt(a.at(-1).close)<a.reduce((s,b)=>s+BigInt(b.close),0n);
}
function decision(e,hit,b,calendar,at,marketAt,sectorAt){
 const market=e.base.market,m=marketAt(b.day,market),hm=marketAt(hit.day,market),s=sectorAt(b.day,e.code,market),hs=sectorAt(hit.day,e.code,market);
 const ma5=closeBelowMA(b.day,e.code,market,5,calendar,at),ma10=closeBelowMA(b.day,e.code,market,10,calendar,at);
 const relative=Number.isFinite(m?.index_close)&&m.index_close>0&&Number.isFinite(hm?.index_close)&&hm.index_close>0?b.close/hit.close<m.index_close/hm.index_close:null;
 const marketWeak=m?.breadth_state&&m.breadth_state!=='UNKNOWN'&&relative!==null?m.breadth_state==='BROAD_DOWN'&&relative:null;
 const sectorFade=s&&hs&&s.industry&&s.industry===hs.industry&&s.expansion!=='UNKNOWN'&&hs.expansion!=='UNKNOWN'?hs.expansion==='EXPANSION_WATCH'&&s.expansion==='OTHER':null;
 return {TARGET_LOW:b.close<hit.low,MA5:ma5,MA10:ma10,MA5_MARKET_WEAK:ma5===null||marketWeak===null?null:ma5&&marketWeak,MA5_SECTOR_FADE:ma5===null||sectorFade===null?null:ma5&&sectorFade};
}
function simulate(e,path,j,calendar,at,marketAt,sectorAt){
 need(j>=0&&j<path.length-1,'DYNAMIC_HIT');
 const p=path[0].open,hit=path[j],first=j+1,last=path.length-1,bench=path[first].open;
 const decisions=path.slice(first,last).map(b=>decision(e,hit,b,calendar,at,marketAt,sectorAt));
 const policies=[['IMMEDIATE',1,null],['HOLD',0,null],['HALF_HOLD',.5,null],['TARGET_LOW',0,'TARGET_LOW'],['MA5',0,'MA5'],['MA10',0,'MA10'],['MA5_MARKET_WEAK',0,'MA5_MARKET_WEAK'],['MA5_SECTOR_FADE',0,'MA5_SECTOR_FADE'],['HALF_MA5',.5,'MA5']];
 return policies.map(([id,f,rule])=>{
  let idx=last,price=path[last].close,reason='HORIZON_CLOSE',observed=rule?decisions.filter(x=>x[rule]!==null).length:decisions.length;
  if(f===1){idx=first;price=bench;reason='IMMEDIATE_OPEN'}
  else if(rule){const k=decisions.findIndex(x=>x[rule]===true);if(k>=0){idx=first+k+1;price=path[idx].open;reason='NEXT_OPEN_AFTER_CLOSE_SIGNAL'}}
  // Include the exit session's open only on an open exit; never its later low/high.
  const held=path.slice(first,reason==='HORIZON_CLOSE'?idx+1:idx),lo=Math.min(bench,price,...held.map(b=>b.low));
  const blended=f*bench+(1-f)*price;
  const twiceLow=BigInt(f*2)*BigInt(bench)+BigInt(2-f*2)*BigInt(lo);
  const delta=(blended-bench)*100/p,holdDelta=(blended-path[last].close)*100/p;
  const down10=10n*twiceLow<=18n*BigInt(bench);
  return {id,day:e.day,code:e.code,market:e.base.market,hitDay:hit.day,signalNames:e.signalNames,hitOffset:j+1,decisionDays:decisions.length,unknownDays:decisions.length-observed,fullCoverage:observed===decisions.length,exitReason:reason,returnPct:100*(blended/p-1),delta,holdDelta,holdWouldBeat: path[last].close>bench,holdDown10:10n*BigInt(Math.min(...path.slice(first).map(b=>b.low)))<=9n*BigInt(bench),down10,loss:blended<p,exitOffset:idx+1};
 });
}
function policyStats(rows){
 const dates=new Map(),stocks=new Map();for(const r of rows)for(const [m,k] of [[dates,r.hitDay],[stocks,r.code]]){if(!m.has(k))m.set(k,[]);m.get(k).push(r.delta)}
 const v=rows.map(r=>r.returnPct).sort((a,b)=>a-b),n=rows.length;
 return {n,stocks:stocks.size,hit_dates:dates.size,small_sample:stocks.size<30||dates.size<3,mean:mean(v),median:median(v),p05:n?v[Math.floor(.05*(n-1))]:null,worst:n?v[0]:null,delta_vs_immediate_mean:mean(rows.map(r=>r.delta)),delta_vs_immediate_median:median(rows.map(r=>r.delta)),delta_vs_hold_mean:mean(rows.map(r=>r.holdDelta)),equal_hit_day_delta:mean([...dates.values()].map(mean)),equal_stock_delta:mean([...stocks.values()].map(mean)),better_immediate:rows.filter(r=>r.delta>0).length,worse_immediate:rows.filter(r=>r.delta<0).length,equal_immediate:rows.filter(r=>r.delta===0).length,hold_would_beat_immediate:rows.filter(r=>r.holdWouldBeat).length,missed_hold_gain:rows.filter(r=>r.holdWouldBeat&&r.holdDelta<0).length,hold_down10_same_sample:rows.filter(r=>r.holdDown10).length,loss:rows.filter(r=>r.loss).length,down10_while_held:rows.filter(r=>r.down10).length,signal_exits:rows.filter(r=>r.exitReason==='NEXT_OPEN_AFTER_CLOSE_SIGNAL').length,no_decision_days:rows.filter(r=>r.decisionDays===0).length,unknown_cases:rows.filter(r=>!r.fullCoverage).length,mean_exit_offset:mean(rows.map(r=>r.exitOffset))};
}
function summarizeDynamic(cases,calendar,at,marketAt,sectorAt){
 const a=cases.flatMap(({e,path,j})=>simulate(e,path,j,calendar,at,marketAt,sectorAt)),ids=['IMMEDIATE','HOLD','HALF_HOLD','TARGET_LOW','MA5','MA10','MA5_MARKET_WEAK','MA5_SECTOR_FADE','HALF_MA5'];
 const scopes=[['ALL',a],...['KOSPI','KOSDAQ'].map(m=>[m,a.filter(r=>r.market===m)]),...[...new Set(a.flatMap(r=>r.signalNames))].sort().map(s=>[s,a.filter(r=>r.signalNames.includes(s))])];
 return scopes.map(([scope,g])=>({scope,policies:ids.map(id=>{
  const r=g.filter(x=>x.id===id);need(r.length===g.length/ids.length,'DYNAMIC_PARTITION');
  const s=policyStats(r);need(s.better_immediate+s.worse_immediate+s.equal_immediate===s.n,'DYNAMIC_COUNT');
  return {id,...s,known_decision_sample:policyStats(r.filter(x=>x.fullCoverage&&x.decisionDays>0))};
 })}));
}
function selfTest(){
 let n=0;const t=x=>{need(x,'DYNAMIC_TEST');n++};
 const cal=Array.from({length:15},(_,i)=>'d'+i),market='KOSPI',code='A',e={day:'d8',code,base:{market},signalNames:['BB20_LOWER']};
 const bars=cal.map(day=>({day,code,market,open:100,high:105,low:95,close:100}));
 Object.assign(bars[9],{open:100,high:120,low:99,close:117});Object.assign(bars[10],{open:116,high:118,low:85,close:90});Object.assign(bars[11],{open:80,high:100,low:50,close:95});Object.assign(bars[12],{open:95,high:130,low:90,close:125});
 const at=(d,c)=>c===code?bars[cal.indexOf(d)]:undefined;
 const ma=(d,m)=>({index_close:100,breadth_state:d==='d10'?'BROAD_DOWN':'MIXED'});
 const sa=(d,c,m)=>({industry:'X',expansion:d==='d9'?'EXPANSION_WATCH':'OTHER'});
 const path=bars.slice(9,13),a=simulate(e,path,0,cal,at,ma,sa),g=id=>a.find(x=>x.id===id);
 t(Math.abs(g('IMMEDIATE').returnPct-16)<1e-9&&!g('IMMEDIATE').down10);t(g('HOLD').returnPct===25&&g('HOLD').down10);t(g('TARGET_LOW').exitOffset===3&&g('TARGET_LOW').delta===-36);t(g('MA5').exitOffset===3&&g('MA10').exitOffset===3);t(g('MA5_MARKET_WEAK').exitOffset===3);t(g('MA5_SECTOR_FADE').exitOffset===3);
 t(g('HALF_MA5').delta===-18);t(g('HALF_HOLD').delta===4.5);t(g('MA5_SECTOR_FADE').fullCoverage);
 const missing=simulate(e,path,0,cal,at,ma,()=>null).find(x=>x.id==='MA5_SECTOR_FADE');t(missing.unknownDays===2&&missing.exitReason==='HORIZON_CLOSE');
 t(simulate(e,path.slice(0,2),0,cal,at,ma,sa).find(x=>x.id==='MA5').decisionDays===0);
 const alternate=bars.map(b=>({...b}));alternate[12].close=80;const alt=(d,c)=>alternate[cal.indexOf(d)];const x=simulate(e,alternate.slice(9,13),0,cal,alt,ma,sa).find(x=>x.id==='MA5');t(x.delta===g('MA5').delta&&x.exitOffset===g('MA5').exitOffset);
 t(closeBelowMA('d10',code,market,5,cal,(d,c)=>d==='d8'?null:at(d,c))===null);
 t(policyStats([g('MA5')]).signal_exits===1);t(summarizeDynamic([{e,path,j:0}],cal,at,ma,sa)[0].policies.length===9);
 const exitOnly=simulate(e,[path[0],path[1],{...path[2],open:115,low:1}],0,cal,at,ma,sa).find(x=>x.id==='MA5');
 t(exitOnly.down10===true&&exitOnly.exitReason==='NEXT_OPEN_AFTER_CLOSE_SIGNAL');
 const p2=[path[0],{...path[1],low:110}, {...path[2],open:115,low:1}];const y=simulate(e,p2,0,cal,at,ma,sa).find(x=>x.id==='MA5');t(y.down10===false);
 return n;
}
export {summarizeDynamic,selfTest as dynamicSelfTest};
