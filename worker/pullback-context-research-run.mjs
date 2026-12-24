import {createClient} from '@libsql/client/web';
import assert from 'node:assert/strict';
import {readEntryPoint} from './src/turso-entry-point.ts';
import {DAYS,describe,summarize,path} from './pullback-context-research.mjs';
if(!process.env.TURSO_DATABASE_URL||!process.env.TURSO_AUTH_TOKEN)throw Error('CONTEXT_SECRET_MISSING');
const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});let queries=0;
const ro={execute:async q=>{const sql=typeof q==='string'?q:q.sql;assert(/^SELECT\s/i.test(sql.trim())&&!/;|\b(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|REPLACE)\b/i.test(sql));queries++;return db.execute(q)}};
try{
 let events=[];const seen=new Set();
 for(const day of DAYS){const v=await readEntryPoint(ro,new URLSearchParams({day}));assert.equal(v.day,day);assert.ok(v.followDays.length>=5);const e=describe(v);
 for(const x of e.events){const key=x.code+'|'+x.day;assert(!seen.has(key));seen.add(key);events.push(x)}
 console.log(JSON.stringify({type:'SCOPE',day,eligible:v.eligible,items:v.items.length,known:e.events.length,missing:e.missing,repeatedGap:e.repeatedGap,ignored:e.ignored,complete5:e.events.filter(x=>path(x)).length}));}
 // Row-level derived evidence, only research columns and actual public instrument codes/dates.
 for(const e of events){const {bars,follow,...row}=e;console.log(JSON.stringify({type:'EVENT',...row,d5:path(e,5),d15:path(e,15)}))}
 console.log(JSON.stringify({type:'RESEARCH',queries,events:events.length,results:summarize(events)}));
}catch(e){console.error('PULLBACK_CONTEXT_FAILED',String(e?.message||'').match(/^(CONTEXT_[A-Z_]+|ENTRY_[A-Z_]+|G80_OVERLAY_NOT_COLLECTED)$/)?.[0]||'SOURCE_OR_QUERY_ERROR');process.exitCode=1}finally{db.close()}
