import {fillResearchNames} from './research-display-names.ts';
/** Independent G111 candidate observation; immutable G80 source, no writes. */
import {createClient} from '@libsql/client/web';
import {requireG80Scope} from './g80-overlay.ts';
import {g80MatchingBars} from '../../web/src/g80-mini-overlay.ts';
import {WATERMELON_COLORS,WATERMELON_STATES,watermelonObservation,watermelonFlags,type WatermelonPoint,type WatermelonColor,type WatermelonState} from '../../web/src/watermelon-state.ts';
type Client=Pick<ReturnType<typeof createClient>,'execute'>;
type Config={TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string};
const need=(v:unknown,m:string)=>{if(!v)throw Error(m)};
const sha=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
export class InvalidWatermelonStateQuery extends Error{constructor(){super('INVALID_WATERMELON_STATE_QUERY')}}
export function watermelonStateQuery(p:URLSearchParams){
 const day=p.get('day')||'',color=(p.get('color')??'upper_green') as WatermelonColor,state=(p.get('state')??'on') as WatermelonState,page=p.get('page')??'1',amount=p.get('min_amount_eok')??'0',limit=p.get('limit')??'20';
 const keys=['day','color','state','page','min_amount_eok','limit'];
 if([...p.keys()].some(k=>!keys.includes(k))||keys.some(k=>p.getAll(k).length>1)||!/^20\d{2}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||
 !WATERMELON_COLORS.includes(color)||!WATERMELON_STATES.includes(state)||!/^\d{1,3}$/.test(page)||Number(page)<1||Number(page)>500||!/^\d{1,5}$/.test(amount)||Number(amount)>50000||!['20','100'].includes(limit))throw new InvalidWatermelonStateQuery();
 return {day,color,state,page:Number(page),min_amount_eok:Number(amount),limit:Number(limit)};
}
const pointSql=Array.from({length:11},(_,i)=>"json_array("+['c','blue','green'].map(k=>"o.payload_json -> '$.bars["+i+"]."+k+"'").join(',')+")").join(',');
export async function readWatermelonState(c:Client,p:URLSearchParams){
 const query=watermelonStateQuery(p),{day,color,state,page,min_amount_eok,limit}=query;
 await requireG80Scope(c,[day]);
 const proof=await c.execute({sql:'SELECT row_count,observed,overlay_sha256 FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',args:[day]});
 const a=proof.rows[0],eligible=Number(a?.row_count),observed=Number(a?.observed);
 need(proof.rows.length===1&&Number.isInteger(eligible)&&eligible>=0&&eligible<=observed&&Number.isInteger(observed)&&observed>=1700&&observed<=10000,'G138_SCOPE');
 const count=await c.execute({sql:'SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?',args:[day]});
 need(Number(count.rows[0]?.n)===observed,'G138_EOD_COUNT');
 const r=await c.execute({sql:`SELECT o.code,o.close_price,o.row_sha256,o.candidate,
 e.code AS eod_code,e.name,e.market,e.open,e.high,e.low,e.close,e.volume,e.amount,
 json_extract(o.payload_json,'$.day') AS payload_day,json_extract(o.payload_json,'$.code') AS payload_code,
 json_extract(o.payload_json,'$.close') AS payload_close,json_array_length(o.payload_json,'$.bars') AS bars,
 json_extract(o.payload_json,'$.bars[10].t') AS anchor_day,
 json_extract(o.payload_json,'$.bars[10].o') AS anchor_open,
 json_extract(o.payload_json,'$.bars[10].h') AS anchor_high,
 json_extract(o.payload_json,'$.bars[10].l') AS anchor_low,
 json_extract(o.payload_json,'$.bars[10].c') AS anchor_close,
 json_extract(o.payload_json,'$.bars[10].v') AS anchor_volume,
 json_array(${pointSql}) AS points
 FROM blue_g80_overlay_v1 o LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day AND e.code=o.code
 WHERE o.trade_day=? ORDER BY o.code LIMIT 10001`,args:[day]});
 need(r.rows.length===eligible,'G138_ELIGIBLE_COUNT');
 let prior='';
 const all=r.rows.map(x=>{
  const code=String(x.code),close=Number(x.close),amount=Number(x.amount);
  need(/^[0-9A-Z]{6}$/.test(code)&&code>prior&&x.eod_code===code&&['KOSPI','KOSDAQ'].includes(String(x.market))&&x.payload_day===day&&x.payload_code===code&&Number(x.bars)===11&&x.anchor_day===day&&
   Number(x.payload_close)===close&&Number(x.close_price)===close&&['open','high','low','close','volume'].every(k=>Number(x[k])===Number(x['anchor_'+k])&&Number(x[k])>0)&&
   Number.isSafeInteger(amount)&&amount>=0&&/^[a-f0-9]{64}$/.test(String(x.row_sha256))&&[0,1].includes(Number(x.candidate)),'G138_ANCHOR_MISMATCH');
  prior=code;
  const points=JSON.parse(String(x.points)) as WatermelonPoint[];
  const observation=watermelonObservation(points,color);
  need(points[10][0]===close,'G138_POINT_ANCHOR');
  return {code,name:String(x.name||code),market:String(x.market),close,blue:points[10][1],ema:points[10][2],amount,points,observation,flags:watermelonFlags(points[10]),hash:String(x.row_sha256),candidate:Number(x.candidate),open:Number(x.open),high:Number(x.high),low:Number(x.low),volume:Number(x.volume)};
 });
 need(await sha(JSON.stringify(all.map(x=>[x.code,x.hash])))===String(a.overlay_sha256),'G138_OVERLAY_DIGEST');
 const matching=all.filter(x=>x.observation[state]&&x.amount>=min_amount_eok*100000000).sort((a,b)=>b.amount-a.amount||a.code.localeCompare(b.code));
 const slice=matching.slice((page-1)*limit,page*limit);
 const overlays=new Map<string,unknown>();
 if(slice.length){
  const rows=await c.execute({sql:'SELECT code,payload_json,row_sha256 FROM blue_g80_overlay_v1 WHERE trade_day=? AND code IN ('+slice.map(()=>'?').join(',')+')',args:[day,...slice.map(x=>x.code)]});
  need(rows.rows.length===slice.length,'G138_PAGE_COUNT');
  const by=new Map(rows.rows.map(x=>[String(x.code),x]));
  for(const x of slice){
   const row=by.get(x.code),raw=String(row?.payload_json);
   need(row&&row.row_sha256===x.hash&&await sha(raw)===x.hash,'G138_PAGE_HASH');
   const v=JSON.parse(raw),bars=v.bars,b=bars?.[10];
   need(v.code===x.code&&v.day===day&&v.close===x.close&&Number(v.candidate)===x.candidate&&Array.isArray(bars)&&g80MatchingBars(v,day,x.close,bars).length===11&&
    b.o===x.open&&b.h===x.high&&b.l===x.low&&b.v===x.volume&&JSON.stringify(bars.map((b:{c:number;blue:number;green:number})=>[b.c,b.blue,b.green]))===JSON.stringify(x.points),'G138_PAGE_PARITY');
   if(limit===100)overlays.set(x.code,v);
  }
 }
 const names=await fillResearchNames(c,slice);
 return {status:'READY',basis:'G111_CANDIDATE_G80_V1',storage:'TURSO',...query,limit,observed,eligible,overlay_sha256:String(a.overlay_sha256),total:matching.length,items:slice.map(({code,name,market,close,blue,ema,amount,points,flags,observation})=>({code,name:names.get(code)?.name||name,market,close,blue,ema,amount,points,flags,observation,name_asof:names.get(code)?.asof,g80_overlay:overlays.get(code)}))};
}
export async function tursoWatermelonState(env:Config,p:URLSearchParams){
 watermelonStateQuery(p);
 if(!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN)throw Error('G138_NOT_CONFIGURED');
 const c=createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{return await readWatermelonState(c,p)}finally{c.close()}
}
