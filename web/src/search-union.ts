import {fetchW03,type W03Audit} from './w03-source.ts';
import type {W03Metrics} from './w03-research.ts';
import {g80MatchingBars,g80Prior} from './g80-mini-overlay.ts';
/** G140: collect complete, immutable same-day source pages before OR/union. */
import {responseMatchesSearchScope} from './search-date-scope.ts';
import {watermelonFlags,watermelonObservation,WATERMELON_COLORS,WATERMELON_STATES,type WatermelonColor,type WatermelonState,type WatermelonPoint} from './watermelon-state.ts';
export const CORE_SEARCH_KINDS=['technical','blue','watermelon','ema112'] as const;
export const SEARCH_KINDS=[...CORE_SEARCH_KINDS,'w03'] as const;
export type SearchKind=typeof SEARCH_KINDS[number];
export const SEARCH_LABELS:Record<SearchKind,string>={technical:'기존 기술 검색',blue:'파란점선',watermelon:'수박지표',ema112:'EMA112 근접',w03:'두 점선 수렴 연구'};
export type UnionOptions={day:string;amount:number;kinds:SearchKind[];signals:string[];logic:string;emaRange:string;rising:boolean;blueState:WatermelonState;waterColor:WatermelonColor;waterState:WatermelonState;patternFloor?:number;evidenceOnly?:boolean};
export type UnionRow={code:string;name:string;day:string;close:number;amount:number|null;sources:SearchKind[];signals:string[];extras:Record<string,unknown>;ema?:number;blue?:number;gap?:number;overlay?:unknown;nameAsOf?:string;w03?:W03Metrics};
type SourcePage={total:number;proof:string;observed:number;eligible:number|null;items:UnionRow[]};
type ReadPage=(kind:SearchKind,page:number,signal:AbortSignal)=>Promise<SourcePage>;
export const BATCH=100;
const hash=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const validCode=(x:unknown):x is string=>typeof x==='string'&&/^[0-9A-Z]{6}$/.test(x);
const num=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const count=(x:unknown):x is number=>num(x)&&Number.isSafeInteger(x)&&x>=0&&x<=10000;
const check=(x:unknown,msg:string)=>{if(!x)throw Error(msg)};
export function toggleKind(old:SearchKind[],k:SearchKind):SearchKind[]{
 const next=old.includes(k)?old.filter(x=>x!==k):[...old,k];return next.length?SEARCH_KINDS.filter(x=>next.includes(x)):old;
}
export function validateOptions(o:UnionOptions){
 check(/^20\d{2}-\d{2}-\d{2}$/.test(o.day)&&Number.isFinite(Date.parse(o.day))&&new Date(o.day).toISOString().slice(0,10)===o.day,'기준일 오류');
 check(Number.isSafeInteger(o.amount)&&o.amount>=0&&o.amount<=50000,'거래대금은 0~50,000억원 정수');
 check(o.kinds.length>=1&&o.kinds.length<=SEARCH_KINDS.length&&new Set(o.kinds).size===o.kinds.length&&o.kinds.every(k=>SEARCH_KINDS.includes(k)),'검색 유형 오류');
 check(o.patternFloor===undefined||[3,4,5,6,7,8,10,15,20,30].includes(o.patternFloor),'표본 조건 오류');
 check(!o.evidenceOnly||o.kinds.length===1&&o.kinds[0]==='technical'&&o.signals.length===0,'근거 조회 범위 오류');
 check(['5','10','15','20','10-20','30'].includes(o.emaRange)&&WATERMELON_STATES.includes(o.blueState)&&WATERMELON_COLORS.includes(o.waterColor)&&WATERMELON_STATES.includes(o.waterState)&&['any','all'].includes(o.logic),'검색 조건 오류');
}
export function unionRequest(o:UnionOptions,k:SearchKind,page:number){
 if(k==='w03')throw Error('W03 uses a complete seed/check read, not a single API page');
 const p=new URLSearchParams({page:String(page),limit:String(BATCH),min_amount_eok:String(o.amount)});
 if(k==='technical'){p.set('mode','single');p.set('date',o.day);p.set('signals',o.signals.join(','));p.set('logic',o.logic);p.set('sort','recent');p.set('basic','1');p.set('union_proof','1');p.set('g79_overlay',o.evidenceOnly?'0':'1');if(o.patternFloor!==undefined)p.set('min_pattern_n',String(o.patternFloor));return '/api/research/search?'+p;}
 p.set('day',o.day);
 if(k==='ema112'){p.set('range',o.emaRange);p.set('rising',o.rising?'1':'0');return '/api/research/ema112?'+p;}
 p.set('color',k==='blue'?'lower_red':o.waterColor);p.set('state',k==='blue'?o.blueState:o.waterState);return '/api/research/watermelon-state?'+p;
}
export function decodeUnionPage(v:any,o:UnionOptions,k:SearchKind,page:number):SourcePage{
 if(k==='w03')throw Error('W03 response must use its dedicated verified reader');
 const invalid=SEARCH_LABELS[k]+' 응답 범위/데이터 검증 실패';
 check(v&&v.storage==='TURSO'&&v.page===page&&v.limit===BATCH&&count(v.total)&&Array.isArray(v.items)&&v.items.length===Math.min(BATCH,Math.max(0,v.total-(page-1)*BATCH)),invalid);
 const technical=k==='technical';
 let observed:number,eligible:number|null,proof:string;
 if(technical){
  check(v.data_status==='AVAILABLE'&&v.basic===true&&v.q===''&&v.sort==='recent'&&responseMatchesSearchScope(v,{mode:'single',start:o.day,end:o.day})&&v.daily_counts.length===1&&hash(v.union_source_sha256),invalid);
  observed=v.daily_counts[0].observed_stocks;eligible=null;proof=v.union_source_sha256;
  check(count(observed)&&count(v.daily_counts[0].matched_stocks)&&v.total<=v.daily_counts[0].matched_stocks&&v.daily_counts[0].matched_stocks<=observed,invalid);
 }else{
  check(v.status==='READY'&&v.day===o.day&&v.min_amount_eok===o.amount&&hash(v.overlay_sha256)&&count(v.observed)&&count(v.eligible)&&v.total<=v.eligible&&v.eligible<=v.observed,invalid);
  observed=v.observed;eligible=v.eligible;proof=v.overlay_sha256;
  if(k==='ema112')check(v.basis==='G80_OVERLAY_V1'&&v.range===o.emaRange&&v.rising===o.rising,invalid);
  else check(v.basis==='G111_CANDIDATE_G80_V1'&&v.color===(k==='blue'?'lower_red':o.waterColor)&&v.state===(k==='blue'?o.blueState:o.waterState),invalid);
 }
 const seen=new Set<string>();
 const items=v.items.map((x:any):UnionRow=>{
  check(x&&validCode(x.code)&&!seen.has(x.code),invalid);seen.add(x.code);
  const close=technical?x.close_price:x.close;
  check(num(close)&&close>0,invalid);
  let amount:number|null=null;
  let extras:Record<string,unknown>={},signals:string[]=[];
  if(technical){
   check(x.day===o.day&&Array.isArray(x.signals)&&x.signals.every((s:unknown)=>typeof s==='string')&&x.extras&&typeof x.extras==='object'&&!Array.isArray(x.extras),invalid);
   const raw=x.extras.traded_amount_krw;
   amount=raw===null||raw===undefined||raw===''?null:Number(raw);
   check(amount===null?o.amount===0:num(amount)&&amount>=o.amount*100000000,invalid);
   extras=x.extras;signals=x.signals;
   // Confirm requested signals, including the legacy BLUE→BB alias.
   const normalized=(s:string)=>s.trim().toUpperCase().replace(/^BLUE/,'BB');
   const want=o.signals.map(normalized),have=signals.map(normalized);
   if(want.length)check(o.logic==='all'?want.every(s=>have.includes(s)):want.some(s=>have.includes(s)),invalid);
  }else{
   amount=x.amount;check(num(amount)&&amount>=o.amount*100000000&&['KOSPI','KOSDAQ'].includes(x.market)&&typeof x.name==='string'&&num(x.ema)&&x.ema>0,invalid);
  }
  const r:UnionRow={code:x.code,name:typeof x.name==='string'&&x.name?x.name:x.code,day:o.day,close,amount,sources:[k],signals,extras};
  if(!technical){
   if(x.name_asof!==undefined){check(typeof x.name_asof==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x.name_asof)&&Number.isFinite(Date.parse(x.name_asof))&&new Date(x.name_asof).toISOString().slice(0,10)===x.name_asof,invalid);r.nameAsOf=x.name_asof;}
   if(x.g80_overlay!==undefined){
    const raw=x.g80_overlay;
    check(raw?.code===x.code&&Array.isArray(raw.bars)&&g80MatchingBars(raw,o.day,close,raw.bars).length===11&&raw.bars[10].green===x.ema&&(k==='ema112'||raw.bars[10].blue===x.blue),invalid);
    r.overlay=raw;
   }
  }
  if(k==='ema112'){
   const max=o.emaRange==='10-20'?20:Number(o.emaRange);
   check(num(x.gap)&&x.ema>close&&Math.abs(x.gap-100*(close/x.ema-1))<1e-8&&x.gap>=-max-1e-9&&(o.emaRange!=='10-20'||x.gap< -10-1e-9)&&typeof x.rising==='boolean'&&typeof x.approaching==='boolean'&&num(x.priceChange5)&&(!o.rising||x.rising),invalid);
   r.ema=x.ema;r.gap=x.gap;
  }else if(!technical){
   const color=k==='blue'?'lower_red':o.waterColor,state=k==='blue'?o.blueState:o.waterState;
   const points=x.points as WatermelonPoint[],obs=watermelonObservation(points,color),f=watermelonFlags(points[10]);
   check(points[10][0]===close&&points[10][1]===x.blue&&points[10][2]===x.ema&&obs[state]&&WATERMELON_STATES.every(s=>obs[s]===x.observation?.[s])&&WATERMELON_COLORS.every(c=>f[c]===x.flags?.[c]),invalid);
   r.ema=x.ema;r.blue=x.blue;
  }
  return r;
 });
 return {total:v.total,proof,observed,eligible,items};
}
export function mergeUnion(groups:UnionRow[][]):UnionRow[]{
 const map=new Map<string,UnionRow>();
 for(const group of groups)for(const r of group){
  const old=map.get(r.code);
  if(!old){map.set(r.code,{...r,sources:[...r.sources]});continue}
  check(old.day===r.day&&old.close===r.close&&(old.amount===null||r.amount===null||old.amount===r.amount)&&(old.ema===undefined||r.ema===undefined||old.ema===r.ema)&&(old.blue===undefined||r.blue===undefined||old.blue===r.blue)&&!r.sources.some(k=>old.sources.includes(k)),'동일 종목의 기준일·종가·거래대금·지표 또는 출처 불일치: '+r.code);
  const technical=r.sources.includes('technical');
  map.set(r.code,{...old,name:old.name===old.code?r.name:old.name,amount:old.amount??r.amount,ema:old.ema??r.ema,blue:old.blue??r.blue,gap:old.gap??r.gap,w03:old.w03??r.w03,overlay:old.overlay??r.overlay,nameAsOf:old.name===old.code?r.nameAsOf:old.nameAsOf,sources:SEARCH_KINDS.filter(k=>old.sources.includes(k)||r.sources.includes(k)),signals:technical?r.signals:old.signals,extras:technical?r.extras:old.extras});
 }
 return [...map.values()].sort((a,b)=>(b.amount??-1)-(a.amount??-1)||a.code.localeCompare(b.code));
}
export function unionCardExtras(r:UnionRow):Record<string,unknown>{
 const extras={...r.extras};
 if(r.w03)extras.g147_w03_observation=r.w03;
 if(r.amount!==null)extras.traded_amount_krw=r.amount;
 if(r.overlay){const prior=g80Prior(r.overlay,r.day,r.close,extras.observed_discovery_candles_v1);if(prior.length===11&&g80MatchingBars(r.overlay,r.day,r.close,prior).length===11){extras.g80_overlay_v1=r.overlay;extras.g80_overlay_status='READY';extras.observed_discovery_candles_v1=prior;}}
 return extras;
}
export async function collectUnion(o:UnionOptions,read:ReadPage,signal:AbortSignal,progress:(s:string)=>void=()=>{}){
 validateOptions(o);
 const counts:Partial<Record<SearchKind,number>>={},proofs:Partial<Record<SearchKind,{proof:string;observed:number;eligible:number|null}>>={};
 const groups:UnionRow[][]=[];
 // Sequential sources, bounded page batches; avoid flooding the API/DB.
 for(const k of SEARCH_KINDS.filter(k=>o.kinds.includes(k))){
  const seen=new Set<string>(),rows:UnionRow[]=[];
  let first:SourcePage|null=null;
  for(let p=1;;p++){
   if(signal.aborted)throw Error('조회 취소');
   progress(SEARCH_LABELS[k]+' '+p+'페이지 조회');
   const cur=await read(k,p,signal);
   if(!first){first=cur;check(count(cur.total)&&hash(cur.proof)&&count(cur.observed),SEARCH_LABELS[k]+' 원장 범위 오류');}
   check(cur.total===first.total&&cur.proof===first.proof&&cur.observed===first.observed&&cur.eligible===first.eligible&&cur.items.length===Math.min(BATCH,Math.max(0,first.total-(p-1)*BATCH)),SEARCH_LABELS[k]+' 조회 중 원장 변경 또는 페이지 누락');
   for(const row of cur.items){check(!seen.has(row.code)&&row.day===o.day&&row.sources.length===1&&row.sources[0]===k,SEARCH_LABELS[k]+' 중복 또는 날짜 오류');seen.add(row.code);rows.push(row);}
   if(p*BATCH>=first.total)break;
  }
  check(first&&rows.length===first.total,SEARCH_LABELS[k]+' 전체 결과 불일치');
  if(!first)throw Error('조회 실패');
  counts[k]=rows.length;proofs[k]={proof:first.proof,observed:first.observed,eligible:first.eligible};groups.push(rows);
 }
 const independent=Object.entries(proofs).filter(([k])=>k!=='technical').map(([,v])=>v);
 check(independent.every(v=>v.proof===independent[0].proof&&v.observed===independent[0].observed&&v.eligible===independent[0].eligible),'독립 검색 G80 원장 불일치');
 // Technical and G80 have separately audited universes; their counts need not coincide.
 if(signal.aborted)throw Error('조회 취소');
 return {rows:mergeUnion(groups),counts,proofs};
}
export async function fetchUnion(api:string,o:UnionOptions,signal:AbortSignal,progress:(s:string)=>void){
 validateOptions(o);
 const ordinary:ReadPage=async(k,page,s)=>{
  const r=await fetch(api+unionRequest(o,k,page),{credentials:'include',cache:'no-store',signal:s});
  if(r.status===409)throw Error(SEARCH_LABELS[k]+' · 해당일 미수집/검증 불완전');
  if(!r.ok)throw Error(SEARCH_LABELS[k]+' HTTP '+r.status);
  return decodeUnionPage(await r.json(),o,k,page);
 };
 const coreKinds=o.kinds.filter(k=>k!=='w03');
 const core=coreKinds.length?await collectUnion({...o,kinds:coreKinds},ordinary,signal,progress):null;
 if(!o.kinds.includes('w03')){
  if(!core)throw Error('검색 유형 오류');
  return {...core,w03Audit:null as W03Audit|null,w03Failure:null as string|null};
 }
 // W03 has its own request budget. An unavailable W03 never invalidates the
 // verified core sources, nor gets represented as zero matches.
 const ctrl=new AbortController(),abort=()=>ctrl.abort();
 if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(()=>ctrl.abort(),90000);
 let w03:Awaited<ReturnType<typeof fetchW03>>;
 try{w03=await fetchW03(api,o,ctrl.signal,progress)}
 catch(e){
  if(signal.aborted||!core)throw e;
  return {...core,w03Audit:null as W03Audit|null,w03Failure:ctrl.signal.aborted?'W03 확인 시간 초과':e instanceof Error?e.message:'W03 조회 실패'};
 }finally{clearTimeout(timer);signal.removeEventListener('abort',abort);ctrl.abort()}
 const {rows,audit}=w03;
 const part=await collectUnion({...o,kinds:['w03']},async(_k,page)=>({total:rows.length,proof:audit.proof,observed:audit.observed,eligible:audit.eligible,items:rows.slice((page-1)*BATCH,page*BATCH)}),signal,progress);
 if(!core)return {...part,w03Audit:audit,w03Failure:null as string|null};
 const independent=Object.entries(core.proofs).filter(([k])=>k!=='technical').map(([,v])=>v);
 check(independent.every(v=>v.proof===audit.proof&&v.observed===audit.observed&&v.eligible===audit.eligible),'독립 검색 G80 원장 불일치');
 return {rows:mergeUnion([core.rows,part.rows]),counts:{...core.counts,...part.counts},proofs:{...core.proofs,...part.proofs},w03Audit:audit,w03Failure:null as string|null};
}

