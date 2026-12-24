import {path} from './reversal-context-research.mjs';
import {observe} from './watermelon-candidate-audit.mjs';
const med=a=>{const v=[...a].sort((a,b)=>a-b);const i=v.length>>1;return v.length%2?v[i]:(v[i-1]+v[i])/2};
const lined=b=>b&&Number.isFinite(b.blue)&&b.blue>0&&Number.isFinite(b.green)&&b.green>0;
const reversal=(p,b)=>lined(b)&&b.c>p.h&&b.c>b.blue;
export function periodFollow(e,lookup){
 const i=e.bars.length-1,k=e.peakIndex,peak=e.bars[k],base=e.bars[0],equal=2*k,land=Math.max(i,equal),offset=land-i;
 if(k<1||k>=i)throw Error('PERIOD_BAD_PEAK');
 const bs=[...e.bars];
 for(let j=0;j<15;j++){const s=e.follow[j];if(!s||s.offset!==j+1||!s.bar)break;bs.push(s.bar)}
 const point=j=>bs[j],duration=j=>j-k,rg=(p,b)=>reversal(p,b);
 const available=j=>j<bs.length&&lined(point(j));
 const proof=b=>{const v=lookup.get(b.t+'|'+e.code);return v&&['o','h','l','c','v'].every(k=>b[k]===v[k])&&Number.isSafeInteger(v.amount)&&v.amount>0?v:null};
 const stats=j=>{
  const d=point(j),p=point(j-1),imp=bs.slice(0,k+1),pull=bs.slice(k+1,j),ok=bs.slice(0,j+1).every(b=>proof(b));
  const cmp=f=>pull.length?med(pull.map(f))<med(imp.map(f)):null;
  return {date:d.t,delay:j-i,elapsed:duration(j),phase:j<equal?'BEFORE':j===equal?'EQUAL':'AFTER',
   reversal:rg(p,d),watermelon:observe(p,d),peakClose:peak.c,crossLow:base.l,pullLow:Math.min(...bs.slice(k+1,j+1).map(x=>x.l)),
   baseIntact:bs.slice(k+1,j+1).every(x=>x.l>=base.l),close:d.c,blue:d.blue,green:d.green,verified:ok,
   bodyContract:cmp(x=>Math.abs(x.c-x.o)/x.c),volumeContract:ok?cmp(x=>x.v):null,amountContract:ok?cmp(x=>proof(x).amount):null,
   amountExpands:ok&&pull.length?proof(d).amount>med(pull.map(x=>proof(x).amount)):null,
   d5:path(e.follow,j-i,5),d15:path(e.follow,j-i,15)};
 };
 const out={up:k,contactElapsed:i-k,equalOffset:equal-i,landmarkOffset:offset,first:null,landmark:null,post:null,landmarkStatus:'CENSORED',postStatus:'CENSORED'};
 // First direction confirmation from contact, independent of time symmetry.
 for(let j=i;j<bs.length&&j<=i+15;j++){if(!available(j))break;if(rg(point(j-1),point(j))){out.first=stats(j);break}}
 // If previous peak was already recovered, this old correction is no longer pending.
 if(bs.slice(k+1,Math.min(land,bs.length)).some(b=>b.c>=peak.c)){out.landmarkStatus='RECOVERED_BEFORE_LANDMARK';out.postStatus=out.landmarkStatus;return out}
 if(land>i+15||!available(land)||bs.slice(i,land+1).some(b=>!lined(b)))return out;
 out.landmark=stats(land);out.landmarkStatus='OBSERVED';
 for(let j=land;j<bs.length&&j<=i+15;j++){
  if(!available(j))break;
  if(rg(point(j-1),point(j))){out.post=stats(j);out.postStatus='CONFIRMED';break}
  if(point(j).c>=peak.c){out.postStatus='RECOVERED_WITHOUT_CONFIRMATION';break}
  if(j===i+15)out.postStatus='NO_CONFIRMATION_D15';
 }
 return out;
}
