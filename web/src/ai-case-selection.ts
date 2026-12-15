import {RECENT_ASOF,RECENT_ROWS,RECENT_RECOMMENDATIONS} from './recent-pattern-data.ts';
import {matchedRecent,AUDITED_CONTEXT_MARKER,PROVISIONAL_CONTEXT_MARKER} from './recent-match.ts';
export type AiCaseSelection={asof:string;group:string;pattern:string;horizon:number};
export function selectedCase(q:URLSearchParams):AiCaseSelection|null{
 const keys=['ai_case_asof','ai_case_group','ai_case_pattern','ai_case_h'];
 if(keys.some(k=>q.getAll(k).length!==1))return null;
 const s={asof:q.get(keys[0])!,group:q.get(keys[1])!,pattern:q.get(keys[2])!,horizon:Number(q.get(keys[3]))};
 if(s.asof!==RECENT_ASOF||!['1','2','3','5','10','20'].includes(q.get(keys[3])!)||s.pattern.length>160||!/^[A-Z0-9_]+(?:\|[A-Z0-9_]+){0,3}$/.test(s.pattern))return null;
 return publishedCase(s)?s:null;
}
export function publishedCase(s:AiCaseSelection){
 if(s.asof!==RECENT_ASOF)return null;
 const rec=RECENT_RECOMMENDATIONS.find(r=>r.group===s.group&&r.pattern===s.pattern&&r.horizon_trading_days===s.horizon&&r.tier==='SHORT_RECOMMENDATION');
 if(rec)return {sample:rec.sample_count,dates:rec.distinct_signal_dates,up:rec.positive_return_probability_pct,mean:rec.mean_return_pct,median:rec.median_return_pct,rec};
 const base=s.group==='rankings'&&Object.prototype.hasOwnProperty.call(RECENT_ROWS,s.pattern)?RECENT_ROWS[s.pattern].find(r=>r[0]===s.horizon):null;
 return base?{sample:base[1],dates:base[2],up:base[3],mean:base[4],median:base[5],rec:null}:null;
}
export function matchesSelectedCase(s:AiCaseSelection,day:string,signals:string[],features:unknown){
 if(s.group==='rankings')return Array.isArray(features)&&features.length>0&&signals.includes(s.pattern);
 return matchedRecent(day,signals,features,true).some(r=>r.group===s.group&&r.pattern===s.pattern&&r.horizon_trading_days===s.horizon);
}
export function caseParams(s:AiCaseSelection){return new URLSearchParams({ai_case_asof:s.asof,ai_case_group:s.group,ai_case_pattern:s.pattern,ai_case_h:String(s.horizon)});}

export const sameAiCase=(a:unknown,b:AiCaseSelection)=>!!a&&typeof a==='object'&&['asof','group','pattern','horizon'].every(k=>(a as Record<string,unknown>)[k]===b[k as keyof AiCaseSelection]);
export function selectedCaseUnknown(s:AiCaseSelection,signals:string[],input:unknown){
 const [base,a,b,c]=s.pattern.split('|');
 if(!signals.includes(base))return false;
 if(!Array.isArray(input)||!input.length||input.some(x=>typeof x!=='string'))return true;
 const features=input as string[];
 if(s.group==='rankings')return false;
 const shapes=['FLAT','DOJI','LOWER_WICK','UPPER_WICK','LONG_BULL','LONG_BEAR','BULL','BEAR'];
 const shapesFound=shapes.filter(x=>features.includes(x));
 if(shapesFound.length!==1)return true;
 if(s.group==='candle_rankings')return false;
 if(s.group==='detail_rankings'&&a!==shapesFound[0]||s.group==='turnover_rankings'&&c!==undefined&&a!==shapesFound[0])return false;
 const audited=features.includes(AUDITED_CONTEXT_MARKER),provisional=features.includes(PROVISIONAL_CONTEXT_MARKER);
 if(s.group==='turnover_rankings'){
  const key=c===undefined?a:b;
  return audited===provisional||features.filter(x=>x.startsWith(key+'|')).length!==1;
 }
 if(s.group==='market_rankings'||s.group==='detail_rankings'&&b?.startsWith('MARKET_'))return !audited||provisional||features.filter(x=>x.startsWith('MARKET_')).length!==1;
 if(s.group==='detail_rankings'){
  if(b?.startsWith('BODY_'))return features.filter(x=>x.startsWith('BODY_')).length!==1;
  if(b?.startsWith('CLOSE_'))return features.filter(x=>x.startsWith('CLOSE_')).length!==1;
  return audited===provisional||features.filter(x=>x==='NEGATIVE'||x.startsWith('UP_')).length!==1;
 }
 return true;
}
