import {createClient} from '@libsql/client/web';
type Config={TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string};
const validDay=(v:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
export class InvalidWatermelonQuery extends Error{constructor(){super('INVALID_WATERMELON_QUERY')}}
type Candidate={code:string;day:string;close:number;bars:{t:string;o:number;h:number;l:number;c:number;v:number}[];[key:string]:unknown};
type Candle={day:string;o:number;h:number;l:number;c:number};
export function trackWatermelon(days:string[],rows:Candle[],anchorClose:number){
 const by=new Map(rows.map(r=>[r.day,r]));const path:Candle[]=[];let previous=anchorClose;
 for(const d of days){const r=by.get(d);if(!r||![r.o,r.h,r.l,r.c].every(x=>Number.isFinite(x)&&x>0)||r.h<Math.max(r.o,r.c,r.l)||r.l>Math.min(r.o,r.c,r.h)||Math.abs(r.o/previous-1)>=.4)break;path.push(r);previous=r.c}
 const entry=path[0]?.o;
 const horizons=[5,10,20,40,60].map(n=>{
  const b=path.slice(0,n);const complete=b.length===n;
  return {n,observed:b.length,complete,mfe:entry&&b.length?100*(Math.max(...b.map(x=>x.h))/entry-1):null,mae:entry&&b.length?100*(Math.min(...b.map(x=>x.l))/entry-1):null}
 });
 return {entry:entry??null,entry_day:path[0]?.day??null,observed:path.length,missing:days.length>path.length,horizons,selection20:horizons[2].complete?((horizons[2].mfe??-Infinity)>=10-1e-9?'TARGET_REACHED':'TARGET_MISSED'):'PENDING'};
}
export async function watermelonResearch(env:Config,p:URLSearchParams){
 const day=p.get('day')||'',page=Number(p.get('page')||'1'),limit=20;
 if(!validDay(day)||!Number.isInteger(page)||page<1||page>500)throw new InvalidWatermelonQuery();
 if(!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN)throw Error('G79_NOT_CONFIGURED');
 const c=createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{
  const table=await c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='blue_watermelon_research_v1'");
  if(!table.rows.length)return {day,status:'NOT_COLLECTED',items:[],total:null,page};
  const latest=await c.execute('SELECT MAX(trade_day) AS day FROM blue_watermelon_research_v1');
  const r=await c.execute({sql:'SELECT payload_json,payload_sha256,captured_at_utc FROM blue_watermelon_research_v1 WHERE trade_day=?',args:[day]});
  if(!r.rows.length)return {day,status:'NOT_COLLECTED',items:[],total:null,page,latest:latest.rows[0]?.day??null};
  const raw=String(r.rows[0].payload_json);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),v=>v.toString(16).padStart(2,'0')).join('');
  if(digest!==String(r.rows[0].payload_sha256))throw Error('G79_HASH_MISMATCH');
  const snap=JSON.parse(raw) as {day:string;audit:{version:string;observed:number;eligible:number;count:number;source_day_sha256:string;source:string};items:Candidate[]};
  if(snap.day!==day||snap.audit.version!=='R1_G79_G75_FROZEN_V1'||!Array.isArray(snap.items)||snap.items.length!==snap.audit.count)throw Error('G79_PAYLOAD_INVALID');
  const audit=await c.execute({sql:'SELECT row_count,day_sha256,source FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',args:[day]});
  if(!audit.rows.length||Number(audit.rows[0].row_count)!==snap.audit.observed||String(audit.rows[0].day_sha256)!==snap.audit.source_day_sha256||String(audit.rows[0].source)!==snap.audit.source)throw Error('G79_EOD_AUDIT_CHANGED');
  const items=snap.items.slice((page-1)*limit,page*limit);
  const cal=await c.execute({sql:'SELECT trade_day FROM blue_eod_ingest_audit_v1 WHERE trade_day>? AND row_count>=1700 ORDER BY trade_day LIMIT 60',args:[day]});
  const dates=cal.rows.map(x=>String(x.trade_day));
  const grouped=new Map<string,Candle[]>();
  if(items.length&&dates.length){
   const rows=await c.execute({sql:'SELECT trade_day,code,open,high,low,close FROM blue_eod_daily_v1 WHERE code IN ('+items.map(()=>'?').join(',')+') AND trade_day IN ('+dates.map(()=>'?').join(',')+') ORDER BY code,trade_day',args:[...items.map(x=>x.code),...dates]});
   for(const x of rows.rows){const code=String(x.code),a=grouped.get(code)||[];a.push({day:String(x.trade_day),o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close)});grouped.set(code,a);}
  }
  return {day,status:'READY',total:snap.items.length,page,limit,latest:latest.rows[0]?.day??null,audit:snap.audit,captured_at:r.rows[0].captured_at_utc,calendar_basis:'AUDITED_STORED_SESSIONS_NOT_EXCHANGE_CALENDAR',items:items.map(x=>({...x,tracking:trackWatermelon(dates,grouped.get(x.code)||[],x.close)}))};
 }finally{c.close()}
}
