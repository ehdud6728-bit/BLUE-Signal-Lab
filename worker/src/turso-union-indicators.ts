import {createClient} from '@libsql/client/web';
type Client=Pick<ReturnType<typeof createClient>,'execute'|'close'>;
const hash=(s:string)=>/^[a-f0-9]{64}$/.test(s);
const need=(ok:unknown)=>{if(!ok)throw Error('G143_INDICATOR_VALIDATION')};
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const validDay=(s:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const FIELDS=['ma20','ma40','ma50','ma60','ma112','ma224','rsi','rsi_signal','macd_12_26_9','macd_signal_9','slow_14_3_3_k','slow_14_3_3_d','slow_12_5_5_k','slow_12_5_5_d','slow_20_12_12_k','slow_20_12_12_d','amount_ratio20'];
const CROSSES=['rsi_gc','macd_gc','slow_14_3_3_gc','slow_12_5_5_gc','slow_20_12_12_gc','ma50_cross','ma60_cross','ma112_cross','ma224_cross'];
export class InvalidUnionIndicatorsQuery extends Error{constructor(){super('INVALID_UNION_INDICATORS_QUERY')}}
export function indicatorDay(p:URLSearchParams){const day=p.get('day')??'';if(!validDay(day)||[...p.keys()].length!==1)throw new InvalidUnionIndicatorsQuery();return day}
const missing=(day:string)=>({storage:'TURSO',day,status:'NOT_IMPORTED',items:[]});
export async function readUnionIndicators(c:Client,day:string){
 const tables=await c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_indicators_daily_v1','blue_indicators_audit_v1')");
 if(tables.rows.length!==2)return missing(day);
 const audit=async()=>c.execute({sql:'SELECT row_count,matched_stocks,source_payload_sha256,source_audit_sha256 FROM blue_indicators_audit_v1 WHERE trade_day=?',args:[day]});
 const a=await audit();if(!a.rows.length)return missing(day);
 const x=a.rows[0],n=Number(x.row_count),matched=Number(x.matched_stocks),proof=String(x.source_payload_sha256);
 need(a.rows.length===1&&Number.isSafeInteger(n)&&n>=1700&&n<=10000&&Number.isSafeInteger(matched)&&matched>=0&&matched<=n&&hash(proof)&&hash(String(x.source_audit_sha256)));
 const e=await c.execute({sql:'SELECT row_count FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',args:[day]});
 need(e.rows.length===1&&Number(e.rows[0].row_count)===n);
 const prices=await c.execute({sql:'SELECT code,market,close FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code LIMIT 10001',args:[day]});
 need(prices.rows.length===n);
 let cursor='',bytes=0,hit=0;const raw:string[]=[];const items:any[]=[];
 for(;;){
  const p=await c.execute({sql:'SELECT code,close_price,record_json,row_sha256,source_payload_sha256 FROM blue_indicators_daily_v1 WHERE trade_day=? AND code>? ORDER BY code LIMIT 250',args:[day,cursor]});
  for(const row of p.rows){
   const code=String(row.code),line=String(row.record_json),v=JSON.parse(line),price=prices.rows[items.length];
   need(/^[0-9A-Z]{6}$/.test(code)&&code>cursor&&row.source_payload_sha256===proof&&hash(String(row.row_sha256))&&v.trade_day===day&&v.code===code&&Number.isSafeInteger(v.close_price)&&v.close_price>0&&Number(row.close_price)===v.close_price&&price?.code===code&&Number(price.close)===v.close_price&&price.market===v.market&&['KOSPI','KOSDAQ'].includes(v.market)&&Number.isSafeInteger(v.history_bars)&&v.history_bars>=1&&['ELIGIBLE','INSUFFICIENT_HISTORY','SUSPICIOUS_GAP'].includes(v.eligibility));
   need(v.indicators&&typeof v.indicators==='object'&&!Array.isArray(v.indicators)&&v.crosses&&typeof v.crosses==='object'&&!Array.isArray(v.crosses)&&Object.values(v.indicators).every(z=>z===null||typeof z==='number'&&Number.isFinite(z))&&Object.values(v.crosses).every(z=>typeof z==='boolean')&&Array.isArray(v.signal_names)&&v.signal_names.every((s:unknown)=>typeof s==='string'&&/^[A-Z0-9_]{2,60}$/.test(s))&&v.signal_names.join(',')===[...new Set(v.signal_names)].sort().join(',')&&(v.eligibility==='ELIGIBLE'||!v.signal_names.length));
   if(v.signal_names.length)hit++;
   bytes+=new TextEncoder().encode(line).length+1;need(bytes<32000000);
   cursor=code;raw.push(line+'\n');
   items.push({code,close:v.close_price,eligibility:v.eligibility,history:v.history_bars,values:Object.fromEntries(FIELDS.filter(k=>Object.hasOwn(v.indicators,k)).map(k=>[k,v.indicators[k]])),crosses:Object.fromEntries(CROSSES.filter(k=>Object.hasOwn(v.crosses,k)).map(k=>[k,v.crosses[k]]))});
   need(items.length<=n);
  }
  if(p.rows.length<250)break;
 }
 // Full canonical payload digest is checked, not merely the page or copied receipt.
 need(items.length===n&&hit===matched&&await digest(raw.join(''))===proof&&JSON.stringify((await audit()).rows)===JSON.stringify(a.rows));
 return {storage:'TURSO',day,status:'READY',proof,observed:n,items};
}
export async function tursoUnionIndicators(env:{TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string},p:URLSearchParams){
 const day=indicatorDay(p);
 if(!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN)throw Error('G143_NOT_CONFIGURED');
 const c=createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{return await readUnionIndicators(c,day)}finally{c.close()}
}
