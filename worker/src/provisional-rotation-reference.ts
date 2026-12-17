import {archivedRotationSnapshot,priorRotationMatch,type PriorRotationEvidence,type RotationSnapshot} from '../../web/src/rotation-search.ts';
type Reader={execute:(cmd:{sql:string;args:string[]})=>Promise<{rows:Record<string,unknown>[]}>};
type RecordProof={receipt_day:string;source_observed_at:string;recorded_at:string;source_sha256:string};
type Archive={snapshot:RotationSnapshot;proof:RecordProof};
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
/** One bounded receipt query per result page. No per-stock SQL, no new KIS call,
 * no writes. Only exact reference day receipts actually recorded by cutoff. */
export async function readPriorRotation(db:Reader,reference:string,day:string,cutoff:string):Promise<Archive|null>{
 try{
  const a=await db.execute({sql:'SELECT receipt_day,source_observed_at,recorded_at,payload_json,payload_sha256 FROM blue_rotation_observations_v1 WHERE receipt_day>=? AND receipt_day<=? ORDER BY receipt_day ASC LIMIT 9',args:[reference,day]});
  if(a.rows.length>8)return null;
  for(const row of a.rows){
   if(typeof row.payload_json!=='string'||row.payload_json.length>350000||typeof row.payload_sha256!=='string'||await digest(row.payload_json)!==row.payload_sha256)return null;
   const payload=JSON.parse(row.payload_json);
   if(payload?.day!==reference)continue;
   const proof={receipt_day:String(row.receipt_day),source_observed_at:String(row.source_observed_at),recorded_at:String(row.recorded_at),source_sha256:row.payload_sha256};
   const snapshot=archivedRotationSnapshot(payload,proof,reference,cutoff);
   if(snapshot.meta.status==='READY')return {snapshot,proof};
  }
 }catch{/* optional observation, never break the primary search */}
 return null;
}
export function priorRotationEvidence(archive:Archive|null,reference:string,code:string,market:string,close:number|null,observedAt:string):PriorRotationEvidence{
 return archive?priorRotationMatch(archive.snapshot,archive.proof,reference,code,market,close,observedAt):{basis:'ARCHIVED_REFERENCE_V1',status:'UNAVAILABLE',reference_day:reference,rows:[]};
}
