import {CONTEXT_PRIOR,validatedContext,type ProvisionalChartContext} from '../../web/src/mini-chart-context.ts';
import {validMiniCandle} from '../../web/src/observed-candles.ts';
/** Exact published chart + exact same saved KIS candle, never fresh quotes or EOD substitutes. */
export function makeProvisionalMiniContext(raw:unknown,candle:unknown,day:string,reference:string,price:number):ProvisionalChartContext|null{
 const p=raw as {asof?:string;data_frequency?:string;pattern_confirmed?:boolean;price_adjusted?:boolean;corporate_action_status?:string;bars?:unknown[];mini_ohlc_prefix_v1?:unknown[]};
 const q=candle as {open?:number;high?:number;low?:number;close?:number};
 if(!p||!q||p.asof!==day||p.data_frequency!=='PROVISIONAL_DAILY'||p.pattern_confirmed!==false||p.price_adjusted===true||p.corporate_action_status==='CORPORATE_ACTION_REVIEW_REQUIRED'||!Array.isArray(p.bars)||p.bars.length<2||p.bars.length>121||!p.bars.every((b,i)=>validMiniCandle(b)&&(!i||(p.bars![i-1] as {t:string}).t<b.t)))return null;
 const prefix=p.mini_ohlc_prefix_v1;
 if(prefix!==undefined&&(!Array.isArray(prefix)||prefix.length<1||prefix.length>46||p.bars.length!==60||prefix.length+p.bars.length>CONTEXT_PRIOR||!prefix.every((b,i)=>validMiniCandle(b)&&(!i||(prefix[i-1] as {t:string}).t<b.t))||(prefix.at(-1) as {t:string}).t>=(p.bars[0] as {t:string}).t))return null;
 const bars=[...(prefix??[]),...p.bars].slice(-CONTEXT_PRIOR).map(b=>{if(!validMiniCandle(b))throw Error('INVALID_MINI');return {t:b.t,o:b.o,h:b.h,l:b.l,c:b.c};});
 const last=bars.at(-1)!;
 if(last.t!==day||last.c!==price||last.o!==q.open||last.h!==q.high||last.l!==q.low||last.c!==q.close||bars.at(-2)?.t!==reference)return null;
 const context:ProvisionalChartContext={basis:'PROVISIONAL_STORED_V1',day,reference_day:reference,days:bars.map(b=>b.t),bars};
 return validatedContext(context,day,price,true)?context:null;
}
