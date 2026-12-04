import test from 'node:test';
import assert from 'node:assert/strict';
import {priorCodes,selectProductHoldout,digest} from './dart-product-holdout.mjs';
const rows=()=>['KOSPI','KOSDAQ'].flatMap((market,m)=>Array.from({length:20},(_,i)=>({code:String(m*100+i+1).padStart(6,'0'),market,name:'fixture '+i,amount:String(1000-i)})));
test('deterministic selection across five quintiles each market, exclusions and ties',()=>{
 const r=rows(),excluded=new Set(['000001','000101']);
 const a=selectProductHoldout(r,excluded),b=selectProductHoldout([...r].reverse(),excluded);
 assert.deepEqual(a,b);
 assert.equal(a.stocks.length,10);
 assert.deepEqual(a.stocks.map(x=>x.turnover_quintile),[1,2,3,4,5,1,2,3,4,5]);
 assert.deepEqual(a.pools,{KOSPI:19,KOSDAQ:19});
 assert.ok(a.stocks.every(x=>!excluded.has(x.code)));
 assert.equal(a.selection_sha256,digest(JSON.stringify(a.stocks)));
});
test('reject undersized pool or duplicate identities',()=>{
 assert.throws(()=>selectProductHoldout(rows().slice(0,20),new Set()),/DART_PRODUCT_POOL_INVALID/);
 assert.throws(()=>selectProductHoldout([...rows(),rows()[0]],new Set()),/DART_PRODUCT_DUPLICATE/);
});
test('manifest exclusions require 40 distinct original codes',()=>{
 const make=(start,extra)=>Array.from({length:20},(_,i)=>String(start+i).padStart(6,'0')+'|20261116000001|'+'a'.repeat(64)+(extra?'|'+'b'.repeat(64):'')).join('\n');
 assert.equal(priorCodes(make(1,false),make(21,true)).length,40);
 assert.throws(()=>priorCodes(make(1,false),make(1,true)),/DART_PRIOR_MANIFEST_INVALID/);
 assert.throws(()=>priorCodes(make(1,false),'broken'),/DART_PRIOR_MANIFEST_INVALID/);
});
