/** Display-only evidence from discovery-day archived OHLCV. No buy score or actual remaining sell shares. */
import {dailySupplyProfile,type DailyOHLCV} from './supply-profile.ts';
type Bar=DailyOHLCV&{o:number};
const validDay=(x:unknown):x is string=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const pos=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const valid=(b:any):b is Bar=>!!b&&validDay(b.t)&&[b.o,b.h,b.l,b.c,b.v].every(pos)&&b.h>=Math.max(b.o,b.c,b.l)&&b.l<=Math.min(b.o,b.c,b.h);
const mean=(x:Bar[])=>x.reduce((n,b)=>n+b.v,0)/x.length;
const round=(n:number)=>Math.round(n*100)/100;
const base=(day:string,close:number,status:string)=>({version:1 as const,day,close,status,anchor:null,zone:null,contact:null});
export function makeSupplyContactObservation(raw:unknown,day:string,close:number,excluded=false){
 if(excluded)return base(day,close,'PRICE_BASIS_REVIEW');
 if(!validDay(day)||!pos(close)||!Array.isArray(raw)||raw.length===0)return base(day,close,'HISTORY_UNAVAILABLE');
 if(raw.length<141)return base(day,close,'HISTORY_SHORT');
 const bars=raw.slice(-141) as Bar[];
 if(!bars.every((b,i)=>valid(b)&&(!i||bars[i-1].t<b.t)))return base(day,close,'OHLCV_INVALID');
 if(bars.at(-1)!.t!==day||bars.at(-1)!.c!==close)return base(day,close,'ANCHOR_MISMATCH');
 // Raw unadjusted discontinuity guard, not exchange calendar or independent action verification.
 if(bars.some((b,i)=>i>0&&[b.o,b.h,b.l,b.c].some(p=>Math.abs(p/bars[i-1].c-1)>.305)))return base(day,close,'PRICE_DISCONTINUITY');
 const at=120,anchor=bars[at].t;
 const profile=dailySupplyProfile(bars.slice(0,at+1));
 if(!profile)return {...base(day,close,'PROFILE_UNAVAILABLE'),anchor};
 const z=profile.reference;
 if(!z)return {...base(day,close,'NO_CONCENTRATION'),anchor};
 if(!(z.high>z.low&&z.volume_shares>0))return {...base(day,close,'PROFILE_UNAVAILABLE'),anchor};
 const touches:number[]=[],gaps:number[]=[];
 let allocated=0;
 for(let i=at+1;i<bars.length;i++){
  const b=bars[i];
  if(b.l<z.high&&b.h>=z.high&&b.h>b.l)touches.push(i);
  if(b.l>=z.high&&bars[i-1].c<z.high)gaps.push(i);
  const w=b.h>b.l?Math.max(0,Math.min(b.h,z.high)-Math.max(b.l,z.low))/(b.h-b.l):b.l>=z.low&&b.l<z.high?1:0;
  allocated+=b.v*w;
 }
 const zone={low:z.low,high:z.high,volume:z.volume_shares,grade:z.grade,relative:z.relative_pct,anchorClose:bars[at].c};
 const current={anchor,zone,above:close>=z.high,gapCount:gaps.length,allocationMultiple:round(allocated/z.volume_shares)};
 if(!touches.length)return {...base(day,close,'NO_CONTACT'),...current};
 const ratio=(i:number)=>bars[i].v/mean(bars.slice(i-20,i));
 // Select largest prior-volume ratio, earlier tie. Count all contact bars separately.
 const e=touches.reduce((best,i)=>ratio(i)>ratio(best)?i:best,touches[0]),last=touches.at(-1)!;
 const b=bars[e],prior5=Math.min(...bars.slice(e-5,e).map(x=>x.l)),after=bars.slice(last+1);
 const afterReady=after.length>=3;
 const post=afterReady?{bars:after.length,volumeRatio:round(mean(after.slice(-3))/mean(bars.slice(e-20,e))),low:Math.min(...after.map(x=>x.l)),pre5Low:prior5,defended:Math.min(...after.map(x=>x.l))>=prior5,eventLowHeld:Math.min(...bars.slice(e+1).map(x=>x.l))>=b.l}:null;
 const contact={day:b.t,lastDay:bars[last].t,count:touches.length,high:b.h,low:b.l,close:b.c,ratio:round(ratio(e)),highVolume:ratio(e)>=2,closePosition:b.c>=z.high?'ABOVE':b.c>=z.low?'INSIDE':'BELOW',post};
 return {...base(day,close,'CONTACT'),...current,contact};
}
export type SupplyContactObservation=ReturnType<typeof makeSupplyContactObservation>;
export function readSupplyContactObservation(value:unknown,day:string,close:number|null):SupplyContactObservation|null{
 if(!value||typeof value!=='object')return null;
 const x=value as SupplyContactObservation;
 if(x.version!==1||x.day!==day||x.close!==close||!validDay(day)||!pos(close)||!['PRICE_BASIS_REVIEW','HISTORY_UNAVAILABLE','HISTORY_SHORT','OHLCV_INVALID','ANCHOR_MISMATCH','PRICE_DISCONTINUITY','PROFILE_UNAVAILABLE','NO_CONCENTRATION','NO_CONTACT','CONTACT'].includes(x.status))return null;
 if(x.status==='CONTACT'||x.status==='NO_CONTACT'){
  const z=x.zone;if(!validDay(x.anchor)||x.anchor>=day||!z||![z.low,z.high,z.volume,z.anchorClose].every(pos)||z.low>=z.high||!['강','중','약'].includes(z.grade)||!Number.isFinite(z.relative)||z.relative<25||z.relative>100||!('allocationMultiple' in x)||!Number.isFinite(x.allocationMultiple)||x.allocationMultiple<0||!Number.isInteger(x.gapCount)||x.gapCount<0||x.above!==(close>=z.high))return null;
  if(x.status==='CONTACT'){
   const c=x.contact;if(!c||!validDay(c.day)||!validDay(c.lastDay)||c.day<=x.anchor||c.lastDay<c.day||c.lastDay>day||!Number.isInteger(c.count)||c.count<1||c.count>20||![c.high,c.low,c.close].every(pos)||!Number.isFinite(c.ratio)||c.ratio<0||c.high<z.high||c.low>=z.high||c.close<c.low||c.close>c.high||!['ABOVE','INSIDE','BELOW'].includes(c.closePosition)||typeof c.highVolume!=='boolean')return null;
   if(c.post&&(!Number.isInteger(c.post.bars)||c.post.bars<3||![c.post.low,c.post.pre5Low].every(pos)||!Number.isFinite(c.post.volumeRatio)||c.post.volumeRatio<0||c.post.defended!==(c.post.low>=c.post.pre5Low)||typeof c.post.eventLowHeld!=='boolean'))return null;
  }
 }
 return x;
}
