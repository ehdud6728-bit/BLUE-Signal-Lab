import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {initial,observe,decide,scores,summarize,expire,quoteRow,allowed} from './paper-tracking-core.mjs';
import {prepare,append,latestStates,run} from './paper-tracking-runner.mjs';
const code='000001',day='2026-12-03',at=m=>new Date(Date.parse(day+'T00:00:00Z')+m*60000).toISOString(),q=(m,price)=>({code,day,at:at(m),price,volume:1000}),now=m=>Date.parse(at(m));
const slot=m=>({code,kind:'PRECISE',window_end:at(m)});
const decision=(action)=>({code,action,reason:'관측 근거',refs:['QUOTE']});
const d=(s,action,m,window)=>decide(s,decision(action),slot(window),at(m),'gemini-3.5-flash-lite',['QUOTE']);
test('entry, partial, stop use strictly later observed prices; never reenter; normalized costs and matched benchmark',()=>{
 let s=observe(initial(code),q(30,10000),now(30)).state;s=d(s,'ENTER',31,30);
 assert.equal(s.entry,null);assert.equal(observe(s,q(31,10100),now(31)).state.entry,null);
 s=observe(s,q(32,10200),now(32)).state;assert.equal(s.entry.price,10200);assert.equal(s.remaining,1);
 s=observe(s,q(60,11600),now(60)).state;s=d(s,'SELL_HALF',61,60);assert.equal(s.remaining,1);
 s=observe(s,q(62,11500),now(62)).state;assert.equal(s.remaining,.5);
 s=observe(s,q(90,10900),now(90)).state;s=d(s,'STOP',91,90);s=observe(s,q(92,10800),now(92)).state;
 assert.equal(s.status,'CLOSED');assert.equal(s.exit.reason,'STOP');assert.equal(s.remaining,0);assert.deepEqual(allowed(s),[]);
 const gross=(.5*11500/10200+.5*10800/10200-1)*100,net=(.5*11500/10200+.5*10800/10200)*.9985/1.0015*100-100;
 assert.ok(Math.abs(scores(s).gross-gross)<1e-10);assert.ok(Math.abs(scores(s).net-net)<1e-10);
 assert.equal(summarize([s]).closed,1);assert.equal(summarize([s]).winRate,100);assert.equal(summarize([s]).pf,null);
 const later=observe(s,q(100,12000),now(100)).state;assert.equal(scores(later).net,scores(s).net);assert.ok(scores(later).postExitHigh>0);
});
test('no retrospective fill, expiration and discontinuity review; stale or invalid decisions blocked',()=>{
 let s=observe(initial(code),q(30,10000),now(30)).state;s=d(s,'ENTER',31,30);
 const late=observe(s,q(60,11000),now(60)).state;assert.equal(late.entry,null);assert.equal(late.pending,null);
 assert.equal(expire(s,now(52)).state.pending,null);
 const gap=observe(s,q(32,17000),now(32)).state;assert.equal(gap.status,'REVIEW');assert.equal(gap.entry,null);
 assert.throws(()=>d(initial(code),'ENTER',31,30),/STALE/);
 assert.throws(()=>d(observe(initial(code),q(30,10000),now(30)).state,'STOP',31,30),/DECISION/);
});
test('raw quote key, timing, regular phase and original OHLC guard',()=>{
 const x=q(30,10000),p={code,trade_date_kst:day,received_at_utc:x.at,price:x.price,accumulated_volume:x.volume,open:9900,high:10100,low:9800,market:'J',source:'KIS_REST_INQUIRE_PRICE',phase:'KRX_REGULAR',research_only:true,provisional_status:'IN_PROGRESS',provisional_date_basis:'KIS_REPORTED_TRADE_DATE',reported_trade_date:'20261203',eod_asof:'2026-12-02'};
 const r={code,trade_date:day,market:'J',received_at_utc:x.at,payload_json:JSON.stringify(p)};
 assert.equal(quoteRow(r,now(31)).price,10000);assert.equal(quoteRow(r,now(51)),null);assert.equal(quoteRow({...r,payload_json:JSON.stringify({...p,reported_trade_date:'20261202'})},now(31)),null);
});
test('actual SQLite append, hash readback and immutable sequence conflict; inspect never writes',async()=>{
 const db=new DatabaseSync(':memory:'),calls=[],client={async execute(q){calls.push(q.sql);const p=db.prepare(q.sql);return /^(SELECT|WITH)/.test(q.sql)?{rows:p.all(...q.args)}:{rows:[],rowsAffected:Number(p.run(...q.args).changes)}}};
 try{
  assert.equal((await run(client,{now:new Date(at(30))})).status,'NO_REGISTRY');assert.ok(calls.every(x=>x.startsWith('SELECT')));
  await prepare(client);const ledger=new Map(),s=observe(initial(code),q(30,10000),now(30)).state;
  await append(client,ledger,code,s,{type:'OBSERVATIONS'},at(30));
  assert.deepEqual((await latestStates(client,[code])).get(code).state,s);
  await assert.rejects(append(client,new Map(),code,s,{type:'OBSERVATIONS'},at(30)),/CONFLICT/);
  db.exec("UPDATE blue_ai_paper_events_v1 SET payload_sha256='bad'");await assert.rejects(latestStates(client,[code]),/HASH/);
 }finally{db.close()}
});
