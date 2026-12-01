import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {DAY,ROWS,AUDIT,ROW_DDL,HASH_INDEX_DDL,AMOUNT_INDEX_DDL,sha,validCompactDay,validateDay,projectRow,mapPilotSql,sameRow} from './search-compact-projection.mjs';
function fixture(){
 const raw={trade_day:DAY,code:'005930',run_id:'blue_market_20261127',signal_names:'BB20,ENV20_LOWER_TOUCH',close_price:1000,supply_distance_pct:null,
 extras:{name:'삼성전자',traded_amount_krw:'30000000000',slow_12_5_5_gc:true,ma20:'100',ma40:'200',ma60:'300'},
 stats:{setups:[{label:'표본',horizons:{'10':{n:8,up_pct:80,median_return_pct:2,mean_return_pct:3,cases:[{signal_day:'2026-11-18',extra:'unused'}]},'20':{n:100}}}]},
 chart:{version:'R10_CHART_V1',asof:DAY,bars:[{t:DAY,c:1000,unused:'x'.repeat(1000)}]}};
 const text=JSON.stringify(raw),audit={trade_day:DAY,row_count:1,observed_stocks:2656,signal_events:2,source_payload_sha256:sha(text+'\n'),source_audit_sha256:'a'.repeat(64)};
 const row={trade_day:DAY,code:raw.code,run_id:raw.run_id,signal_names:raw.signal_names,close_price:1000,record_json:text,row_sha256:sha(text),source_payload_sha256:audit.source_payload_sha256};
 return {raw,row,audit};
}
test('projection preserves search data types, 10-day case dates and source identity',()=>{
 const {raw,row,audit}=fixture(),p=validateDay([row],audit),compact=JSON.parse(p.rows[0].record_json);
 assert.deepEqual(compact.extras,raw.extras);
 assert.deepEqual(compact.stats.setups[0].horizons['10'],{n:8,up_pct:80,median_return_pct:2,mean_return_pct:3,cases:[{signal_day:'2026-11-18'}]});
 assert.equal(compact.chart.bars,undefined);assert.equal(compact.stats.setups[0].horizons['20'],undefined);
 assert.equal(p.rows[0].row_sha256,row.row_sha256);
 assert.equal(p.rows[0].compact_sha256,sha(p.rows[0].record_json));
 assert.ok(p.compact_bytes<p.source_bytes);
 assert.ok(sameRow(p.rows[0],{...p.rows[0],close_price:'1000'}));
});
test('tampered source, hash, count, events or payload fails before any projection publication',()=>{
 const {row,audit}=fixture();
 for(const [rows,a] of [[[ {...row,record_json:row.record_json+' '} ],audit],[[{...row,source_payload_sha256:'b'.repeat(64)}],audit],[[],audit],[[row],{...audit,signal_events:3}],[[{...row,source_payload_sha256:'b'.repeat(64)}],{...audit,source_payload_sha256:'b'.repeat(64)}]])assert.throws(()=>validateDay(rows,a));
 assert.throws(()=>projectRow({...row,close_price:2},audit));
});
test('pilot redirects reads only and rejects mutation',()=>{
 assert.equal(mapPilotSql('SELECT * FROM blue_research_signals_v1 JOIN blue_research_signal_audit_v1'), 'SELECT * FROM '+ROWS+' JOIN '+AUDIT);
 assert.throws(()=>mapPilotSql('DELETE FROM blue_research_signals_v1'));
});

