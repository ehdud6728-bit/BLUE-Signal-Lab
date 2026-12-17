/** Search observations reuse the validated rotation receipt. No signal/ranking changes. */
export type RotationFilter='off'|'leader'|'follower'|'either'|'new_entry';
export const ROTATION_FILTERS:readonly RotationFilter[]=['off','leader','follower','either','new_entry'];
export const ROTATION_LABELS:Record<RotationFilter,string>={off:'전체',leader:'대장주 후보',follower:'후발주 후보',either:'대장·후발 후보',new_entry:'신규 개선 업종 후보'};
export type RotationMeta={status:'READY'|'UNAVAILABLE'|'DATE_MISMATCH';day?:string;receipt_day?:string;observed_at_utc?:string;partial?:boolean;exact_benchmark?:boolean};
export type RotationObservation={code:string;close:number;market:string;group_code:string;sector:string;role:'leader'|'follower';entry:'NEW_ENTRY'|'CONTINUING'|'UNKNOWN';rs10:number;momentum:number;r5:number;r10:number;amount_ratio:number|null};
export type RotationSnapshot={meta:RotationMeta;rows:RotationObservation[]};
const validDay=(x:unknown):x is string=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const codeValid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9A-Z]{6}$/.test(x);
const atValid=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const unavailable=():RotationSnapshot=>({meta:{status:'UNAVAILABLE'},rows:[]});
export function rotationSnapshot(payload:unknown,day:string,now:Date):RotationSnapshot{
 const s=payload as any,today=new Date(now.getTime()+32400000).toISOString().slice(0,10);
 if(!s||s.status!=='READY'||s.stale_receipt!==false||s.trend_superseded!==false||s.receipt_day!==today||
   !validDay(s.day)||s.day>today||!atValid(s.observed_at_utc)||Date.parse(s.observed_at_utc)>now.getTime()||
   new Date(Date.parse(s.observed_at_utc)+32400000).toISOString().slice(0,10)!==today||
   (s.latest_trend_day!==undefined&&s.latest_trend_day!==s.day)||
   !['COMPLETE','PARTIAL','NO_IMPROVING_GROUPS'].includes(s.mapping_status)||
   !Array.isArray(s.markets)||s.markets.length!==2)return unavailable();
 if(day!==s.day)return {meta:{status:'DATE_MISMATCH',day:s.day},rows:[]};
 return parseRotationRows(s);
}
// Shared shape validation; callers independently prove receipt freshness or archive time.
function parseRotationRows(s:any):RotationSnapshot{
 if(!Array.isArray(s.markets)||s.markets.length!==2)return unavailable();
 const rows:RotationObservation[]=[],markets=new Set<string>(),keys=new Set<string>(),prices=new Map<string,number>();
 for(const m of s.markets){
  if(!['KOSPI','KOSDAQ'].includes(m?.market)||markets.has(m.market)||!Array.isArray(m.groups)||m.groups.length>12)return unavailable();
  markets.add(m.market);
  for(const g of m.groups){
   if(typeof g?.code!=='string'||!/^\d{4,5}$/.test(g.code)||typeof g.name!=='string'||!g.name||!finite(g.rs10)||!finite(g.momentum)||!['NEW_ENTRY','CONTINUING','UNKNOWN'].includes(g.entry)||!Array.isArray(g.leaders)||!Array.isArray(g.followers)||g.leaders.length>3||g.followers.length>3)return unavailable();
   for(const [role,list] of [['leader',g.leaders],['follower',g.followers]] as const){
    for(const x of list){
     if(!codeValid(x?.code)||!Number.isSafeInteger(x.close)||x.close<=0||!finite(x.r5)||!finite(x.r10)||!(x.amount_ratio===null||finite(x.amount_ratio)&&x.amount_ratio>=0))return unavailable();
     const key=m.market+'/'+g.code+'/'+x.code;
     if(keys.has(key)||prices.has(x.code)&&prices.get(x.code)!==x.close)return unavailable();
     keys.add(key);prices.set(x.code,x.close);
     rows.push({code:x.code,close:x.close,market:m.market,group_code:g.code,sector:g.name,role,entry:g.entry,rs10:g.rs10,momentum:g.momentum,r5:x.r5,r10:x.r10,amount_ratio:x.amount_ratio});
    }
   }
  }
 }
 return {meta:{status:'READY',day:s.day,receipt_day:s.receipt_day,observed_at_utc:s.observed_at_utc,partial:s.mapping_status==='PARTIAL',exact_benchmark:s.reference_basis==='EXACT_BENCHMARK_DATES'},rows};
}
export function rotationMatches(s:RotationSnapshot,day:string,code:string,close:number|null){
 return s.meta.status==='READY'&&s.meta.day===day?s.rows.filter(x=>x.code===code&&x.close===close):[];
}
export function rotationPairs(s:RotationSnapshot,filter:RotationFilter){
 if(s.meta.status!=='READY'||filter==='off')return [];
 const rows=s.rows.filter(x=>filter==='either'||filter==='new_entry'&&x.entry==='NEW_ENTRY'||x.role===filter);
 return [...new Map(rows.map(x=>[x.code+':'+x.close,{code:x.code,close:x.close}])).values()];
}
// Bound parameters; exact discovery close prevents mismatched snapshot identity.
export function rotationSql(s:RotationSnapshot,filter:RotationFilter){
 const pairs=rotationPairs(s,filter);
 return {clause:pairs.length?'('+pairs.map(()=>'(code=? AND close_price=?)').join(' OR ')+')':'0=1',args:pairs.flatMap(x=>[x.code,x.close])};
}

