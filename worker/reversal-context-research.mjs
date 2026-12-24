export const DAYS=['2026-11-25','2026-11-27','2026-12-02','2026-12-04','2026-12-09','2026-12-11','2026-12-16'];
const median=a=>{const s=[...a].sort((x,y)=>x-y),i=s.length>>1;return s.length%2?s[i]:(s[i-1]+s[i])/2};
export function origin(p,b){if(p.l<=p.blue)return 'PREVIOUS_LOW_ALREADY_TOUCH';const rise=b.blue-p.blue,fall=p.l-b.l;if(fall>0&&rise<=0)return 'PRICE_ONLY';if(rise>0&&fall<=0)return 'LINE_ONLY';return fall>rise?'BOTH_PRICE_DOMINANT':rise>fall?'BOTH_LINE_DOMINANT':'BOTH_EQUAL'}
function valid(b){return b&&Number.isFinite(b.blue)&&b.blue>0&&Number.isFinite(b.green)&&b.green>0}
export function sourceEvent(row){
 if(!['WAVE_RECLAIM','FIRST_RECLAIM','RETOUCH_FAIL','GAP_BELOW'].includes(row.state))return null;
 const b=row.bars,i=b.length-1,a=b.findIndex(x=>x.t===row.crossDay);
 if(a<0||a>=i||b.slice(a+1,i).some(x=>x.l<=x.blue))return null;
 let k=a;for(let j=a+1;j<i;j++)if(b[j].c>=b[k].c)k=j;
 if(b[k].c<=b[a].c)return null;
 return {code:row.code,day:b[i].t,cross:b[a].t,peak:b[k].t,origin:origin(b[i-1],b[i]),contactReclaim:b[i].c>=b[i].blue,bars:b.slice(a,i+1),follow:row.follow??[],peakIndex:k-a,previous:b[i-1]};
}
export function path(slots,offset,h){const s=slots.slice(offset,offset+h);if(s.length!==h||s.some((x,i)=>!x.bar||x.offset!==offset+i+1))return null;const b=s.map(x=>x.bar),entry=b[0].o,r=x=>100*(x/entry-1);return {ret:r(b.at(-1).c),mfe:r(Math.max(...b.map(x=>x.h))),mae:r(Math.min(...b.map(x=>x.l)))}}
export function confirm(e,lookup){
 const b=[...e.bars],i=b.length-1,k=e.peakIndex;let j=null,offset=0,prev=e.previous;
 for(let h=0;h<=15;h++){
  if(h>=1){const s=e.follow[h-1];if(!s||s.offset!==h||!valid(s.bar))break;b.push(s.bar)}
  const d=b.at(-1);if(d.c>prev.h&&d.c>d.blue){j=b.length-1;offset=h;break}prev=d;
 }
 if(j===null)return {status:b.length===i+16?'NO_REVERSAL':'CENSORED',d5:null,d15:null};
 const c=b[j],p=j===i?e.previous:b[j-1],imp=b.slice(0,k+1),pull=b.slice(k+1,j);
 const get=x=>lookup.get(x.t+'|'+e.code),ok=x=>{const v=get(x);return v&&['o','h','l','c','v'].every(k=>x[k]===v[k])&&Number.isSafeInteger(v.amount)&&v.amount>0};
 const verified=b.every(ok),cmp=f=>pull.length?median(pull.map(f))<median(imp.map(f)):null;
 return {status:'CONFIRMED',confirmation:c.t,delay:offset,verified,lowerNew:p.c<=p.blue,upperActive:c.blue>c.green,upperNew:c.blue>c.green&&!(p.blue>p.green&&p.c>p.blue),baseIntact:b.slice(i).every(x=>x.l>=b[0].l),bodyContract:cmp(x=>Math.abs(x.c-x.o)/x.c),rangeContract:cmp(x=>(x.h-x.l)/x.c),volumeContract:verified?cmp(x=>x.v):null,amountContract:verified?cmp(x=>get(x).amount):null,confirmAmountExpands:verified&&pull.length?get(c).amount>median(pull.map(x=>get(x).amount)):null,confirmVolumeExpands:verified&&pull.length?c.v>median(pull.map(x=>x.v)):null,d5:path(e.follow,offset,5),d15:path(e.follow,offset,15)};
}
export function summarize(e){const g=e.filter(x=>x.status==='CONFIRMED'),out=[],round=x=>Math.round(x*1000)/1000;
 for(const key of ['BASE','lowerNew','upperActive','upperNew','baseIntact','bodyContract','rangeContract','volumeContract','amountContract','confirmVolumeExpands','confirmAmountExpands','origin']){
  for(const state of key==='BASE'?['ALL']:[...new Set(g.map(x=>x[key]))]){
   const a=g.filter(x=>key==='BASE'||x[key]===state),p=a.map(x=>x.d5).filter(Boolean);out.push({key,state,n:a.length,n5:p.length,positive:p.length?round(100*p.filter(x=>x.ret>0).length/p.length):null,median:p.length?round(median(p.map(x=>x.ret))):null,mean:p.length?round(p.reduce((s,x)=>s+x.ret,0)/p.length):null,worst:p.length?round(Math.min(...p.map(x=>x.ret))):null});
  }
 }
 return out;
}
