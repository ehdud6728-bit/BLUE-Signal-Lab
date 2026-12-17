import {RECENT_ASOF,RECENT_ROWS,RECENT_RECOMMENDATIONS,RECENT_SESSIONS} from './recent-pattern-data.ts';
import {matchedRecent,AUDITED_CONTEXT_MARKER,PROVISIONAL_CONTEXT_MARKER} from './recent-match.ts';
import {WEEKLY_PATTERN_DATA} from './weekly-pattern-data.ts';
import {validatedWeeklySnapshot,previousWeeklyPeriod} from './weekly-pattern-match.ts';
import {verifiedCandleFeatures,exactConditionMatch} from './stock-research-reference.ts';
import {isDojiWickPreset,dojiWickPresetMatch,dojiWickState} from './doji-wick-observation.ts';
export type AiCaseSelection={asof:string;group:string;pattern:string;horizon:number};
export const SEARCH_PRESETS=[
 {key:'ENV20_BULL',label:'엔벨20 하단 + 일반·장대양봉'},
 {key:'ENV20_DOJI_LT50',label:'엔벨20 도지 · 보수형 (50% 미만)'},
 {key:'ENV20_DOJI_LT70',label:'엔벨20 도지 · 균형형 (70% 미만)'},
 {key:'ENV20_DOJI_LT90',label:'엔벨20 도지 · 일반형 (90% 미만)'},
 {key:'ENV20_DOJI_GE90',label:'엔벨20 도지 · 극단 아래꼬리 관찰 (90% 이상)'},
 {key:'RECENT28_D3',label:'최근 28거래일 우수 패턴'},
 {key:'RECENT5_D3',label:'최근 5거래일 우수 패턴'},
 {key:'IMPROVING_D3',label:'최근 성과 개선 중인 관찰 패턴'}
] as const;
export function isSearchPreset(s:AiCaseSelection|null|undefined){return !!s&&s.group==='search_preset'&&s.asof===RECENT_ASOF&&s.horizon===3&&SEARCH_PRESETS.some(x=>x.key===s.pattern);}
export function presetLabel(s:AiCaseSelection){return SEARCH_PRESETS.find(x=>x.key===s.pattern)?.label??s.pattern;}
function presetWeekly(){
 const x=validatedWeeklySnapshot(WEEKLY_PATTERN_DATA,RECENT_ASOF);
 const raw=WEEKLY_PATTERN_DATA as unknown as {rows?:unknown[]}|null;
 return x&&Array.isArray(raw?.rows)&&raw.rows.length===x.rows.length&&new Set(x.rows.map(r=>r.group+'|'+r.pattern)).size===x.rows.length?x:null;
}
function presetReady(s:AiCaseSelection){
 if(!isSearchPreset(s))return false;
 if(s.pattern==='ENV20_BULL'||isDojiWickPreset(s.pattern))return true;
 if(s.pattern==='RECENT28_D3')return RECENT_SESSIONS===28;
 return RECENT_SESSIONS===28&&!!presetWeekly();
}
function presetCases(s:AiCaseSelection):AiCaseSelection[]{
 if(s.pattern==='RECENT28_D3')return RECENT_RECOMMENDATIONS.filter(r=>r.tier==='SHORT_RECOMMENDATION'&&r.horizon_trading_days===3).map(r=>({asof:RECENT_ASOF,group:r.group,pattern:r.pattern,horizon:3}));
 return (presetWeekly()?.rows??[]).filter(r=>s.pattern==='RECENT5_D3'?r.tier==='SHORT_RECOMMENDATION':previousWeeklyPeriod(r)?.improving===true).map(r=>({asof:RECENT_ASOF,group:r.group,pattern:r.pattern,horizon:3}));
}
function presetMatch(s:AiCaseSelection,day:string,signals:string[],input:unknown){
 if(!presetReady(s))return false;
 if(isDojiWickPreset(s.pattern))return dojiWickPresetMatch(s.pattern,signals,input);
 const f=verifiedCandleFeatures(input);
 if(!f.CANDLE)return false;
 if(s.pattern==='ENV20_BULL')return signals.includes('ENV20_LOWER_TOUCH')&&(f.CANDLE==='BULL'||f.CANDLE==='LONG_BULL');
 if(s.pattern==='RECENT28_D3')return searchAiMatches(day,signals,input,true).some(r=>r.horizon_trading_days===3);
 return presetCases(s).some(r=>exactConditionMatch(r.pattern,signals,f));
}
/** Display-only categories: exactly the existing three performance presets.
 * Keep all matches, never turn a research observation into a recommendation.
 * No evidence or invalid/stale research snapshot means no label. */
