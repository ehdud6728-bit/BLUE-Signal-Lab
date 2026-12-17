import {validatedContext,contextBefore,MINI_AFTER} from './mini-chart-context.ts';
/** Compact discovery chart: real OHLC only, never quote extrema as candles.
 * A stored-session offset is not proof of a complete exchange calendar.
 */
export type MiniCandle={t:string;o:number;h:number;l:number;c:number};
export type LatestPlot=MiniCandle&{market:string;at:string;basis:'KIS_SAVED_OHLC_PROVISIONAL'};
type LatestObservation={day?:unknown;latest_day?:unknown;latest_price?:unknown;latest_source?:unknown;latest_at?:unknown;latest_market?:unknown;latest_plot?:unknown};
const EOD_SOURCES=['KRX_VERIFIED_EOD_CLOSE','VERIFIED_CHART_EOD','KIS_DAILY_CLOSE'];
const QUOTE_SOURCES=['KIS_TURSO_SNAPSHOT','KIS_SAVED_QUOTE','KIS_STORED_SNAPSHOT','KIS_SEARCH_PRIORITY_R1594'];
export type MiniPath={basis:'AUDITED_STORED_SESSIONS';days:string[];bars:MiniCandle[]};
export type RepeatMiniPath={basis:'AUDITED_REPEAT_SESSIONS';start:string;end:string;days:string[];bars:MiniCandle[];hits:{day:string;price:number;signals:string[]}[]};
const day=(v:unknown):v is string=>typeof v==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
export function validMiniCandle(v:unknown):v is MiniCandle{
 if(!v||typeof v!=='object')return false;
 const b=v as MiniCandle;
 return day(b.t)&&[b.o,b.h,b.l,b.c].every(positive)&&b.h>=Math.max(b.o,b.c,b.l)&&b.l<=Math.min(b.o,b.c,b.h);
}
const compact=(b:MiniCandle):MiniCandle=>({t:b.t,o:b.o,h:b.h,l:b.l,c:b.c});
const jump=(a:MiniCandle,b:MiniCandle)=>Math.abs(b.o/a.c-1)>=.4;
/** Last up to ten preceding stored bars + exact discovery bar. Short history is valid. */
export function archivedDiscoveryCandles(raw:unknown,discovery:unknown,baseline:unknown):MiniCandle[]{
 if(!Array.isArray(raw)||!raw.length||!day(discovery)||!positive(baseline))return [];
 const tail=raw.slice(-11);
 const last=tail.at(-1);
 if(!validMiniCandle(last)||last.t!==discovery||last.c!==baseline)return [];
 // Do not silently sort malformed or later dates, or invent a preceding candle.
 if(tail.some((b,i)=>!b||!day(b.t)||(i>0&&tail[i-1].t>=b.t)||b.t>discovery))return [];
 const out=[compact(last)];
 for(let i=tail.length-2;i>=0;i--){
  if(!validMiniCandle(tail[i])||jump(tail[i],out[0]))break;
  out.unshift(compact(tail[i]));
 }
 return out;
}
/** Fail closed on malformed or conflicting repeat evidence. Do not infer a hit
 * from a price candle or infer no hit from an unavailable scanner date. */
