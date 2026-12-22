import {createClient} from '@libsql/client/web';
import {privateCaseDisplayNames} from './private-case-display-names.ts';
import type {P2HistoryView,P2HistoryLane} from '../../web/src/p2-forward-view.ts';
import {InvalidP2View} from './turso-p2-forward-view.ts';
const TABLE='blue_env20_p2_history_archive_v1', VERSION='BLUE_P2_HISTORY_20261222_V1';
const LOCK={
 recent:{total:11,asof:'2026-12-21',hash:'64994ac13bd820df90bb277701d6dfbdcbbe3cb17ce86ad46d23a9c50ebd2631',reference:'50956447390',path:'c7f0f4723d0f0045bf62b6403800e8ad90b920aca01ed8c9576566f6cd30d9be'},
 v3:{total:65,asof:'2026-11-09',hash:'ef38c7bbd946904c94d3639ef7102d6d58fa8c2f5802720fc15e101e74fd3dcd',reference:'50950145309',path:'9b1d6503be2984bfa64b085a42364dd132e4b0c26151aa03cfac419338f0af86'}
} as const;
type Env={TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string};
type DB=Pick<ReturnType<typeof createClient>,'execute'|'close'>;
type Factory=(a:{url:string;authToken:string;intMode:'string'})=>DB;
const day=(x:unknown):x is string=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const pos=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0;
const hex=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const need=(x:unknown)=>{if(!x)throw Error('P2_HISTORY_INVALID_ARCHIVE')};
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
export async function validateHistoryLane(id:keyof typeof LOCK,raw:string,hash:string):Promise<P2HistoryLane>{
 const lock=LOCK[id];need(raw.length<=1024*1024&&hex(hash)&&await digest(raw)===hash);
 const p=JSON.parse(raw) as P2HistoryLane;
 need(p.status==='READY'&&p.version===VERSION&&p.lane===id&&p.member_sha256===lock.hash&&p.source_path_sha256===lock.path&&p.reference===lock.reference&&p.asof===lock.asof&&p.total===lock.total&&p.page===1&&p.page_size===lock.total&&Array.isArray(p.rows)&&p.rows.length===p.total&&day(p.from)&&p.from<=p.asof&&Array.isArray(p.capture_days)&&p.capture_days.every((d,i)=>day(d)&&d<=p.asof&&(!i||d>p.capture_days[i-1]))&&p.capture_days[0]===p.from);
 const keys=new Set<string>();const groups:Record<string,number>={};
 for(const r of p.rows){
  const k=r.day+'|'+r.code;
  need(day(r.day)&&p.capture_days.includes(r.day)&&typeof r.code==='string'&&/^[0-9A-Z]{6}$/.test(r.code)&&!keys.has(k)&&['KOSPI','KOSDAQ'].includes(r.market)&&pos(r.d0_close)&&pos(r.d0_low)&&r.d0_low<=r.d0_close&&typeof r.amount_ratio==='number'&&r.amount_ratio>=.5&&r.amount_ratio<1&&['COMPLETE_TO_CUTOFF','HISTORY_MISSING','PATH_INCOMPLETE'].includes(r.history_quality??'')&&['WAIT','PULLBACK','CONFIRM','NO_CONFIRM','EARLY','NO_PATTERN','DUPLICATE','UNKNOWN'].includes(r.group)&&Array.isArray(r.bars)&&r.bars.length<=16&&Array.isArray(r.outcomes)&&r.outcomes.length<=2);keys.add(k);groups[r.group]=(groups[r.group]??0)+1;
  if(r.bars.length){
   need(r.chart_status==='VERIFIED_CAPTURE_PATH'&&r.asof===r.bars.at(-1)?.day&&r.offset===r.bars.length-1&&r.bars[0].day===r.day&&r.bars[0].close===r.d0_close&&r.bars[0].low===r.d0_low&&r.bars.every((b,i)=>day(b.day)&&b.day<=p.asof&&(!i||b.day>r.bars[i-1].day)&&[b.open,b.high,b.low,b.close].every(pos)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&(!i||5*Math.abs(b.open-r.bars[i-1].close)<2*r.bars[i-1].close)&&(b.volume===null||Number.isSafeInteger(b.volume)&&b.volume>=0)));
  }else need(r.chart_status==='NOT_AVAILABLE'&&r.asof===null&&r.offset===null);
  need(r.outcomes.every(o=>['P2_PLUS5','D0_PLUS15'].includes(o.horizon)&&['COMPLETE','UNKNOWN_SOURCE_OR_PATH'].includes(o.status)&&day(o.end)&&o.end<=p.asof&&(o.status!=='COMPLETE'||day(o.entry_day)&&typeof o.ret==='number'&&Number.isFinite(o.ret)&&typeof o.mfe==='number'&&Number.isFinite(o.mfe)&&typeof o.mae==='number'&&Number.isFinite(o.mae)&&o.mfe>=o.ret-1e-8&&o.mae<=o.ret+1e-8)));
 }
 need(Object.keys(groups).length===Object.keys(p.groups).length&&Object.entries(groups).every(([k,n])=>p.groups[k]===n)&&p.discoveries.TARGET===p.total);
 for(const g of ['CONFIRM','NO_CONFIRM'] as const)for(const h of ['P2_PLUS5','D0_PLUS15'] as const){
  const c=p.cohorts[g][h],dec=p.rows.filter(r=>r.decision===g),out=dec.flatMap(r=>r.outcomes.filter(o=>o.horizon===h)),complete=out.filter(o=>o.status==='COMPLETE');
  need(c.decisions===dec.length&&c.complete===complete.length&&c.unknown===out.length-complete.length&&c.pending===dec.length-out.length&&c.positive===complete.filter(o=>o.ret!>0).length);
 }
 return p;
}
/** At most two small immutable reference snapshots. No replay, capture, or writes in Worker. */
export async function tursoP2HistoryView(env:Env,params:URLSearchParams,factory:Factory=createClient):Promise<P2HistoryView>{
 if(params.toString()!=='scope=history')throw new InvalidP2View();
 const url=env.TURSO_DATABASE_URL?.trim()||'',authToken=env.TURSO_AUTH_TOKEN?.trim()||'';
 if(!/^(https|libsql):\/\//.test(url)||!authToken)throw Error('P2_HISTORY_CONFIG');
 const db=factory({url,authToken,intMode:'string'});
 try{
  const q=(sql:string)=>db.execute({sql,args:[]});
  if(!(await q("SELECT name FROM sqlite_master WHERE type='table' AND name='"+TABLE+"'")).rows.length)return {status:'HISTORY_NOT_READY',lanes:[]};
  const meta=(await q("SELECT lane,length(CAST(payload_json AS BLOB)) AS bytes FROM "+TABLE+" WHERE lane IN ('recent','v3') ORDER BY lane")).rows;
  need(meta.length<=2&&meta.every(r=>['recent','v3'].includes(String(r.lane))&&pos(Number(r.bytes))&&Number(r.bytes)<=1024*1024));
  if(!meta.length)return {status:'HISTORY_NOT_READY',lanes:[]};
  const data=(await q("SELECT lane,payload_json,payload_sha256 FROM "+TABLE+" WHERE lane IN ('recent','v3') ORDER BY lane")).rows;
  need(data.length===meta.length);const lanes:P2HistoryLane[]=[],unavailable:string[]=[];
  for(const [i,r] of data.entries()){
   need(String(r.lane)===String(meta[i].lane));
   try{lanes.push(await validateHistoryLane(String(r.lane) as keyof typeof LOCK,String(r.payload_json),String(r.payload_sha256)));}catch{unavailable.push(String(r.lane));}
  }
  if(!lanes.length)throw Error('P2_HISTORY_ALL_INVALID');
  const all=lanes.flatMap(l=>l.rows);
  try{
   const named=await privateCaseDisplayNames(db,all.map(r=>({...r,name:r.display_name})));
   for(const [i,r] of all.entries())if(!r.display_name){r.display_name=named[i].display_name;r.name_asof_day=named[i].name_asof_day;}
  }catch{/* verified code remains */}
  return {status:'HISTORY_READY',lanes,unavailable};
 }finally{db.close();}
}
