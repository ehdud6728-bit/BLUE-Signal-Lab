import {createHash} from 'node:crypto';
import {validateOverlay} from './watermelon-overlay-import.mjs';
import {w03Lines,w03Evaluate,w03Matches} from '../../web/src/w03-research.ts';
import {g80MatchingBars} from '../../web/src/g80-mini-overlay.ts';
import {W03_SNAPSHOT_VERSION,validateW03Stored,w03Assert as ok} from '../../web/src/w03-snapshot.ts';
const sha=s=>createHash('sha256').update(s).digest('hex');
const dayOK=s=>typeof s==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function seed(o){
 const [a,b]=o.bars.slice(-2);
 const ge=(x,y)=>x>=y-Math.max(1e-7,Math.abs(x)*1e-7,Math.abs(y)*1e-7);
 return Math.abs(b.blue/b.legacy-1)*100<=1+1e-6&&ge(b.l,b.green)&&['blue','legacy'].some(k=>ge(b[k],b.l)&&ge(b.h,b[k])&&ge(b.c,b[k])&&ge(a.c,a[k]));
}
const eq=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.max(1e-7,Math.abs(b)*1e-9);
export async function buildW03Snapshot(c,input,overlay,snapshot){
 const records=validateOverlay(overlay,snapshot),a=overlay.audit,d=overlay.day;
 ok(input?.version==='G150_W03_INPUT_V1'&&input.day===d&&input.source_day_sha256===a.source_day_sha256&&JSON.stringify(input.source_sha256_by_year)===JSON.stringify(a.source_sha256_by_year),'INPUT_SOURCE');
 const days=input.calendar;
 ok(Array.isArray(days)&&days.length<=1000&&days[0]==='2024-01-02'&&days.at(-1)===d&&days.every((v,i)=>dayOK(v)&&(!i||v>days[i-1])),'INPUT_CALENDAR');
 const selected=overlay.rows.filter(seed);
 ok(Array.isArray(input.segments)&&input.segments.length===selected.length&&input.segments.every((s,i)=>s.code===selected[i].code&&Array.isArray(s.bars)&&s.bars.length<=1000),'INPUT_CANDIDATE_SCOPE');
 const receipt=await c.execute({sql:'SELECT row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',args:[d]});
 ok(receipt.rows.length===1&&Number(receipt.rows[0].row_count)===a.observed&&receipt.rows[0].source===a.source&&receipt.rows[0].day_sha256===a.source_day_sha256,'EOD_RECEIPT');
 const prices=await c.execute({sql:'SELECT code,name,market,open,high,low,close,volume,amount FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',args:[d]});
 const by=new Map(prices.rows.map(x=>[String(x.code),x]));
 ok(prices.rows.length===a.observed&&by.size===a.observed,'EOD_COUNT');
 for(const o of overlay.rows){
  const p=by.get(o.code),b=o.bars.at(-1);
  ok(p&&['KOSPI','KOSDAQ'].includes(p.market)&&['open','high','low','close','volume'].every((k,i)=>Number(p[k])===b[['o','h','l','c','v'][i]])&&p.amount!=null&&Number.isSafeInteger(Number(p.amount))&&Number(p.amount)>=0,'EOD_PARITY');
 }
 const items=selected.map((o,i)=>{
  const bars=input.segments[i].bars,p=by.get(o.code),b=o.bars.at(-1),base={code:o.code,close:o.close,amount:Number(p.amount),history_sha256:sha(JSON.stringify(bars))};
  const unknown=reason=>({...base,verdict:'UNKNOWN',reason});
  const ix=days.indexOf(o.history_start),expected=days.slice(ix);
  if(ix<0||bars.length!==expected.length||bars.length<225||bars.some((x,j)=>x?.t!==expected[j]))return unknown('HISTORY_INCOMPLETE');
  if(bars.some(x=>x.market!==p.market||!['o','h','l','c','v','amount'].every(k=>Number.isSafeInteger(x[k])&&x[k]>0)))return unknown('HISTORY_INVALID');
  if(bars.at(-1).amount!==base.amount||g80MatchingBars(o,d,o.close,bars).length!==11||o.bars.some((x,j)=>x.v!==bars[bars.length-11+j].v))return unknown('HISTORY_G80_CONFLICT');
  const lines=w03Lines(bars);if(!lines)return unknown('HISTORY_INVALID');
  if(o.bars.some((x,j)=>{const k=bars.length-11+j;return !eq(lines.blue[k],x.blue)||!eq(lines.old[k],x.legacy)||!eq(lines.green[k],x.green)}))return unknown('LINE_PARITY_FAILED');
  const metrics=w03Evaluate(bars,lines);
  if(!w03Matches(metrics,'base'))return {...base,verdict:'NO_MATCH'};
  return {...base,verdict:'MATCH',name:String(p.name||o.code),market:p.market,blue:b.blue,ema:b.green,g80_overlay:o,metrics};
 });
 const v={version:W03_SNAPSHOT_VERSION,day:d,observed:a.observed,eligible:a.eligible,overlay_sha256:sha(JSON.stringify(records.map(x=>[x.code,x.hash]))),source_day_sha256:a.source_day_sha256,source_sha256_by_year:a.source_sha256_by_year,input_sha256:sha(JSON.stringify(input)),eligible_anchors:overlay.rows.map(o=>[o.code,o.close]),items};
 return validateW03Stored(v,d);
}
export async function saveW03Snapshot(c,v,mode,requireStoredScope=false){
 validateW03Stored(v,v.day);ok(['dry_run','apply'].includes(mode),'MODE');
 const payload=JSON.stringify(v),digest=sha(payload),counts={MATCH:0,NO_MATCH:0,UNKNOWN:0};
 for(const x of v.items)counts[x.verdict]++;
 ok(Buffer.byteLength(payload)<=2_000_000,'SIZE');
 const info={day:v.day,observed:v.observed,eligible:v.eligible,seeds:v.items.length,counts,sha:digest};
 // Unknown candidates are preserved, not silently called no-match. Reject all-unknown publications.
 ok(!v.items.length||counts.MATCH+counts.NO_MATCH>0,'ALL_UNKNOWN');
 if(mode==='dry_run'&&!requireStoredScope)return {status:'G150_DRY_RUN_VERIFIED',...info};
 const a=await c.execute({sql:'SELECT a.overlay_sha256,a.source_day_sha256,a.observed,a.row_count,e.day_sha256,e.row_count AS eod_count FROM blue_g80_overlay_audit_v1 a JOIN blue_eod_ingest_audit_v1 e ON e.trade_day=a.trade_day WHERE a.trade_day=?',args:[v.day]});
 const x=a.rows[0];
 ok(a.rows.length===1&&x.overlay_sha256===v.overlay_sha256&&x.source_day_sha256===v.source_day_sha256&&x.day_sha256===v.source_day_sha256&&Number(x.observed)===v.observed&&Number(x.eod_count)===v.observed&&Number(x.row_count)===v.eligible,'PUBLISHED_G80_SCOPE');
 if(mode==='dry_run')return {status:'G150_DRY_RUN_VERIFIED',...info};
 await c.execute('CREATE TABLE IF NOT EXISTS blue_w03_snapshot_v1 (trade_day TEXT PRIMARY KEY,payload_json TEXT NOT NULL,payload_sha256 TEXT NOT NULL,captured_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
 await c.execute({sql:'INSERT INTO blue_w03_snapshot_v1(trade_day,payload_json,payload_sha256) VALUES(?,?,?) ON CONFLICT(trade_day) DO NOTHING',args:[v.day,payload,digest]});
 const read=await c.execute({sql:'SELECT payload_json,payload_sha256 FROM blue_w03_snapshot_v1 WHERE trade_day=?',args:[v.day]});
 ok(read.rows.length===1&&read.rows[0].payload_json===payload&&read.rows[0].payload_sha256===digest,'IMMUTABLE_CONFLICT');
 return {status:'G150_STORED_VERIFIED',...info};
}
