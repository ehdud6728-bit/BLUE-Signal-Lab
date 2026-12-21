/** Observation only. Frozen post-peak repeated-wick context; never a search predicate. */
import {w03Lines,type W03Bar} from './w03-research.ts';
type Bar=W03Bar;
export type SupportStructure={breakout_close:number;breakout_low:number;peak_close:number;min_close:number;last_close:number;depth_pct:number;intraday_depth_pct:number;below_count:number;longest_below:number;last_below:boolean;breakout_low_broken:boolean;recovered:boolean;intraday_only:boolean;giveback_pct:number};
/** Same frozen pre-D0 prices and window; fact measurements, not a risk grade. */
export function supportStructure(advance:Bar[],post:Bar[],complete:boolean):SupportStructure|null{
 if(!complete||!advance.length||post.length<5||post.length>20||![...advance,...post].every(valid))return null;
 const cross=advance[0].c,low=advance[0].l,peak=advance.at(-1)!.c;
 if(cross<=0||peak<=cross)return null;
 const min=Math.min(...post.map(b=>b.c)),minLow=Math.min(...post.map(b=>b.l)),last=post.at(-1)!.c;
 let count=0,run=0,longest=0;for(const b of post){if(b.c<cross){count++;run++;longest=Math.max(longest,run)}else run=0}
 return {breakout_close:cross,breakout_low:low,peak_close:peak,min_close:min,last_close:last,
  depth_pct:Math.max(0,100*(cross-min)/cross),intraday_depth_pct:Math.max(0,100*(cross-minLow)/cross),
  below_count:count,longest_below:longest,last_below:last<cross,breakout_low_broken:min<low,
  recovered:count>0&&last>=cross,intraday_only:count===0&&minLow<cross,giveback_pct:Math.max(0,100*(peak-min)/(peak-cross))};
}
export type WickContext={n:number;advance_n:number;repeat:boolean|null;count:number|null;up:number|null;down:number|null;amount_ratio:number|null;wick_amount_ratio:number|null;body_ratio:number|null;range_ratio:number|null;support_fail:boolean|null;support_structure?:SupportStructure|null};
const med=(a:number[])=>{const x=[...a].sort((a,b)=>a-b),n=x.length;return n%2?x[(n-1)/2]:(x[n/2-1]+x[n/2])/2};
const ratio=(a:number[],b:number[])=>a.length&&b.length&&med(b)>0?med(a)/med(b):null;
const valid=(b:Bar)=>[b.o,b.h,b.l,b.c,b.v,b.amount].every(Number.isSafeInteger)&&b.l>0&&b.h>=Math.max(b.o,b.c)&&b.l<=Math.min(b.o,b.c)&&b.v>0&&b.amount>=0;
export function wickContext(advance:Bar[],post:Bar[],complete:boolean):WickContext{
 const blank={n:post.length,advance_n:advance.length,repeat:null,count:null,up:null,down:null,amount_ratio:null,wick_amount_ratio:null,body_ratio:null,range_ratio:null,support_fail:null,support_structure:null};
 if(!complete||post.length<5||post.length>20||![...advance,...post].every(valid))return blank;
 const flags=post.map(b=>{const body=Math.abs(b.c-b.o);return body>0?Number(b.h-Math.max(b.o,b.c)>body)+2*Number(Math.min(b.o,b.c)-b.l>body):0});
 const count=flags.filter(Boolean).length,up=flags.filter(x=>x&1).length,down=flags.filter(x=>x&2).length,n=post.length;
 const repeat=count>=Math.max(3,Math.ceil(n/4))&&Math.min(up,down)>=Math.max(2,Math.ceil(.15*n));
 const amounts=(a:Bar[])=>a.every(x=>x.amount>0)?a.map(x=>x.amount):[];
 const pa=amounts(post),aa=advance.length>=3?amounts(advance):[];
 const body=(b:Bar)=>Math.abs(b.c-b.o)/b.o,range=(b:Bar)=>(b.h-b.l)/b.o;
 return {...blank,count,up,down,repeat,amount_ratio:ratio(pa,aa),
 wick_amount_ratio:pa.length&&count>=2&&n-count>=2?ratio(pa.filter((_,i)=>flags[i]!==0),pa.filter((_,i)=>flags[i]===0)):null,
 body_ratio:advance.length>=3?ratio(post.map(body),advance.map(body)):null,
 range_ratio:advance.length>=3?ratio(post.map(range),advance.map(range)):null,
 support_fail:advance.length?post.some(b=>b.c<advance[0].c):null,support_structure:supportStructure(advance,post,complete)};
}
export type WaveResult={status:'UNKNOWN'|'NOT_MATCH'|'OBSERVED';reason:string;cross_day?:string;peak_day?:string;prior_upper?:boolean;post_window_truncated?:boolean;context?:WickContext};
/** Uses same G79 proxy as research. Latest cross; first geometric touch consumes it.
 * No look-ahead, no fixed age, peak = highest close strictly between cross and D0. */
