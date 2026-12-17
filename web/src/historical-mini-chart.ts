import type {PriceCompare} from './price-compare';
import {validMiniCandle,type MiniCandle} from './observed-candles.ts';
import {validatedContext,type MiniChartContext} from './mini-chart-context.ts';
export type HistoricalCase={code:string;day:string;close:number;end_day?:string;end_close?:number;path?:{day:string;open:number;high:number;low:number;close:number}[]|null};
export function historicalMiniData(row:HistoricalCase,horizon:number,rawContext?:unknown):PriceCompare|null{
 if(![1,2,3,5,10,20].includes(horizon)||!Array.isArray(row.path)||row.path.length!==horizon+1)return null;
 const bars:MiniCandle[]=row.path.map(b=>({t:b.day,o:b.open,h:b.high,l:b.low,c:b.close}));
 if(bars.some((b,i)=>!validMiniCandle(b)||!['o','h','l','c'].every(k=>Number.isSafeInteger(b[k as 'o'|'h'|'l'|'c']))||i>0&&(b.t<=bars[i-1].t||Math.abs(b.o/bars[i-1].c-1)>=.4))||bars[0].t!==row.day||bars[0].c!==row.close||bars.at(-1)?.t!==row.end_day||bars.at(-1)?.c!==row.end_close)return null;
 const ctx=validatedContext(rawContext,row.day,row.close);
 const anchor=ctx?.bars.at(-1);
 const context:MiniChartContext|null=anchor&&(['o','h','l','c'] as const).every(k=>anchor[k]===bars[0][k])?ctx:null;
 // The saved cohort is the sole authority for D0 through D+N.
 // No latest quote, after-end bars, repeat hits or guessed indicator seed.
 return {code:row.code,day:row.day,status:'NO_LATER_PRICE',latest_price:null,latest_day:null,latest_source:null,latest_at:null,latest_market:null,period_high:null,period_high_day:null,period_high_source:null,high_coverage_to:null,high_complete:false,mini_path:{basis:'AUDITED_STORED_SESSIONS',days:bars.map(b=>b.t),bars},chart_context_v1:context};
}
