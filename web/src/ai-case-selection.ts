import {RECENT_ASOF,RECENT_ROWS,RECENT_RECOMMENDATIONS} from './recent-pattern-data.ts';
import {matchedRecent} from './recent-match.ts';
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
