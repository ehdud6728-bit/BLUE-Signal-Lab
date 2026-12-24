import {createClient} from '@libsql/client/web';
import assert from 'node:assert/strict';
import {readEntryPoint} from './src/turso-entry-point.ts';
import {classifyEntry,ENTRY_VERSION} from '../web/src/entry-point-search.ts';
if(!process.env.TURSO_DATABASE_URL||!process.env.TURSO_AUTH_TOKEN)throw Error('ENTRY_SECRET_MISSING');
const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
let queries=0;
const readOnly={execute:async q=>{const sql=typeof q==='string'?q:q.sql;assert(/^SELECT\s/i.test(sql.trim())&&!/;|\b(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|REPLACE)\b/i.test(sql));queries++;return db.execute(q)}};
try{
 const v=await readEntryPoint(readOnly,new URLSearchParams());
 assert.equal(v.version,ENTRY_VERSION);assert.ok(v.eligible>0);assert.ok(v.observed>=v.eligible);
 assert.equal(new Set(v.items.map(r=>r.code)).size,v.items.length);
 const counts={};const ledger={matched:0,absent:0,unknown:0};for(const r of v.items){assert.equal(r.bars.at(-1).t,v.day);assert.equal(r.close,r.bars.at(-1).c);assert.ok(r.bars.every(b=>b.t<=v.day));counts[r.state]=(counts[r.state]||0)+1;ledger[r.existingPattern===null?'unknown':r.existingPattern?'matched':'absent']++;
 if(r.crossDay&&r.bars.some(b=>b.t<r.crossDay))assert.equal(classifyEntry(r.bars)?.state,r.state);
 }
 console.log(JSON.stringify({status:'PASS',day:v.day,latestEod:v.latestEod,eligible:v.eligible,observed:v.observed,items:v.items.length,unresolved:v.unresolved,archiveWindows:v.archiveWindows,counts,ledger,queries}));
}catch(e){console.error('ENTRY_READ_ONLY_FAILED',String(e?.message||'').match(/^(ENTRY_[A-Z_]+|G80_OVERLAY_NOT_COLLECTED)$/)?.[0]||'SOURCE_OR_QUERY_ERROR');process.exitCode=1}finally{db.close()}
