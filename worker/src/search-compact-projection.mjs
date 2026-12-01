/** Isolated one-day search projection pilot. No production routing. */
import {createHash} from 'node:crypto';
export const VERSION='BLUE_SEARCH_COMPACT_V1';
export const DAY='2026-11-27';
export const PILOT_DAYS=['2026-11-27','2026-11-30'];
export function validCompactDay(day){
 if(typeof day!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(day))return false;
 const d=new Date(day+'T00:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===day;
}
export const ROWS='blue_search_compact_rows_v1';
export const AUDIT='blue_search_compact_audit_v1';
export const ROW_DDL=`CREATE TABLE IF NOT EXISTS ${ROWS} (
 trade_day TEXT NOT NULL,code TEXT NOT NULL,run_id TEXT NOT NULL,
 signal_names TEXT NOT NULL,close_price INTEGER NOT NULL,row_sha256 TEXT NOT NULL,
 source_payload_sha256 TEXT NOT NULL,record_json TEXT NOT NULL,
 compact_sha256 TEXT NOT NULL,PRIMARY KEY(trade_day,code))`;
export const HASH_INDEX_DDL=`CREATE INDEX IF NOT EXISTS blue_search_compact_day_hash_v1 ON ${ROWS}(trade_day,source_payload_sha256)`;
export const AMOUNT_INDEX_DDL=`CREATE INDEX IF NOT EXISTS blue_search_compact_day_amount_v1 ON ${ROWS}(trade_day,CAST(json_extract(json_extract(record_json,'$.extras'),'$.traded_amount_krw') AS REAL))`;
export const AUDIT_DDL=`CREATE TABLE IF NOT EXISTS ${AUDIT} (
 trade_day TEXT PRIMARY KEY,row_count INTEGER NOT NULL,observed_stocks INTEGER NOT NULL,
 signal_events INTEGER NOT NULL,source_payload_sha256 TEXT NOT NULL,source_audit_sha256 TEXT NOT NULL,
 projection_sha256 TEXT NOT NULL,projection_version TEXT NOT NULL)`;
export const sha=x=>createHash('sha256').update(x).digest('hex');
export const assert=(v,c)=>{if(!v)throw Error(c)};
const HASH=/^[a-f0-9]{64}$/;
const CODE=/^[0-9A-Z]{6}$/;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function keep(obj,keys){return Object.fromEntries(keys.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]));}
function compactSetup(s){
 if(!object(s))return s;
 const out=keep(s,['label']);
 if(Object.hasOwn(s,'horizons')){
  const h=s.horizons;
  if(!object(h))out.horizons=h;
  else{
   out.horizons={};
   if(Object.hasOwn(h,'10')){
    const v=h['10'];
    if(!object(v))out.horizons['10']=v;
    else{
     const ten=keep(v,['n','up_pct','median_return_pct','mean_return_pct']);
     if(Object.hasOwn(v,'cases'))ten.cases=Array.isArray(v.cases)?v.cases.map(c=>object(c)?keep(c,['signal_day']):c):v.cases;
     out.horizons['10']=ten;
    }
   }
  }
 }
 return out;
}
export function projectRow(row,audit){
 const day=audit.trade_day;assert(validCompactDay(day),'PILOT_DAY_NOT_ALLOWED');
 const raw=String(row.record_json);
 assert(HASH.test(String(row.row_sha256))&&sha(raw)===row.row_sha256,'SOURCE_ROW_HASH_MISMATCH');
 assert(row.source_payload_sha256===audit.source_payload_sha256,'SOURCE_PAYLOAD_REFERENCE_MISMATCH');
 const v=JSON.parse(raw);
 assert(row.trade_day===day&&v.trade_day===day&&CODE.test(String(row.code))&&v.code===row.code&&
  v.run_id===row.run_id&&v.signal_names===row.signal_names&&v.close_price===Number(row.close_price)&&
  Number.isSafeInteger(v.close_price)&&v.close_price>0&&object(v.extras)&&object(v.stats)&&
  v.chart?.asof===day&&v.chart?.version==='R10_CHART_V1'&&Array.isArray(v.chart.bars)&&v.chart.bars.length>0&&
  v.chart.bars.at(-1)?.t===day&&Number(v.chart.bars.at(-1)?.c)===v.close_price,
  'SOURCE_ROW_IDENTITY_MISMATCH');
 assert(v.supply_distance_pct===null||Number.isFinite(v.supply_distance_pct),'SOURCE_SUPPLY_INVALID');
 // Keep exact JSON value types. Only fields not consumed by basic search are removed.
 const stats=Object.hasOwn(v.stats,'setups')?{setups:Array.isArray(v.stats.setups)?v.stats.setups.map(compactSetup):
  object(v.stats.setups)?Object.fromEntries(Object.entries(v.stats.setups).map(([k,s])=>[k,compactSetup(s)])):v.stats.setups}:{};
 const compact=JSON.stringify({trade_day:v.trade_day,code:v.code,run_id:v.run_id,signal_names:v.signal_names,
  close_price:v.close_price,supply_distance_pct:v.supply_distance_pct,extras:v.extras,stats,
  chart:{version:v.chart.version,asof:v.chart.asof}});
 assert(Buffer.byteLength(compact)<Buffer.byteLength(raw),'PROJECTION_NOT_SMALLER');
 return {trade_day:day,code:row.code,run_id:row.run_id,signal_names:row.signal_names,close_price:Number(row.close_price),
  row_sha256:row.row_sha256,source_payload_sha256:row.source_payload_sha256,record_json:compact,compact_sha256:sha(compact)};
}
export function validateDay(rows,audit){
 assert(validCompactDay(audit.trade_day)&&HASH.test(String(audit.source_payload_sha256))&&HASH.test(String(audit.source_audit_sha256))&&
  Number.isSafeInteger(Number(audit.row_count))&&Number(audit.row_count)>0&&Number(audit.row_count)<=2000&&
  rows.length===Number(audit.row_count)&&Number(audit.observed_stocks)>=1700,'INVALID_SOURCE_AUDIT');
 let prior='',events=0,bytes=0;const payload=createHash('sha256');
 const projected=rows.map(row=>{
  assert(typeof row.code==='string'&&row.code>prior,'SOURCE_ORDER_OR_DUPLICATE');prior=row.code;
  const names=String(row.signal_names).split(',');
  assert(names.length&&names.every(x=>/^[A-Z0-9_]{2,60}$/.test(x))&&new Set(names).size===names.length&&names.slice().sort().join(',')===row.signal_names,'SOURCE_SIGNAL_NAMES_INVALID');
  events+=names.length;bytes+=Buffer.byteLength(row.record_json);assert(bytes<64_000_000,'SOURCE_BYTE_LIMIT');
  payload.update(row.record_json).update('\n');return projectRow(row,audit);
 });
 assert(events===Number(audit.signal_events)&&payload.digest('hex')===audit.source_payload_sha256,'SOURCE_FULL_PAYLOAD_MISMATCH');
 return {rows:projected,source_bytes:bytes,compact_bytes:projected.reduce((a,r)=>a+Buffer.byteLength(r.record_json),0),
  projection_sha256:sha(projected.map(r=>r.code+':'+r.row_sha256+':'+r.compact_sha256+'\n').join(''))};
}
export const COLUMNS=['trade_day','code','run_id','signal_names','close_price','row_sha256','source_payload_sha256','record_json','compact_sha256'];
export function sameRow(a,b){return COLUMNS.every(k=>k==='close_price'?Number(a[k])===Number(b[k]):String(a[k])===String(b[k]));}
export function mapPilotSql(sql){
 assert(/^\s*(SELECT|WITH)\s/i.test(sql)&&!sql.includes(';'),'PILOT_READ_ONLY');
 return sql.replace(/\bblue_research_signals_v1\b/g,ROWS).replace(/\bblue_research_signal_audit_v1\b/g,AUDIT);
}
