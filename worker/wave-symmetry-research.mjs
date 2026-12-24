// Prior-day risk set, not a production scanner. Exact equality is geometry, not a tuned tolerance.
export const DAYS=['2026-11-23','2026-11-30','2026-12-07','2026-11-26','2026-12-03','2026-12-10'];
export function priorObservation(b){
 const n=b.length-1;if(n<3||b[n].c<=b[n].blue)return null;
 let a=n;while(a>=1&&!(b[a-1].c<=b[a-1].blue&&b[a].c>b[a].blue)){if(b[a].c<=b[a].blue)return null;a--}
 if(a<1||a===n||b.slice(a+1).some(x=>x.l<=x.blue))return null;
 let k=a;for(let i=a+1;i<=n;i++)if(b[i].c>=b[k].c)k=i;
 if(k===a||k===n||b[k].c<=b[a].c)return null;
 const up=k-a,down=n-k,price=b[k].c-b[a].c,depth=b[k].c-b[n].c;
 return {cross:b[a].t,peak:b[k].t,day:b[n].t,up,down,timeClass:down<up?'SHORT':down===up?'EQUAL':'LONG',timeRatio:down/up,waveGain:100*price/b[a].c,priceRatio:depth/price,priceHeld:b[n].c>=b[a].c,priceSlow:depth*up<=price*down,baseHeld:b[n].c>=b[a].l,baseSlow:depth*up<=(b[k].c-b[a].l)*down,blueGap:100*(b[n].c/b[n].blue-1),crossClose:b[a].c,crossLow:b[a].l,peakClose:b[k].c,close:b[n].c,blue:b[n].blue};
}
export function nextState(last,b){
 if(!b||!last)return null;
 if(['o','h','l','c','v'].some(k=>last[k]!==b.previous[k]))return null;
 for(const k of ['blue','green'])if(Math.abs(last[k]-b.previous[k])>Math.max(1e-7,Math.abs(last[k])*1e-9))return null;
 const d=b.current;return d.l<=d.blue?(d.c>=d.blue?'RECLAIM':'FAIL'):'NO_TOUCH';
}
export function summarize(rows){
 const out=[],round=x=>Math.round(x*1000)/1000;
 for(const cohort of ['A','B','ALL']){
  const p=rows.filter(r=>cohort==='ALL'||r.cohort===cohort);
  for(const key of ['BASE','timeClass','priceHeld','priceSlow','baseHeld','baseSlow']){
   const groups=key==='BASE'?['ALL']:[...new Set(p.map(x=>x[key]))];
   for(const state of groups){const a=p.filter(x=>key==='BASE'||x[key]===state),v=a.filter(x=>x.nextState!==null),touch=v.filter(x=>x.nextState!=='NO_TOUCH'),r=v.filter(x=>x.nextState==='RECLAIM');out.push({cohort,key,state,n:a.length,known:v.length,codes:new Set(v.map(x=>x.code)).size,episodes:new Set(v.map(x=>x.code+'|'+x.cross)).size,touch:touch.length,reclaim:r.length,touchRate:v.length?round(100*touch.length/v.length):null,reclaimRate:v.length?round(100*r.length/v.length):null,reclaimGivenTouch:touch.length?round(100*r.length/touch.length):null})}
  }
 }
 return out;
}
