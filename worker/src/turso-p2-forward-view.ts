import {createClient} from '@libsql/client/web';
import {privateCaseDisplayNames} from './private-case-display-names.ts';
import type {P2View,P2Case,P2Feature,P2Outcome,P2Cohort,P2Bar} from '../../web/src/p2-forward-view.ts';

/** Access-only reader. The Actions observer remains the sole writer.
 * Read 21 immutable captures, one bounded page of 80 cases and a single
 * batched OHLC query. No D1, dispatch, per-card query, replay or ranking.
 */
const TABLE='blue_env20_p2_forward_v1', VERSION='ENV20_P2_FORWARD_V1_20261222', START='2026-12-22';
const PAGE=80, DAYS=21, MAX_BYTES=8*1024*1024, ROW_BYTES=2*1024*1024;
type Env={TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string};
type DB=Pick<ReturnType<typeof createClient>,'execute'|'close'>;
type Factory=(args:{url:string;authToken:string;intMode:'string'})=>DB;
type Discovery={day:string;code:string;name:string;status:string;market?:string;d0_close?:number;d0_low?:number;amount_numerator?:string;amount_denominator?:string;history_hash?:string;signal_hash:string};
type Observation={day:string;code:string;asof:string;market:string;offset:number;stage:string;path_hash?:string;first_wave_pct?:number;dip_pct?:number;p2_day?:string;p2?:number;peak_close?:number;decision?:string;already_reclaimed?:boolean;features?:P2Feature};
type Outcome=P2Outcome&{day:string;code:string;decision_day:string;decision:string;decision_hash?:string;entry?:number;end_close?:number};
type Capture={version:string;day:string;captured_at:string;mode:string;eod_hash:string;calendar_hash:string;audited_signal_days:string[];verified_eod_days:string[];discoveries:Discovery[];observations:Observation[];outcomes:Outcome[]};
type FullBar={day:string;code:string;market:string;open:number;high:number;low:number;close:number;volume:number|null;amount:number|null};
type CaseRecord={seed:Discovery;last?:Observation;source?:Capture;decision?:Observation;outcomes:Outcome[]};
const isDay=(v:unknown):v is string=>typeof v==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const isCode=(v:unknown):v is string=>typeof v==='string'&&/^[0-9A-Z]{6}$/.test(v);
const isHash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const pos=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const market=(v:unknown)=>v==='KOSPI'||v==='KOSDAQ';
const key=(r:{day:string;code:string})=>r.day+'|'+r.code;
const need=(ok:unknown,code:string)=>{if(!ok)throw Error(code)};
const digest=async(raw:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),v=>v.toString(16).padStart(2,'0')).join('');
const dayKST=(d:Date)=>new Date(d.getTime()+9*3600000).toISOString().slice(0,10);
const q=(db:DB,sql:string,args:(number|string)[]=[])=>db.execute({sql,args});
const stages=new Set(['WAIT_FIRST_WAVE','NO_FIRST_WAVE','WAIT_P2','NO_P2','P2','P2_1','P2_2','POST_P2','FOLLOWUP','SOURCE_CHANGED_OR_MISSING','PATH_UNKNOWN']);
const decisions=new Set(['CONFIRM','NO_CONFIRM','ALREADY_RECLAIMED','DUPLICATE_OPPORTUNITY']);
const featureNames=new Set(['bear_tr20','large_bear','vol_contract','p2_body_pct','higher_low1','above_high2','above_p2_close2','recover_p2_open2','hold_p2_low2','hold_d0_low2','p2_low_above_d0_low','no_close_below_d0_low2','vol_recovery','confirm_support','confirm_small_body','confirm_volume']);
const safeFeatures=(v?:P2Feature):P2Feature=>Object.fromEntries(Object.entries(v??{}).filter(([k,x])=>featureNames.has(k)&&(x===null||typeof x==='boolean'||finite(x))));
const count=(v:Record<string,number>,k:string)=>{v[k]=(v[k]??0)+1;};
const validList=(a:unknown,max:number):a is string[]=>Array.isArray(a)&&a.length<=max&&a.every((x,i)=>isDay(x)&&(!i||x>a[i-1]));
export class InvalidP2View extends Error{constructor(){super('INVALID_P2_FORWARD_VIEW');}}
async function parseCapture(raw:string,stored:{day:string;payload_sha256:string;captured_at:string},cutoff:string):Promise<Capture>{
 need(raw.length<=ROW_BYTES&&isHash(stored.payload_sha256)&&await digest(raw)===stored.payload_sha256,'P2_VIEW_HASH');
 const p=JSON.parse(raw) as Capture;
 need(p.version===VERSION&&p.mode==='capture'&&isDay(p.day)&&p.day===stored.day&&p.day>=START&&p.day<=cutoff&&p.captured_at===stored.captured_at&&Number.isFinite(Date.parse(p.captured_at))&&dayKST(new Date(p.captured_at))===p.day&&isHash(p.eod_hash)&&isHash(p.calendar_hash),'P2_VIEW_CAPTURE');
 need(validList(p.verified_eod_days,41)&&p.verified_eod_days.includes(p.day)&&p.verified_eod_days.at(-1)===p.day&&Array.isArray(p.audited_signal_days)&&p.audited_signal_days.length===1&&p.audited_signal_days[0]===p.day,'P2_VIEW_AUDIT');
 need(Array.isArray(p.discoveries)&&p.discoveries.length<=1000&&Array.isArray(p.observations)&&p.observations.length<=16000&&Array.isArray(p.outcomes)&&p.outcomes.length<=32000,'P2_VIEW_BOUND');
 const ds=new Set<string>(),os=new Set<string>(),out=new Set<string>();
 for(const d of p.discoveries){
  need(d.day===p.day&&isCode(d.code)&&typeof d.name==='string'&&d.name.length<=100&&isHash(d.signal_hash)&&['TARGET','OUTSIDE_BAND','UNKNOWN_HISTORY','UNKNOWN_AMOUNT'].includes(d.status)&&!ds.has(d.code),'P2_VIEW_DISCOVERY');ds.add(d.code);
  if(d.status==='TARGET'||d.status==='OUTSIDE_BAND'){
   need(market(d.market)&&pos(d.d0_close)&&pos(d.d0_low)&&d.d0_low!<=d.d0_close!&&isHash(d.history_hash)&&typeof d.amount_numerator==='string'&&/^\d{1,24}$/.test(d.amount_numerator)&&typeof d.amount_denominator==='string'&&/^\d{1,24}$/.test(d.amount_denominator)&&BigInt(d.amount_denominator)>0n,'P2_VIEW_DISCOVERY_AMOUNT');
   const n=BigInt(d.amount_numerator!),den=BigInt(d.amount_denominator!);
   need((n*2n>=den&&n<den)===(d.status==='TARGET'),'P2_VIEW_BAND');
  }
 }
 for(const o of p.observations){
  need(isDay(o.day)&&o.day>=START&&o.day<=p.day&&o.asof===p.day&&isCode(o.code)&&market(o.market)&&Number.isInteger(o.offset)&&o.offset>=0&&o.offset<=15&&stages.has(o.stage)&&!os.has(key(o)),'P2_VIEW_OBSERVATION');os.add(key(o));
  if(o.stage!=='PATH_UNKNOWN'&&o.stage!=='SOURCE_CHANGED_OR_MISSING')need(isHash(o.path_hash),'P2_VIEW_PATH');
  if(o.p2_day!==undefined)need(isDay(o.p2_day)&&o.p2_day>=o.day&&o.p2_day<=p.day&&Number.isInteger(o.p2)&&o.p2!>=2&&o.p2!<=10&&o.p2!<=o.offset&&pos(o.peak_close)&&finite(o.first_wave_pct)&&finite(o.dip_pct),'P2_VIEW_P2');
  if(o.decision!==undefined)need(decisions.has(o.decision)&&o.stage==='P2_2'&&o.p2!==undefined&&o.offset===o.p2+2&&!!o.features,'P2_VIEW_DECISION');
 }
 for(const o of p.outcomes){
  const k=key(o)+'|'+o.decision_day+'|'+o.horizon;
  need(isDay(o.day)&&o.day>=START&&isCode(o.code)&&isDay(o.decision_day)&&isDay(o.end)&&o.day<o.decision_day&&o.decision_day<o.end&&o.end<=p.day&&o.observed===p.day&&['P2_PLUS5','D0_PLUS15'].includes(o.horizon)&&['CONFIRM','NO_CONFIRM'].includes(o.decision)&&['COMPLETE','UNKNOWN_SOURCE_OR_PATH'].includes(o.status)&&!out.has(k),'P2_VIEW_OUTCOME');out.add(k);
  if(o.status==='COMPLETE')need(isDay(o.entry_day)&&o.entry_day>o.decision_day&&o.entry_day<=o.end&&pos(o.entry)&&pos(o.end_close)&&finite(o.ret)&&finite(o.mfe)&&finite(o.mae)&&o.mfe>=o.ret-1e-8&&o.mae<=o.ret+1e-8&&Math.abs(o.ret-100*(o.end_close/o.entry-1))<1e-8&&typeof o.reclaim_by_p2_5==='boolean'&&isHash(o.decision_hash),'P2_VIEW_OUTCOME_VALUES');
 }
 return p;
}
const group=(r:CaseRecord)=>{
 if(r.last?.stage==='PATH_UNKNOWN'||r.last?.stage==='SOURCE_CHANGED_OR_MISSING')return 'UNKNOWN';
 if(r.decision?.decision==='CONFIRM'||r.decision?.decision==='NO_CONFIRM')return r.decision.decision;
 if(r.decision?.decision==='ALREADY_RECLAIMED'||(!r.decision&&r.last?.stage==='P2_1'&&r.last.already_reclaimed===true))return 'EARLY';
 if(r.decision?.decision==='DUPLICATE_OPPORTUNITY')return 'DUPLICATE';
 if(!r.last)return 'UNKNOWN';
 if(r.last.stage==='NO_FIRST_WAVE'||r.last.stage==='NO_P2')return 'NO_PATTERN';
 if(r.last.stage==='WAIT_FIRST_WAVE'||r.last.stage==='WAIT_P2')return 'WAIT';
 return 'PULLBACK';
};
const avg=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
const median=(xs:number[])=>{const a=[...xs].sort((x,y)=>x-y),n=a.length;return n?(a[(n-1)>>1]+a[n>>1])/2:null};
function cohort(rows:CaseRecord[],d:'CONFIRM'|'NO_CONFIRM',h:'P2_PLUS5'|'D0_PLUS15'):P2Cohort{
 const all=rows.filter(r=>r.decision?.decision===d),out=all.flatMap(r=>r.outcomes.filter(o=>o.horizon===h)),ok=out.filter(o=>o.status==='COMPLETE');
 return {decisions:all.length,complete:ok.length,unknown:out.length-ok.length,pending:all.length-out.length,positive:ok.filter(o=>o.ret!>0).length,mean:avg(ok.map(o=>o.ret!)),median:median(ok.map(o=>o.ret!)),mean_mfe:avg(ok.map(o=>o.mfe!)),mean_mae:avg(ok.map(o=>o.mae!))};
}
const num=(x:unknown)=>x===null||x===undefined||x===''?null:Number(x);
async function charts(db:DB,records:CaseRecord[]){
 const result=new Map<string,{status:P2Case['chart_status'];bars:P2Bar[]}>();
 const eligible=records.filter(r=>r.last&&r.source&&isHash(r.last.path_hash));
 if(!eligible.length)return result;
 // The stored exact KRX-session list and offset constrain the path;
 // a missing/extra row or changed OHLCV/amount invalidates the entire chart.
 const rows=await q(db,'WITH cases(idx,code,d0,asof) AS (VALUES '+eligible.map(()=>'(?,?,?,?)').join(',')+') SELECT s.idx,e.trade_day,e.code,e.market,e.open,e.high,e.low,e.close,e.volume,e.amount FROM cases s JOIN blue_eod_daily_v1 e ON e.code=s.code AND e.trade_day BETWEEN s.d0 AND s.asof ORDER BY s.idx,e.trade_day LIMIT '+(eligible.length*16+1),eligible.flatMap((r,i)=>[i,r.seed.code,r.seed.day,r.last!.asof]));
 if(rows.rows.length>eligible.length*16)throw Error('P2_VIEW_CHART_BOUND');
 const by=new Map<number,FullBar[]>();
 for(const x of rows.rows){
  const i=Number(x.idx);need(Number.isSafeInteger(i)&&i>=0&&i<eligible.length,'P2_VIEW_CHART_INDEX');
  const a=by.get(i)??[];
  a.push({day:String(x.trade_day),code:String(x.code),market:String(x.market),open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close),volume:num(x.volume),amount:num(x.amount)});by.set(i,a);
 }
 for(const [i,r] of eligible.entries()){
  const o=r.last!,b=by.get(i)??[],days=r.source!.verified_eod_days.filter(d=>d>=r.seed.day&&d<=o.asof);
  const valid=days.length===o.offset+1&&b.length===days.length&&b[0]?.close===r.seed.d0_close&&b[0]?.low===r.seed.d0_low&&b.every((z,j)=>z.day===days[j]&&z.code===r.seed.code&&z.market===r.seed.market&&[z.open,z.high,z.low,z.close].every(pos)&&z.low<=Math.min(z.open,z.close)&&z.high>=Math.max(z.open,z.close)&&(!j||5*Math.abs(z.open-b[j-1].close)<2*b[j-1].close));
  if(!valid||await digest(JSON.stringify(b))!==o.path_hash){result.set(key(r.seed),{status:'SOURCE_MISMATCH',bars:[]});continue;}
  result.set(key(r.seed),{status:'VERIFIED_CAPTURE_PATH',bars:b.map(({day,open,high,low,close,volume})=>({day,open,high,low,close,volume}))});
 }
 return result;
}
export async function tursoP2ForwardView(env:Env,params:URLSearchParams,factory:Factory=createClient,now=new Date()):Promise<P2View>{
 const p=params.get('page')??'1',anchor=params.get('asof'),cutoff=dayKST(now);
 if([...params.keys()].some(k=>k!=='page'&&k!=='asof')||params.getAll('page').length>1||params.getAll('asof').length>1||!/^[1-9]\d{0,2}$/.test(p)||(anchor!==null&&(!isDay(anchor)||anchor<START||anchor>cutoff))||(Number(p)>1&&!anchor))throw new InvalidP2View();
 const url=env.TURSO_DATABASE_URL?.trim()||'',authToken=env.TURSO_AUTH_TOKEN?.trim()||'';
 if(!/^(https|libsql):\/\//.test(url)||!authToken)throw Error('P2_VIEW_DB_CONFIG');
 const db=factory({url,authToken,intMode:'string'});
 try{
  if(!(await q(db,"SELECT name FROM sqlite_master WHERE type='table' AND name='"+TABLE+"'")).rows.length)return {status:'NOT_CAPTURED'};
  const meta=(await q(db,'SELECT day,length(CAST(payload_json AS BLOB)) AS bytes FROM '+TABLE+' WHERE day>=? AND day<=? ORDER BY day DESC LIMIT '+DAYS,[START,anchor??cutoff])).rows;
  if(!meta.length)return {status:'NOT_CAPTURED'};
  need(meta.every((x,i)=>isDay(x.day)&&String(x.day)<=cutoff&&(!i||String(x.day)<String(meta[i-1].day))&&pos(Number(x.bytes))&&Number(x.bytes)<=ROW_BYTES)&&meta.reduce((n,x)=>n+Number(x.bytes),0)<=MAX_BYTES,'P2_VIEW_LEDGER_BOUND');
  const days=meta.map(x=>String(x.day)).reverse(),from=days[0],asof=days.at(-1)!;
  if(anchor&&anchor!==asof)throw new InvalidP2View();
  const data=(await q(db,'SELECT day,payload_json,payload_sha256,captured_at FROM '+TABLE+' WHERE day IN ('+days.map(()=>'?').join(',')+') ORDER BY day',days)).rows;
  need(data.length===days.length,'P2_VIEW_LEDGER_COUNT');
  const captures:Capture[]=[];
  for(const [i,row] of data.entries()){
   need(String(row.day)===days[i],'P2_VIEW_DAY_ORDER');
   captures.push(await parseCapture(String(row.payload_json),{day:String(row.day),payload_sha256:String(row.payload_sha256),captured_at:String(row.captured_at)},cutoff));
  }
  const discoveries:Record<string,number>={},records=new Map<string,CaseRecord>();
  for(const c of captures){
   for(const d of c.discoveries){count(discoveries,d.status);if(d.status==='TARGET')records.set(key(d),{seed:d,outcomes:[]});}
   for(const o of c.observations){
    const r=records.get(key(o));if(!r){need(o.day<from,'P2_VIEW_ORPHAN_OBSERVATION');continue;}
    need(o.market===r.seed.market,'P2_VIEW_MARKET');
    r.last=o;r.source=c;
    if(o.decision){need(!r.decision,'P2_VIEW_DECISION_DUPLICATE');r.decision=o;}
   }
   for(const o of c.outcomes){
    const r=records.get(key(o));if(!r){need(o.day<from,'P2_VIEW_ORPHAN_OUTCOME');continue;}
    need(r.decision?.asof===o.decision_day&&r.decision.decision===o.decision&&!r.outcomes.some(x=>x.horizon===o.horizon),'P2_VIEW_OUTCOME_LINK');
    if(o.status==='COMPLETE')need(await digest(JSON.stringify(r.decision))===o.decision_hash,'P2_VIEW_DECISION_HASH');
    r.outcomes.push(o);
   }
  }
  const all=[...records.values()].sort((a,b)=>b.seed.day.localeCompare(a.seed.day)||a.seed.code.localeCompare(b.seed.code)),groups:Record<string,number>={};
  all.forEach(r=>count(groups,group(r)));
  const page=Number(p);if(page>Math.max(1,Math.ceil(all.length/PAGE)))throw new InvalidP2View();
  const selected=all.slice((page-1)*PAGE,page*PAGE);
  const chartMap=await charts(db,selected);
  const named=await privateCaseDisplayNames(db,selected.map(r=>r.seed)).catch(()=>selected.map(r=>({...r.seed,display_name:r.seed.name||null,name_asof_day:r.seed.name?r.seed.day:null})));
  const rows:P2Case[]=selected.map((r,i)=>{
   const s=r.seed,o=r.last,d=r.decision,b=chartMap.get(key(s));
   return {day:s.day,code:s.code,market:s.market!,display_name:named[i].display_name,name_asof_day:named[i].name_asof_day,d0_close:s.d0_close!,d0_low:s.d0_low!,amount_ratio:Number(s.amount_numerator)/Number(s.amount_denominator),asof:o?.asof??null,offset:o?.offset??null,stage:o?.stage??'NOT_OBSERVED',group:group(r),first_wave_pct:o?.first_wave_pct??null,dip_pct:o?.dip_pct??null,p2_day:o?.p2_day??d?.p2_day??null,peak_close:o?.peak_close??d?.peak_close??null,decision:d?.decision??null,decision_day:d?.asof??null,features:safeFeatures(o?.features),decision_features:d?safeFeatures(d.features):null,outcomes:r.outcomes.map(x=>({horizon:x.horizon,status:x.status,end:x.end,observed:x.observed,...(x.status==='COMPLETE'?{entry_day:x.entry_day,ret:x.ret,mfe:x.mfe,mae:x.mae,reclaim_by_p2_5:x.reclaim_by_p2_5}:{})})),chart_status:b?.status??'NOT_AVAILABLE',bars:b?.bars??[]};
  });
  return {status:'READY',version:VERSION,asof,from,capture_days:days,total:all.length,page,page_size:PAGE,discoveries,groups,cohorts:{CONFIRM:{P2_PLUS5:cohort(all,'CONFIRM','P2_PLUS5'),D0_PLUS15:cohort(all,'CONFIRM','D0_PLUS15')},NO_CONFIRM:{P2_PLUS5:cohort(all,'NO_CONFIRM','P2_PLUS5'),D0_PLUS15:cohort(all,'NO_CONFIRM','D0_PLUS15')}},rows};
 }finally{db.close();}
}
