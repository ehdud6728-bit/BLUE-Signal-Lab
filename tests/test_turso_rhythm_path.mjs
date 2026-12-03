import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tursoRhythmPath,InvalidEodQuery} from '../worker/src/turso-eod.ts';
import {allowedGatewayRequest,WEB_ORIGIN} from '../worker/src/gateway-policy.mjs';

const env={TURSO_DATABASE_URL:'https://example.invalid',TURSO_AUTH_TOKEN:'fixture'};
const row=i=>({day:new Date(Date.UTC(2026,10,1+i)).toISOString().slice(0,10),code:'005930',market:'KOSPI',open:'10000',high:'10100',low:'9900',close:'10000'});
const params=(q={})=>new URLSearchParams({code:'005930',day:'2026-11-01',through:'2026-11-30',...q});
function fake(rows){
 let calls=[],closed=0;
 const factory=()=>({execute:async q=>{calls.push(q);return {rows}},close:()=>{closed++}});
 return {factory,calls,closed:()=>closed};
}
test('one bounded audited read, includes non-signal symbol',async()=>{
 const f=fake(Array.from({length:12},(_,i)=>row(i)));
 const x=await tursoRhythmPath(env,params(),'2026-12-01',f.factory);
 assert.equal(x.status,'READY');assert.equal(x.bars.length,11);assert.equal(x.truncated,true);
 assert.equal(x.asof,'2026-11-11');assert.equal(f.calls.length,1);assert.equal(f.closed(),1);
 assert.match(f.calls[0].sql,/LEFT JOIN blue_eod_daily_v1/);
 assert.match(f.calls[0].sql,/row_count>=1700/);assert.match(f.calls[0].sql,/LIMIT 12/);
 assert.doesNotMatch(f.calls[0].sql,/INSERT|UPDATE|DELETE|blue_research_signals/i);
 assert.deepEqual(f.calls[0].args,['2026-11-01','2026-11-30','005930']);
});
test('missing discovery and audited missing symbol are unavailable',async()=>{
 for(const rows of [[row(1)],[row(0),{...row(1),code:null,close:null}],[row(0),{...row(1),market:'KOSDAQ'}]]){
  const f=fake(rows);const x=await tursoRhythmPath(env,params(),'2026-12-01',f.factory);
  assert.equal(x.status,'NOT_AVAILABLE');assert.equal(f.closed(),1);
 }
});
test('reject date conflict and invalid OHLC',async()=>{
 const f=fake([row(0),row(0)]);
 await assert.rejects(tursoRhythmPath(env,params(),'2026-12-01',f.factory),/RHYTHM_PATH_DATE_CONFLICT/);
 const g=fake([{...row(0),low:'12000'}]);
 assert.equal((await tursoRhythmPath(env,params(),'2026-12-01',g.factory)).status,'NOT_AVAILABLE');
});
test('invalid inputs never open database',async()=>{
 const f=fake([]);
 for(const p of [params({code:'x'}),params({through:'2026-12-02'}),params({day:'2026-11-31'}),params({extra:'1'}),new URLSearchParams('code=005930&code=000660&day=2026-11-01&through=2026-11-30')]){
  await assert.rejects(tursoRhythmPath(env,p,'2026-12-01',f.factory),InvalidEodQuery);
 }
 assert.equal(f.calls.length,0);assert.equal(f.closed(),0);
});
test('private gateway permits GET only',()=>{
 const url=WEB_ORIGIN+'/api/eod/rhythm-path';
 assert.equal(allowedGatewayRequest(new Request(url)),true);
 assert.equal(allowedGatewayRequest(new Request(url,{method:'POST',headers:{Origin:WEB_ORIGIN}})),false);
});

test('optional structure scope is one bounded audit read with exact volume and amount, legacy unchanged',async()=>{
 const f=fake(Array.from({length:30},(_,i)=>({...row(i),volume:'1000',amount:'10000000'})));
 const x=await tursoRhythmPath(env,params({scope:'structure'}),'2026-12-01',f.factory);
 assert.equal(x.scope,'structure');assert.equal(x.bars.length,30);assert.equal(x.truncated,false);assert.equal(x.bars.at(-1).a,10000000);assert.equal(x.bars.at(-1).v,1000);assert.equal(f.calls.length,1);
 assert.match(f.calls[0].sql,/LIMIT 501/);assert.match(f.calls[0].sql,/e.volume,e.amount/);
 assert.doesNotMatch(f.calls[0].sql,/INSERT|UPDATE|DELETE/);
 await assert.rejects(tursoRhythmPath(env,params({scope:'unknown'}),'2026-12-01',f.factory),InvalidEodQuery);
});
