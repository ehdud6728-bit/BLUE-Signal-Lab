import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {tursoResearchSearch,tursoResearchChart} from '../worker/src/turso-research.ts';
import {ROW_DDL,AUDIT_DDL,HASH_INDEX_DDL,AMOUNT_INDEX_DDL,projectRow,COLUMNS} from '../worker/src/search-compact-projection.mjs';
const env={TURSO_DATABASE_URL:'libsql://unit.invalid',TURSO_AUTH_TOKEN:'dummy'};
const days=[['2026-11-27',599,'ec045ce812c137e6c8f56ec20a256cccc416c0efa1c24dd6818e6e940a9f18ee'],['2026-11-30',506,'04db022a4fb5af004951bbac07cd599ac787c206aa834a3136e485c1acaf50bf']];
function setup(){
 const db=new DatabaseSync(':memory:');db.exec(ROW_DDL);db.exec(AUDIT_DDL);db.exec(HASH_INDEX_DDL);db.exec(AMOUNT_INDEX_DDL);
 db.exec('CREATE TABLE blue_research_signals_v1(trade_day TEXT,code TEXT,run_id TEXT,signal_names TEXT,close_price INTEGER,row_sha256 TEXT,source_payload_sha256 TEXT,record_json TEXT,PRIMARY KEY(trade_day,code)); CREATE TABLE blue_research_signal_audit_v1(trade_day TEXT PRIMARY KEY,row_count INT,observed_stocks INT,signal_events INT,source_payload_sha256 TEXT,source_audit_sha256 TEXT); CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,open INT,high INT,low INT,close INT,PRIMARY KEY(trade_day,code)); CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INT)');
 const sha=x=>createHash('sha256').update(x).digest('hex');
 for(const [day,count,pin] of days){
  const a={trade_day:day,row_count:count,observed_stocks:2656,signal_events:count,source_payload_sha256:sha(day),source_audit_sha256:sha(day+'audit')};
  db.prepare('INSERT INTO blue_research_signal_audit_v1 VALUES (?,?,?,?,?,?)').run(...Object.values(a));
  db.prepare('INSERT INTO blue_search_compact_audit_v1 VALUES (?,?,?,?,?,?,?,?)').run(...Object.values(a),pin,'BLUE_SEARCH_COMPACT_V1');
  db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES (?,?)').run(day,2656);
  const bars=Array.from({length:180},(_,i)=>{const t=new Date(Date.parse(day+'T00:00:00Z')+(i-179)*86400000).toISOString().slice(0,10);const c=i===179?10000:10000+Math.round(Math.sin(i/4)*600);return {t,o:c-10,h:c+20,l:c-20,c,v:1000};});
  const insert=db.prepare('INSERT INTO blue_research_signals_v1 VALUES (?,?,?,?,?,?,?,?)');
  const compact=db.prepare('INSERT INTO blue_search_compact_rows_v1 ('+COLUMNS.join(',')+') VALUES ('+COLUMNS.map(()=>'?').join(',')+')');
  for(let i=0;i<count;i++){
   const code=String(100000+i),signal_names=i%2?'BB20':'ENV20_LOWER_TOUCH',run_id='blue_market_'+day.replaceAll('-','');
   const record_json=JSON.stringify({trade_day:day,code,run_id,signal_names,close_price:10000,supply_distance_pct:3.1,
    extras:{name:'fixture'+i,traded_amount_krw:i<4?30000000000:10000000000,amount_ratio20:i/10,rsi_gc:i%2===0},
    chart:{version:'R10_CHART_V1',asof:day,bars},
    stats:{setups:[{label:'synthetic',horizons:{'10':{n:8,up_pct:80,mean_return_pct:2,median_return_pct:1,cases:[{signal_day:'2026-11-10'}]},'20':{n:10}}}]}});
   const row={trade_day:day,code,run_id,signal_names,close_price:10000,row_sha256:sha(record_json),source_payload_sha256:a.source_payload_sha256,record_json};
   insert.run(...Object.values(row));const p=projectRow(row,a);compact.run(...COLUMNS.map(k=>p[k]));
   db.prepare('INSERT INTO blue_eod_daily_v1 VALUES (?,?,?,?,?,?)').run(day,code,9800,10200,9700,10000);
  }
 }
 const calls=[];
 const factory=()=>({execute:async cmd=>{const sql=typeof cmd==='string'?cmd:cmd.sql,args=typeof cmd==='string'?[]:cmd.args||[];calls.push(sql);return {rows:db.prepare(sql).all(...args)};},close(){}});
 return {db,factory,calls};
}
function normalized(r){const {timing_ms,search_source,...out}=r;return JSON.parse(JSON.stringify(out,(k,v)=>k==='capturedAt'?undefined:v));}
test('compact route preserves basic, evidence, AI, ranking, range and original chart data',async()=>{
 const x=setup();try{
  for(const q of [{basic:'1'},{page_evidence:'1',include_classification:'1'},{sort:'recommended',ai_summary:'1'},{ai_only:'1',ai_summary:'1'},{basic:'1',sort:'amount_surge'},{basic:'1',sort:'highest_gain'},{basic:'1',sort:'lowest_return'},{basic:'1',mode:'range',start:days[0][0],end:days[1][0]}]){
   const params=new URLSearchParams({date:days[0][0],min_amount_eok:'300',...q});
   const raw=await tursoResearchSearch(env,params,x.factory),fast=await tursoResearchSearch(env,params,x.factory,true);
   assert.equal(fast.search_source,'VERIFIED_COMPACT_V1');assert.deepEqual(normalized(fast),normalized(raw));
  }
  const p=new URLSearchParams({date:days[1][0],code:'100000'});
  assert.deepEqual(await tursoResearchChart(env,p,x.factory,true),await tursoResearchChart(env,p,x.factory));
  const evidence=await tursoResearchSearch(env,new URLSearchParams({date:days[1][0],page_evidence:'1',min_amount_eok:'300'}),x.factory,true);
  assert.ok(evidence.items.every(r=>r.extras.rhythm_observation_v1&&r.extras.audited_candle_features));
  assert.ok(x.calls.some(sql=>sql.includes('AS bars_json')&&sql.includes('blue_research_signals_v1')));
  const outside=await tursoResearchSearch(env,new URLSearchParams({date:'2026-11-26',basic:'1'}),x.factory,true);
  assert.equal(outside.data_status,'NOT_IMPORTED');assert.equal(outside.search_source,undefined);
 }finally{x.db.close();}
});
test('missing, stale and altered compact proof fails closed; original chart hash must match',async()=>{
 const x=setup();try{
  const p=new URLSearchParams({date:days[0][0],basic:'1'}),search=()=>tursoResearchSearch(env,p,x.factory,true);
  for(const sql of ["UPDATE blue_search_compact_audit_v1 SET projection_sha256='bad' WHERE trade_day='2026-11-27'","UPDATE blue_search_compact_rows_v1 SET source_payload_sha256='bad' WHERE trade_day='2026-11-27' AND code='100000'","DELETE FROM blue_search_compact_audit_v1 WHERE trade_day='2026-11-27'","DELETE FROM blue_search_compact_rows_v1 WHERE trade_day='2026-11-27' AND code='100000'"]){
   x.db.exec('SAVEPOINT mutation');x.db.exec(sql);await assert.rejects(search,/COMPACT_PROOF_MISMATCH/);x.db.exec('ROLLBACK TO mutation; RELEASE mutation');
  }
  x.db.exec("UPDATE blue_research_signals_v1 SET row_sha256='bad' WHERE trade_day='2026-11-27' AND code='100000'");
  await assert.rejects(()=>tursoResearchChart(env,new URLSearchParams({date:days[0][0],code:'100000'}),x.factory,true),/CHART_CHANGED/);
  await assert.rejects(()=>tursoResearchSearch(env,new URLSearchParams({date:days[0][0],page_evidence:'1',min_amount_eok:'300'}),x.factory,true),/CHART_CHANGED/);
 }finally{x.db.close();}
});

