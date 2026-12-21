import type {PriceCompare} from './price-compare';
import {validMiniCandle,type MiniCandle} from './observed-candles.ts';
import {validatedContext,type MiniChartContext} from './mini-chart-context.ts';
export const HISTORICAL_FOLLOWUP_MAX=15;
export type HistoricalBar={day:string;open:number;high:number;low:number;close:number};
export type HistoricalFollowup={basis:'AUDITED_POST_STUDY_V1';study_end_day:string;study_end_close:number;bars:HistoricalBar[]};
export type HistoricalCase={code:string;day:string;close:number;end_day?:string;end_close?:number;path?:HistoricalBar[]|null;followup?:unknown};
const candle=(b:HistoricalBar):MiniCandle=>({t:b?.day,o:b?.open,h:b?.high,l:b?.low,c:b?.close});
const valid=(bars:MiniCandle[])=>bars.every((b,i)=>validMiniCandle(b)&&[b.o,b.h,b.l,b.c].every(Number.isSafeInteger)&&(!i||b.t>bars[i-1].t&&Math.abs(b.o/bars[i-1].c-1)<.4));
/** Immutable study prefix, optional separately verified post-study data.
 * An invalid extension is discarded as a whole; the original chart is preserved.
 * Existing 20-day studies must not be shortened to the 15-bar display extension.
 */
export function historicalDisplayBars(row:HistoricalCase,horizon:number):HistoricalBar[]|null{
 if(![1,2,3,5,10,20].includes(horizon)||!Array.isArray(row.path)||row.path.length!==horizon+1)return null;
 const bars=row.path.map(candle);
 if(!valid(bars)||bars[0].t!==row.day||bars[0].c!==row.close||bars.at(-1)?.t!==row.end_day||bars.at(-1)?.c!==row.end_close)return null;
 const f=row.followup as HistoricalFollowup|undefined;
 if(horizon>=HISTORICAL_FOLLOWUP_MAX||!f||f.basis!=='AUDITED_POST_STUDY_V1'||f.study_end_day!==row.end_day||f.study_end_close!==row.end_close||
    !Array.isArray(f.bars)||!f.bars.length||f.bars.length>HISTORICAL_FOLLOWUP_MAX-horizon)return row.path;
 return valid([...bars,...f.bars.map(candle)])?[...row.path,...f.bars]:row.path;
}
export function historicalMiniData(row:HistoricalCase,horizon:number,rawContext?:unknown):PriceCompare|null{
 const displayed=historicalDisplayBars(row,horizon);
 if(!displayed)return null;
 const bars=displayed.map(candle);
 const ctx=validatedContext(rawContext,row.day,row.close);
 const anchor=ctx?.bars.at(-1);
 const context:MiniChartContext|null=anchor&&(['o','h','l','c'] as const).every(k=>anchor[k]===bars[0][k])?ctx:null;
 // No latest quote, repeat hits or guessed indicator seed. Study metrics use row.path only.
 return {code:row.code,day:row.day,status:'NO_LATER_PRICE',latest_price:null,latest_day:null,latest_source:null,latest_at:null,latest_market:null,period_high:null,period_high_day:null,period_high_source:null,high_coverage_to:null,high_complete:false,mini_path:{basis:'AUDITED_STORED_SESSIONS',days:bars.map(b=>b.t),bars},chart_context_v1:context};
}
