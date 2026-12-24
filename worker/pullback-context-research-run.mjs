import {createClient} from '@libsql/client/web';
import assert from 'node:assert/strict';
import {readEntryPoint} from './src/turso-entry-point.ts';
import {describe,summarize,path,auditedFeatures} from './pullback-context-research.mjs';
const DAYS=['2026-11-25','2026-11-27','2026-12-02','2026-12-04','2026-12-09','2026-12-11','2026-12-16'];
if(!process.env.TURSO_DATABASE_URL||!process.env.TURSO_AUTH_TOKEN)throw Error('CONTEXT_SECRET_MISSING');
const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});let queries=0;
const ro={execute:async q=>{const sql=typeof q==='string'?q:q.sql;assert(/^SELECT\s/i.test(sql.trim())&&!/;|\b(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|REPLACE)\b/i.test(sql));queries++;return db.execute(q)}};
async function crosscheck(events){
 const days=[...new Set(events.flatMap(e=>e.bars.map(b=>b.t)))].sort(),codes=[...new Set(events.map(e=>e.code))].sort();
 if(!days.length)return new Map();
 const dates=await ro.execute({sql:'SELECT a.trade_day,a.row_count,a.source,a.day_sha256,(SELECT COUNT(*) FROM blue_eod_daily_v1 e WHERE e.trade_day=a.trade_day) AS actual FROM blue_eod_ingest_audit_v1 a WHERE a.trade_day>=? AND a.trade_day<=?',args:[days[0],days.at(-1)]});
 const verified=new Set(dates.rows.filter(x=>Number(x.row_count)>=1700&&Number(x.row_count)<=10000&&Number(x.row_count)===Number(x.actual)&&String(x.source).startsWith('KRX_')&&/^[a-f0-9]{64}$/.test(String(x.day_sha256))).map(x=>String(x.trade_day)));
 const out=new Map();
 for(let i=0;i<codes.length;i+=50){const chunk=codes.slice(i,i+50),a=await ro.execute({sql:'SELECT trade_day,code,open,high,low,close,volume,amount FROM blue_eod_daily_v1 WHERE trade_day>=? AND trade_day<=? AND code IN ('+chunk.map(()=>'?').join(',')+')',args:[days[0],days.at(-1),...chunk]});
 for(const x of a.rows){const day=String(x.trade_day),code=String(x.code);if(!verified.has(day))continue;const key=day+'|'+code;assert(!out.has(key));const z={o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close),v:Number(x.volume),amount:x.amount===null?NaN:Number(x.amount)};if(Object.values(z).every(Number.isSafeInteger)&&z.amount>0)out.set(key,z)}}
 return out;
}
try{
 let events=[];const seen=new Set();
 for(const day of DAYS){const v=await readEntryPoint(ro,new URLSearchParams({day}));assert.equal(v.day,day);assert.ok(v.followDays.length>=5);const e=describe(v);
 for(const x of e.events){const key=x.code+'|'+x.day;assert(!seen.has(key));seen.add(key);events.push(x)}
 console.log(JSON.stringify({type:'SCOPE',day,eligible:v.eligible,items:v.items.length,known:e.events.length,missing:e.missing,repeatedGap:e.repeatedGap,ignored:e.ignored,complete5:e.events.filter(x=>path(x)).length}));}
 const lookup=await crosscheck(events);let verified=0;
 for(const e of events){const a=auditedFeatures(e,lookup);verified+=a.verified;e.features={...e.features,...a};const {bars,follow,...row}=e;console.log(JSON.stringify({type:'EVENT',...row,d5:path(e,5),d15:path(e,15)}))}
 console.log(JSON.stringify({type:'RESEARCH',queries,events:events.length,verified,results:summarize(events)}));
}catch(e){console.error('PULLBACK_CONTEXT_FAILED',String(e?.message||'').match(/^(CONTEXT_[A-Z_]+|ENTRY_[A-Z_]+|G80_OVERLAY_NOT_COLLECTED)$/)?.[0]||'SOURCE_OR_QUERY_ERROR');process.exitCode=1}finally{db.close()}
