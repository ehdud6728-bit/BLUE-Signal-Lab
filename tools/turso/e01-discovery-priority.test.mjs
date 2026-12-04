import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {dictionaryIdentities,rankQueue,verifySignals,masterIdentities} from './e01-discovery-priority.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const eod=new Map([['000001',{name:'가',market:'KOSPI',close:'100'}],['000002',{name:'나',market:'KOSDAQ',close:'200'}],['000003',{name:'다',market:'KOSPI',close:'300'}]]);
test('distinct dates, not number of signals; reviewed names excluded',()=>{
 const q=rankQueue([{codes:['000001','000001','000002'],eod},{codes:['000001','000003'],eod}],eod,new Map([['000002','나']]),eod);
 assert.deepEqual(q.ranked.map(r=>[r.code,r.discovery_days]),[['000001',2],['000003',1]]);
 assert.equal(q.reviewed,1);
});
test('identity conflicts are not research candidates',()=>{
 const old=new Map(eod);old.set('000001',{name:'다른회사',market:'KOSPI'});
 const q=rankQueue([{codes:['000001','000002','000003'],eod:old}],eod,new Map([['000002','동명이사']]),eod);
 assert.deepEqual(q.ranked.map(r=>r.code),['000003']);assert.equal(q.identity_conflict,1);assert.equal(q.changed_or_unavailable,1);
});
test('dictionary only recognizes explicit code/name object entries',()=>{
 const m=dictionaryIdentities(["{'000001':{name:'가', url:'https://example.com/123456'}}",'{"000002":{"name":"나"}}']);
 assert.equal(m.size,2);assert.throws(()=>dictionaryIdentities(["{'000001':{name:'가'}}","{'000001':{name:'나'}}"]),/IDENTITY_CONFLICT/);
});
test('verify original row/payload and count, scope; reject tampering',()=>{
 const day='2026-12-03',map=new Map(Array.from({length:1700},(_,i)=>[String(i+1).padStart(6,'0'),{close:'100'}]));
 const raw=JSON.stringify({trade_day:day,code:'000001',close_price:100,signal_names:'BB20,ENV20',extras:{history_scope:'DAILY_KRX_TARGET_KOSDAQ_GLOBAL_COPY_V1'}});
 const a={row_count:1,observed_stocks:1700,signal_events:2,source_payload_sha256:hash(raw+'\n')};
 const r={trade_day:day,code:'000001',close_price:'100',signal_names:'BB20,ENV20',record_json:raw,row_sha256:hash(raw),source_payload_sha256:a.source_payload_sha256};
 assert.equal(verifySignals(day,a,map,[r]).full,true);
 assert.throws(()=>verifySignals(day,a,map,[{...r,close_price:'101'}]),/ROW_MISMATCH/);
 assert.throws(()=>verifySignals(day,{...a,signal_events:3},map,[r]),/PAYLOAD_MISMATCH/);
});

test('EOD placeholder names can be resolved only by same-code same-market master',()=>{
 const p=new Map([...eod].map(([c,r])=>[c,{...r,name:c==='000001'?'':c}]));
 const q=rankQueue([{codes:['000001','000002','000003'],eod:p}],p,new Map(),eod);
 assert.equal(q.unique_discovered,3);assert.equal(q.placeholder_resolved,3);
 assert.deepEqual(q.ranked.map(r=>r.name),['가','나','다']);
 const m=new Map(eod);m.delete('000003');m.set('000002',{name:'나',market:'KOSPI'});
 const a=rankQueue([{codes:['000001','000002','000003'],eod:p}],p,new Map(),m);
 assert.equal(a.unique_discovered,3);assert.equal(a.ranked.length,1);
 assert.deepEqual(a.identity_exclusion_reasons,{MARKET_CONFLICT:1,MASTER_MISSING:1});
});
test('master validates receipt, original hashes and unique identities',()=>{
 const rows=Array.from({length:1700},(_,i)=>({code:String(i+1).padStart(6,'0'),name:'fixture '+i,market:i<800?'KOSPI':'KOSDAQ'}));
 const m={schema:'BLUE_KIS_STOCK_MASTER_V1',receipt_day:'2026-12-05',hashes:{KOSPI:'a'.repeat(64),KOSDAQ:'b'.repeat(64)},rows};
 assert.equal(masterIdentities(m,'2026-12-05').size,1700);
 assert.throws(()=>masterIdentities(m,'2026-12-06'),/MASTER_INVALID/);
 assert.throws(()=>masterIdentities({...m,rows:[...rows,rows[0]]},'2026-12-05'),/MASTER_ROW_INVALID/);
});
