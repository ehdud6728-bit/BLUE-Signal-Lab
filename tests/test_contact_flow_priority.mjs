import assert from 'node:assert/strict';
import test from 'node:test';
import {fetchPriority} from '../tools/turso/contact-flow-priority.mjs';
const h='a'.repeat(64),d='2026-12-30';
function fixture(bad=false){
 const queries=[];
 const db={execute:async({sql,args})=>{
  queries.push(sql);
  assert.match(sql,/^SELECT\b/);
  let rows;
  if(sql.includes('sqlite_master'))rows=['blue_eod_ingest_audit_v1','blue_eod_daily_v1','blue_research_signals_v1','blue_research_signal_audit_v1','blue_g80_overlay_v1','blue_g80_overlay_audit_v1'].map(name=>({name}));
  else if(sql.includes('FROM blue_eod_ingest_audit_v1'))rows=[{trade_day:d,row_count:1800,day_sha256:h}];
  else if(sql.includes('COUNT(*) AS n FROM blue_eod_daily_v1'))rows=[{n:1800}];
  else if(sql.includes('FROM blue_research_signal_audit_v1'))rows=[{row_count:1,observed_stocks:1800,source_payload_sha256:h,source_audit_sha256:h}];
  else if(sql.includes('FROM blue_research_signals_v1 s'))rows=[{code:'005930',close_price:100,source_payload_sha256:h,eod_code:'005930',eod_close:bad?101:100}];
  else if(sql.includes('FROM blue_g80_overlay_audit_v1'))rows=[{row_count:1700,candidate_count:1,observed:1800,source_day_sha256:h,overlay_sha256:h,version:'G80_OVERLAY_V1'}];
  else if(sql.includes('COUNT(*) AS n FROM blue_g80_overlay_v1'))rows=[{n:1700}];
  else if(sql.includes('FROM blue_g80_overlay_v1 o'))rows=[{code:'000660',close_price:200,eod_code:'000660',eod_close:200}];
  else throw new Error(sql);
  return {rows};
 }};
 return {db,queries};
}
test('select-only, exact audited candidates',async()=>{const {db,queries}=fixture();const r=await fetchPriority(db,d);assert.equal(r.rows.length,2);assert.deepEqual(r.rows.map(x=>x.source),['SIGNAL','G80']);assert.ok(queries.every(x=>x.startsWith('SELECT')));});
test('reject price mismatch without dropping other valid source',async()=>{const {db}=fixture(true);const r=await fetchPriority(db,d);assert.equal(r.rows.length,1);assert.equal(r.rows[0].source,'G80');assert.ok(r.status.some(x=>x.source==='SIGNAL'&&x.status==='INVALID_OR_UNAVAILABLE'));});
