import {g80MatchingBars} from '../../web/src/g80-mini-overlay.ts';
import type {W03Bar} from '../../web/src/w03-research.ts';
import type {createClient} from '@libsql/client/web';
type Client=Pick<ReturnType<typeof createClient>,'execute'>;
type Point=W03Bar&{blue:number;green:number;legacy:number};
const hash=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const iso=(x:unknown):x is string=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const sha=async(x:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),v=>v.toString(16).padStart(2,'0')).join('');
const integer=(x:unknown)=>Number.isSafeInteger(Number(x))&&Number(x)>0;
const eq=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.max(1e-7,Math.abs(b)*1e-9);
/** Only independently audited, overlapping G80 receipts with the SAME history
 * seed. The suffix proves a visible cross and all following bars; an unseen
 * cross remains UNKNOWN. Never pretend the missing warm-up was reconstructed. */
export async function verifiedWickSuffix(c:Client,code:string,day:string,market:string,anchor:any,overlay:any){
 const result=await c.execute({sql:`SELECT o.trade_day,o.close_price,o.payload_json,o.row_sha256,a.overlay_sha256,a.source_day_sha256,e.day_sha256,e.row_count,
 a.observed,a.version FROM blue_g80_overlay_v1 o JOIN blue_g80_overlay_audit_v1 a ON a.trade_day=o.trade_day
 JOIN blue_eod_ingest_audit_v1 e ON e.trade_day=o.trade_day
 WHERE o.code=? AND o.trade_day<=? ORDER BY o.trade_day DESC LIMIT 120`,args:[code,day]});
 let points:Point[]=[],receipts:string[][]=[];
 for(const row of result.rows){
  if(!iso(row.trade_day)||row.version!=='G80_OVERLAY_V1'||!hash(row.row_sha256)||!hash(row.overlay_sha256)||!hash(row.source_day_sha256)||row.day_sha256!==row.source_day_sha256||Number(row.observed)!==Number(row.row_count)||Number(row.row_count)<1700)break;
  const raw=String(row.payload_json);if(await sha(raw)!==row.row_sha256)break;
  let p:any;try{p=JSON.parse(raw)}catch{break}
  if(p.code!==code||p.day!==row.trade_day||p.close!==Number(row.close_price)||p.history_start!==overlay.history_start||!Array.isArray(p.bars)||g80MatchingBars(p,p.day,p.close,p.bars).length!==11||p.bars.some((b:any)=>!iso(b.t)||![b.o,b.h,b.l,b.c,b.v].every(integer)))break;
  const w=p.bars as Point[];
  if(!points.length){
   if(p.day!==day||row.row_sha256!==anchor.row_sha256||row.overlay_sha256!==anchor.overlay_sha256||row.source_day_sha256!==anchor.source_day_sha256)break;
   points=[...w];
  }else{
   const start=points.findIndex(b=>b.t===w.at(-1)!.t);
   if(start<0)break;
   const old=points.slice(0,start+1),tail=w.slice(-old.length);
   // Entire intersecting overlap must match; no gaps or choice between conflicts.
   if(old.length>11||tail.length!==old.length||old.some((b,i)=>{const x=tail[i];return b.t!==x.t||['o','h','l','c','v'].some(k=>(b as any)[k]!==(x as any)[k])||!eq(b.blue,x.blue)||!eq(b.green,x.green)||!eq(b.legacy,x.legacy)}))return null;
   points=[...w.slice(0,11-old.length),...points];
  }
  receipts.push([String(row.trade_day),String(row.row_sha256),String(row.overlay_sha256),String(row.source_day_sha256)]);
 }
 if(!points.length)return null;
 // Some old candles exist only in an overlay. Amount and source audit must
 // exist independently for every retained bar; trim only a missing prefix.
 const ds=points.map(b=>b.t);
 const z=await c.execute({sql:`SELECT e.code,e.market,e.trade_day,e.open,e.high,e.low,e.close,e.volume,e.amount,
 a.row_count,a.day_sha256 FROM blue_eod_daily_v1 e JOIN blue_eod_ingest_audit_v1 a ON a.trade_day=e.trade_day
 WHERE e.code=? AND e.trade_day IN (`+ds.map(()=>'?').join(',')+`) ORDER BY e.trade_day`,args:[code,...ds]});
 const by=new Map(z.rows.map(b=>[String(b.trade_day),b]));
 const bars:W03Bar[]=[],lines={blue:[] as number[],green:[] as number[],old:[] as number[]};const audits:string[][]=[];
 for(let j=points.length-1;j>=0;j--){
  const p=points[j],b=by.get(p.t);
  if(!b||b.code!==code||b.market!==market||!hash(b.day_sha256)||Number(b.row_count)<1700||![b.open,b.high,b.low,b.close,b.volume,b.amount].every(integer)||Number(b.open)!==p.o||Number(b.high)!==p.h||Number(b.low)!==p.l||Number(b.close)!==p.c||Number(b.volume)!==p.v)break;
  if(bars.length&&Math.abs(bars[0].o/p.c-1)>=.4)break;
  bars.unshift({t:p.t,o:p.o,h:p.h,l:p.l,c:p.c,v:p.v,amount:Number(b.amount)});lines.blue.unshift(p.blue);lines.green.unshift(p.green);lines.old.unshift(p.legacy);
  audits.unshift([p.t,String(b.day_sha256),String(b.row_count)]);
 }
 if(bars.length<3||bars.at(-1)?.t!==day)return null;
 return {bars,lines,proof:{history_mode:'G80_SAME_SEED_VERIFIED_SUFFIX',history_start:overlay.history_start,first_observed:bars[0].t,receipt_count:receipts.length,receipt_sha256:await sha(JSON.stringify(receipts)),history_sha256:await sha(JSON.stringify(bars)),history_audit_sha256:await sha(JSON.stringify(audits))}};
}
