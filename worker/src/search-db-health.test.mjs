import test from 'node:test';
import assert from 'node:assert/strict';
import {probeHealth} from './search-db-health.mjs';
test('health uses bounded read-only probes and preserves audit count',async()=>{
 const queries=[];let closes=0;
 const clientFactory=()=>({close(){closes++;},async execute({sql,args}){
  queries.push({sql,args});
  if(sql.includes('row_count'))return {rows:[{row_count:10}]};
  if(sql.includes('COUNT(*)'))return {rows:[{n:10}]};
  if(sql.includes('AS matched'))return {rows:[{matched:1}]};
  if(sql.includes('AS bytes'))return {rows:[{bytes:123}]};
  if(sql.includes('pragma_page_count'))return {rows:[{pages:10,page_size:4096,free_pages:1}]};
  return {rows:[]};
 }});
 const out=await probeHealth({day:'2026-11-27',clientFactory});
 assert.equal(out.indexed_count_matches_audit,true);
 assert.equal(queries.length,9);assert.equal(closes,9);
 assert.ok(queries.every(q=>q.sql.startsWith('SELECT ')&&!q.sql.includes(';')));
 assert.equal(out.stages.json_size_sample.bytes[0],123);
});
test('invalid date is rejected without DB access',async()=>{
 await assert.rejects(probeHealth({day:'2026-02-30',clientFactory:()=>{throw Error('must not connect');}}),/INVALID_HEALTH_SCOPE/);
});
test('missing audit prevents further reads',async()=>{
 let calls=0;const out=await probeHealth({day:'2026-11-27',clientFactory:()=>({close(){},execute:async()=>{calls++;return {rows:[]};}})});
 assert.equal(out.status,'NO_VALID_AUDIT');assert.equal(calls,4);
});
test('timeout closes connection and records failure',async()=>{
 let closed=0;const out=await probeHealth({day:'2026-11-27',timeoutMs:5,clientFactory:()=>({close(){closed++;},execute:async()=>new Promise(()=>{})})});
 assert.equal(out.status,'NO_VALID_AUDIT');assert.equal(out.stages.connect.kind,'TIMEOUT');assert.equal(closed,4);
});
