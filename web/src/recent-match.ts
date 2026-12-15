import {RECENT_ASOF,RECENT_RECOMMENDATIONS} from './recent-pattern-data.ts';

// Extended tags require a source-specific proof marker. Provisional amounts
// compare observed cumulative KIS turnover to prior audited full-day amounts;
// market breadth is never inferred from the partial KIS universe.
export const AUDITED_CONTEXT_MARKER='AUDITED_AI_CONTEXT_V1';
export const PROVISIONAL_CONTEXT_MARKER='PROVISIONAL_AI_CONTEXT_V1';
const SHAPES=['FLAT','DOJI','LOWER_WICK','UPPER_WICK','LONG_BULL','LONG_BEAR','BULL','BEAR'];
const RETURNS=['NEGATIVE','UP_0_2','UP_2_5','UP_5_10','UP_10_PLUS'];
const MARKETS=['BROAD_WEAK','BROAD_UP','MIXED'];
const BANDS=['LT_0_5','0_5_1','1_1_5','1_5_2','2_3','GE_3'];
const AMOUNTS=['AMOUNT_5','AMOUNT_10','AMOUNT_20'];
function one(features:string[],choices:string[]){const found=choices.filter(x=>features.includes(x));return found.length===1?found[0]:undefined;}
function amountMatch(features:string[],key:string,band:string){return AMOUNTS.includes(key)&&BANDS.includes(band)&&one(features,BANDS.map(x=>key+'|'+x))===key+'|'+band;}
function isExtendedCandidate(group:string,pattern:string,signals:string[],shape:string|undefined){
 const [base,a,b,c,...extra]=pattern.split('|');
 if(!signals.includes(base)||extra.length||!shape)return false;
 if(group==='turnover_rankings')return (AMOUNTS.includes(a)&&BANDS.includes(b)&&c===undefined)||(a===shape&&AMOUNTS.includes(b)&&BANDS.includes(c));
 if(group==='detail_rankings')return a===shape&&c===undefined&&(RETURNS.includes(b)||shape==='BULL'&&MARKETS.some(x=>b==='MARKET_'+x));
 if(group==='market_rankings')return MARKETS.includes(a)&&b===undefined;
 return false;
}
export function needsAuditedContext(signals:string[],features:string[]){
 const shape=one(features,SHAPES);
 return RECENT_RECOMMENDATIONS.some(r=>r.tier==='SHORT_RECOMMENDATION'&&isExtendedCandidate(r.group,r.pattern,signals,shape));
}
export function matchedRecent(day:string,signals:string[],input:unknown,retrospective=false){
 if((!retrospective&&day<=RECENT_ASOF)||!Array.isArray(input)||input.some(v=>typeof v!=='string'))return [];
 const features=input as string[],shape=one(features,SHAPES);
 if(!shape)return [];
 const audited=features.includes(AUDITED_CONTEXT_MARKER),provisional=features.includes(PROVISIONAL_CONTEXT_MARKER);
 const extended=audited!==provisional&&(audited||day>RECENT_ASOF);
 return RECENT_RECOMMENDATIONS.filter(r=>{
 if(r.tier!=='SHORT_RECOMMENDATION')return false;
 const [base,a,b,c,...extra]=r.pattern.split('|');
 if(!signals.includes(base)||extra.length)return false;
 if(r.group==='candle_rankings')return a===shape&&b===undefined&&c===undefined;
 if(r.group==='detail_rankings'&&a===shape&&shape==='BULL'&&c===undefined&&/^(BODY_(10_30|30_50|50_70)|CLOSE_(LOW|MID|HIGH))$/.test(b??'')){
   const choices=b.startsWith('BODY_')?['BODY_10_30','BODY_30_50','BODY_50_70']:['CLOSE_LOW','CLOSE_MID','CLOSE_HIGH'];
   return one(features,choices)===b;
 }
 if(!extended||!isExtendedCandidate(r.group,r.pattern,signals,shape))return false;
 if(r.group==='turnover_rankings')return c===undefined?amountMatch(features,a,b):amountMatch(features,b,c);
 if(r.group==='detail_rankings')return RETURNS.includes(b)?one(features,RETURNS)===b:audited&&one(features,MARKETS.map(x=>'MARKET_'+x))===b;
 if(r.group==='market_rankings')return audited&&one(features,MARKETS.map(x=>'MARKET_'+x))==='MARKET_'+a;
 return false;
 }).sort((a,b)=>b.positive_return_probability_pct-a.positive_return_probability_pct);
}
