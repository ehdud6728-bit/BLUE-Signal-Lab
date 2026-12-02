import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classify,validateInputs,inventory} from './indicator-only-backfill.mjs';
const h='a'.repeat(64),e={trade_day:'2026-11-30',row_count:2658,day_sha256:h,source:'KRX_PYKRX_EXACT_DAY_VERIFIED'};
const a={trade_day:e.trade_day,row_count:2658,matched_stocks:506,source_payload_sha256:h,source_audit_sha256:h};
test('only genuinely missing days selected; partial and corrupt audit excluded',()=>{
 assert.equal(classify(e,null,0,0),'MISSING');
 assert.equal(classify(e,null,1,0),'PARTIAL_WITHOUT_AUDIT');
 assert.equal(classify(e,a,2658,2658),'AUDIT_COUNT_MATCH');
 assert.equal(classify(e,a,2657,2657),'INDICATOR_AUDIT_CONFLICT');
 assert.equal(classify(e,a,2658,2657),'INDICATOR_AUDIT_CONFLICT');
 assert.equal(classify({...e,day_sha256:'bad'},null,0,0),'EOD_AUDIT_INVALID');
});
test('bounded past dates and apply confirmation required',()=>{
 const x={start:'2026-10-22',end:'2026-11-30',mode:'apply',limit:5,confirm:'blue-turso-indicator-backfill'};
 assert.doesNotThrow(()=>validateInputs(x,'2026-12-02'));
 for(const change of [{confirm:''},{start:'2026-01-01'},{end:'2026-12-02'},{limit:6},{start:'2026-11-31'}])assert.throws(()=>validateInputs({...x,...change},'2026-12-02'));
});
test('missing both indicator tables is valid initial inventory; no SQL writes',async()=>{
 const db={execute:async q=>{const sql=typeof q==='string'?q:q.sql;assert.match(sql,/^SELECT/);return {rows:sql.includes('sqlite_master')?[{name:'blue_eod_daily_v1'},{name:'blue_eod_ingest_audit_v1'}]:[e]}}};
 assert.equal((await inventory(db,'2026-11-30','2026-11-30'))[0].status,'MISSING');
});
test('existing indicator audit inventory and orphan detection',async()=>{
 const db={execute:async q=>{const sql=typeof q==='string'?q:q.sql;assert.match(sql,/^SELECT/);return {rows:sql.includes('sqlite_master')?['blue_eod_daily_v1','blue_eod_ingest_audit_v1','blue_indicators_daily_v1','blue_indicators_audit_v1'].map(name=>({name})):sql.includes('COUNT(*)')?[{trade_day:e.trade_day,actual:2658,matching:2658}]:sql.includes('FROM blue_indicators_audit_v1')?[a,{...a,trade_day:'2026-11-27'}]:[e]}}};
 const result=await inventory(db,'2026-11-27','2026-11-30');
 assert.equal(result[0].status,'AUDIT_COUNT_MATCH');assert.equal(result[1].status,'INDICATOR_WITHOUT_EOD_AUDIT');
});
