import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readReferenceDays} from './provisional-reference-export.mjs';
const day='2026-12-01',source='KRX_PYKRX_EXACT_DAY_VERIFIED';
const records=Array.from({length:1700},(_,i)=>({trade_day:day,code:String(i+1).padStart(6,'0'),market:i<800?'KOSPI':'KOSDAQ',name:'Fixture',open:'100',high:'105',low:'98',close:'101',volume:'1000',amount:'101000',source}));
const bytes=Buffer.from(records.map(r=>JSON.stringify(r)+'\n').join(''));
const audit={trade_day:day,row_count:records.length,source,day_sha256:createHash('sha256').update(bytes).digest('hex')};
const fixture=(a=[audit],rows=records)=>({calls:[],async execute(q){assert.match(q.sql,/^SELECT /);this.calls.push(q);return {rows:q.sql.includes('ingest_audit')?a:rows};}});
test('read exact reference bytes and reject future or duplicate dates',async()=>{
 const db=fixture();const [result]=await readReferenceDays(db,day,[day]);
 assert.deepEqual(result.payload,bytes);assert.equal(result.manifest.total_rows,1700);assert.equal(db.calls.length,2);
 await assert.rejects(()=>readReferenceDays(db,day,[day,day]),/DATES_INVALID/);
 await assert.rejects(()=>readReferenceDays(db,day,['2026-12-02',day]),/DATES_INVALID/);
});
test('missing saved day, wrong date, wrong count and altered source fail closed',async()=>{
 await assert.rejects(()=>readReferenceDays(fixture([]),day,[day]),/SAVED_DAY_MISSING/);
 await assert.rejects(()=>readReferenceDays(fixture([audit],records.slice(1)),day,[day]),/COUNT_MISMATCH/);
 await assert.rejects(()=>readReferenceDays(fixture([audit],[{...records[0],close:'102'},...records.slice(1)]),day,[day]),/HASH_MISMATCH/);
 await assert.rejects(()=>readReferenceDays(fixture([audit],[{...records[0],trade_day:'2026-11-30'},...records.slice(1)]),day,[day]),/BAD_ROW/);
});