export function patternCornerLabels(day:string,signals:string[],features:unknown){
 if(!/^20\d{2}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day||!Array.isArray(signals))return [];
 const labels=[
  {key:'RECENT28_D3',text:'28일 우수'},
  {key:'RECENT5_D3',text:'5일 우수'},
  {key:'IMPROVING_D3',text:'성과개선 관찰'}
 ] as const;
 return labels.filter(x=>presetMatch({asof:RECENT_ASOF,group:'search_preset',pattern:x.key,horizon:3},day,signals,features));
}
export function selectedCase(q:URLSearchParams,allowPreset=false):AiCaseSelection|null{
 const keys=['ai_case_asof','ai_case_group','ai_case_pattern','ai_case_h'];
 if(keys.some(k=>q.getAll(k).length!==1))return null;
 const s={asof:q.get(keys[0])!,group:q.get(keys[1])!,pattern:q.get(keys[2])!,horizon:Number(q.get(keys[3]))};
 if(s.asof!==RECENT_ASOF||!['1','2','3','5','10','20'].includes(q.get(keys[3])!)||s.pattern.length>160||!/^[A-Z0-9_]+(?:\|[A-Z0-9_]+){0,3}$/.test(s.pattern))return null;
 return (allowPreset&&presetReady(s))||publishedCase(s)?s:null;
}
export function publishedCase(s:AiCaseSelection){
 if(s.asof!==RECENT_ASOF)return null;
 const rec=RECENT_RECOMMENDATIONS.find(r=>r.group===s.group&&r.pattern===s.pattern&&r.horizon_trading_days===s.horizon&&r.tier==='SHORT_RECOMMENDATION');
 if(rec)return {sample:rec.sample_count,dates:rec.distinct_signal_dates,up:rec.positive_return_probability_pct,mean:rec.mean_return_pct,median:rec.median_return_pct,rec};
 const base=s.group==='rankings'&&Object.prototype.hasOwnProperty.call(RECENT_ROWS,s.pattern)?RECENT_ROWS[s.pattern].find(r=>r[0]===s.horizon):null;
 return base?{sample:base[1],dates:base[2],up:base[3],mean:base[4],median:base[5],rec:null}:null;
}
export function matchesSelectedCase(s:AiCaseSelection,day:string,signals:string[],features:unknown){
 if(isSearchPreset(s))return presetMatch(s,day,signals,features);
 if(s.group==='rankings')return Array.isArray(features)&&features.length>0&&signals.includes(s.pattern);
 return matchedRecent(day,signals,features,true).some(r=>r.group===s.group&&r.pattern===s.pattern&&r.horizon_trading_days===s.horizon);
}
export function caseParams(s:AiCaseSelection){return new URLSearchParams({ai_case_asof:s.asof,ai_case_group:s.group,ai_case_pattern:s.pattern,ai_case_h:String(s.horizon)});}

