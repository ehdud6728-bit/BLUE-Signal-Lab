import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {g80Coverage} from './g80-display-coverage.mjs';
test('coverage separates missing receipt, count mismatch, and eligible non-candidates',async()=>{
 const day='2026-12-16',hash='a'.repeat(64),digest=createHash('sha256').update(JSON.stringify([['000001',hash]])).digest('hex');
 let receipt={row_count:1,candidate_count:0,observed:1700,source_day_sha256:hash,overlay_sha256:digest,version:'G80_OVERLAY_V1'};
 const db={async execute({sql}){assert.match(sql,/^SELECT/);
  if(sql.includes('sqlite_master'))return {rows:['blue_eod_ingest_audit_v1','blue_eod_daily_v1','blue_g80_overlay_v1','blue_g80_overlay_audit_v1'].map(name=>({name}))};
  if(sql.includes('ORDER BY trade_day DESC'))return {rows:[{trade_day:day,row_count:1700,day_sha256:hash}]};
  if(sql.startsWith('SELECT COUNT'))return {rows:[{n:1700}]};
  if(sql.startsWith('SELECT row_count'))return {rows:receipt?[receipt]:[]};
  return {rows:[{code:'000001',eod_code:'000001',close_price:100,eod_close:100,candidate:0,row_sha256:hash}]};
 }};
 let r=(await g80Coverage(db,day)).days[0];assert.equal(r.status,'RECEIPT_COUNTS_AND_CLOSE_MATCH');assert.equal(r.candidates,0);assert.equal(r.not_in_overlay,1699);
 receipt={...receipt,row_count:2};assert.equal((await g80Coverage(db,day)).days[0].status,'G80_COUNT_MISMATCH');
 receipt=null;assert.equal((await g80Coverage(db,day)).days[0].status,'NO_G80_RECEIPT');
});
