/** G147: read-only W03 observations, independent of G79 and ordinary search.
 * Current G80 preselection; reconstruct the full stored segment only for candidates. */
import {createClient} from '@libsql/client/web';
import {requireG80Scope} from './g80-overlay.ts';
import {fillResearchNames} from './research-display-names.ts';
import {g80MatchingBars} from '../../web/src/g80-mini-overlay.ts';
import {w03Lines,w03Evaluate,w03Matches,type W03Bar} from '../../web/src/w03-research.ts';
type Client=Pick<ReturnType<typeof createClient>,'execute'|'close'>;
export const W03_BATCH=8;
export const W03_HISTORY_PAGE=400;
export function w03FailureCode(e:unknown){const m=e instanceof Error?e.message:'';return /^G147_(?:SCOPE|EOD_COUNT|SEED_COUNT|SEED_ROW|SEED_DIGEST|SEED_CHANGED|SOURCE_CHANGED|CHECK_COUNT|CHECK_ANCHOR|CHECK_SEED|HISTORY_AUDIT|HISTORY_COUNT|HISTORY_ROW|HISTORY_CHANGED|NOT_CONFIGURED)$/.test(m)?m:'W03_STORAGE_READ_FAILED';}
const validDay=(x:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const codeOK=(x:string)=>/^[0-9A-Z]{6}$/.test(x);
const hash=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const positive=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x>0;
/** Necessary D0 gates only; deliberately wider than the line parity tolerance. */
export function w03SeedPossible(v:{low:number;high:number;close:number;previousClose:number;blue:number;old:number;green:number;previousBlue:number;previousOld:number}){
 const eps=(x:number,y:number)=>Math.max(1e-7,Math.abs(x)*1e-7,Math.abs(y)*1e-7);
 const ge=(x:number,y:number)=>x>=y-eps(x,y);
 // Keep boundary cases; exact strict inequalities are evaluated from full history.
 return ge(v.low,v.green)&&([['blue','previousBlue'],['old','previousOld']] as const).some(([k,p])=>ge(v[k],v.low)&&ge(v.high,v[k])&&ge(v.close,v[k])&&ge(v.previousClose,v[p]));
}
const integer=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x);
const need=(x:unknown,m:string)=>{if(!x)throw Error('G147_'+m)};
const sha=async(x:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),b=>b.toString(16).padStart(2,'0')).join('');
export class InvalidW03Query extends Error{constructor(){super('INVALID_W03_QUERY')}}
export function w03Query(p:URLSearchParams,today:string){
 const day=p.get('day')??'',phase=p.get('phase')??'',amount=p.get('min_amount_eok')??'0',proof=p.get('proof')??'',pairs=p.get('pairs')??'';
 const allowed=phase==='seed'?['day','phase','min_amount_eok']:['day','phase','min_amount_eok','proof','pairs'];
 const bad=()=>{throw new InvalidW03Query()};
 if(!validDay(day)||day<'2024-01-02'||day>today||!['seed','check'].includes(phase)||!/^[0-9]{1,5}$/.test(amount)||Number(amount)>50000||[...p.keys()].some(k=>!allowed.includes(k)||p.getAll(k).length!==1))bad();
 const requested=phase==='check'?pairs.split(',').map(x=>x.split(':')):[];
 if(phase==='check'&&(!hash(proof)||pairs.length>250||requested.length<1||requested.length>W03_BATCH||requested.some(x=>x.length!==2||!codeOK(x[0])||! /^[1-9]\d{0,11}$/.test(x[1])||!Number.isSafeInteger(Number(x[1])))||new Set(requested.map(x=>x[0])).size!==requested.length))bad();
 return {day,phase,min_amount_eok:Number(amount),proof,requested:requested.map(x=>({code:x[0],close:Number(x[1])}))};
}
async function receipt(c:Client,day:string){
 await requireG80Scope(c,[day]);
 const r=await c.execute({sql:'SELECT row_count,observed,overlay_sha256,source_day_sha256 FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',args:[day]});
 const a=r.rows[0],eligible=Number(a?.row_count),observed=Number(a?.observed),proof=String(a?.overlay_sha256),source=String(a?.source_day_sha256);
 need(r.rows.length===1&&integer(eligible)&&eligible>=0&&eligible<=observed&&integer(observed)&&observed>=1700&&observed<=10000&&hash(proof)&&hash(source),'SCOPE');
 const n=await c.execute({sql:'SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?',args:[day]});
 need(Number(n.rows[0]?.n)===observed,'EOD_COUNT');
 return {eligible,observed,proof,source};
}
const fields=['open','high','low','close','volume'] as const;
const barsKeys=['o','h','l','c','v'] as const;
const currentSql=`SELECT o.code,o.close_price,o.row_sha256,o.payload_json,e.code AS eod_code,e.name,e.market,e.open,e.high,e.low,e.close,e.volume,e.amount
 FROM blue_g80_overlay_v1 o LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day AND e.code=o.code WHERE o.trade_day=?`;
