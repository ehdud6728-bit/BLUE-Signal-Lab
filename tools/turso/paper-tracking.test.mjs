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

test('closed trade frozen even when later price integrity review; open review is not marked as a gain',()=>{
 let s=observe(initial(code),q(30,10000),now(30)).state;s=d(s,'ENTER',31,30);s=observe(s,q(32,10200),now(32)).state;
 assert.equal(scores(observe(s,q(33,18000),now(33)).state).net,null);
 s=observe(s,q(60,11000),now(60)).state;s=d(s,'EXIT',61,60);s=observe(s,q(62,11000),now(62)).state;
 const later=observe(s,q(63,20000),now(63)).state;
 assert.equal(later.status,'CLOSED');assert.equal(scores(later).net,scores(s).net);assert.equal(scores(later).postExitHigh,null);assert.equal(summarize([later]).closed,1);
});
test('runner end-to-end: real SQLite raw and history join, 250 audited bars, mock model, earliest later price',async()=>{
 const db=new DatabaseSync(':memory:'),client={async execute(q){const p=db.prepare(q.sql);return /^(SELECT|WITH)/.test(q.sql)?{rows:p.all(...q.args)}:{rows:[],rowsAffected:Number(p.run(...q.args).changes)}}};
 try{
 db.exec('CREATE TABLE blue_tracking_roster_v1(owner TEXT,revision INT,roster_json TEXT);CREATE TABLE blue_kis_live_quotes_r141(trade_date TEXT,code TEXT,market TEXT,received_at_utc TEXT,payload_json TEXT);CREATE TABLE blue_kis_live_history_r141(trade_date TEXT,code TEXT,market TEXT,received_at_utc TEXT,price INT,volume INT,phase TEXT);CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT,row_count INT);CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,market TEXT,open INT,high INT,low INT,close INT,volume INT,amount INT)');
 db.prepare('INSERT INTO blue_tracking_roster_v1 VALUES(?,?,?)').run('a'.repeat(64),1,JSON.stringify([{code,precise:true}]));
 const days=Array.from({length:250},(_,i)=>new Date(Date.parse('2026-12-02T00:00:00Z')-(249-i)*86400000).toISOString().slice(0,10));
 for(let i=0;i<days.length;i++){const c=10000+[0,20,40,60,80,60,40,20][i%8];db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?)').run(days[i],2650);db.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?,?,?)').run(days[i],code,'KOSPI',c,c+100,c-100,c,1000,10000000)}
 const store=(m,price,latest=true)=>{const x=q(m,price);db.prepare('INSERT INTO blue_kis_live_history_r141 VALUES(?,?,?,?,?,?,?)').run(day,code,'J',x.at,price,1000,'KRX_REGULAR');
 if(latest){db.exec('DELETE FROM blue_kis_live_quotes_r141');const p={code,trade_date_kst:day,received_at_utc:x.at,price,accumulated_volume:1000,open:10000,high:Math.max(10300,price),low:9800,market:'J',source:'KIS_REST_INQUIRE_PRICE',phase:'KRX_REGULAR',research_only:true,provisional_status:'IN_PROGRESS',provisional_date_basis:'KIS_REPORTED_TRADE_DATE',reported_trade_date:'20261203',eod_asof:'2026-12-02'};db.prepare('INSERT INTO blue_kis_live_quotes_r141 VALUES(?,?,?,?,?)').run(day,code,'J',x.at,JSON.stringify(p))}};
 store(32,10000);
 const provider=async()=>new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify({decisions:[decision('ENTER')]})}]}}]}));
 const inspect=await run(client,{now:new Date(at(33)),key:'fixture'});assert.equal(inspect.history_ready,1);assert.equal(inspect.writes,0);
 const first=await run(client,{apply:true,now:new Date(at(33)),clock:()=>now(33),key:'fixture',runId:'1',fetchFn:provider});assert.equal(first.decisions,1);
 assert.equal((await latestStates(client,[code])).get(code).state.entry,null);
 store(34,10100,false);store(35,10200,true);
 const second=await run(client,{apply:true,now:new Date(at(36)),clock:()=>now(36),key:'fixture',runId:'2',fetchFn:async()=>{throw Error('DUPLICATE_PROVIDER')}});
 assert.equal(second.fills,1);assert.equal(second.ai_calls,0);
 const s=(await latestStates(client,[code])).get(code).state;
 assert.equal(s.entry.price,10100);assert.equal(s.last.price,10200);assert.equal(s.entry.at,at(34));
 }finally{db.close()}
});
