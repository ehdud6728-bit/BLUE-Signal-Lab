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
export async function fetchW03(api:string,o:UnionOptions,signal:AbortSignal,progress:(s:string)=>void){
 const read=async(p:URLSearchParams,requestSignal=signal)=>{
  for(let attempt=0;attempt<2;attempt++){
   if(requestSignal.aborted)throw Error('조회 취소');
   const r=await fetch(api+'/api/research/w03?'+p,{credentials:'include',cache:'no-store',signal:requestSignal});
   if(r.ok)return r.json();
   const body=await r.json().catch(()=>null);
   const code=typeof body?.reason==='string'&&/^(G147_[A-Z_]+|W03_STORAGE_READ_FAILED)$/.test(body.reason)?body.reason:typeof body?.error==='string'&&/^(GATEWAY_API_UNAVAILABLE|GATEWAY_UNEXPECTED_RESPONSE|ACCESS_REQUIRED_API_[A-Z0-9_]+|G80_OVERLAY_NOT_COLLECTED|W03_RESEARCH_UNAVAILABLE)$/.test(body.error)?body.error:'';
   const retryable=[429,502,503,504].includes(r.status)&&(!code||['GATEWAY_API_UNAVAILABLE','GATEWAY_UNEXPECTED_RESPONSE','W03_STORAGE_READ_FAILED','W03_RESEARCH_UNAVAILABLE'].includes(code));
   if(attempt===0&&retryable&&p.get('phase')==='check'){await new Promise(resolve=>setTimeout(resolve,250));continue}
   const stage=p.get('phase')==='check'?'과거 이력 검증':'후보 원장 조회';
   const pair=p.get('pairs')?.split(':')[0];
   throw Error('W03 '+stage+' 실패 · HTTP '+r.status+(code?' · '+code:'')+(pair?' · 종목 '+pair:''));
  }
  throw Error('W03 조회 실패');
 };
 const params=new URLSearchParams({day:o.day,phase:'seed',min_amount_eok:String(o.amount)});
 progress('W03 두 점선 수렴 후보 확인');
 const s=await read(params);
 const identity=(v:any)=>v?.storage==='TURSO'&&v.basis==='G147_W03_CAUSAL_V1'&&v.status==='READY'&&v.day===o.day&&v.min_amount_eok===o.amount&&sha(v.overlay_sha256)&&count(v.observed)&&v.observed>=1700&&count(v.eligible)&&v.eligible<=v.observed&&Array.isArray(v.items);
 need(identity(s)&&s.phase==='seed'&&Array.isArray(s.eligible_anchors)&&s.eligible_anchors.length===s.eligible&&s.eligible_anchors.every((v:any,i:number)=>Array.isArray(v)&&v.length===2&&validCode(v[0])&&num(v[1])&&Number.isSafeInteger(v[1])&&v[1]>0&&(i===0||v[0]>s.eligible_anchors[i-1][0])));
 const eligibleAnchors=new Map<string,number>(s.eligible_anchors);
 const expected=new Map<string,number>();
 for(const x of s.items){need(x&&validCode(x.code)&&eligibleAnchors.get(x.code)===x.close&&!expected.has(x.code)&&num(x.close)&&Number.isSafeInteger(x.close)&&x.close>0);expected.set(x.code,x.close);}
 need(expected.size<=s.eligible);
 const audit:W03Audit={observed:s.observed,eligible:s.eligible,seeds:expected.size,unknown:new Set(),rejected:new Set(),eligibleAnchors,proof:s.overlay_sha256,historyProof:null};
 const pairs=[...expected.entries()],rows:UnionRow[]=[];
 progress('W03 전체 이력 확인 0/'+pairs.length+' · 4개 병렬');
 const responses=await mapW03Four(pairs,signal,([c,p],requestSignal)=>read(new URLSearchParams({day:o.day,phase:'check',min_amount_eok:String(o.amount),proof:audit.proof,pairs:c+':'+p}),requestSignal),(done,total)=>progress('W03 전체 이력 확인 '+done+'/'+total+' · 4개 병렬'));
 for(let i=0;i<pairs.length;i++){
  const chunk=[pairs[i]],wanted=new Map(chunk),v=responses[i];
  need(identity(v)&&v.phase==='check'&&v.observed===audit.observed&&v.eligible===audit.eligible&&v.overlay_sha256===audit.proof&&sha(v.history_proof)&&(audit.historyProof===null||audit.historyProof===v.history_proof)&&v.items.length===chunk.length);
  audit.historyProof=v.history_proof;
  for(const x of v.items){
   need(x&&validCode(x.code)&&wanted.get(x.code)===x.close);
   wanted.delete(x.code);
   if(x.verdict==='UNKNOWN'){need(typeof x.reason==='string'&&x.reason.startsWith('HISTORY_')||x.reason==='LINE_PARITY_FAILED');audit.unknown.add(x.code);continue;}
   if(x.verdict==='NO_MATCH'){audit.rejected.add(x.code);continue;}
   const raw=x.g80_overlay;
   need(x.verdict==='MATCH'&&num(x.amount)&&Number.isSafeInteger(x.amount)&&x.amount>=o.amount*100000000&&['KOSPI','KOSDAQ'].includes(x.market)&&typeof x.name==='string'&&num(x.ema)&&x.ema>0&&num(x.blue)&&x.blue>0&&raw?.code===x.code&&Array.isArray(raw.bars)&&g80MatchingBars(raw,o.day,x.close,raw.bars).length===11&&raw.bars[10].green===x.ema&&raw.bars[10].blue===x.blue&&w03MetricsValid(x.metrics,o.day)&&Math.abs(x.metrics.gap-Math.abs(x.blue/raw.bars[10].legacy-1)*100)<1e-7&&(x.name_asof===undefined||dayOK(x.name_asof)));
   rows.push({code:x.code,name:x.name||x.code,day:o.day,close:x.close,amount:x.amount,sources:['w03'],signals:[],extras:{},ema:x.ema,blue:x.blue,overlay:raw,nameAsOf:x.name_asof,w03:x.metrics});
  }
  need(wanted.size===0);
 }
 need(rows.length+audit.unknown.size+audit.rejected.size===audit.seeds);
 return {rows,audit};
}
