import {archivedDiscoveryCandles} from './observed-candles.ts';
type Candle={t:string;o:number;h:number;l:number;c:number};
export type G80Bar=Candle&{blue:number;green:number;legacy:number;active:boolean;ripe:boolean;short:boolean;narrow:boolean;doji:boolean;quiet:boolean};
const pos=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>0;
export function g80MatchingBars(raw:unknown,day:string,baseline:unknown,candles:Candle[]):G80Bar[]{
 if(!raw||typeof raw!=='object')return [];
 const p=raw as {day:string;close:number;bars:G80Bar[]};
 if(p.day!==day||p.close!==baseline||!Array.isArray(p.bars)||p.bars.length!==11||p.bars.at(-1)?.t!==day||p.bars.at(-1)?.c!==baseline)return [];
 const by=new Map(candles.map(b=>[b.t,b]));
 const matched:G80Bar[]=[];
 for(let i=0;i<p.bars.length;i++){
  const b=p.bars[i];if(!b||typeof b.t!=='string'||b.t>day||i&&p.bars[i-1].t>=b.t||![b.o,b.h,b.l,b.c,b.blue,b.green,b.legacy].every(pos)||b.h<Math.max(b.o,b.c,b.l)||b.l>Math.min(b.o,b.c,b.h)||!['active','ripe','short','narrow','doji','quiet'].every(k=>typeof b[k as keyof G80Bar]==='boolean')||b.active!==(b.l>b.green)||b.ripe!==(b.c>b.blue))return [];
  const c=by.get(b.t);if(c){if(c.o!==b.o||c.h!==b.h||c.l!==b.l||c.c!==b.c)return [];matched.push(b)}
 }
 return matched.some(b=>b.t===day)?matched:[];
}

/** The full G80 payload was already audited at import and rehashed at read.
 * It may supply real missing candles, but cannot overwrite conflicting
 * archive OHLC. No price reconstruction or future bars. */
export function g80Prior(raw:unknown,day:string,baseline:unknown,prior:unknown){
 const old=archivedDiscoveryCandles(prior,day,baseline);
 if(!raw||typeof raw!=='object')return old;
 const bars=(raw as {bars?:unknown}).bars;
 if(!Array.isArray(bars)||g80MatchingBars(raw,day,baseline,bars).length!==11)return old;
 const fresh=archivedDiscoveryCandles(bars,day,baseline);
 if(fresh.length!==11)return old;
 if(old.some(b=>!fresh.some(v=>v.t===b.t&&v.o===b.o&&v.h===b.h&&v.l===b.l&&v.c===b.c)))return old;
 return fresh.length>old.length?fresh:old;
}

/** G151 display only. Never feed merged windows into the 11-bar event rules.
 * An overlapping line disagreement cannot be resolved by choosing a later value. */
export function g80DisplayBars(raw:unknown,day:string,baseline:unknown,candles:Candle[],windows:unknown):G80Bar[]{
 const selected=g80MatchingBars(raw,day,baseline,candles);
 const out=new Map(selected.map(b=>[b.t,b]));
 if(!Array.isArray(windows)||windows.length>4)return selected;
 for(const w of windows){
  if(!w||typeof w!=='object'||typeof w.day!=='string')continue;
  const anchor=candles.find(b=>b.t===w.day);if(!anchor)continue;
  const points=g80MatchingBars(w,w.day,anchor.c,candles);
  for(const b of points){
   const old=out.get(b.t);
   if(old&&(['blue','green','legacy'] as const).some(k=>Math.abs(old[k]-b[k])>Math.max(1e-7,Math.abs(old[k])*1e-9)))return selected;
   if(old&&(['active','ripe','short','narrow','doji','quiet'] as const).some(k=>old[k]!==b[k]))return selected;
   if(!old)out.set(b.t,b);
  }
 }
 return [...out.values()].sort((a,b)=>a.t.localeCompare(b.t));
}