export function validRepeatMiniPath(raw:unknown,discovery:string,baseline:number,today:string):RepeatMiniPath|null{
 if(!raw||typeof raw!=='object')return null;
 const p=raw as RepeatMiniPath;
 if(p.basis!=='AUDITED_REPEAT_SESSIONS'||!day(p.start)||!day(p.end)||p.start>discovery||p.end<discovery||p.end>today||Date.parse(p.end)-Date.parse(p.start)>30*86400000||
  !Array.isArray(p.days)||!p.days.length||p.days.length>31||!p.days.includes(discovery)||p.days.some((d,i)=>!day(d)||d<p.start||d>p.end||i>0&&p.days[i-1]>=d)||
  !Array.isArray(p.bars)||p.bars.length>31||p.bars.some((b,i)=>!validMiniCandle(b)||!p.days.includes(b.t)||i>0&&(p.bars[i-1].t>=b.t||jump(p.bars[i-1],b)))||
  !Array.isArray(p.hits)||p.hits.length<2||p.hits.length>31||p.hits.some((h,i)=>!h||!day(h.day)||!positive(h.price)||p.bars.find(b=>b.t===h.day)?.c!==h.price||i>0&&p.hits[i-1].day>=h.day||!Array.isArray(h.signals)||!h.signals.length||h.signals.length>80||h.signals.some(n=>typeof n!=='string'||!/^[A-Z0-9_]{2,60}$/.test(n))||new Set(h.signals).size!==h.signals.length)||
  p.hits.find(h=>h.day===discovery)?.price!==baseline)return null;
 return p;
}
export function observedCandleWindow(discovery:unknown,baseline:unknown,today:unknown,prior:unknown,path:unknown,latest?:LatestObservation,repeat?:unknown,linePrices:readonly {day:string;price:number}[]=[],context?:unknown,historical=false,provisionalDiscovery=false){
 if(!day(discovery)||!day(today)||discovery>today||!positive(baseline))return null;
 let archived=archivedDiscoveryCandles(prior,discovery,baseline);
 let anchor=archived.at(-1);
 let after:{bar:MiniCandle;offset:number}[]=[];
 let afterSlots=0,anchorConflict=false;
 if(path&&typeof path==='object'){
  const p=path as MiniPath;
  if(p.basis==='AUDITED_STORED_SESSIONS'&&Array.isArray(p.days)&&p.days.length>=1&&p.days.length<=(historical?21:11)&&p.days[0]===discovery&&p.days.every((d,i)=>day(d)&&d<=today&&(!i||p.days[i-1]<d))&&Array.isArray(p.bars)&&p.bars.length<=(historical?21:11)&&p.bars.every((b,i)=>validMiniCandle(b)&&p.days.includes(b.t)&&(!i||p.bars[i-1].t<b.t))){
   const first=p.bars[0];
   if(first&&first.t===discovery&&first.c===baseline){
    // An independently stored EOD anchor must agree with the archive before merging.
    if(anchor&&['o','h','l','c'].some(k=>anchor![k as 'o'|'h'|'l'|'c']!==first[k as 'o'|'h'|'l'|'c'])){archived=[];anchorConflict=true;}
    anchor=compact(first);afterSlots=p.days.length-1;
    let last=first;
    for(const b of p.bars.slice(1)){
     if(jump(last,b)){afterSlots=p.days.indexOf(b.t)-1;break;}
     after.push({bar:compact(b),offset:p.days.indexOf(b.t)});last=b;
    }
   }
  }
 }
 const repeated=historical?null:validRepeatMiniPath(repeat,discovery,baseline,today);
 if(!anchor&&!repeated&&!validatedContext(context,discovery,baseline,provisionalDiscovery))return null;
 // Aim for ten session slots early; retain three prior bars when available.
 // Missing later sessions stay blank and must not push candles outside the viewBox.
 const priorCount=Math.max(3,9-afterSlots);
 const before=archived.slice(0,-1).slice(-priorCount);
 const ctx=validatedContext(context,discovery,baseline,provisionalDiscovery);
 if(ctx&&!anchor)anchor=ctx.bars.at(-1);
 const limitAfter=Math.min(afterSlots,historical?20:MINI_AFTER);
 const ext=ctx&&anchor&&!anchorConflict?contextBefore(ctx,archived,anchor,limitAfter):null;
 const extended=!!ext;
 const useRepeat=!extended&&!!repeated;
 const currentIndex=useRepeat?repeated!.days.indexOf(discovery):0;
 const bars=ext?[...ext.before,{bar:anchor!,offset:0},...after.filter(x=>x.offset<=limitAfter)]:useRepeat?repeated!.bars.map(bar=>({bar,offset:repeated!.days.indexOf(bar.t)-currentIndex})):
 [...before.map((bar,i)=>({bar,offset:i-before.length})),{bar:anchor!,offset:0},...after];
 const leftSlots=ext?ext.leftSlots:useRepeat?currentIndex:before.length;
 if(ext)afterSlots=limitAfter;else if(useRepeat)afterSlots=repeated!.days.length-currentIndex-1;
 // Recent price is a separate observation, never a fabricated audit-session candle.
 const q=historical||provisionalDiscovery?undefined:latest,source=typeof q?.latest_source==='string'?q.latest_source:'';
 const quote=QUOTE_SOURCES.includes(source),eod=EOD_SOURCES.includes(source);
 const qday=q?.latest_day,price=q?.latest_price,at=q?.latest_at;
 const last=bars.at(-1)!.bar;
 const timeOK=typeof at==='string'&&Number.isFinite(Date.parse(at))&&new Date(Date.parse(at)+9*3600000).toISOString().slice(0,10)===qday;
 const valid=q?.day===discovery&&day(qday)&&qday>=discovery&&qday<=today&&qday>=last.t&&positive(price)&&(eod||quote&&timeOK);
 const existing=valid?bars.find(b=>b.bar.t===qday&&b.bar.c===price):undefined;
 // Do not portray a conflicting confirmed close as a later candle.
 const conflict=valid&&eod&&bars.some(b=>b.bar.t===qday&&b.bar.c!==price);
 const detached=valid&&!conflict&&!existing;
 const raw=q?.latest_plot as LatestPlot|undefined;
 const provisional=detached&&quote&&validMiniCandle(raw)&&raw.basis==='KIS_SAVED_OHLC_PROVISIONAL'&&raw.t===qday&&raw.c===price&&raw.at===at&&raw.market===q?.latest_market&&['J','NX'].includes(raw.market)&&!bars.some(b=>b.bar.t===qday)?raw:null;
 const overlayPrices=linePrices.filter(p=>positive(p.price)&&bars.some(b=>b.bar.t===p.day)).map(p=>p.price);
 const min=Math.min(baseline*.995,...overlayPrices,...bars.map(x=>x.bar.l),...(detached?[Number(price),...(provisional?[provisional.l]:[])]:[]));
 const max=Math.max(baseline*1.005,...overlayPrices,...bars.map(x=>x.bar.h),...(detached?[Number(price),...(provisional?[provisional.h]:[])]:[]));
 if(!Number.isFinite(max-min)||max<=min)return null;
 // Fixed spacing, never stretch a few candles to fill the chart.
 const step=extended||useRepeat||historical?Math.min(21,280/Math.max(1,leftSlots+afterSlots)):21,firstOffset=-leftSlots;
 const x=(offset:number)=>20+(offset-firstOffset)*step;
 const priceHeight=extended?117:83;
 const y=(price:number)=>17+priceHeight*(max-price)/(max-min);
 const candles=bars.map(({bar,offset})=>({...bar,offset,x:x(offset),top:y(Math.max(bar.o,bar.c)),bottom:y(Math.min(bar.o,bar.c)),wickTop:y(bar.h),wickBottom:y(bar.l)}));
 // First, discovery and last *actual* candle, deduplicated. Use exactly
 // the candle center, not the viewport edge or the last empty session.
 const dateLabels:{day:string;x:number;row:0|1;discovery:boolean}[]=[];
 for(const b of candles.filter((b,i)=>i===0||b.offset===0||i===candles.length-1)){
  const previous=dateLabels.at(-1);
  const row:0|1=previous&&b.x-previous.x<38&&previous.row===0?1:0;
  dateLabels.push({day:b.t,x:b.x,row,discovery:b.offset===0});
 }
 // The separate lane does not claim consecutive trading dates or intraday sequence.
 // Adjacent visual slot, while retaining known missing session slots and separate observation semantics.
 const boundary=x(afterSlots)+step/2,markerX=detached?x(afterSlots+1):existing?x(existing.offset):null;
 const viewWidth=detached?Math.max(320,markerX!+20):320;
 const marker=valid&&!conflict&&markerX!==null?{day:qday as string,price:price as number,x:markerX,y:y(price as number),detached,quote,at:typeof at==='string'?at:null,market:typeof q?.latest_market==='string'?q.latest_market:null,provisional:provisional?{...provisional,top:y(Math.max(provisional.o,provisional.c)),bottom:y(Math.min(provisional.o,provisional.c)),wickTop:y(provisional.h),wickBottom:y(provisional.l)}:null}:null;
 return {candles,dateLabels,marker,boundary,viewWidth,scaleMin:min,scaleMax:max,
  zeroY:y(baseline),discoveryX:x(0),before:bars.filter(b=>b.offset<0).length,after:bars.filter(b=>b.offset>0).length,afterSlots,firstDay:bars[0].bar.t,lastDay:bars.at(-1)!.bar.t,
  missing:extended?Math.max(0,leftSlots+afterSlots+1-bars.length):useRepeat?repeated!.days.length-bars.length:Math.max(0,afterSlots-after.length),discoveryDay:discovery,extended,priceHeight,
  bodyWidth:extended||useRepeat||historical?Math.min(9,step*.58):9,
  repeatHits:repeated?repeated.hits.flatMap((h,i)=>{const b=bars.find(v=>v.bar.t===h.day&&v.bar.c===h.price);return b?[{...h,index:i+1,x:x(b.offset),selected:h.day===discovery}]:[]}):[],
  repeatHistory:repeated?repeated.hits.map((h,i)=>({...h,index:i+1,selected:h.day===discovery})):[],
  repeatStart:repeated?.start,repeatEnd:repeated?.end};
}
