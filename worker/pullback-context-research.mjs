// Research-only, comparisons fixed before reading remote data. No UI or rank changes.
export const DAYS=['2026-11-24','2026-11-26','2026-12-01','2026-12-03','2026-12-08','2026-12-10','2026-12-15'];
const FIRST=['WAVE_RECLAIM','FIRST_RECLAIM','RETOUCH_FAIL','GAP_BELOW'];
export const PRE=['wave','priorAboveCross','priorLowIntact','priorAbove112','blueAbove112','blueRising','volContract','rangeContract','turnoverProxyContract'];
export const TOUCH=['contactLowIntact','contactAboveCross','touchVolContract','reclaim'];
const med=a=>{const s=[...a].sort((a,b)=>a-b),i=s.length>>1;return s.length%2?s[i]:(s[i-1]+s[i])/2};
const valid=b=>b&&['o','h','l','c','blue','green'].every(k=>Number.isFinite(b[k])&&b[k]>0)&&b.l<=Math.min(b.o,b.c)&&b.h>=Math.max(b.o,b.c);
const vol=b=>Number.isSafeInteger(b.v)&&b.v>0;
export function observedFeatures(row){
 if(!FIRST.includes(row.state))return null;
 const b=row.bars, i=b.length-1,a=b.findIndex(x=>x.t===row.crossDay);
 if(a<0||a>=i||i<2||!b.slice(a,i+1).every(valid))return {status:'HISTORY_MISSING'};
 const d=b[i],p=b[i-1],c=b[a],prefix=b.slice(a,i),peak=Math.max(...prefix.map(x=>x.c)),k=prefix.findLastIndex(x=>x.c===peak)+a,imp=b.slice(a,k+1),pull=b.slice(k+1,i);
 if(prefix.slice(1).some(x=>x.l<=x.blue)&&row.state==='GAP_BELOW')return {status:'REPEATED_GAP'};
 if(prefix.slice(1).some(x=>x.l<=x.blue)||d.l>d.blue||row.crossLow!==c.l)throw Error('CONTEXT_FIRST_CONTACT_PARITY');
 const cmp=(f,ok=()=>true)=>pull.length&&[...pull,...imp].every(ok)?med(pull.map(f))<med(imp.map(f)):null;
 const features={wave:peak>c.c,priorAboveCross:p.c>=c.c,priorLowIntact:prefix.every(x=>x.l>=c.l),priorAbove112:p.c>p.green,blueAbove112:p.blue>p.green,blueRising:p.blue>b[i-2].blue,volContract:cmp(x=>x.v,vol),rangeContract:cmp(x=>(x.h-x.l)/x.c),turnoverProxyContract:cmp(x=>x.v*x.c,vol),contactLowIntact:d.l>=c.l,contactAboveCross:d.c>=c.c,touchVolContract:vol(d)&&imp.every(vol)?d.v<med(imp.map(x=>x.v)):null,reclaim:d.c>=d.blue};
 if(features.reclaim!==['WAVE_RECLAIM','FIRST_RECLAIM'].includes(row.state))throw Error('CONTEXT_RECLAIM_PARITY');
 return {status:'OK',features,code:row.code,day:d.t,crossDay:c.t,peakDay:b[k].t,pullDays:pull.length,levels:{crossLow:c.l,contactLow:d.l,priorClose:p.c,priorBlue:p.blue,prior112:p.green,peakClose:peak,close:d.c},follow:row.follow??[],bars:b.slice(a,i+1)};
}
export function path(e,h=5){
 const s=e.follow.slice(0,h);if(s.length!==h||s.some((x,i)=>x.offset!==i+1||!x.bar))return null;
 const b=s.map(x=>x.bar),entry=b[0].o,r=x=>100*(x/entry-1);
 return {ret:r(b.at(-1).c),mfe:r(Math.max(...b.map(x=>x.h))),mae:r(Math.min(...b.map(x=>x.l))),peakRecovery:b.some(x=>x.c>e.levels.peakClose)};
}
export function describe(view){
 const x={events:[],missing:0,ignored:0,repeatedGap:0};for(const r of view.items){const e=observedFeatures(r);if(!e)x.ignored++;else if(e.status==='REPEATED_GAP')x.repeatedGap++;else if(e.status!=='OK')x.missing++;else x.events.push(e)}return x;
}
export function summarize(events){
 const out=[];const r=x=>Math.round(x*1000)/1000;
 for(const lane of ['ALL','WAVE','RECLAIM']){
  const e=events.filter(x=>lane==='ALL'||(lane==='WAVE'?x.features.wave:x.features.reclaim));
  for(const feature of [...PRE,...TOUCH,'amountContract','auditedVolContract','auditedRangeContract','touchAmountContract'])for(const state of [true,false,null]){
   const a=e.filter(x=>x.features[feature]===state);if(!a.length)continue;
   const p=a.map(x=>path(x)).filter(Boolean);
   out.push({lane,feature,state,n:a.length,codes:new Set(a.map(x=>x.code)).size,reclaim:r(100*a.filter(x=>x.features.reclaim).length/a.length),n5:p.length,positive:p.length?r(100*p.filter(x=>x.ret>0).length/p.length):null,median:p.length?r(med(p.map(x=>x.ret))):null,mean:p.length?r(p.reduce((s,x)=>s+x.ret,0)/p.length):null,mfe:p.length?r(med(p.map(x=>x.mfe))):null,mae:p.length?r(med(p.map(x=>x.mae))):null,worst:p.length?r(Math.min(...p.map(x=>x.ret))):null,tail:p.filter(x=>x.ret<=-10).length});
  }
 }
 return out;
}
// Independently compare every stored G80 historical price and volume with audited EOD.
// The exact KRX daily trading value (amount) is not close*volume.
export function auditedFeatures(e,lookup){
 const n=e.bars.length-1,k=e.bars.findIndex(b=>b.t===e.peakDay),imp=e.bars.slice(0,k+1),pull=e.bars.slice(k+1,n),d=e.bars[n];
 if(k<0)throw Error('CONTEXT_PEAK');
 const a=b=>lookup.get(b.t+'|'+e.code);
 const ok=b=>{const x=a(b);return x&&['o','h','l','c','v'].every(k=>b[k]===x[k])&&Number.isSafeInteger(x.amount)&&x.amount>0};
 const verified=e.bars.every(ok),compare=(q,f)=>verified&&q.length?med(q.map(f))<med(imp.map(f)):null;
 return {verified,amountContract:compare(pull,b=>a(b).amount),auditedVolContract:compare(pull,b=>b.v),auditedRangeContract:compare(pull,b=>(b.h-b.l)/b.c),touchAmountContract:verified?a(d).amount<med(imp.map(b=>a(b).amount)):null};
}
