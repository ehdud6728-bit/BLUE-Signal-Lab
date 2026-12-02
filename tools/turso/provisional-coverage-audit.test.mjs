import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {auditCollectionCoverage} from './provisional-coverage-audit.mjs';
const day='2026-12-02',ref='2026-12-01',now=new Date('2026-12-02T06:00:00Z');
const regular='KIS_REST_INQUIRE_PRICE_PROVISIONAL';
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE blue_eod_ingest_audit_v1(trade_day,row_count);
 CREATE TABLE blue_eod_daily_v1(trade_day,code);
 CREATE TABLE blue_kis_provisional_daily_v1(trade_day,reference_day,code,market,source,observed_at_utc);
 CREATE TABLE blue_kis_live_quotes_r141(trade_date,code,market,received_at_utc);
 CREATE TABLE blue_kis_live_history_r141(trade_date,code,market,phase,received_at_utc);
 CREATE TABLE blue_kis_provisional_pacing_v1(trade_day,batch_cap,cooldown_until_utc);`);
 db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,1700)').run(ref);
 const e=db.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?)');
 for(let i=0;i<1700;i++)e.run(ref,String(i).padStart(6,'0'));
 const p=db.prepare('INSERT INTO blue_kis_provisional_daily_v1 VALUES(?,?,?,?,?,?)');
 const l=db.prepare('INSERT INTO blue_kis_live_quotes_r141 VALUES(?,?,?,?)');
 const h=db.prepare('INSERT INTO blue_kis_live_history_r141 VALUES(?,?,?,?,?)');
 for(let i=0;i<4;i++)p.run(day,ref,String(i).padStart(6,'0'),'J',regular,i===1?'2026-12-02T00:10:00Z':'2026-12-02T05:20:00Z');
 l.run(day,'000000','J','2026-12-02T05:20:00Z');
 l.run(day,'000001','J','2026-12-02T00:10:00Z');
 l.run(day,'000002','J','2026-12-02T05:21:00Z');
 h.run(day,'000000','J','KRX_REGULAR','2026-12-02T00:10:00Z');
 h.run(day,'000001','J','KRX_REGULAR','2026-12-02T00:10:10Z');
 h.run(day,'000002','J','KRX_REGULAR','2026-12-02T05:20:00Z');
 h.run(day,'000002','NX','NXT_REGULAR','2026-12-02T05:20:00Z');
 h.run(day,'000002','J','KRX_REGULAR','2026-12-02T06:00:00Z');
 db.prepare('INSERT INTO blue_kis_provisional_pacing_v1 VALUES(?,20,?)').run(day,'2026-12-02T06:02:00Z');
 const ro={execute:async({sql,args})=>{assert.match(sql,/^SELECT\b/);return {rows:db.prepare(sql).all(...args)};}};
 return {db,ro};
}
test('separates matched, stale, overwritten and absent receipts, without claiming cron execution',async()=>{
 const {db,ro}=fixture();try{
 const r=await auditCollectionCoverage(ro,day,now);
 assert.deepEqual(r.reference,{day:ref,expected:1700,actual:1700,ready:true});
 const a=r.coverage.by_source[0];
 assert.equal(a.rows,4);assert.equal(a.exact_receipt,2);assert.equal(a.exact_within90_at_audit,1);assert.equal(a.newer_latest,1);assert.equal(a.missing_latest,1);
 assert.equal(r.regular_receipts.total_receipts,3);assert.equal(r.regular_receipts.minutes_with_receipts,2);assert.equal(r.regular_receipts.minutes_without_receipts,358);
 assert.equal(r.regular_receipts.median_receipts_active_minute,1.5);assert.equal(r.pacing.active_at_audit,true);
 assert.equal(r.coverage.exact_receipt_not_payload_validation,true);assert.ok(!JSON.stringify(r).includes('000002'));
 }finally{db.close();}
});
test('historical audit does not reconstruct past freshness or create absent tables',async()=>{
 const {db,ro}=fixture();try{
 const r=await auditCollectionCoverage(ro,day,new Date('2026-12-03T06:00:00Z'));
 assert.equal(r.coverage.by_source[0].exact_within90_at_audit,null);
 db.exec('DROP TABLE blue_kis_provisional_pacing_v1');
 const m=await auditCollectionCoverage(ro,day,now);assert.equal(m.pacing,null);assert.ok(m.missing_tables.includes('blue_kis_provisional_pacing_v1'));
 await assert.rejects(()=>auditCollectionCoverage(ro,'2026-11-20',now));
 }finally{db.close();}
});
