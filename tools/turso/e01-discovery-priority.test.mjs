import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {dictionaryIdentities,rankQueue,verifySignals} from './e01-discovery-priority.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const eod=new Map([['000001',{name:'가',market:'KOSPI',close:'100'}],['000002',{name:'나',market:'KOSDAQ',close:'200'}],['000003',{name:'다',market:'KOSPI',close:'300'}]]);
test('distinct dates, not number of signals; reviewed names excluded',()=>{
 const q=rankQueue([{codes:['000001','000001','000002'],eod},{codes:['000001','000003'],eod}],eod,new Map([['000002','나']]));
 assert.deepEqual(q.ranked.map(r=>[r.code,r.discovery_days]),[['000001',2],['000003',1]]);
 assert.equal(q.reviewed,1);
});
test('identity conflicts are not research candidates',()=>{
 const old=new Map(eod);old.set('000001',{name:'다른회사',market:'KOSPI'});
 const q=rankQueue([{codes:['000001','000002','000003'],eod:old}],eod,new Map([['000002','동명이사']]));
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