export type PriorRotationEvidence={basis:'ARCHIVED_REFERENCE_V1';status:'MATCHED'|'NOT_LISTED'|'PRICE_OR_MARKET_MISMATCH'|'UNAVAILABLE';reference_day:string;receipt_day?:string;recorded_at?:string;source_observed_at?:string;source_sha256?:string;reference_close?:number;market?:string;partial?:boolean;rows:RotationObservation[]};
/** A frozen previous audited-session reference, never a live signal.
 * The hash of the exact stored payload is independently checked by the caller. */
export function archivedRotationSnapshot(payload:unknown,record:{receipt_day:string;source_observed_at:string;recorded_at:string},reference:string,cutoff:string):RotationSnapshot{
 const s=payload as any;
 if(!validDay(reference)||!atValid(cutoff)||!s||s.schema!=='BLUE_ROTATION_LEADERS_V1'||s.day!==reference||s.signal_status!=='AUDITED'||s.reference_basis!=='EXACT_BENCHMARK_DATES'||
   s.latest_trend_day!==reference||!validDay(s.receipt_day)||s.receipt_day<reference||s.receipt_day!==record.receipt_day||s.observed_at_utc!==record.source_observed_at||
   !atValid(record.source_observed_at)||!atValid(record.recorded_at)||Date.parse(record.source_observed_at)>Date.parse(record.recorded_at)||Date.parse(record.recorded_at)>Date.parse(cutoff)||
   new Date(Date.parse(record.recorded_at)+32400000).toISOString().slice(0,10)!==s.receipt_day||new Date(Date.parse(s.observed_at_utc)+32400000).toISOString().slice(0,10)!==s.receipt_day||
   !['COMPLETE','PARTIAL','NO_IMPROVING_GROUPS'].includes(s.mapping_status))return unavailable();
 return parseRotationRows(s);
}
export function priorRotationMatch(s:RotationSnapshot,record:{receipt_day:string;source_observed_at:string;recorded_at:string;source_sha256:string},reference:string,code:string,market:string,close:number|null,observedAt:string):PriorRotationEvidence{
 const absent:PriorRotationEvidence={basis:'ARCHIVED_REFERENCE_V1',status:'UNAVAILABLE',reference_day:reference,rows:[]};
 if(s.meta.status!=='READY'||s.meta.day!==reference||!atValid(observedAt)||!atValid(record.recorded_at)||Date.parse(record.recorded_at)>Date.parse(observedAt)||!codeValid(code)||!['KOSPI','KOSDAQ'].includes(market)||!Number.isSafeInteger(close)||!close||close<=0)return absent;
 const listed=s.rows.filter(x=>x.code===code);
 const rows=listed.filter(x=>x.market===market&&x.close===close);
 return {...absent,status:rows.length?'MATCHED':listed.length?'PRICE_OR_MARKET_MISMATCH':'NOT_LISTED',receipt_day:record.receipt_day,recorded_at:record.recorded_at,source_observed_at:record.source_observed_at,source_sha256:record.source_sha256,reference_close:close,market,partial:s.meta.partial,rows};
}