export function observeWickWave(bars:Bar[],lines:NonNullable<ReturnType<typeof w03Lines>>|null=w03Lines(bars),verifiedSuffix=false):WaveResult{
 const no=(reason:string):WaveResult=>({status:'NOT_MATCH',reason});
 const unknown=(reason:string):WaveResult=>({status:'UNKNOWN',reason});
 if(!lines||bars.length<(verifiedSuffix?3:225)||bars.length!==lines.blue.length||bars.length!==lines.green.length||!bars.every(valid))return unknown('HISTORY_INVALID');
 const t=bars.length-1,C=bars.map(x=>x.c),B=lines.blue,G=lines.green;
 const near=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.max(1e-7,Math.abs(b)*1e-9);
 const cross=(j:number)=>C[j]>B[j]&&C[j-1]<=B[j-1];
 if(!Number.isFinite(B[t])||!Number.isFinite(B[t-1]))return unknown('LINE_MISSING');
 if(near(C[t],B[t])||near(bars[t].l,B[t])||near(bars[t].h,B[t]))return unknown('LINE_BOUNDARY');
 if(cross(t)||!(bars[t].l<=B[t]&&B[t]<=bars[t].h&&C[t]>=B[t]))return no('NO_FIRST_TOUCH');
 let a=-1;for(let j=t-1;j>=1;j--)if(cross(j)){a=j;break}
 if(a<0)return verifiedSuffix?unknown('CROSS_OUTSIDE_VERIFIED_SUFFIX'):no('NO_CROSS');
 if(near(C[a],B[a])||near(C[a-1],B[a-1]))return unknown('LINE_BOUNDARY');
 for(let j=a+1;j<t;j++){
  if(near(C[j],B[j])||near(bars[j].l,B[j])||near(bars[j].h,B[j]))return unknown('LINE_BOUNDARY');
  if(C[j]<B[j]||bars[j].l<=B[j]&&B[j]<=bars[j].h)return no('EARLIER_TOUCH_OR_BREAK');
 }
 if(t<=a+1)return no('NO_SEPARATE_WAVE');
 let p=a+1;for(let j=a+2;j<t;j++)if(C[j]>C[p])p=j;
 if(!(C[p]>C[a]&&C[t]<C[p]))return no('NO_SEPARATE_WAVE');
 // The upper state is an existing proxy, not the proprietary indicator.
 let ug=false,ur=false,last=-1,currentOn=false,active=false;
 for(let j=0;j<=t;j++){
  const ng=B[j]>G[j]&&C[j]>G[j],nr=B[j]>G[j]&&C[j]>B[j];
  const on=ng&&!ug||nr&&!ur;if(on)last=j;
  ug=ng;ur=nr;if(j===t){currentOn=on;active=ng||nr}
 }
 const prior=active&&!currentOn&&last>=0&&last<=a;
 if(!prior)return no('PRIOR_UPPER_NOT_HELD');
 const context=wickContext(bars.slice(a,p+1),bars.slice(Math.max(t-20,p+1),t),verifiedSuffix||t>=20);
 return {status:'OBSERVED',reason:context.repeat===null?'POST_PEAK_WINDOW_SHORT':'COMPLETE',cross_day:bars[a].t,peak_day:bars[p].t,prior_upper:prior,post_window_truncated:t-p-1>20,context};
}
/** Separate outcome path, never passed to observeWickWave. Stored session basis only. */
export function wickOutcome(dates:string[],rows:Bar[],anchorClose:number){
 const map=new Map(rows.map(x=>[x.t,x])),path:Bar[]=[];let prev=anchorClose;
 for(const t of dates.slice(0,20)){const b=map.get(t);if(!b||!valid(b)||Math.abs(b.o/prev-1)>=.4)break;path.push(b);prev=b.c}
 const entry=path[0]?.o??null;
 return {observed:path.length,entry,horizons:[3,5,10,20].map(n=>{
 const z=path.slice(0,n);return {n,complete:z.length===n,observed:z.length,ret:entry&&z.length===n?100*(z.at(-1)!.c/entry-1)-.3:null,
  mfe:entry&&z.length===n?100*(Math.max(...z.map(b=>b.h))/entry-1):null,mae:entry&&z.length===n?100*(Math.min(...z.map(b=>b.l))/entry-1):null};
 })};
}

