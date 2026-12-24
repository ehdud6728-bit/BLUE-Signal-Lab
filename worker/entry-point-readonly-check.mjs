import {createClient} from '@libsql/client/web';
import assert from 'node:assert/strict';
import {readEntryPoint} from './src/turso-entry-point.ts';
import {classifyEntry,followMetrics,ENTRY_VERSION} from '../web/src/entry-point-search.ts';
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
 const audit=await readOnly.execute('SELECT trade_day FROM blue_g80_overlay_audit_v1 WHERE trade_day <= (SELECT trade_day FROM blue_eod_ingest_audit_v1 ORDER BY trade_day DESC LIMIT 1 OFFSET 15) ORDER BY trade_day DESC LIMIT 1');
 const old=String(audit.rows[0]?.trade_day??'');
 for(const day of [...new Set(['2026-12-21',old].filter(Boolean))]){
  const h=await readEntryPoint(readOnly,new URLSearchParams({day}));
  let named=0,priceSlots=0,indicatorSlots=0,complete15=0,missing=0;
  assert.ok(h.followDays.length<=15);
  for(const r of h.items){
   if(r.name!==r.code)named++;
   assert.equal(r.bars.at(-1).t,day);
   assert.ok(r.bars.every(b=>b.t<=day));
   assert.equal(r.follow.length,h.followDays.length);
   for(const [i,f] of r.follow.entries()){
    assert.equal(f.offset,i+1);assert.equal(f.day,h.followDays[i]);assert.ok(f.day>day);
    if(!f.bar){missing++;continue}priceSlots++;assert.equal(f.bar.t,f.day);assert.ok(f.bar.h>=f.bar.c&&f.bar.l<=f.bar.c);
    if(f.bar.blue!==null){indicatorSlots++;assert.ok(f.bar.green>0&&f.bar.blue>0)}else assert.equal(f.bar.green,null);
   }
   if(followMetrics(r.close,r.follow).at(-1).status==='OBSERVED')complete15++;
  }
  assert.ok(h.items.length>0&&named>0&&priceSlots>0);
  if(day===old)assert.equal(h.followDays.length,15);
  console.log(JSON.stringify({status:'FOLLOW_PASS',day,items:h.items.length,named,days:h.followDays.length,priceSlots,indicatorSlots,complete15,missing}));
 }
 console.log(JSON.stringify({status:'PASS',day:v.day,latestEod:v.latestEod,eligible:v.eligible,observed:v.observed,items:v.items.length,unresolved:v.unresolved,archiveWindows:v.archiveWindows,counts,ledger,queries,named:v.items.filter(r=>r.name!==r.code).length}));
}catch(e){console.error('ENTRY_READ_ONLY_FAILED',String(e?.message||'').match(/^(ENTRY_[A-Z_]+|G80_OVERLAY_NOT_COLLECTED)$/)?.[0]||'SOURCE_OR_QUERY_ERROR');process.exitCode=1}finally{db.close()}