export async function readW03(c:Client,p:URLSearchParams,today:string){
 const q=w03Query(p,today),{day,min_amount_eok}=q,a=await receipt(c,day);
 const identity={storage:'TURSO',basis:'G147_W03_CAUSAL_V1',day,min_amount_eok,overlay_sha256:a.proof,observed:a.observed,eligible:a.eligible};
 if(q.phase==='seed'){
  // Reuse the G80 immutable all-eligible digest. Only compact fields are read here;
  // every shortlisted overlay is separately rehashed before its history is evaluated.
  const r=await c.execute({sql:`SELECT o.code,o.close_price,o.row_sha256,e.code AS eod_code,e.open,e.high,e.low,e.close,e.volume,e.amount,
  json_extract(o.payload_json,'$.code') AS payload_code,json_extract(o.payload_json,'$.day') AS payload_day,
  json_extract(o.payload_json,'$.bars[10].t') AS anchor_day,json_extract(o.payload_json,'$.bars[10].c') AS anchor_close,
  json_extract(o.payload_json,'$.bars[10].blue') AS blue,json_extract(o.payload_json,'$.bars[10].legacy') AS legacy,
  json_extract(o.payload_json,'$.bars[10].green') AS green,
  json_extract(o.payload_json,'$.bars[10].o') AS anchor_open,json_extract(o.payload_json,'$.bars[10].h') AS anchor_high,
  json_extract(o.payload_json,'$.bars[10].l') AS anchor_low,json_extract(o.payload_json,'$.bars[10].v') AS anchor_volume,
  json_extract(o.payload_json,'$.bars[9].c') AS previous_close,json_extract(o.payload_json,'$.bars[9].blue') AS previous_blue,json_extract(o.payload_json,'$.bars[9].legacy') AS previous_old
  FROM blue_g80_overlay_v1 o LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day AND e.code=o.code WHERE o.trade_day=? ORDER BY o.code LIMIT 10001`,args:[day]});
  need(r.rows.length===a.eligible,'SEED_COUNT');
  let last='';const seeds:{code:string;close:number}[]=[];
  for(const x of r.rows){
   const code=String(x.code),close=Number(x.close),amount=Number(x.amount),blue=Number(x.blue),old=Number(x.legacy);
   need(codeOK(code)&&code>last&&x.eod_code===code&&x.payload_code===code&&x.payload_day===day&&x.anchor_day===day&&integer(close)&&close>0&&Number(x.close_price)===close&&Number(x.anchor_close)===close&&x.amount!=null&&integer(amount)&&amount>=0&&positive(blue)&&positive(old)&&hash(x.row_sha256),'SEED_ROW');
   last=code;
   const gate={low:Number(x.low),high:Number(x.high),close,previousClose:Number(x.previous_close),blue,old,green:Number(x.green),previousBlue:Number(x.previous_blue),previousOld:Number(x.previous_old)};
   // Only use the faster gate if the stored inputs are valid and the D0 OHLCV agrees with EOD.
   // Otherwise retain the candidate for full verification rather than silently excluding it.
   const gateReady=Object.values(gate).every(positive)&&['open','high','low','volume'].every(k=>Number(x[k])>0&&Number(x[k])===Number(x['anchor_'+k]));
   if(amount>=min_amount_eok*100000000&&Math.abs(blue/old-1)*100<=1+1e-6&&(!gateReady||w03SeedPossible(gate)))seeds.push({code,close});
  }
  need(await sha(JSON.stringify(r.rows.map(x=>[String(x.code),String(x.row_sha256)])))===a.proof,'SEED_DIGEST');
  need(JSON.stringify(await receipt(c,day))===JSON.stringify(a),'SEED_CHANGED');
  return {...identity,status:'READY',phase:'seed',eligible_anchors:r.rows.map(x=>[String(x.code),Number(x.close)]),items:seeds};
 }
 need(q.proof===a.proof,'SOURCE_CHANGED');
 const codes=q.requested.map(x=>x.code),rows=await c.execute({sql:currentSql+' AND o.code IN ('+codes.map(()=>'?').join(',')+') ORDER BY o.code',args:[day,...codes]});
 need(rows.rows.length===codes.length,'CHECK_COUNT');
 const asked=new Map(q.requested.map(x=>[x.code,x.close]));
 const overlays=new Map<string,any>();
 for(const x of rows.rows){
  const code=String(x.code),close=Number(x.close),amount=Number(x.amount),raw=String(x.payload_json),o=JSON.parse(raw);
  need(asked.get(code)===close&&!overlays.has(code)&&x.eod_code===code&&Number(x.close_price)===close&&integer(amount)&&amount>=min_amount_eok*100000000&&['KOSPI','KOSDAQ'].includes(String(x.market))&&await sha(raw)===String(x.row_sha256)&&o.code===code&&o.day===day&&o.close===close&&validDay(o.history_start)&&o.history_start>='2024-01-02'&&o.history_start<=day&&Array.isArray(o.bars)&&g80MatchingBars(o,day,close,o.bars).length===11,'CHECK_ANCHOR');
  const b=o.bars[10];need(fields.every((k,i)=>Number(x[k])===b[barsKeys[i]])&&Math.abs(b.blue/b.legacy-1)*100<=1+1e-6,'CHECK_SEED');
  overlays.set(code,o);
 }
 const audits=()=>c.execute({sql:'SELECT trade_day,row_count,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day>=? AND trade_day<=? ORDER BY trade_day LIMIT 1001',args:['2024-01-02',day]});
 const ar=await audits(),days=ar.rows.map(x=>String(x.trade_day));
 need(days.length<=1000&&days.at(-1)===day&&ar.rows.every((x,i)=>validDay(days[i])&&(i===0||days[i]>days[i-1])&&integer(Number(x.row_count))&&Number(x.row_count)>=0&&Number(x.row_count)<=10000&&hash(x.day_sha256))&&String(ar.rows.at(-1)?.day_sha256)===a.source,'HISTORY_AUDIT');
 const auditJson=JSON.stringify(ar.rows.map(x=>[x.trade_day,Number(x.row_count),x.day_sha256]));
 const historyProof=await sha(auditJson);
 const by=new Map<string,Awaited<ReturnType<Client['execute']>>['rows']>();
 // The deployed EOD primary key is (trade_day,code), not (code,trade_day).
 // Exact audited dates + one code make indexed point lookups, not repeated market-wide range scans.
 let readCount=0;
 for(const code of codes){
  const ix=days.indexOf(overlays.get(code).history_start);
  if(ix<0)continue;
  const wanted=days.slice(ix);
  const v:Awaited<ReturnType<Client['execute']>>['rows']=[];
  for(let offset=0;offset<wanted.length;offset+=W03_HISTORY_PAGE){
   const page=wanted.slice(offset,offset+W03_HISTORY_PAGE),pageDates=new Set(page);
   const hist=await c.execute({sql:'SELECT code,market,trade_day,open,high,low,close,volume,amount FROM blue_eod_daily_v1 WHERE trade_day IN ('+page.map(()=>'?').join(',')+') AND code=? ORDER BY trade_day LIMIT '+(W03_HISTORY_PAGE+1),args:[...page,code]});
   need(hist.rows.length<=page.length,'HISTORY_COUNT');
   for(const x of hist.rows){
    const d=String(x.trade_day);
    need(x.code===code&&pageDates.has(d)&&(!v.length||String(v.at(-1)!.trade_day)<d),'HISTORY_ROW');
    v.push(x);readCount++;need(readCount<=1000*codes.length,'HISTORY_COUNT');
   }
  }
  by.set(code,v);
 }
 const names=await fillResearchNames(c,rows.rows.map(x=>({code:String(x.code),name:String(x.name??''),market:String(x.market)})));
 const items=rows.rows.map(x=>{
  const code=String(x.code),close=Number(x.close),amount=Number(x.amount),o=overlays.get(code),base={code,close};
  const unknown=(reason:string)=>({...base,verdict:'UNKNOWN',reason});
  const ix=days.indexOf(o.history_start);
  if(ix<0)return unknown('HISTORY_START_NOT_STORED');
  if(ar.rows.slice(ix).some(a=>Number(a.row_count)<1700))return unknown('HISTORY_AUDIT_INCOMPLETE');
  const expected=days.slice(ix),v=(by.get(code)??[]).filter(b=>String(b.trade_day)>=o.history_start);
  if(v.length!==expected.length||v.length<225||v.some((b,i)=>String(b.trade_day)!==expected[i]||b.market!==x.market))return unknown('HISTORY_INCOMPLETE');
  if(v.some(b=>[...fields,'amount'].some(k=>b[k]==null||!Number.isSafeInteger(Number(b[k]))||Number(b[k])<=0)))return unknown('HISTORY_INVALID');
  const bars:W03Bar[]=v.map(b=>({t:String(b.trade_day),o:Number(b.open),h:Number(b.high),l:Number(b.low),c:Number(b.close),v:Number(b.volume),amount:Number(b.amount)}));
  if(bars.at(-1)?.amount!==amount||g80MatchingBars(o,day,close,bars).length!==11||o.bars.some((b:any,i:number)=>b.v!==bars[bars.length-11+i].v))return unknown('HISTORY_G80_CONFLICT');
  const lines=w03Lines(bars);if(!lines)return unknown('HISTORY_SEGMENT_INVALID');
  const equal=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.max(1e-7,Math.abs(b)*1e-9);
  if(o.bars.some((b:any,i:number)=>{const j=bars.length-11+i;return !equal(lines.blue[j],b.blue)||!equal(lines.old[j],b.legacy)||!equal(lines.green[j],b.green)}))return unknown('LINE_PARITY_FAILED');
  const metrics=w03Evaluate(bars,lines);
  if(!w03Matches(metrics,'base'))return {...base,verdict:'NO_MATCH'};
  return {...base,verdict:'MATCH',name:names.get(code)?.name||String(x.name||code),name_asof:names.get(code)?.asof,market:String(x.market),amount,blue:o.bars[10].blue,ema:o.bars[10].green,g80_overlay:o,metrics};
 });
 need(JSON.stringify((await audits()).rows.map(x=>[x.trade_day,Number(x.row_count),x.day_sha256]))===auditJson&&JSON.stringify(await receipt(c,day))===JSON.stringify(a),'HISTORY_CHANGED');
 return {...identity,status:'READY',phase:'check',history_proof:historyProof,items};
}
export async function tursoW03(env:{TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string},p:URLSearchParams,today:string){
 w03Query(p,today);
 if(!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN)throw Error('G147_NOT_CONFIGURED');
 const c=createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{return await readW03(c,p,today)}finally{c.close()}
}
