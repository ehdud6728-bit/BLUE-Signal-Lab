/** G151 display-only context. Never used by G80/W03 search predicates. */
import type {MiniCandle} from './observed-candles.ts';
export const CONTEXT_PRIOR=106;
export const MINI_TARGET=30;
export const MINI_AFTER=9;
export type MiniChartContext={basis:'AUDITED_CONTEXT_V1';day:string;days:string[];bars:MiniCandle[];g80_windows?:unknown[];card_context_v1?:{day:string;close:number;extras:Record<string,unknown>}};
const iso=(d:unknown):d is string=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const validMiniCandle=(b:MiniCandle)=>!!b&&iso(b.t)&&[b.o,b.h,b.l,b.c].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>0)&&b.h>=Math.max(b.o,b.l,b.c)&&b.l<=Math.min(b.o,b.h,b.c);
const same=(a:MiniCandle,b:MiniCandle)=>a.t===b.t&&a.o===b.o&&a.h===b.h&&a.l===b.l&&a.c===b.c;
const jump=(a:MiniCandle,b:MiniCandle)=>Math.abs(b.o/a.c-1)>=.4;
export type ProvisionalChartContext=Omit<MiniChartContext,'basis'>&{basis:'PROVISIONAL_STORED_V1';reference_day:string};
type ChartContext=MiniChartContext|ProvisionalChartContext;
export function validatedContext(raw:unknown,day:string,base:number):MiniChartContext|null;
export function validatedContext(raw:unknown,day:string,base:number,provisional:boolean):ChartContext|null;
export function validatedContext(raw:unknown,day:string,base:number,provisional=false):ChartContext|null{
 const p=raw as ChartContext;
 if(!p||p.basis!==(provisional?'PROVISIONAL_STORED_V1':'AUDITED_CONTEXT_V1')||p.day!==day||!Array.isArray(p.days)||!p.days.length||p.days.length>CONTEXT_PRIOR||p.days.at(-1)!==day||p.days.some((d,i)=>!iso(d)||d>day||i>0&&d<=p.days[i-1])||!Array.isArray(p.bars)||!p.bars.length||p.bars.length>p.days.length||p.bars.some((b,i)=>!validMiniCandle(b)||!p.days.includes(b.t)||i>0&&b.t<=p.bars[i-1].t)||p.bars.at(-1)?.t!==day||p.bars.at(-1)?.c!==base)return null;
 if(p.basis==='PROVISIONAL_STORED_V1'&&(!iso(p.reference_day)||p.reference_day>=day||p.days.length<2||p.days.at(-2)!==p.reference_day||p.bars.at(-2)?.t!==p.reference_day))return null;
 if(p.g80_windows!==undefined&&(!Array.isArray(p.g80_windows)||p.g80_windows.length>4))return null;
 return p;
}
/** Keep missing audited slots blank, never bridge corporate-action-like jumps. */
export function contextBefore(p:ChartContext,prior:MiniCandle[],anchor:MiniCandle,afterSlots:number){
 const last=p.bars.at(-1)!;
 if(!same(last,anchor)||prior.some(b=>p.bars.some(c=>c.t===b.t&&!same(c,b))))return null;
 const all=new Map(p.bars.map(b=>[b.t,b])),take=Math.max(0,MINI_TARGET-1-afterSlots),days=p.days.slice(-(take+1));
 const before:{bar:MiniCandle;offset:number}[]=[];
 let next=anchor;
 for(let i=days.length-2;i>=0;i--){
  const b=all.get(days[i]);if(!b)continue;
  if(jump(b,next))break;
  before.unshift({bar:b,offset:i-(days.length-1)});next=b;
 }
 return {before,leftSlots:days.length-1};
}
/** Contiguous suffix of audited slots, not a claim of an independent exchange calendar. */
export function contextSeed(p:ChartContext):MiniCandle[]{
 const by=new Map(p.bars.map(b=>[b.t,b])),out:MiniCandle[]=[];
 for(let i=p.days.length-1;i>=0;i--){const b=by.get(p.days[i]);if(!b||out.length&&jump(b,out[0]))break;out.unshift(b);}
 return out;
}
export type ComparisonPoint={day:string;b20:number|null;b30:number|null;upper:number|null;lower:number|null;mid:number|null};
/** B20/B30 use population sigma, close, SMA, +26 shift.
 * Ichimoku is the existing research convention 9/26/52, +25 stored bars.
 * Every value uses only earlier source candles. No EMA initialization guesses.
 */
export function displayComparisonLines(bars:MiniCandle[],visibleDays:readonly string[]):ComparisonPoint[]{
 if(!bars.length||bars.length>5000||bars.some((b,i)=>!validMiniCandle(b)||i>0&&b.t<=bars[i-1].t))return [];
 const idx=new Map(bars.map((b,i)=>[b.t,i])),out:ComparisonPoint[]=[];
 const segment:number[]=[];let start=0;
 for(let i=0;i<bars.length;i++){if(i&&jump(bars[i-1],bars[i]))start=i;segment.push(start);}
 const band=(i:number,n:number)=>{const j=i-26;if(j-n+1<segment[i])return null;const w=bars.slice(j-n+1,j+1).map(b=>b.c),m=w.reduce((a,b)=>a+b,0)/n;return m+2*Math.sqrt(w.reduce((s,v)=>s+(v-m)**2,0)/n)};
 const midrange=(i:number,n:number)=>{const w=bars.slice(i-n+1,i+1);return (Math.max(...w.map(b=>b.h))+Math.min(...w.map(b=>b.l)))/2};
 for(const d of visibleDays){
  const i=idx.get(d);if(i===undefined)continue;
  const j=i-25,ready=j-51>=segment[i];
  const a=ready?(midrange(j,9)+midrange(j,26))/2:null,b=ready?midrange(j,52):null;
  out.push({day:d,b20:band(i,20),b30:band(i,30),upper:a===null||b===null?null:Math.max(a,b),lower:a===null||b===null?null:Math.min(a,b),mid:a===null||b===null?null:(a+b)/2});
 }
 return out;
}
/** Post-discovery comparison values may use verified consecutive stored bars
 * solely as session coordinates; both shifted bands/cloud depend on pre-discovery inputs. */
export function contextComparison(p:ChartContext,visible:(MiniCandle&{offset:number})[]){
 const seed=contextSeed(p);let prev=seed.at(-1);if(!prev)return [];
 const anchor=visible.find(b=>b.offset===0);if(!anchor||!same(anchor,prev))return [];
 const by=new Map(seed.map(b=>[b.t,b]));
 if(visible.some(b=>b.offset<0&&by.has(b.t)&&!same(b,by.get(b.t)!)))return [];
 let expected=1;
 for(const b of visible.filter(b=>b.offset>0)){
  if(b.offset!==expected||jump(prev,b))break;
  seed.push(b);prev=b;expected++;
 }
 return displayComparisonLines(seed,visible.map(b=>b.t));
}

