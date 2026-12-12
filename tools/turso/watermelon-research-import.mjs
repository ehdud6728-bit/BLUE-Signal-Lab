import {saveOverlay,validateOverlay} from './watermelon-overlay-import.mjs';
import {dirname,join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createClient} from '@libsql/client';
const version='R1_G79_G75_FROZEN_V1';
const hash=s=>createHash('sha256').update(s).digest('hex');
const ok=(v,m)=>{if(!v)throw Error(m)};
const validDay=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export function validateSnapshot(p){
 const {day,audit,items}=p;
 ok(validDay(day)&&audit?.day===day&&audit.version===version&&audit.history_start==='2024-01-02'&&audit.history_end===day&&Number.isInteger(audit.observed)&&audit.observed>=1700&&Number.isInteger(audit.eligible)&&audit.eligible<=audit.observed&&audit.eligible>=0&&/^[a-f0-9]{64}$/.test(audit.source_day_sha256)&&audit.price_basis==='UNADJUSTED_RESEARCH'&&audit.source_sha256_by_year&&Object.values(audit.source_sha256_by_year).every(x=>/^[a-f0-9]{64}$/.test(x)),'G79_AUDIT_INVALID');
 ok(Array.isArray(items)&&items.length===audit.count&&items.length<=audit.eligible&&new Set(items.map(x=>x.code)).size===items.length,'G79_ITEMS_INVALID');
 for(const x of items){
  ok(x.version===version&&/^[0-9A-Z]{6}$/.test(x.code)&&x.day===day&&validDay(x.anchor)&&x.anchor<day&&x.concrete===null&&x.volume_ratio>=0&&x.volume_ratio<=.7&&Array.isArray(x.bars)&&x.bars.length===30,'G79_CANDIDATE_INVALID');
  for(let i=0;i<x.bars.length;i++){
   const b=x.bars[i];ok(validDay(b.t)&&b.t<=day&&(!i||b.t>x.bars[i-1].t)&&['o','h','l','c','v','blue','green','legacy'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k])&&b[k]>0)&&b.h>=Math.max(b.o,b.c,b.l)&&b.l<=Math.min(b.o,b.c,b.h)&&['active','ripe','short','narrow','doji','quiet'].every(k=>typeof b[k]==='boolean')&&b.active===(b.l>b.green)&&b.ripe===(b.c>b.blue),'G79_BAR_INVALID');
  }
  const b=x.bars.at(-1);ok(b.t===day&&b.c===x.close&&b.blue===x.blue&&b.green===x.green&&b.quiet&&x.bars.slice(-3).every(v=>v.active)&&b.l<=b.blue&&b.blue<=b.h&&b.c>=b.blue,'G79_SIGNAL_INVALID');
 }
 return p;
}
export async function saveSnapshot(client,p,mode='dry_run'){
 validateSnapshot(p);ok(['dry_run','apply'].includes(mode),'G79_MODE_INVALID');
 const {day,audit,items}=p;
 const result=await client.execute({sql:'SELECT row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',args:[day]});
 const a=result.rows[0];ok(a&&Number(a.row_count)===audit.observed&&String(a.day_sha256)===audit.source_day_sha256&&String(a.source)===audit.source,'G79_EOD_NOT_AUDITED');
 const prices=await client.execute({sql:'SELECT code,name,open,high,low,close,volume FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',args:[day]});
 ok(prices.rows.length===audit.observed,'G79_EOD_COUNT_MISMATCH');
 const by=new Map(prices.rows.map(x=>[String(x.code),x]));
 for(const x of items){
  const b=x.bars.at(-1),r=by.get(x.code);ok(r&&['open','high','low','close','volume'].every((k,i)=>Number(r[k])===b[['o','h','l','c','v'][i]]),'G79_EOD_PRICE_MISMATCH');
 }
 const payload=JSON.stringify({day,audit,items:items.map(x=>({...x,name:String(by.get(x.code)?.name||'')}))});
 ok(Buffer.byteLength(payload)<8_000_000,'G79_PAYLOAD_TOO_LARGE');
 const sha=hash(payload);
 if(mode==='dry_run')return {status:'DRY_RUN_VERIFIED',day,count:items.length,sha};
 await client.execute('CREATE TABLE IF NOT EXISTS blue_watermelon_research_v1 (trade_day TEXT PRIMARY KEY, payload_json TEXT NOT NULL, payload_sha256 TEXT NOT NULL, captured_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
 await client.execute({sql:'INSERT INTO blue_watermelon_research_v1(trade_day,payload_json,payload_sha256) VALUES(?,?,?) ON CONFLICT(trade_day) DO NOTHING',args:[day,payload,sha]});
 const read=await client.execute({sql:'SELECT payload_json,payload_sha256 FROM blue_watermelon_research_v1 WHERE trade_day=?',args:[day]});
 ok(read.rows.length===1&&String(read.rows[0].payload_sha256)===sha&&String(read.rows[0].payload_json)===payload,'G79_IMMUTABLE_SNAPSHOT_CONFLICT');
 return {status:'STORED_VERIFIED',day,count:items.length,sha};
}
if(process.argv[1]&&process.argv[1].endsWith('/watermelon-research-import.mjs')){
 const mode=process.argv.find(x=>x.startsWith('--mode='))?.slice(7)||'dry_run',file=process.argv.find(x=>x.startsWith('--file='))?.slice(7);
 const url=process.env.TURSO_DATABASE_URL,authToken=process.env.TURSO_AUTH_TOKEN;
 ok(file&&url&&authToken,'G79_CONFIGURATION_MISSING');
 const client=createClient({url,authToken,intMode:'string'});
 try{
  const snapshot=validateSnapshot(JSON.parse(await readFile(file,'utf8'))),overlay=JSON.parse(await readFile(join(dirname(file),'overlay.json'),'utf8'));
  validateOverlay(overlay,snapshot);
  const w03File=process.argv.find(x=>x.startsWith('--w03-file='))?.slice(11),w03Only=process.argv.includes('--w03-only');
  ok(!w03Only||w03File,'G150_W03_INPUT_REQUIRED');
  if(!w03Only){console.log(JSON.stringify(await saveSnapshot(client,snapshot,mode)));console.log(JSON.stringify(await saveOverlay(client,overlay,snapshot,mode)));}
  if(w03File){
   const {buildW03Snapshot,saveW03Snapshot}=await import('./w03-snapshot-import.mjs');
   const input=JSON.parse(await readFile(w03File,'utf8')),v=await buildW03Snapshot(client,input,overlay,snapshot);
   console.log(JSON.stringify(await saveW03Snapshot(client,v,mode,w03Only)));
  }
 }
 finally{client.close();}
}