export const sameAiCase=(a:unknown,b:AiCaseSelection)=>!!a&&typeof a==='object'&&['asof','group','pattern','horizon'].every(k=>(a as Record<string,unknown>)[k]===b[k as keyof AiCaseSelection]);
export function selectedCaseUnknown(s:AiCaseSelection,signals:string[],input:unknown,day=RECENT_ASOF):boolean{
 if(isSearchPreset(s)){
  if(!presetReady(s)||presetMatch(s,day,signals,input))return false;
  if(isDojiWickPreset(s.pattern))return dojiWickState(signals,input)==='UNKNOWN';
  if(s.pattern==='ENV20_BULL')return signals.includes('ENV20_LOWER_TOUCH')&&!verifiedCandleFeatures(input).CANDLE;
  const cases=presetCases(s).filter(x=>signals.includes(x.pattern.split('|')[0]));
  if(!verifiedCandleFeatures(input).CANDLE)return cases.length>0;
  return cases.some(x=>selectedCaseUnknown(x,signals,input,day));
 }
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

export type AiFacetOption={selection:AiCaseSelection;count:number};
export type AiPresetOption=AiFacetOption&{unknown_count:number};
export type AiFacets={asof:string;day:string;base_count:number;ai_count:number;unknown_count:number;options:AiFacetOption[];preset_options?:AiPresetOption[]};
export function facetSelectionCount(f:AiFacets|null|undefined,s:AiCaseSelection){return (isSearchPreset(s)?f?.preset_options:f?.options)?.find(x=>sameAiCase(x.selection,s))?.count;}
type AiMatchRow={code:string;day:string;signals:string[];features:unknown};
// Use exactly the same published conditions as direct selection. Base-only
// recommendations are included only in this explicit full-pool search view.
export function searchAiMatches(day:string,signals:string[],features:unknown,retrospective=false){
 const matches=matchedRecent(day,signals,features,retrospective);
 if((!retrospective&&day<=RECENT_ASOF)||!Array.isArray(features)||!features.length)return matches;
 const bases=RECENT_RECOMMENDATIONS.filter(r=>r.tier==='SHORT_RECOMMENDATION'&&r.group==='rankings'&&signals.includes(r.pattern));
 return [...matches,...bases].sort((a,b)=>b.positive_return_probability_pct-a.positive_return_probability_pct);
}
export function buildAiFacets(day:string,rows:AiMatchRow[],retrospective:boolean,selected:AiCaseSelection|null):AiFacets{
 const counts=new Map<string,{selection:AiCaseSelection;codes:Set<string>}>();
 const all=new Set<string>(),base=new Set<string>(),unknown=new Set<string>();
 const presets=SEARCH_PRESETS.map(x=>({selection:{asof:RECENT_ASOF,group:'search_preset',pattern:x.key,horizon:3},matched:new Set<string>(),unknown:new Set<string>()})).filter(x=>presetReady(x.selection));
 const recommended=RECENT_RECOMMENDATIONS.filter(r=>r.tier==='SHORT_RECOMMENDATION'&&[1,2,3,5,10,20].includes(r.horizon_trading_days)).map(r=>({asof:RECENT_ASOF,group:r.group,pattern:r.pattern,horizon:r.horizon_trading_days}));
 const add=(selection:AiCaseSelection,code:string)=>{
  const key=caseParams(selection).toString();
  if(!counts.has(key))counts.set(key,{selection,codes:new Set()});
  counts.get(key)!.codes.add(code);
 };
 for(const r of rows){
  if(r.day!==day)throw Error('AI_FACET_DATE_MISMATCH');
  base.add(r.code);
  for(const p of presets){if(presetMatch(p.selection,r.day,r.signals,r.features))p.matched.add(r.code);else if(selectedCaseUnknown(p.selection,r.signals,r.features,r.day))p.unknown.add(r.code);}
  if(recommended.some(s=>selectedCaseUnknown(s,r.signals,r.features)))unknown.add(r.code);
  for(const rec of searchAiMatches(r.day,r.signals,r.features,retrospective)){
   if(![1,2,3,5,10,20].includes(rec.horizon_trading_days))continue;
   add({asof:RECENT_ASOF,group:rec.group,pattern:rec.pattern,horizon:rec.horizon_trading_days},r.code);all.add(r.code);
  }
  // Preserve an explicitly selected basic ranking from the research tab, but
  // do not promote a non-recommendation into the union of AI recommendations.
  if(selected&&!isSearchPreset(selected)&&matchesSelectedCase(selected,r.day,r.signals,r.features))add(selected,r.code);
 }
 const options=[...counts.values()].map(x=>({selection:x.selection,count:x.codes.size}));
 options.sort((a,b)=>a.selection.horizon-b.selection.horizon||b.count-a.count||(publishedCase(b.selection)?.up??0)-(publishedCase(a.selection)?.up??0)||a.selection.pattern.localeCompare(b.selection.pattern));
 return {asof:RECENT_ASOF,day,base_count:base.size,ai_count:all.size,unknown_count:unknown.size,options,preset_options:presets.map(p=>({selection:p.selection,count:p.matched.size,unknown_count:[...p.unknown].filter(c=>!p.matched.has(c)).length}))};
}
export function readAiFacets(raw:unknown,day:string):AiFacets|null{
 if(!raw||typeof raw!=='object')return null;
 const f=raw as AiFacets;
 const nonnegative=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0;
 if(f.asof!==RECENT_ASOF||f.day!==day||!nonnegative(f.base_count)||!nonnegative(f.ai_count)||f.ai_count>f.base_count||!nonnegative(f.unknown_count)||f.unknown_count>f.base_count||!Array.isArray(f.options))return null;
 const keys=new Set<string>();
 for(const x of f.options){
  if(!x||!x.selection||!nonnegative(x.count)||x.count===0||x.count>f.base_count)return null;
  const q=caseParams(x.selection),key=q.toString();
  if(!selectedCase(q)||keys.has(key))return null;
  keys.add(key);
 }
 if(f.preset_options!==undefined){
  if(!Array.isArray(f.preset_options))return null;
  const expected=SEARCH_PRESETS.filter(x=>presetReady({asof:RECENT_ASOF,group:'search_preset',pattern:x.key,horizon:3}));
  const seen=new Set<string>();
  for(const x of f.preset_options){if(!x||!x.selection||!isSearchPreset(x.selection)||!selectedCase(caseParams(x.selection),true)||seen.has(x.selection.pattern)||!nonnegative(x.count)||!nonnegative(x.unknown_count)||x.count+x.unknown_count>f.base_count)return null;seen.add(x.selection.pattern);}
  if(expected.length!==seen.size||expected.some(x=>!seen.has(x.key)))return null;
 }
 return f;
}
