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
