import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {persist} from './private-ai-short-cases.mjs';
import {verifyCaseBundle} from '../../worker/src/private-ai-case-contract.mjs';
const asof='2026-12-10',window_start='2026-11-03';
function fixture(){
 const g={group:'candle_rankings',pattern:'ENV20_LOWER_TOUCH|BULL',horizon:3,
 published:{group:'candle_rankings',pattern:'ENV20_LOWER_TOUCH|BULL',horizon_trading_days:3,tier:'SHORT_RECOMMENDATION',sample_count:2,distinct_stocks:2,distinct_signal_dates:2,positive_return_probability_pct:50,mean_return_pct:0,median_return_pct:0,min_return_pct:-10,max_return_pct:10},
 rows:[{code:'000001',day:'2026-11-03',market:'KOSPI',name:'A',close:100,end_day:'2026-11-06',end_close:110,path:null},
 {code:'000002',day:'2026-11-04',market:'KOSDAQ',name:'B',close:100,end_day:'2026-11-09',end_close:90,path:null}]};
 return {schema:'BLUE_PRIVATE_SHORT_CASES_V1',asof,window_start,source_sha256:'a'.repeat(64),snapshot_sha256:'b'.repeat(64),groups:[g]};
}
test('case inspection independently verifies count, arithmetic, identity and no writes',async()=>{
 const b=fixture();assert.equal(verifyCaseBundle(b),b);
 const out=await persist(null,JSON.stringify(b),'inspect');assert.equal(out.rows,2);assert.equal(out.writes,0);
 for(const change of [b=>b.groups[0].published.median_return_pct=1,b=>b.groups[0].rows[1].day='2026-11-03',b=>b.groups[0].rows[0].end_close=0,b=>b.groups[0].rows[0].path=[]]){
  const x=fixture();change(x);await assert.rejects(()=>persist(null,JSON.stringify(x),'inspect'),/AI_CASE_/);
 }
});
test('private apply and idempotent readback never replace frozen cases',async()=>{
 const sqlite=new DatabaseSync(':memory:');const db={execute:async({sql,args})=>({rows:/^SELECT/.test(sql)?sqlite.prepare(sql).all(...args):(sqlite.prepare(sql).run(...args),[])})};
 try{
  const b=fixture(),raw=JSON.stringify(b);
  assert.equal((await persist(db,raw,'apply')).readback_verified,1);
  assert.equal((await persist(db,raw,'apply')).inserted_or_attempted,0);
  b.groups[0].rows[0].name='changed';await assert.rejects(()=>persist(db,JSON.stringify(b),'apply'),/AI_CASE_IMMUTABLE_CONFLICT/);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM blue_private_ai_short_cases_v1').get().n,1);
 }finally{sqlite.close();}
});