test('compact basic range reuses proof ledger and returns exact paginated counts',async()=>{
 const x=setup();try{
  const base={mode:'range',start:days[0][0],end:days[1][0],basic:'1',min_amount_eok:'300',limit:'3'};
  for(const opts of [{page:'1'},{page:'2'},{page:'3'},{page:'4'},{page:'1',min_amount_eok:'50000'},{page:'1',sort:'amount_surge'},{page:'1',sort:'highest_gain'},{page:'1',sort:'lowest_return'}]){
   const p=new URLSearchParams({...base,...opts});
   const raw=await tursoResearchSearch(env,p,x.factory);
   x.calls.length=0;
   const fast=await tursoResearchSearch(env,p,x.factory,true);
   assert.deepEqual(normalized(fast),normalized(raw));
   assert.equal(x.calls.length,fast.items.length?2:3);
   assert.ok(x.calls[0].includes('compact_count'));
   assert.ok(x.calls[1].includes('COUNT(*) OVER()'));
   assert.ok(x.calls[1].includes('page_keys AS MATERIALIZED'));
   assert.ok(x.calls[1].includes('s.source_payload_sha256=p.source_payload_sha256'));
  }
 }finally{x.db.close();}
});

// An actual SQLite first-page integration check, including exact archived
// fallback for the noneligible symbol and noncandidate G80 bars.
test('G81 basic search returns mini candles and G80 indicators before optional detail response',async()=>{
 const x=setup();try{
  const day=days[0][0];
  x.db.exec(`ALTER TABLE blue_eod_ingest_audit_v1 ADD COLUMN day_sha256 TEXT;
  CREATE TABLE blue_g80_overlay_v1(trade_day TEXT,code TEXT,close_price INTEGER,candidate INTEGER,payload_json TEXT,row_sha256 TEXT,PRIMARY KEY(trade_day,code));
  CREATE TABLE blue_g80_overlay_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,candidate_count INTEGER,observed INTEGER,source_day_sha256 TEXT,overlay_sha256 TEXT,version TEXT)`);
  x.db.prepare('UPDATE blue_eod_ingest_audit_v1 SET day_sha256=? WHERE trade_day=?').run('source',day);
  x.db.prepare('INSERT INTO blue_g80_overlay_audit_v1 VALUES (?,?,?,?,?,?,?)').run(day,1,0,2656,'source','fixture','G80_OVERLAY_V1');
  const old=JSON.parse(x.db.prepare('SELECT record_json FROM blue_research_signals_v1 WHERE trade_day=? AND code=?').get(day,'100000').record_json).chart.bars.slice(-11);
  const bars=old.map(b=>({...b,blue:b.c+100,green:b.l-1,legacy:b.c+200,active:true,ripe:false,short:false,narrow:false,doji:false,quiet:false}));
  const payload=JSON.stringify({day,code:'100000',close:10000,candidate:false,bars});
  x.db.prepare('INSERT INTO blue_g80_overlay_v1 VALUES (?,?,?,?,?,?)').run(day,'100000',10000,0,payload,createHash('sha256').update(payload).digest('hex'));
  const q=new URLSearchParams({date:day,basic:'1',g79_overlay:'1',limit:'2'});
  for(const compact of [false,true]){
   const r=await tursoResearchSearch(env,q,x.factory,compact);
   assert.equal(r.total,days[0][1]);assert.equal(r.items.length,2);
   assert.equal(r.items[0].extras.g80_overlay_status,'READY');
   assert.equal(r.items[0].extras.g80_overlay_v1.bars.length,11);
   assert.equal(r.items[0].extras.observed_discovery_candles_v1.length,11);
   assert.equal(r.items[1].extras.g80_overlay_status,'NOT_COLLECTED');
   assert.equal(r.items[1].extras.observed_discovery_candles_v1.length,11);
  }
  const filtered=await tursoResearchSearch(env,new URLSearchParams({date:day,basic:'1',g79_overlay:'1',watermelon:'1'}),x.factory,true);
  assert.equal(filtered.total,0);
  // Same immutable source identity, synthetic breakout for this isolated fixture.
  bars[10]={...bars[10],blue:bars[10].c-1,ripe:true};
  const breakout=JSON.stringify({day,code:'100000',close:10000,candidate:false,bars});
  x.db.prepare('UPDATE blue_g80_overlay_v1 SET payload_json=?,row_sha256=? WHERE trade_day=? AND code=?').run(breakout,createHash('sha256').update(breakout).digest('hex'),day,'100000');
  for(const compact of [false,true]){
   const hit=await tursoResearchSearch(env,new URLSearchParams({date:day,basic:'1',g79_overlay:'1',watermelon:'breakout',limit:'1'}),x.factory,compact);
   assert.equal(hit.total,1);assert.equal(hit.items[0].code,'100000');assert.equal(hit.watermelon,'breakout');
   const miss=await tursoResearchSearch(env,new URLSearchParams({date:day,basic:'1',watermelon:'above'}),x.factory,compact);
   assert.equal(miss.total,0);
  }
  x.db.prepare('DELETE FROM blue_g80_overlay_audit_v1 WHERE trade_day=?').run(day);
  await assert.rejects(()=>tursoResearchSearch(env,new URLSearchParams({date:day,basic:'1',watermelon:'breakout'}),x.factory,true),/G80_OVERLAY_NOT_COLLECTED/);
 }finally{x.db.close();}
});

