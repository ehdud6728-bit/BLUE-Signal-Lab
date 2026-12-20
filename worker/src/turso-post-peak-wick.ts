/** One selected confirmed EOD symbol, read only, bounded and fail closed. */
import {createClient} from '@libsql/client/web';
import {requireG80Scope} from './g80-overlay.ts';
import {g80MatchingBars} from '../../web/src/g80-mini-overlay.ts';
import {w03Lines,type W03Bar} from '../../web/src/w03-research.ts';
import {verifiedWickSuffix} from './g80-wick-suffix.ts';
import {observeWickWave,wickOutcome} from '../../web/src/post-peak-wick.ts';
type Client=Pick<ReturnType<typeof createClient>,'execute'|'close'>;
const iso=(x:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const hash=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const sha=async(x:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),v=>v.toString(16).padStart(2,'0')).join('');
export class InvalidWickQuery extends Error{constructor(){super('INVALID_POST_PEAK_WICK_QUERY')}}
export function wickQuery(p:URLSearchParams,today:string){
 const day=p.get('day')??'',code=p.get('code')??'',close=p.get('close')??'';
 if(!iso(day)||day<'2024-01-02'||day>today||!/^[0-9A-Z]{6}$/.test(code)||! /^[1-9]\d{0,11}$/.test(close)||!Number.isSafeInteger(Number(close))||[...p.keys()].some(k=>!['day','code','close'].includes(k)||p.getAll(k).length!==1))throw new InvalidWickQuery();
 return {day,code,close:Number(close)};
}
const fields=['open','high','low','close','volume','amount'] as const;
function toBar(b:any):W03Bar{
 if(fields.some(k=>b[k]==null||!Number.isSafeInteger(Number(b[k]))||Number(b[k])<=0))throw Error('WICK_INVALID_BAR');
 return {t:String(b.trade_day),o:Number(b.open),h:Number(b.high),l:Number(b.low),c:Number(b.close),v:Number(b.volume),amount:Number(b.amount)};
}
export async function readPostPeakWick(c:Client,p:URLSearchParams,today:string){
 const q=wickQuery(p,today),{day,code,close}=q,base={...q,basis:'G80_POST_PEAK_WICK_OBSERVATION_V1',calendar_basis:'AUDITED_STORED_SESSIONS_NOT_EXCHANGE_CALENDAR',authority:'SHADOW_ONLY'};
 const unknown=(reason:string)=>({...base,status:'UNKNOWN',reason});
 await requireG80Scope(c,[day]);
 const receipt=async()=>c.execute({sql:`SELECT o.close_price,o.row_sha256,o.payload_json,e.market,e.open,e.high,e.low,e.close,e.volume,e.amount,
 a.overlay_sha256,a.source_day_sha256
 FROM blue_g80_overlay_v1 o JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day AND e.code=o.code JOIN blue_g80_overlay_audit_v1 a ON a.trade_day=o.trade_day
 WHERE o.trade_day=? AND o.code=?`,args:[day,code]});
 const r=await receipt();if(r.rows.length!==1)return unknown('NO_G80_OBSERVATION');const row=r.rows[0],raw=String(row.payload_json);
 if(Number(row.close_price)!==close||Number(row.close)!==close||!hash(row.row_sha256)||await sha(raw)!==row.row_sha256||!hash(row.overlay_sha256)||!hash(row.source_day_sha256)||!['KOSPI','KOSDAQ'].includes(String(row.market)))return unknown('ANCHOR_MISMATCH');
 let o:any;try{o=JSON.parse(raw)}catch{return unknown('INVALID_G80_PAYLOAD')}
 if(o.code!==code||o.day!==day||o.close!==close||!iso(o.history_start)||o.history_start<'2024-01-02'||o.history_start>day||!Array.isArray(o.bars)||g80MatchingBars(o,day,close,o.bars).length!==11)return unknown('INVALID_G80_PAYLOAD');
 const audits=()=>c.execute({sql:'SELECT trade_day,row_count,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day>=? AND trade_day<=? ORDER BY trade_day LIMIT 1001',args:[o.history_start,day]});
 const ar=await audits(),days=ar.rows.map(x=>String(x.trade_day));
 let observation:ReturnType<typeof observeWickWave>;let proof:Record<string,unknown>;
 if(days.length<225||days.length>1000||days[0]!==o.history_start||days.at(-1)!==day||ar.rows.some((x,i)=>!iso(days[i])||i>0&&days[i]<=days[i-1]||!Number.isSafeInteger(Number(x.row_count))||Number(x.row_count)<1700||!hash(x.day_sha256))||ar.rows.at(-1)?.day_sha256!==row.source_day_sha256){
  const suffix=await verifiedWickSuffix(c,code,day,String(row.market),row,o);
  if(!suffix)return unknown('HISTORY_AUDIT_INCOMPLETE');
  const reread=await verifiedWickSuffix(c,code,day,String(row.market),row,o);
  if(!reread||JSON.stringify(reread.proof)!==JSON.stringify(suffix.proof))return unknown('HISTORY_CHANGED');
  observation=observeWickWave(suffix.bars,suffix.lines,true);
  proof={overlay_sha256:row.overlay_sha256,row_sha256:row.row_sha256,...suffix.proof};
 }else{
 const auditJson=JSON.stringify(ar.rows.map(x=>[x.trade_day,Number(x.row_count),x.day_sha256]));
 const history:W03Bar[]=[];
 for(let j=0;j<days.length;j+=400){
  const want=days.slice(j,j+400);
  const h=await c.execute({sql:'SELECT code,market,trade_day,open,high,low,close,volume,amount FROM blue_eod_daily_v1 WHERE code=? AND trade_day IN ('+want.map(()=>'?').join(',')+') ORDER BY trade_day LIMIT '+(want.length+1),args:[code,...want]});
  if(h.rows.length!==want.length||h.rows.some((b,i)=>b.code!==code||b.market!==row.market||b.trade_day!==want[i]))return unknown('HISTORY_INCOMPLETE');
  try{history.push(...h.rows.map(toBar))}catch{return unknown('HISTORY_INVALID')}
 }
 if(history.at(-1)?.c!==close||history.at(-1)?.amount!==Number(row.amount)||g80MatchingBars(o,day,close,history).length!==11||o.bars.some((b:any,i:number)=>b.v!==history[history.length-11+i].v))return unknown('HISTORY_G80_CONFLICT');
 const lines=w03Lines(history);if(!lines)return unknown('HISTORY_SEGMENT_INVALID');
 const eq=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.max(1e-7,Math.abs(b)*1e-9);
 if(o.bars.some((b:any,i:number)=>{const j=history.length-11+i;return !eq(lines.blue[j],b.blue)||!eq(lines.green[j],b.green)}))return unknown('LINE_PARITY_FAILED');
 if(JSON.stringify((await audits()).rows.map(x=>[x.trade_day,Number(x.row_count),x.day_sha256]))!==auditJson)return unknown('HISTORY_CHANGED');
 observation=observeWickWave(history,lines);
 proof={history_mode:'FULL_RECALCULATION',overlay_sha256:row.overlay_sha256,row_sha256:row.row_sha256,history_sha256:await sha(JSON.stringify(history)),history_audit_sha256:await sha(auditJson)};
 }
 const latest=await receipt();if(latest.rows.length!==1||latest.rows[0].row_sha256!==row.row_sha256||latest.rows[0].overlay_sha256!==row.overlay_sha256||latest.rows[0].source_day_sha256!==row.source_day_sha256)return unknown('ANCHOR_CHANGED');
 if(observation.status!=='OBSERVED')return {...base,...observation,proof};
 // Outcomes use separate dates/rows AFTER the observation; never enter classifier.
 const future=await c.execute({sql:'SELECT trade_day,row_count,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day>? AND trade_day<=? ORDER BY trade_day LIMIT 20',args:[day,today]});
 const next:string[]=[];for(const x of future.rows){const d=String(x.trade_day);if(!iso(d)||d<=day||Number(x.row_count)<1700||!hash(x.day_sha256))break;next.push(d)}
 let path:W03Bar[]=[];
 if(next.length){
  const z=await c.execute({sql:'SELECT code,market,trade_day,open,high,low,close,volume,amount FROM blue_eod_daily_v1 WHERE code=? AND trade_day IN ('+next.map(()=>'?').join(',')+') ORDER BY trade_day',args:[code,...next]});
  for(const b of z.rows){if(b.code!==code||b.market!==row.market||!next.includes(String(b.trade_day)))break;try{path.push(toBar(b))}catch{break}}
 }
 return {...base,...observation,proof,tracking:wickOutcome(next,path,close)};
}
export async function tursoPostPeakWick(env:{TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string},p:URLSearchParams,today:string){
 wickQuery(p,today);if(!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN)throw Error('WICK_NOT_CONFIGURED');
 const c=createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{return await readPostPeakWick(c,p,today)}finally{c.close()}
}
