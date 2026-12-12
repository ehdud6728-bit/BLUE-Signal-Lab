/** G145: exact event trigger + independently stored OHLC cloud sequence. */
import {cloudOrder,type CloudPoint,type SequenceMode} from './cloud-sequence.ts';
import {g80MatchingBars,type G80Bar} from './g80-mini-overlay.ts';
import {watermelonObservation,type WatermelonPoint} from './watermelon-state.ts';
import type {UnionRow} from './search-union.ts';
type Evidence=Map<string,'prior'|'same'|'other'|null>;
type ActiveMode=Exclude<SequenceMode,'all'>;
const key=(r:UnionRow)=>r.day+':'+r.code+':'+r.close;
function archivedBars(row:UnionRow):G80Bar[]|null{
 const raw=(row.overlay??(row.extras.g80_overlay_status==='READY'?row.extras.g80_overlay_v1:null)) as {code?:string;bars?:G80Bar[]}|null;
 if(!raw||raw.code!==row.code||!Array.isArray(raw.bars)||g80MatchingBars(raw,row.day,row.close,raw.bars).length!==11)return null;
 return raw.bars;
}
export function sequenceTrigger(row:UnionRow,mode:ActiveMode):boolean|null{
 const bars=archivedBars(row);
 if(!bars)return null;
 const points=bars.map(b=>[b.c,b.blue,b.green] as WatermelonPoint);
 return watermelonObservation(points,mode.endsWith('_red')?'upper_red':'lower_red').on;
}
export function sequenceDecision(row:UnionRow,mode:SequenceMode,evidence:Evidence|null):boolean|null{
 if(mode==='all')return true;
 const trigger=sequenceTrigger(row,mode);
 if(trigger!==true)return trigger;
 const order=evidence?.get(key(row));
 if(order==null)return null;
 return order===(mode.startsWith('prior_')?'prior':'same');
}
function checkPoints(row:UnionRow,points:unknown):'prior'|'same'|'other'|null{
 if(!Array.isArray(points)||points.length!==22)return null;
 const bars=archivedBars(row);
 if(!bars)return null;
 const p=points as CloudPoint[];
 if(p.at(-1)?.t!==row.day||p.at(-1)?.c!==row.close||g80MatchingBars({day:row.day,close:row.close,bars},row.day,row.close,p).length!==11)return null;
 return cloudOrder(p);
}
export async function fetchSequenceEvidence(api:string,day:string,rows:UnionRow[],mode:ActiveMode,signal:AbortSignal,progress:(done:number,total:number)=>void=()=>{}):Promise<Evidence>{
 const candidates=rows.filter(r=>sequenceTrigger(r,mode)===true);
 if(candidates.some(r=>r.day!==day||! /^[0-9A-Z]{6}$/.test(r.code)||!Number.isSafeInteger(r.close)||r.close<=0)||new Set(candidates.map(r=>r.code)).size!==candidates.length)throw Error('구름대 후보 범위 오류');
 const out:Evidence=new Map();let proof:string|null=null;
 progress(0,candidates.length);
 for(let i=0;i<candidates.length;i+=40){
  if(signal.aborted)throw Error('조회 취소');
  const chunk=candidates.slice(i,i+40);
  const p=new URLSearchParams({day,pairs:chunk.map(r=>r.code+':'+r.close).join(',')});
  const res=await fetch(api+'/api/eod/cloud-sequence?'+p,{credentials:'include',cache:'no-store',signal});
  if(!res.ok)throw Error('구름대 이력 조회 실패');
  const v=await res.json();
  if(v?.storage!=='TURSO'||v.day!==day||!Array.isArray(v.items))throw Error('구름대 응답 범위 오류');
  if(v.status==='NOT_AVAILABLE'&&v.items.length===0&&v.reason==='CLOUD_HISTORY_NOT_VERIFIED'){
   if(proof!==null)throw Error('구름대 원장 변경');
   return new Map();
  }
  if(v.status!=='READY'||v.basis!=='G145_STORED_SESSIONS_CLOUD_9_26_52_SHIFT25'||typeof v.proof!=='string'||! /^[a-f0-9]{64}$/.test(v.proof)||v.items.length!==chunk.length||(proof!==null&&proof!==v.proof))throw Error('구름대 원장 검증 실패');
  proof=v.proof;
  const expected=new Map(chunk.map(r=>[r.code,r]));
  for(const item of v.items){
   const row=expected.get(item?.code);
   if(!row||item.baseline!==row.close)throw Error('구름대 종목/종가 불일치');
   expected.delete(row.code);
   out.set(key(row),checkPoints(row,item.points));
  }
  if(expected.size)throw Error('구름대 응답 누락');
  progress(Math.min(i+40,candidates.length),candidates.length);
 }
 return out;
}
