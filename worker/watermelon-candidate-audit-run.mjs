import {createClient} from '@libsql/client/web';
import assert from 'node:assert/strict';
import {readEntryPoint} from './src/turso-entry-point.ts';
import {DAYS,sourceEvent,confirm,path} from './reversal-context-research.mjs';
import {observe,summarizeCandidates} from './watermelon-candidate-audit.mjs';
import {periodFollow} from './period-follow-research.mjs';
const A=['2026-11-24','2026-11-26','2026-12-01','2026-12-03','2026-12-08','2026-12-10','2026-12-15'];
if(!process.env.TURSO_DATABASE_URL||!process.env.TURSO_AUTH_TOKEN)throw Error('REVERSAL_SECRET_MISSING');
const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});let queries=0;
const ro={execute:async q=>{const sql=typeof q==='string'?q:q.sql;assert(/^SELECT\s/i.test(sql.trim())&&!/;|\b(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|REPLACE)\b/i.test(sql));queries++;return db.execute(q)}};
async function lookup(events){
 const days=events.flatMap(e=>[...e.bars.map(b=>b.t),...e.follow.filter(s=>s.bar).map(s=>s.day)]).sort(),codes=[...new Set(events.map(e=>e.code))].sort();if(!days.length)return new Map();
 const r=await ro.execute({sql:'SELECT a.trade_day,a.row_count,a.source,a.day_sha256,(SELECT COUNT(*) FROM blue_eod_daily_v1 e WHERE e.trade_day=a.trade_day) AS actual FROM blue_eod_ingest_audit_v1 a WHERE a.trade_day>=? AND a.trade_day<=?',args:[days[0],days.at(-1)]});
 const verified=new Set(r.rows.filter(x=>Number(x.row_count)>=1700&&Number(x.row_count)<=10000&&Number(x.row_count)===Number(x.actual)&&String(x.source).startsWith('KRX_')&&/^[a-f0-9]{64}$/.test(String(x.day_sha256))).map(x=>String(x.trade_day)));const out=new Map();
 for(let i=0;i<codes.length;i+=50){const c=codes.slice(i,i+50),r=await ro.execute({sql:'SELECT trade_day,code,open,high,low,close,volume,amount FROM blue_eod_daily_v1 WHERE trade_day>=? AND trade_day<=? AND code IN ('+c.map(()=>'?').join(',')+')',args:[days[0],days.at(-1),...c]});
 for(const x of r.rows){const d=String(x.trade_day),code=String(x.code);if(!verified.has(d))continue;const k=d+'|'+code;assert(!out.has(k));const v={o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close),v:Number(x.volume),amount:x.amount===null?NaN:Number(x.amount)};if(Object.values(v).every(Number.isSafeInteger)&&v.amount>0)out.set(k,v)}}
 return out;
}
try{
 const events=[];const seen=new Set();
 for(const day of [...A,...DAYS]){const v=await readEntryPoint(ro,new URLSearchParams({day}));assert.equal(v.day,day);const a=v.items.map(sourceEvent).filter(Boolean);for(const x of a){const key=x.code+'|'+x.day;assert(!seen.has(key));seen.add(key);events.push(x)}
 console.log(JSON.stringify({type:'SCOPE',day,items:v.items.length,waveContacts:a.length,followDays:v.followDays.length}));}
 const data=await lookup(events),out=[],context=[];
 for(const e of events){
  const cohort=A.includes(e.day)?'A':'B', x=confirm(e,data),{bars,follow,previous,peakIndex,...meta}=e;
  const states=observe(previous,bars.at(-1));
  out.push({cohort,code:e.code,day:e.day,timing:'CONTACT',states,d5:path(follow,0,5),d15:path(follow,0,15)});
  if(x.status==='CONFIRMED'){
   const b=x.delay?follow[x.delay-1].bar:bars.at(-1),p=x.delay>1?follow[x.delay-2].bar:x.delay===1?bars.at(-1):previous;
   out.push({cohort,code:e.code,day:e.day,timing:'CONFIRMATION',confirmation:x.confirmation,states:observe(p,b),d5:x.d5,d15:x.d15});
  }
  context.push({cohort,...meta,...x});
  const period=periodFollow(e,data);
  console.log(JSON.stringify({type:'PERIOD',cohort,...meta,...period}));
  const compact=b=>b?{t:b.t,o:b.o,h:b.h,l:b.l,c:b.c,v:b.v,blue:b.blue,green:b.green,amount:data.get(b.t+'|'+e.code)?.amount??null}:null;
  console.log(JSON.stringify({type:'CHART',cohort,code:e.code,day:e.day,bars:bars.map(compact),follow:follow.map(s=>({day:s.day,offset:s.offset,bar:compact(s.bar)}))}));
 }
 for(const e of out)console.log(JSON.stringify({type:'EVENT',...e}));
 for(const e of context)console.log(JSON.stringify({type:'CONTEXT',...e}));
 for(const cohort of ['A','B'])console.log(JSON.stringify({type:'RESEARCH',cohort,queries,events:out.filter(e=>e.cohort===cohort).length,results:summarizeCandidates(out.filter(e=>e.cohort===cohort))}));
}catch(e){console.error('REVERSAL_RESEARCH_FAILED',String(e?.message||'').match(/^(REVERSAL_[A-Z_]+|ENTRY_[A-Z_]+|G80_OVERLAY_NOT_COLLECTED)$/)?.[0]||'SOURCE_OR_QUERY_ERROR');process.exitCode=1}finally{db.close()}