/** Period results retain the original per-day source proofs and discovery identity. */
export const UNION_PERIOD_MAX_DAYS=62;
export type UnionPeriod={start:string;end:string;storedDays:string[]};
export type UnionDayResult=Awaited<ReturnType<typeof fetchUnion>>;
export type UnionPeriodResult=UnionDayResult&{byDay:Map<string,UnionDayResult>;requestedDays:string[];unlistedDays:string[];failedDays:{day:string;reason:string}[];partialDays:string[]};
const exactDay=(d:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function unionPeriodDates(p:UnionPeriod){
 check(exactDay(p.start)&&exactDay(p.end)&&p.start<=p.end,'기간 시작일/종료일 오류');
 const length=(Date.parse(p.end)-Date.parse(p.start))/86400000+1;
 check(length<=UNION_PERIOD_MAX_DAYS,'통합 기간 검색은 한 번에 최대 62일입니다. 기간을 나누어 조회하세요.');
 check(p.storedDays.every(exactDay)&&new Set(p.storedDays).size===p.storedDays.length,'저장 거래일 목록 오류');
 const set=new Set(p.storedDays),requestedDays:string[]=[],unlistedDays:string[]=[];
 for(let i=0;i<length;i++){
  const day=new Date(Date.parse(p.start)+86400000*i).toISOString().slice(0,10);
  (set.has(day)?requestedDays:unlistedDays).push(day);
 }
 return {requestedDays,unlistedDays};
}
/** EOD manifest is only a hint: independent G80/W03 and technical archives can differ.
 * Probe every weekday and any explicitly stored weekend. Never assert an
 * unlisted weekday is closed, missing or has zero matches without reading it.
 */
export function unionPeriodProbeDates(p:UnionPeriod){
 const {requestedDays,unlistedDays}=unionPeriodDates(p);
 const probe=[...requestedDays,...unlistedDays.filter(d=>{const n=new Date(d+'T00:00:00Z').getUTCDay();return n!==0&&n!==6})].sort();
 return {requestedDays:probe,unlistedDays};
}
export async function collectUnionPeriod(o:UnionOptions,p:UnionPeriod,read:(o:UnionOptions,signal:AbortSignal,progress:(s:string)=>void)=>Promise<UnionDayResult>,signal:AbortSignal,progress:(s:string)=>void=()=>{}):Promise<UnionPeriodResult>{
 const {requestedDays,unlistedDays}=unionPeriodProbeDates(p);
 validateOptions({...o,day:p.start});
 const byDay=new Map<string,UnionDayResult>(),failedDays:{day:string;reason:string}[]=[],partialDays:string[]=[];
 const rows:UnionRow[]=[],counts:Partial<Record<SearchKind,number>>={};
 for(const [i,day] of requestedDays.entries()){
  if(signal.aborted)throw Error('조회 취소');
  const prefix=day+' ('+(i+1)+'/'+requestedDays.length+') · ';
  progress(prefix+'원장 조회');
  try{
   const r=await read({...o,day},signal,s=>progress(prefix+s));
   if(signal.aborted)throw Error('조회 취소');
   check(r.rows.every(x=>x.day===day)&&new Set(r.rows.map(x=>x.code)).size===r.rows.length,'날짜/종목 중복 오류');
   byDay.set(day,r);rows.push(...r.rows);
   if(r.w03Failure)partialDays.push(day);
   for(const k of o.kinds){const n=r.counts[k];if(n!==undefined)counts[k]=(counts[k]??0)+n}
  }catch(e){if(signal.aborted)throw e;failedDays.push({day,reason:e instanceof Error?e.message:'원장 조회 실패'})}
 }
 if(signal.aborted)throw Error('조회 취소');
 rows.sort((a,b)=>(b.amount??-1)-(a.amount??-1)||b.day.localeCompare(a.day)||a.code.localeCompare(b.code));
 return {rows,counts,proofs:{},w03Audit:null,w03Failure:null,byDay,requestedDays,unlistedDays,failedDays,partialDays};
}
export async function fetchUnionPeriod(api:string,o:UnionOptions,p:UnionPeriod|undefined,signal:AbortSignal,progress:(s:string)=>void):Promise<UnionPeriodResult>{
 if(p)return collectUnionPeriod(o,p,(q,s,f)=>fetchUnion(api,q,s,f),signal,progress);
 const r=await fetchUnion(api,o,signal,progress);
 return {...r,byDay:new Map([[o.day,r]]),requestedDays:[o.day],unlistedDays:[],failedDays:[],partialDays:r.w03Failure?[o.day]:[]};
}
