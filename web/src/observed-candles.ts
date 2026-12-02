/** Compact discovery chart: real OHLC only, never quote extrema as candles.
 * A stored-session offset is not proof of a complete exchange calendar.
 */
export type MiniCandle={t:string;o:number;h:number;l:number;c:number};
export type MiniPath={basis:'AUDITED_STORED_SESSIONS';days:string[];bars:MiniCandle[]};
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
export function observedCandleWindow(discovery:unknown,baseline:unknown,today:unknown,prior:unknown,path:unknown){
 if(!day(discovery)||!day(today)||discovery>today||!positive(baseline))return null;
 let archived=archivedDiscoveryCandles(prior,discovery,baseline);
 let anchor=archived.at(-1);
 let after:{bar:MiniCandle;offset:number}[]=[];
 let afterSlots=0;
 if(path&&typeof path==='object'){
  const p=path as MiniPath;
  if(p.basis==='AUDITED_STORED_SESSIONS'&&Array.isArray(p.days)&&p.days.length>=1&&p.days.length<=11&&p.days[0]===discovery&&p.days.every((d,i)=>day(d)&&d<=today&&(!i||p.days[i-1]<d))&&Array.isArray(p.bars)&&p.bars.length<=11&&p.bars.every((b,i)=>validMiniCandle(b)&&p.days.includes(b.t)&&(!i||p.bars[i-1].t<b.t))){
   const first=p.bars[0];
   if(first&&first.t===discovery&&first.c===baseline){
    // An independently stored EOD anchor must agree with the archive before merging.
    if(anchor&&['o','h','l','c'].some(k=>anchor![k as 'o'|'h'|'l'|'c']!==first[k as 'o'|'h'|'l'|'c']))archived=[];
    anchor=compact(first);afterSlots=p.days.length-1;
    let last=first;
    for(const b of p.bars.slice(1)){
     if(jump(last,b)){afterSlots=p.days.indexOf(b.t)-1;break;}
     after.push({bar:compact(b),offset:p.days.indexOf(b.t)});last=b;
    }
   }
  }
 }
 if(!anchor)return null;
 // Aim for ten session slots early; retain three prior bars when available.
 // Missing later sessions stay blank and must not push candles outside the viewBox.
 const priorCount=Math.max(3,9-afterSlots);
 const before=archived.slice(0,-1).slice(-priorCount);
 const bars=[...before.map((bar,i)=>({bar,offset:i-before.length})),{bar:anchor,offset:0},...after];
 const min=Math.min(baseline*.995,...bars.map(x=>x.bar.l));
 const max=Math.max(baseline*1.005,...bars.map(x=>x.bar.h));
 if(!Number.isFinite(max-min)||max<=min)return null;
 // Fixed spacing, never stretch a few candles to fill the chart.
 const step=21,firstOffset=-before.length;
 const x=(offset:number)=>20+(offset-firstOffset)*step;
 const y=(price:number)=>17+83*(max-price)/(max-min);
 const candles=bars.map(({bar,offset})=>({...bar,offset,x:x(offset),top:y(Math.max(bar.o,bar.c)),bottom:y(Math.min(bar.o,bar.c)),wickTop:y(bar.h),wickBottom:y(bar.l)}));
 // First, discovery and last *actual* candle, deduplicated. Use exactly
 // the candle center, not the viewport edge or the last empty session.
 const dateLabels:{day:string;x:number;row:0|1;discovery:boolean}[]=[];
 for(const b of candles.filter((b,i)=>i===0||b.offset===0||i===candles.length-1)){
  const previous=dateLabels.at(-1);
  const row:0|1=previous&&b.x-previous.x<38&&previous.row===0?1:0;
  dateLabels.push({day:b.t,x:b.x,row,discovery:b.offset===0});
 }
 return {candles,dateLabels,
  zeroY:y(baseline),discoveryX:x(0),before:before.length,after:after.length,afterSlots,firstDay:bars[0].bar.t,lastDay:bars.at(-1)!.bar.t,
  missing:Math.max(0,afterSlots-after.length),discoveryDay:discovery};
}