test('599 candidate AI facet lookup uses exact JSON key pairs under a simulated remote bind limit',async()=>{
 const x=setup();
 try{
  const {RECENT_RECOMMENDATIONS}=await import('../web/src/recent-pattern-data.ts');
  const saved=RECENT_RECOMMENDATIONS.slice();
  try{
   RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,{group:'candle_rankings',pattern:'ENV20_LOWER_TOUCH|BULL',horizon_trading_days:3,tier:'SHORT_RECOMMENDATION',positive_return_probability_pct:80});
   const constrained=()=>{const db=x.factory();return {...db,execute:async cmd=>{
    const sql=typeof cmd==='string'?cmd:cmd.sql,args=typeof cmd==='string'?[]:cmd.args||[];
    assert.ok(args.length<=100,'remote bind budget');
    assert.ok(!sql.includes('(e.trade_day=? AND e.code=?)'));
    return db.execute(cmd);
   }};};
   const date=days[0][0],p=new URLSearchParams({date,ai_facets:'1',ai_facets_only:'1'});
   const result=await tursoResearchSearch(env,p,constrained,true);
   assert.equal(result.total,599);assert.equal(result.ai_facets.base_count,599);
   assert.equal(result.ai_facets.ai_count,300);assert.equal(result.ai_facets.options.length,1);
   assert.equal(result.ai_facets.options[0].count,300);
   assert.equal(result.ai_count,300);assert.deepEqual(result.items,[]);
   assert.equal(x.calls.filter(sql=>sql.includes("json_extract(value,'$[0]') AS day")).length,3);
   const selected=await tursoResearchSearch(env,new URLSearchParams({date,ai_facets:'1',ai_only:'1',limit:'100'}),constrained,true);
   assert.equal(selected.total,300);assert.equal(selected.items.length,100);
   assert.deepEqual(selected.ai_facets,result.ai_facets);
   assert.ok(selected.items.every(v=>v.day===date&&v.signals.includes('ENV20_LOWER_TOUCH')));
  }finally{RECENT_RECOMMENDATIONS.splice(0,RECENT_RECOMMENDATIONS.length,...saved);}
 }finally{x.db.close();}
});
