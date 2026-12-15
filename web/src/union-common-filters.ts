import {resultPatternMatches} from './result-pattern-filter.ts';
import {blueStateMatches,type BlueStateMode} from './blue-state-filter.ts';
import {g80MatchingBars} from './g80-mini-overlay.ts';
import {rotationMatches,type RotationFilter,type RotationSnapshot} from './rotation-search.ts';
import type {UnionRow} from './search-union.ts';
type Tri=true|false|null;
export type IndicatorRow={code:string;close:number;eligibility:string;history:number;values:Record<string,number|null>;crosses:Record<string,boolean>};
export type CommonFilters={resultPatterns?:string[];gc:string[];gcLogic:'any'|'all';tech:string[];techLogic:'any'|'all';tip:boolean;blue:BlueStateMode;rotation:RotationFilter;tomato:boolean;threshold:number|null;floor:number};
export type IndicatorEvidence={status:'READY'|'NOT_IMPORTED'|'FAILED';items:Map<string,IndicatorRow>};
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const number=(x:unknown)=>finite(x)?x:typeof x==='string'&&x.trim()!==''&&Number.isFinite(Number(x))?Number(x):null;
const flag=(x:unknown):Tri=>[true,1,'1','true','True'].includes(x as any)?true:[false,0,'0','false','False'].includes(x as any)?false:null;
const GC:Record<string,[string,string,string]>={rsi:['rsi_gc','rsi','rsi_signal'],slow14:['slow_14_3_3_gc','slow_14_3_3_k','slow_14_3_3_d'],slow12:['slow_12_5_5_gc','slow_12_5_5_k','slow_12_5_5_d'],slow20:['slow_20_12_12_gc','slow_20_12_12_k','slow_20_12_12_d'],macd:['macd_gc','macd_12_26_9','macd_signal_9']};
export const emptyIndicators=():IndicatorEvidence=>({status:'NOT_IMPORTED',items:new Map()});
export function decodeIndicators(v:any,day:string):IndicatorEvidence{
 if(v?.storage!=='TURSO'||v.day!==day||!Array.isArray(v.items))throw Error('지표 응답 범위 오류');
 if(v.status==='NOT_IMPORTED'&&v.items.length===0)return emptyIndicators();
 if(v.status!=='READY'||!/^[a-f0-9]{64}$/.test(v.proof)||!Number.isSafeInteger(v.observed)||v.observed<1700||v.observed>10000||v.items.length!==v.observed)throw Error('지표 원장 검증 실패');
 const items=new Map<string,IndicatorRow>();
 for(const x of v.items){if(!x||! /^[0-9A-Z]{6}$/.test(x.code)||items.has(x.code)||!Number.isSafeInteger(x.close)||x.close<=0||!Number.isSafeInteger(x.history)||x.history<1||!['ELIGIBLE','INSUFFICIENT_HISTORY','SUSPICIOUS_GAP'].includes(x.eligibility)||!x.values||typeof x.values!=='object'||Array.isArray(x.values)||!x.crosses||typeof x.crosses!=='object'||Array.isArray(x.crosses)||!Object.values(x.values).every(v=>v===null||finite(v))||!Object.values(x.crosses).every(v=>typeof v==='boolean'))throw Error('지표 행 오류');items.set(x.code,x);}
 return {status:'READY',items};
}
export function triGroup(v:Tri[],logic:'any'|'all'):Tri{
 if(!v.length)return true;
 if(logic==='all')return v.includes(false)?false:v.includes(null)?null:true;
 return v.includes(true)?true:v.includes(null)?null:false;
}
const identity=(r:UnionRow,i?:IndicatorRow)=>i&&i.close===r.close&&i.eligibility==='ELIGIBLE'?i:undefined;
function indicatorFlag(r:UnionRow,i:IndicatorRow|undefined,k:string,fields:string[],min:number):Tri{
 const stored=flag(r.extras[k]);
 if(i){
  if(i.history<min||!fields.every(f=>finite(i.values[f]))||typeof i.crosses[k]!=='boolean')return null;
  const f=i.crosses[k];return stored!==null&&stored!==f?null:f;
 }
 return stored;
}
function gc(r:UnionRow,i:IndicatorRow|undefined,key:string):Tri{
 const def=GC[key];return def?indicatorFlag(r,i,def[0],def.slice(1),45):null;
}
function trend(r:UnionRow,i:IndicatorRow|undefined,k:string):Tri{
 if(k==='inverse'){
  const v=['ma20','ma40','ma60'].map(f=>number(i?i.values[f]:r.extras[f]));
  return v.every(x=>x!==null&&x>0)?v[0]!<v[1]!&&v[1]!<v[2]!:null;
 }
 if(!['ma50','ma60','ma112','ma224'].includes(k))return null;
 return indicatorFlag(r,i,k+'_cross',[k],Number(k.slice(2))+1);
}
function blue(r:UnionRow,mode:BlueStateMode):Tri{
 if(mode==='0')return true;
 const raw=(r.overlay??(r.extras.g80_overlay_status==='READY'?r.extras.g80_overlay_v1:null)) as {bars?:unknown;candidate?:unknown}|null;
 if(!raw||!Array.isArray(raw.bars)||g80MatchingBars(raw,r.day,r.close,raw.bars).length!==11)return null;
 return mode==='1'?typeof raw.candidate==='boolean'?raw.candidate:null:blueStateMatches(raw.bars,mode);
}
export function unionFilterDecisions(r:UnionRow,f:CommonFilters,ind:IndicatorEvidence,rot:RotationSnapshot|null,tomato:Map<string,UnionRow>|null){
 const raw=ind.items.get(r.code),i=identity(r,raw),mismatch=ind.status==='READY'&&(!raw||raw.close!==r.close||raw.eligibility!=='ELIGIBLE');
 const g=f.gc.map(k=>mismatch?null:gc(r,i,k)),t=f.tech.map(k=>mismatch?null:trend(r,i,k));
 const tip:Tri=!f.tip?true:mismatch?null:i?gc(r,i,'slow12'):r.extras.diagnostic_status==='R08_RESEARCH_EOD'?flag(r.extras.slow_12_5_5_gc)===false?false:r.extras.slow_12_5_5_last_gc===r.day?flag(r.extras.slow_12_5_5_gc):null:null;
 let rotation:Tri=true;
 if(f.rotation!=='off'){
  if(rot?.meta.status!=='READY'||rot.meta.day!==r.day)rotation=null;
  else{const matches=rotationMatches(rot,r.day,r.code,r.close);rotation=matches.length?matches.some(x=>f.rotation==='either'||f.rotation==='new_entry'&&x.entry==='NEW_ENTRY'||x.role===f.rotation)?true:f.rotation==='new_entry'&&matches.some(x=>x.entry==='UNKNOWN')?null:false:null;}
 }
 let pattern:Tri=true;
 if(f.tomato&&f.threshold!==null){
  const x=tomato?.get(r.code);
  const n=number(x?.extras.r159_pattern_n_10d),p=number(x?.extras.r159_pattern_up_10d);
  pattern=x?.day===r.day&&x.close===r.close&&n!==null&&p!==null&&Number.isInteger(n)&&n>=f.floor&&p>=0&&p<=100?p>=f.threshold:null;
 }
 return [
  {label:'검색식별',active:!!f.resultPatterns?.length,decision:resultPatternMatches(r.signals,f.resultPatterns??[])},
  {label:'골든크로스',active:!!f.gc.length,decision:triGroup(g,f.gcLogic)},
  {label:'추세·돌파',active:!!f.tech.length,decision:triGroup(t,f.techLogic)},
  {label:'Stoch 연구',active:f.tip,decision:tip},
  {label:'추가 파란점선',active:f.blue!=='0',decision:blue(r,f.blue)},
  {label:'순환매',active:f.rotation!=='off',decision:rotation},
  {label:'토마토 '+f.threshold+'% · '+f.floor+'건 이상',active:f.tomato&&f.threshold!==null,decision:pattern}
 ];
}
export function filterUnionRow(r:UnionRow,f:CommonFilters,ind:IndicatorEvidence,rot:RotationSnapshot|null,tomato:Map<string,UnionRow>|null):Tri{
 return triGroup(unionFilterDecisions(r,f,ind,rot,tomato).map(x=>x.decision),'all');
}
export function unionActiveFilterLabels(f:CommonFilters){
 return [f.resultPatterns?.length?'검색식별 '+f.resultPatterns.join(', '):'',f.gc.length?'골든크로스 '+f.gc.join(', '):'',f.tech.length?'추세·돌파 '+f.tech.join(', '):'',f.tip?'Stoch 연구':'',f.blue!=='0'?'추가 파란점선 '+f.blue:'',f.rotation!=='off'?'순환매 '+f.rotation:'',f.tomato&&f.threshold!==null?'토마토 '+f.threshold+'% · '+f.floor+'건 이상':''].filter(Boolean);
}
export function withUnionEvidence(r:UnionRow,ind:IndicatorEvidence,tomato:Map<string,UnionRow>|null,rot:RotationSnapshot|null=null):UnionRow{
 const i=identity(r,ind.items.get(r.code)),extras={...r.extras};
 // Do not synthesize a scanner match, diagnostic status or historical last-GC date.
 if(i){for(const [k,v] of Object.entries(i.values))if(extras[k]==null&&v!==null)extras[k]=v;
  for(const [k,def] of Object.entries(GC)){const v=gc(r,i,k);if(extras[def[0]]==null&&v!==null)extras[def[0]]=v;}
  for(const k of ['ma50','ma60','ma112','ma224']){const v=trend(r,i,k);if(extras[k+'_cross']==null&&v!==null)extras[k+'_cross']=v;}}
 // Tomato evidence is taken from the same stock/day/close and selected sample floor.
 const t=tomato?.get(r.code);
 {for(const k of ['r159_pattern_n_10d','r159_pattern_up_10d','r159_pattern_label_10d','r159_pattern_signal_days_10d_json']){delete extras[k];if(t?.day===r.day&&t.close===r.close&&t.extras[k]!=null)extras[k]=t.extras[k];}}
 if(rot?.meta.status==='READY'&&rot.meta.day===r.day){const matches=rotationMatches(rot,r.day,r.code,r.close);extras.rotation_search_v1=matches;extras.rotation_search_status=matches.length?'MATCHED':rot.rows.some(x=>x.code===r.code)?'PRICE_MISMATCH':'NOT_LISTED';}
 return {...r,extras};
}