test('compact indexes preserve amount filtering and hash counts with real SQLite',()=>{
 const {row,audit}=fixture(),p=validateDay([row],audit).rows[0];
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(ROW_DDL);
  const keys=Object.keys(p);
  db.prepare('INSERT INTO '+ROWS+' ('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')').run(...keys.map(k=>p[k]));
  const q='SELECT code FROM '+ROWS+" WHERE trade_day=? AND CAST(json_extract(json_extract(record_json,'$.extras'),'$.traded_amount_krw') AS REAL)>=?";
  const before=db.prepare(q).all(DAY,30000000000);
  db.exec(HASH_INDEX_DDL);db.exec(AMOUNT_INDEX_DDL);
  assert.deepEqual(db.prepare(q).all(DAY,30000000000),before);
  assert.equal(before.length,1);
  assert.equal(db.prepare(q).all(DAY,30000000001).length,0);
  const plan=db.prepare('EXPLAIN QUERY PLAN '+q).all(DAY,30000000000);
  assert.ok(plan.some(r=>r.detail.includes('blue_search_compact_day_amount_v1')));
  const hash='SELECT COUNT(*) AS n FROM '+ROWS+' WHERE trade_day=? AND source_payload_sha256=?';
  assert.equal(db.prepare(hash).get(DAY,audit.source_payload_sha256).n,1);
  assert.equal(db.prepare(hash).get(DAY,'b'.repeat(64)).n,0);
  assert.ok(db.prepare('EXPLAIN QUERY PLAN '+hash).all(DAY,audit.source_payload_sha256).some(r=>r.detail.includes('blue_search_compact_day_hash_v1')));
 }finally{db.close();}
});
test('projection supports the other audited failure date without mixing days',()=>{
 const {row,audit,raw}=fixture(),day='2026-11-30';
 const next={...raw,trade_day:day,run_id:'blue_market_20261130',chart:{...raw.chart,asof:day,bars:[{t:day,c:raw.close_price,unused:'x'.repeat(1000)}]}};
 const record_json=JSON.stringify(next),source_payload_sha256=sha(record_json+'\n');
 const a={...audit,trade_day:day,source_payload_sha256},r={...row,trade_day:day,run_id:next.run_id,record_json,row_sha256:sha(record_json),source_payload_sha256};
 assert.equal(validateDay([r],a).rows[0].trade_day,day);
 assert.throws(()=>validateDay([row],a));
});

import {recoverPilotRead} from './search-compact-transport.mjs';
test('read-only socket fault is recovered with bounded reconnect',async()=>{
 let calls=0;const retries=[];
 const result=await recoverPilotRead({write:false,run:async()=>{if(++calls===1)throw new Error('fetch failed',{cause:{code:'UND_ERR_SOCKET'}});return {rows:[{n:599}]};},reconnect:async n=>{retries.push(n);}});
 assert.equal(calls,2);assert.deepEqual(retries,[1]);assert.equal(result.rows[0].n,599);
});
test('recovery rejects all writes, SQL errors and deadline errors without retry',async()=>{
 for(const [write,error] of [[true,{code:'UND_ERR_SOCKET'}],[false,{code:'SQLITE_ERROR'}],[false,new Error('SQL_DEADLINE')]]){
  let calls=0;await assert.rejects(recoverPilotRead({write,run:async()=>{calls++;throw error;},reconnect:async()=>{throw Error('UNEXPECTED_RETRY');}}),e=>e===error);assert.equal(calls,1);
 }
});
test('repeated transport failures terminate after three reads',async()=>{
 let calls=0;const reconnects=[];const error={code:'ECONNRESET'};
 await assert.rejects(recoverPilotRead({write:false,run:async()=>{calls++;throw error;},reconnect:async n=>reconnects.push(n)}),e=>e===error);
 assert.equal(calls,3);assert.deepEqual(reconnects,[1,2]);
});

test('historical date expansion requires valid exact dates and source identity',()=>{
 const {raw,row,audit}=fixture(),day='2026-11-26';
 const next={...raw,trade_day:day,run_id:'blue_market_20261126',chart:{...raw.chart,asof:day,bars:[{t:day,c:raw.close_price,unused:'x'.repeat(1000)}]}};
 const record_json=JSON.stringify(next),source_payload_sha256=sha(record_json+'\n');
 const a={...audit,trade_day:day,source_payload_sha256},r={...row,trade_day:day,run_id:next.run_id,record_json,row_sha256:sha(record_json),source_payload_sha256};
 assert.equal(validateDay([r],a).rows[0].trade_day,day);
 for(const bad of ['2026-02-30','2026-13-01','2026-1-01','2026-11-26;DROP',''])assert.equal(validCompactDay(bad),false);
 assert.throws(()=>validateDay([row],a));
});
