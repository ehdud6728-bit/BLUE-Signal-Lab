import {fillResearchNames} from './research-display-names.ts';
/** G137: independent, read-only discovery using audited G80 all-eligible-symbol records. */
import {createClient} from '@libsql/client/web';
import {requireG80Scope} from './g80-overlay.ts';
import {g80MatchingBars} from '../../web/src/g80-mini-overlay.ts';
type Client=Pick<ReturnType<typeof createClient>,'execute'>;
type Config={TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string};
const DAY=/^20\d{2}-\d{2}-\d{2}$/;
const ranges={'5':[0,5],'10':[0,10],'15':[0,15],'20':[0,20],'30':[0,30],'10-20':[10,20]} as const;
export class InvalidEma112Query extends Error{constructor(){super('INVALID_EMA112_QUERY')}}
const need=(v:unknown,m:string)=>{if(!v)throw Error(m)};
const sha=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
export function ema112Query(p:URLSearchParams){
 const day=p.get('day')||'',range=p.get('range')??'20',rising=p.get('rising')??'0',page=p.get('page')??'1',amount=p.get('min_amount_eok')??'0',limit=p.get('limit')??'20';
 const keys=['day','range','rising','page','min_amount_eok','limit'];
 if([...p.keys()].some(k=>!keys.includes(k))||keys.some(k=>p.getAll(k).length>1)||!DAY.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||
 !Object.hasOwn(ranges,range)||!['0','1'].includes(rising)||!/^\d{1,3}$/.test(page)||Number(page)<1||Number(page)>500||!/^\d{1,5}$/.test(amount)||Number(amount)>50000||!['20','100'].includes(limit))throw new InvalidEma112Query();
 return {day,range:range as keyof typeof ranges,rising:rising==='1',page:Number(page),min_amount_eok:Number(amount),limit:Number(limit)};
}
export function ema112Metrics(close:number,ema:number,previousClose:number,previousEma:number){
 need([close,ema,previousClose,previousEma].every(x=>Number.isFinite(x)&&x>0),'G137_INVALID_PRICE');
 const gap=100*(close/ema-1),previousGap=100*(previousClose/previousEma-1);
 return {gap,previousGap,rising:close>previousClose&&gap>previousGap,approaching:gap>previousGap,priceChange5:100*(close/previousClose-1)};
}
export function ema112Within(close:number,ema:number,range:keyof typeof ranges){
 const [min,max]=ranges[range],distance=100*(1-close/ema);
 return close<ema&&distance<=max+1e-9&&(min===0||distance>min+1e-9);
}
export async function readEma112(c:Client,p:URLSearchParams){
 const query=ema112Query(p),{day,range,rising,page,min_amount_eok,limit}=query;
 await requireG80Scope(c,[day]);
 const proof=await c.execute({sql:'SELECT row_count,observed,overlay_sha256 FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',args:[day]});
 const a=proof.rows[0],eligible=Number(a?.row_count),observed=Number(a?.observed);
 need(proof.rows.length===1&&Number.isInteger(eligible)&&eligible>=0&&eligible<=observed&&Number.isInteger(observed)&&observed>=1700&&observed<=10000,'G137_SCOPE');
 const count=await c.execute({sql:'SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?',args:[day]});
 need(Number(count.rows[0]?.n)===observed,'G137_EOD_COUNT');
 // Only compact scalar fields cross the wire for the full eligible universe.
 // The page payloads are individually rehashed below, before display.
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
  json_extract(o.payload_json,'$.bars[10].green') AS ema,
  json_extract(o.payload_json,'$.bars[5].c') AS previous_close,
  json_extract(o.payload_json,'$.bars[5].green') AS previous_ema
 FROM blue_g80_overlay_v1 o LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day AND e.code=o.code
 WHERE o.trade_day=? ORDER BY o.code LIMIT 10001`,args:[day]});
 need(r.rows.length===eligible,'G137_ELIGIBLE_COUNT');
 let prior='';
 const all=r.rows.map(x=>{
  const code=String(x.code),close=Number(x.close),ema=Number(x.ema),amount=Number(x.amount),previousClose=Number(x.previous_close),previousEma=Number(x.previous_ema);
  need(/^[0-9A-Z]{6}$/.test(code)&&code>prior&&x.eod_code===code&&['KOSPI','KOSDAQ'].includes(String(x.market))&&x.payload_day===day&&x.payload_code===code&&Number(x.bars)===11&&x.anchor_day===day&&
   Number(x.payload_close)===close&&Number(x.close_price)===close&&['open','high','low','close','volume'].every(k=>Number(x[k])===Number(x['anchor_'+k])&&Number(x[k])>0)&&
   Number.isFinite(amount)&&amount>=0&&/^[a-f0-9]{64}$/.test(String(x.row_sha256)),'G137_ANCHOR_MISMATCH');
  prior=code;
  return {code,name:String(x.name||code),market:String(x.market),close,ema,amount,previousClose,previousEma,hash:String(x.row_sha256),candidate:Number(x.candidate),open:Number(x.open),high:Number(x.high),low:Number(x.low),volume:Number(x.volume),...ema112Metrics(close,ema,previousClose,previousEma)};
 });
 need(await sha(JSON.stringify(all.map(x=>[x.code,x.hash])))===String(a.overlay_sha256),'G137_OVERLAY_DIGEST');
 const matching=all.filter(x=>ema112Within(x.close,x.ema,range)&&(!rising||x.rising)&&x.amount>=min_amount_eok*100000000).sort((a,b)=>b.gap-a.gap||a.code.localeCompare(b.code));
 const slice=matching.slice((page-1)*limit,page*limit);
 const overlays=new Map<string,unknown>();
 if(slice.length){
  const rows=await c.execute({sql:'SELECT code,payload_json,row_sha256 FROM blue_g80_overlay_v1 WHERE trade_day=? AND code IN ('+slice.map(()=>'?').join(',')+')',args:[day,...slice.map(x=>x.code)]});
  need(rows.rows.length===slice.length,'G137_PAGE_COUNT');
  const by=new Map(rows.rows.map(x=>[String(x.code),x]));
  for(const x of slice){
   const row=by.get(x.code),raw=String(row?.payload_json);
   need(row&&row.row_sha256===x.hash&&await sha(raw)===x.hash,'G137_PAGE_HASH');
   const v=JSON.parse(raw),bars=v.bars,b=bars?.[10],p=bars?.[5];
   need(v.code===x.code&&v.day===day&&v.close===x.close&&Number(v.candidate)===x.candidate&&Array.isArray(bars)&&g80MatchingBars(v,day,x.close,bars).length===11&&
    b.o===x.open&&b.h===x.high&&b.l===x.low&&b.v===x.volume&&b.green===x.ema&&p.c===x.previousClose&&p.green===x.previousEma,'G137_PAGE_PARITY');
   if(limit===100)overlays.set(x.code,v);
  }
 }
 const names=await fillResearchNames(c,slice);
 return {status:'READY',basis:'G80_OVERLAY_V1',storage:'TURSO',...query,limit,observed,eligible,overlay_sha256:String(a.overlay_sha256),total:matching.length,items:slice.map(({code,name,market,close,ema,amount,gap,rising,approaching,priceChange5})=>({code,name:names.get(code)?.name||name,market,close,ema,amount,gap,rising,approaching,priceChange5,name_asof:names.get(code)?.asof,g80_overlay:overlays.get(code)}))};
}
export async function tursoEma112(env:Config,p:URLSearchParams){
 ema112Query(p);
 if(!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN)throw Error('G137_NOT_CONFIGURED');
 const c=createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{return await readEma112(c,p)}finally{c.close()}
}
