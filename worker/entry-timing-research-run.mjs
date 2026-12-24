import {createClient} from '@libsql/client/web';
import assert from 'node:assert/strict';
import {readEntryPoint} from './src/turso-entry-point.ts';
import {SAMPLE_DAYS,describe,summarize} from './entry-timing-research.mjs';
if(!process.env.TURSO_DATABASE_URL||!process.env.TURSO_AUTH_TOKEN)throw Error('ENTRY_SECRET_MISSING');
const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});let queries=0;
const ro={execute:async q=>{const sql=typeof q==='string'?q:q.sql;assert(/^SELECT\s/i.test(sql.trim())&&!/;|\b(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|REPLACE)\b/i.test(sql));queries++;return db.execute(q)}};
try{
 const events=[];
 for(const day of SAMPLE_DAYS){
  const v=await readEntryPoint(ro,new URLSearchParams({day}));assert.equal(v.day,day);assert.ok(v.items.length&&v.followDays.length>=5);
  const e=describe(v);events.push(...e);
  const counts={};for(const r of v.items)counts[r.state]=(counts[r.state]||0)+1;
  console.log(JSON.stringify({type:'SCOPE',day,eligible:v.eligible,searchItems:v.items.length,followDays:v.followDays.length,counts,recross:e.filter(x=>x.stage==='POST_FAILURE_RECROSS').length}));
 }
 console.log(JSON.stringify({type:'RESEARCH',days:SAMPLE_DAYS,queries,events:events.length,results:summarize(events)}));
}catch(e){console.error('ENTRY_TIMING_RESEARCH_FAILED',String(e?.message||'').match(/^(ENTRY_[A-Z_]+|G80_OVERLAY_NOT_COLLECTED)$/)?.[0]||'SOURCE_OR_QUERY_ERROR');process.exitCode=1}finally{db.close()}
