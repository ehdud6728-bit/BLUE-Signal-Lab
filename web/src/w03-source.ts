import {validateW03Stored,w03Sha} from './w03-snapshot.ts';
import {g80MatchingBars} from './g80-mini-overlay.ts';
import {w03Matches,type W03Metrics,type W03Preset} from './w03-research.ts';
import type {UnionOptions,UnionRow} from './search-union.ts';
export type W03Audit={observed:number;eligible:number;seeds:number;unknown:Set<string>;rejected:Set<string>;eligibleAnchors:Map<string,number>;proof:string;historyProof:string|null};
const validCode=(x:unknown):x is string=>typeof x==='string'&&/^[0-9A-Z]{6}$/.test(x);
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const num=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const count=(x:unknown):x is number=>num(x)&&Number.isSafeInteger(x)&&x>=0&&x<=10000;
const dayOK=(x:unknown):x is string=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const need=(x:unknown)=>{if(!x)throw Error('W03 응답 범위 또는 연구 근거 검증 실패')};
export function w03MetricsValid(m:any,day:string):m is W03Metrics{
 return !!m&&Array.isArray(m.lanes)&&m.lanes.length>=1&&m.lanes.length<=2&&new Set(m.lanes).size===m.lanes.length&&m.lanes.every((x:unknown)=>x==='new'||x==='old')&&
 (m.lanes.includes('new')?dayOK(m.anchorNew)&&m.anchorNew<day:m.anchorNew===null)&&(m.lanes.includes('old')?dayOK(m.anchorOld)&&m.anchorOld<day:m.anchorOld===null)&&
 num(m.gap)&&m.gap>=0&&m.gap<=1&&num(m.relativeAmount)&&m.relativeAmount>=1&&num(m.rise61)&&m.rise61>=0&&
 (m.timeRatio===null||num(m.timeRatio)&&m.timeRatio>0)&&(m.priceRatio===null||num(m.priceRatio))&&
 (m.lanes.includes('new')?['STRICT','NOT_STRICT'].includes(m.shape):m.shape==='OLD_ONLY');
}
export function w03Filter(row:UnionRow,preset:'all'|W03Preset,audit:W03Audit|null):boolean|null{
 if(preset==='all')return true;
 if(row.w03)return w03Matches(row.w03,preset);
 if(!audit||audit.unknown.has(row.code)||audit.eligibleAnchors.get(row.code)!==row.close)return null;
 return false;
}
export const W03_PARALLEL=4;
export async function mapW03Four<T,R>(items:T[],signal:AbortSignal,fn:(item:T,signal:AbortSignal)=>Promise<R>,progress:(done:number,total:number)=>void){
 const ctrl=new AbortController(),abort=()=>ctrl.abort();
 if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
 const output:R[]=new Array(items.length);let next=0,done=0;
 try{
  await Promise.all(Array.from({length:Math.min(W03_PARALLEL,items.length)},async()=>{
   while(!ctrl.signal.aborted){
    const i=next++;if(i>=items.length)return;
    try{output[i]=await fn(items[i],ctrl.signal);if(ctrl.signal.aborted)throw Error('조회 취소');progress(++done,items.length)}
    catch(e){ctrl.abort();throw e}
   }
  }));
  if(ctrl.signal.aborted)throw Error('조회 취소');
  need(done===items.length);
  return output;
 }finally{ctrl.abort();signal.removeEventListener('abort',abort)}
}
/** Read the precomputed W03 day once. No online historical calculation or fallback. */
export function decodeW03Snapshot(v:any,o:UnionOptions){
 need(v?.storage==='TURSO'&&v.status==='READY'&&typeof v.proof==='string'&&w03Sha(v.proof));
 const p=validateW03Stored(v.snapshot,o.day),items=p.items.filter(x=>x.amount>=o.amount*100000000);
 const audit:W03Audit={observed:p.observed,eligible:p.eligible,seeds:items.length,unknown:new Set(),rejected:new Set(),eligibleAnchors:new Map(p.eligible_anchors),proof:p.overlay_sha256,historyProof:p.input_sha256};
 const rows:UnionRow[]=[];
 for(const x of items){
  if(x.verdict==='UNKNOWN'){audit.unknown.add(x.code);continue}
  if(x.verdict==='NO_MATCH'){audit.rejected.add(x.code);continue}
  need(w03MetricsValid(x.metrics,o.day));
  rows.push({code:x.code,name:x.name||x.code,day:o.day,close:x.close,amount:x.amount,sources:['w03'],signals:[],extras:{},ema:x.ema,blue:x.blue,overlay:x.g80_overlay,w03:x.metrics});
 }
 need(rows.length+audit.unknown.size+audit.rejected.size===audit.seeds);
 return {rows,audit};
}
export async function fetchW03(api:string,o:UnionOptions,signal:AbortSignal,progress:(s:string)=>void){
 progress('W03 저장된 연구 결과 조회');
 const r=await fetch(api+'/api/research/w03-snapshot?'+new URLSearchParams({day:o.day}),{credentials:'include',cache:'no-store',signal});
 if(r.status===409)throw Error('W03 · 해당일 사전 계산 결과 미수집');
 if(!r.ok)throw Error('W03 저장 원장 조회 실패 · HTTP '+r.status);
 return decodeW03Snapshot(await r.json(),o);
}
