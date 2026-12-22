import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {run,TABLE} from '../tools/turso/env20-p2-forward.mjs';
import {tursoP2ForwardView,InvalidP2View} from '../worker/src/turso-p2-forward-view.ts';
import {allowedGatewayRequest} from '../worker/src/gateway-policy.mjs';
const days=Array.from({length:75},(_,i)=>new Date(Date.UTC(2026,10,12+i)).toISOString().slice(0,10)); // synthetic session labels
const at=40,day0=days[at],h='a'.repeat(64),clock=d=>new Date(d+'T13:45:00Z'),sha=s=>createHash('sha256').update(s).digest('hex');
const patterns=[
 [10000,10400,11000,10500,10400,10700,11200,11100,11400,11200,11000,10800,10900,11000,11100,10900],
 [10000,10400,11000,10500,10300,10100,9900,9800,9700,9600,9500,9400,9300,9200,9100,9000],
 [10000,10400,11000,10500,11200,11300,11400,11500,11600,11700,11800,11900,12000,12100,12200,12300]
];
const env={TURSO_DATABASE_URL:'https://fixture.invalid',TURSO_AUTH_TOKEN:'fixture'};
function fixture({many=false,empty=false}={}){
 const sql=new DatabaseSync(':memory:'),reads=[];
 sql.exec('CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,source TEXT,day_sha256 TEXT); CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,market TEXT,name TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,volume INTEGER,amount INTEGER,PRIMARY KEY(trade_day,code)); CREATE TABLE blue_research_signals_v1(trade_day TEXT,code TEXT,signal_names TEXT,source_payload_sha256 TEXT); CREATE TABLE blue_research_signal_audit_v1(trade_day TEXT,row_count INTEGER,observed_stocks INTEGER,signal_events INTEGER,source_payload_sha256 TEXT); CREATE TABLE blue_symbol_directory_v1(code TEXT,market TEXT,name TEXT,asof_day TEXT);');
 sql.prepare('INSERT INTO blue_symbol_directory_v1 VALUES(?,?,?,?)').run('000001','KOSPI','합성 종목 A',day0);
 const n=many?81:5;
 sql.exec('BEGIN');
 for(let i=0;i<days.length;i++){
  const d=days[i];
  sql.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?,?,?)').run(d,1700,'KRX_FIXTURE',h);
  for(let j=1;j<=n;j++){
   const code=String(j).padStart(6,'0'),close=patterns[j-1]?.[i-at]??10000,open=j===1&&i===at+5?10400:j===1&&i===at+6?10700:close;
   const amount=many?(i===at?750:1000):j===4&&i===at?1500:j===5&&i<at?0:i===at?750:1000;
   sql.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?,?,?,?)').run(d,code,'KOSPI',j===1?'':'합성 '+code,open,Math.max(open,close)+100,Math.min(open,close)-100,close,i===at+5?150:100,amount);
   if(i===at&&!empty)sql.prepare('INSERT INTO blue_research_signals_v1 VALUES(?,?,?,?)').run(d,code,'ENV20_LOWER_TOUCH',h);
  }
  sql.prepare("WITH RECURSIVE nums(n) AS (SELECT ? UNION ALL SELECT n+1 FROM nums WHERE n<1700) INSERT INTO blue_eod_daily_v1 SELECT ?,printf('%06d',n),'KOSPI','fixture',10000,10100,9900,10000,100,1000 FROM nums").run(n+1,d);
  const count=i===at&&!empty?n:0;sql.prepare('INSERT INTO blue_research_signal_audit_v1 VALUES(?,?,?,?,?)').run(d,count,1700,count,h);
 }
 sql.exec('COMMIT');
 const writer={execute:async({sql:s,args=[]})=>{const st=sql.prepare(s);if(/^SELECT/i.test(s))return {rows:st.all(...args)};st.run(...args);return {rows:[]}}};
 const cap=async(i)=>run(writer,{mode:'capture',target:days[i],calendar:{source:'KRX_KOSPI_KOSDAQ_INDEX_CALENDAR',cutoff:days[i],sessions:days.filter(x=>x<=days[i])},now:clock(days[i])});
 const factory=()=>({execute:async({sql:s,args=[]})=>{
  assert.match(s,/^(SELECT|WITH cases\()/i);assert.doesNotMatch(s,/\b(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|REPLACE)\b/i);reads.push(s);return {rows:sql.prepare(s).all(...args)};
 },close(){}});
 const view=(i=at+17,p={})=>tursoP2ForwardView(env,new URLSearchParams(p),factory,clock(days[i]));
 return {sql,reads,cap,view};
}
test('missing table and captured zero cases stay distinct; no fake or historical rows',async()=>{
 const f=fixture({empty:true});try{
  assert.deepEqual(await f.view(),{status:'NOT_CAPTURED'});await f.cap(at);
  const r=await f.view();assert.equal(r.status,'READY');assert.equal(r.total,0);assert.equal(r.asof,day0);assert.deepEqual(r.rows,[]);assert.equal(r.cohorts.CONFIRM.D0_PLUS15.mean,null);
 }finally{f.sql.close()}
});
test('real observer-format captures, all 3 cohorts, next-open outcomes and exact D+15 charts',async()=>{
 const f=fixture();try{
  await f.cap(at);const initial=await f.view(at);assert.equal(initial.total,3);assert.equal(initial.discoveries.OUTSIDE_BAND,1);assert.equal(initial.discoveries.UNKNOWN_AMOUNT,1);
  assert.equal(initial.rows[0].bars.length,1);assert.equal(initial.rows[0].group,'WAIT');assert.equal(initial.rows[0].display_name,'합성 종목 A');
  await f.cap(at+3);await f.cap(at+4);
  const early=await f.view(at+4);assert.equal(early.rows.find(r=>r.code==='000003').group,'EARLY');
  await f.cap(at+5);await f.cap(at+8);await f.cap(at+15);await f.cap(at+17);
  f.reads.length=0;const r=await f.view();assert.equal(r.status,'READY');assert.equal(r.total,3);assert.equal(r.asof,days[at+17]);
  const a=r.rows.find(x=>x.code==='000001'),b=r.rows.find(x=>x.code==='000002'),c=r.rows.find(x=>x.code==='000003');
  assert.equal(a.group,'CONFIRM');assert.equal(b.group,'NO_CONFIRM');assert.equal(c.group,'EARLY');
  assert.equal(a.decision_features.above_high2,true);assert.equal(b.decision_features.above_high2,false);assert.equal(c.decision,'ALREADY_RECLAIMED');
  for(const row of r.rows){assert.equal(row.chart_status,'VERIFIED_CAPTURE_PATH');assert.equal(row.bars.length,16);assert.equal(row.bars.at(-1).day,days[at+15]);assert.equal(row.offset,15)}
  assert.equal(r.cohorts.CONFIRM.P2_PLUS5.complete,1);assert.equal(r.cohorts.NO_CONFIRM.D0_PLUS15.complete,1);
  assert.ok(Math.abs(a.outcomes.find(x=>x.horizon==='P2_PLUS5').ret-100*(11400/10700-1))<1e-8);
  assert.equal(c.outcomes.length,0);assert.equal(f.reads.filter(s=>s.startsWith('WITH cases')).length,1);assert.ok(f.reads.length<=6);
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM '+TABLE).get().n,7);
 }finally{f.sql.close()}
});
test('revised candles are suppressed, unaffected cases remain, tampered ledger fails closed',async()=>{
 const f=fixture();try{
  await f.cap(at);await f.cap(at+5);
  f.sql.prepare('UPDATE blue_eod_daily_v1 SET amount=999 WHERE code=? AND trade_day=?').run('000001',day0);
  const r=await f.view(at+5);assert.equal(r.rows[0].chart_status,'SOURCE_MISMATCH');assert.deepEqual(r.rows[0].bars,[]);
  assert.equal(r.rows[1].chart_status,'VERIFIED_CAPTURE_PATH');
  f.sql.prepare('UPDATE '+TABLE+' SET payload_sha256=? WHERE day=?').run('b'.repeat(64),day0);
  await assert.rejects(f.view(at+5),/P2_VIEW_HASH/);
 }finally{f.sql.close()}
});
test('rehashed preview payload cannot be presented as prospective',async()=>{
 const f=fixture();try{
  await f.cap(at);const r=f.sql.prepare('SELECT payload_json FROM '+TABLE+' WHERE day=?').get(day0);
  const raw=JSON.stringify({...JSON.parse(r.payload_json),mode:'preview'});f.sql.prepare('UPDATE '+TABLE+' SET payload_json=?,payload_sha256=? WHERE day=?').run(raw,sha(raw),day0);
  await assert.rejects(f.view(at),/P2_VIEW_CAPTURE/);
 }finally{f.sql.close()}
});
test('bounded page with fixed asof, one batched chart read, invalid scope denied',async()=>{
 const f=fixture({many:true});try{
  await f.cap(at);f.reads.length=0;const a=await f.view(at);assert.equal(a.total,81);assert.equal(a.rows.length,80);assert.equal(f.reads.filter(s=>s.startsWith('WITH cases')).length,1);
  const b=await f.view(at,{page:'2',asof:a.asof});assert.equal(b.rows.length,1);assert.notEqual(a.rows.at(-1).code,b.rows[0].code);assert.equal(b.total,81);
  await assert.rejects(f.view(at,{page:'2'}),InvalidP2View);await assert.rejects(f.view(at,{page:'3',asof:a.asof}),InvalidP2View);
  await assert.rejects(f.view(at,{asof:days[at+1]}),InvalidP2View);await assert.rejects(f.view(at,{page:'1',code:'000001'}),InvalidP2View);
 }finally{f.sql.close()}
});
test('route requires Access, no POST and no search/rank integration; UI filter does not fetch',()=>{
 const u='https://blue-signal-lab.ehdud6728.workers.dev/api/research/p2-forward';
 assert.equal(allowedGatewayRequest(new Request(u)),true);assert.equal(allowedGatewayRequest(new Request(u,{method:'POST',headers:{Origin:'https://blue-signal-lab.ehdud6728.workers.dev'}})),false);
 const worker=readFileSync(new URL('../worker/src/index.ts',import.meta.url),'utf8');
 assert.match(worker,/if\(p==='\/api\/research\/p2-forward'&&request.method==='GET'\)\{\s*if\(!access\)return respond\(\{error:'ACCESS_REQUIRED'\},401\)/);
 const ui=readFileSync(new URL('../web/src/P2ForwardResearch.tsx',import.meta.url),'utf8');
 assert.equal((ui.match(/fetch\(/g)||[]).length,2);assert.match(ui,/\},\[api,target\]\)/);assert.match(ui,/scope=history/);assert.match(ui,/post=b.slice\(1\)/);
});
