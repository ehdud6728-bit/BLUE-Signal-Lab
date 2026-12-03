import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspectSnapshot,coverageReport} from '../tools/turso/stock-card-coverage.mjs';
const day='2026-12-03',h='a'.repeat(64);
function fixture(){
 const p={schema:'BLUE_STOCK_CARD_CLASSIFICATION_V1',day,eod_sha256:h,industry_source:'KRX_VIA_PYKRX_1_2_9',theme_status:'REQUESTED_DATE_MEMBERS_UNVERIFIED',coverage:{KOSPI:{eligible:4},KOSDAQ:{eligible:2}},links:2,theme_coverage:{available:38,total:39},rows:{'000001':{market:'KOSPI',industry:'전기전자',themes:[{label:'A',index:'A'},{label:'B',index:'B'}]},'000002':{market:'KOSDAQ',industry:null,themes:[]}}};
 const raw=JSON.stringify(p);return {trade_day:day,day_sha256:h,payload_json:raw,payload_sha256:createHash('sha256').update(raw).digest('hex')};
}
test('coverage uses unique stocks and all eligible EOD denominator, not link count',()=>{const x=inspectSnapshot(fixture());assert.equal(x.theme,1);assert.equal(x.links,2);assert.equal(x.eligible,6);assert.equal(x.matched,2);assert.equal(x.markets.KOSPI.theme_pct,25);assert.equal(x.markets.KOSDAQ.theme_pct,0)});
test('audit mismatch or corrupted snapshot rejected',()=>{assert.throws(()=>inspectSnapshot({...fixture(),day_sha256:'b'}),/COVERAGE_SCHEMA/);assert.throws(()=>inspectSnapshot({...fixture(),payload_sha256:'b'}),/COVERAGE_PAYLOAD_HASH/)});
test('missing table is explicit and audit queries are read-only',async()=>{const q=[];const db={execute:async({sql})=>{q.push(sql);return {rows:sql.includes('MAX')?[{day}]:[]}}};const r=await coverageReport(db);assert.equal(r.status,'TABLE_MISSING');assert.equal(r.latest_eod,day);assert.equal(r.writes,0);assert.ok(q.every(x=>x.startsWith('SELECT')))});
