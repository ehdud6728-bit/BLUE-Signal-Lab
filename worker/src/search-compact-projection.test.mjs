import test from 'node:test';
import assert from 'node:assert/strict';
import {DAY,ROWS,AUDIT,sha,validateDay,projectRow,mapPilotSql,sameRow} from './search-compact-projection.mjs';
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
