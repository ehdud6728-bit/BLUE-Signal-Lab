import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createClient} from '@libsql/client';
import {validateSnapshot,publishSnapshot,writeChunks,storageFailure,retryableRead} from './provisional-pattern-publish.mjs';

const day='2026-11-24',reference='2026-11-23',now=new Date('2026-11-24T12:10:00Z');
function fixture(at='2026-11-24T11:55:00.000Z',scan='2026-11-24T12:00:00Z'){
  const quotes=[{code:'000660',amount:123456,close:100},{code:'005930',amount:null,close:200}]
    .map(v=>({...v,open:v.close-5,high:v.close+10,low:v.close-10,day,reference_day:reference,observed_at_utc:at,source:'KIS_REST_INQUIRE_DAILY_PRICE_PROVISIONAL'}));
  const items=quotes.map(v=>({code:v.code,date:day,close:v.close,signals:'ENV20',market:'KOSPI',
    source:'KIS_PROVISIONAL',data_frequency:'PROVISIONAL_DAILY',provisional:true,pattern_confirmed:false,
    observed_at_utc:at,turnover_available:v.amount!==null,traded_amount_krw:v.amount,amount_ratio20:v.amount===null?null:1.5}));
  return {quotes,result:{day,status:'KIS_PROVISIONAL',pattern_confirmed:false,scan_asof_utc:scan,
    observed:2,accepted_quotes:2,excluded:0,excluded_reference:0,excluded_ohlcv:0,eligible:2,
    turnover_available_quotes:1,turnover_missing_quotes:1,items,
    quote_coverage:{reference,joined:2,eligible:2,missingAmount:1,turnoverAvailable:1},
    history_metadata:{reference,sessions:460,calendar_verified:false,baseline:'MARCAP'},
    audit:{asof:day,source_latest_date:day,observed_stocks:2,eligible_stocks:2,insufficient_history:0,suspicious_gap_excluded:0,matched_stocks:2,signal_events:2}}};
}
test('dry run validates without opening database, including real null turnover',async()=>{
  const data=fixture();
  const result=await publishSnapshot({...data,clientFactory:()=>{throw Error('DB forbidden')}});
  assert.equal(result.status,'DRY_RUN');assert.equal(result.rows,2);assert.equal(result.written,0);
  assert.equal(result.snapshot_id,validateSnapshot(data.result,data.quotes).id);
  assert.deepEqual(JSON.parse(validateSnapshot(data.result,data.quotes).rows[0].raw).kis_candle,{open:95,high:110,low:90,close:100});
});
test('reject altered turnover, close, coverage, future observation and confirmed labels',()=>{
  for(const change of [
    d=>{d.result.items[1].traded_amount_krw=0;},
    d=>{d.result.items[0].traded_amount_krw=123457;},
    d=>{d.result.items[0].close=999;},
    d=>{d.quotes[0].high=90;},
    d=>{d.result.items[0].pattern_confirmed=true;},
    d=>{d.result.audit.signal_events=3;},
    d=>{d.quotes[0].observed_at_utc='2026-11-24T12:01:00Z';},
    d=>{d.result.items[1].code='000660';},
  ]){
    const data=fixture();change(data);
    assert.throws(()=>validateSnapshot(data.result,data.quotes),/INVALID_PROVISIONAL_/);
  }
});
test('actual local SQLite: publish, replay, reject stale, replace with zero matches, skip EOD',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'blue-provisional-'));
  const url=pathToFileURL(join(dir,'test.db')).href;
  const db=createClient({url});
  try{
    await db.execute('CREATE TABLE blue_eod_ingest_audit_v1 (trade_day TEXT PRIMARY KEY,row_count INTEGER)');
    await db.execute('CREATE TABLE blue_eod_daily_v1 (trade_day TEXT,code TEXT)');
    await db.execute({sql:'INSERT INTO blue_eod_ingest_audit_v1 VALUES (?,1700)',args:[reference]});
    await db.execute({sql:"WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<1700) INSERT INTO blue_eod_daily_v1 SELECT ?,printf('%06d',n) FROM seq",args:[reference]});
    const publish=data=>publishSnapshot({...data,mode:'apply',now,env:{TURSO_DATABASE_URL:'libsql://test.invalid',TURSO_AUTH_TOKEN:'test'},clientFactory:()=>createClient({url})});
    // Reproduce a persistent multi-row read failure against actual SQLite,
    // then prove single-row fallback still checks full record and hash.
    let connections=0,failures=0;const progress=[];
    const first=await publishSnapshot({...fixture(),mode:'apply',now,
      env:{TURSO_DATABASE_URL:'libsql://test.invalid',TURSO_AUTH_TOKEN:'test'},
      wait:async()=>{},onProgress:p=>progress.push(p),
      clientFactory:()=>{
        connections++;
        const inner=createClient({url});
        return {close:()=>inner.close(),execute:async input=>{
          if(input.sql.includes('SELECT code,record_json,row_sha256')&&input.args.length>2){
            failures++;throw Object.assign(Error('temporary'),{code:'SQLITE_UNKNOWN'});
          }
          return inner.execute(input);
        }};
      }});
    assert.equal(failures,3);assert.equal(connections,3);
    assert.ok(progress.some(p=>p.fallback==='SINGLE_ROW'));
    assert.equal(first.status,'OK');assert.equal(first.rows,2);
    assert.equal((await publish(fixture())).snapshot_id,first.snapshot_id);
    // A corrupt saved record must never be retried away or published.
    const broken=fixture('2026-11-24T11:56:00.000Z','2026-11-24T12:01:00Z');
    const brokenId=validateSnapshot(broken.result,broken.quotes).id;
    await db.execute({sql:'INSERT INTO blue_provisional_pattern_rows_v1 VALUES (?,?,?,?)',
      args:[brokenId,'000660','CORRUPTED','bad']});
    await assert.rejects(publish(broken),/PROVISIONAL_READBACK_MISMATCH/);
    assert.equal((await db.execute('SELECT snapshot_id FROM blue_provisional_pattern_head_v1')).rows[0].snapshot_id,first.snapshot_id);
    const older=await publish(fixture('2026-11-24T11:54:00.000Z','2026-11-24T12:01:00Z'));
    assert.equal(older.status,'SKIPPED_STALE');
    const next=fixture('2026-11-24T11:56:00.000Z','2026-11-24T12:02:00Z');
    next.result.items=[];next.result.audit.matched_stocks=0;next.result.audit.signal_events=0;
    const zero=await publish(next);assert.equal(zero.status,'OK');assert.equal(zero.rows,0);
    const head=await db.execute('SELECT * FROM blue_provisional_pattern_head_v1');
    assert.equal(head.rows.length,1);assert.equal(head.rows[0].snapshot_id,zero.snapshot_id);assert.equal(Number(head.rows[0].row_count),0);
    const joined=await db.execute('SELECT r.code FROM blue_provisional_pattern_rows_v1 r JOIN blue_provisional_pattern_head_v1 h ON h.snapshot_id=r.snapshot_id');
    assert.equal(joined.rows.length,0);
    await db.execute({sql:'INSERT INTO blue_eod_ingest_audit_v1 VALUES (?,1700)',args:[day]});
    assert.equal((await publish(fixture('2026-11-24T11:57:00.000Z','2026-11-24T12:03:00Z'))).status,'SKIPPED_VERIFIED_EOD');
    assert.equal((await db.execute('SELECT snapshot_id FROM blue_provisional_pattern_head_v1')).rows[0].snapshot_id,zero.snapshot_id);
  }finally{db.close();await rm(dir,{recursive:true,force:true});}
});

test('bound storage request sizes without dropping rows',()=>{
  const rows=Array.from({length:13},(_,i)=>({code:String(i).padStart(6,'0'),raw:JSON.stringify({data:'x'.repeat(7500)}),hash:'a'.repeat(64)}));
  const chunks=[...writeChunks(rows)];
  assert.deepEqual(chunks.flat(),rows);
  assert.ok(chunks.every(c=>c.length<=4));
  assert.ok(chunks.every(c=>c.reduce((n,r)=>n+Buffer.byteLength(JSON.stringify([r.code,r.raw,r.hash])),0)<=24000));
  const single={...rows[0],raw:'x'.repeat(30000)};
  assert.deepEqual([...writeChunks([single])],[[single]]);
});
test('storage error identifies phase and safe code without exposing provider details',async()=>{
  assert.equal(storageFailure('WRITE_ROWS',{code:'SQLITE_BUSY',message:'secret'}),'PROVISIONAL_STORAGE_WRITE_ROWS_SQLITE_BUSY');
  assert.equal(storageFailure('READ_ROWS',{code:'sensitive-token',status:429}),'PROVISIONAL_STORAGE_READ_ROWS_UNKNOWN_HTTP_429');
  const data=fixture();let closed=false;
  await assert.rejects(publishSnapshot({...data,mode:'apply',now,env:{TURSO_DATABASE_URL:'libsql://test.invalid',TURSO_AUTH_TOKEN:'secret'},clientFactory:()=>({
    async execute(){throw Object.assign(Error('secret URL and token'),{code:'HRANA_WEBSOCKET_ERROR'});},
    close(){closed=true;}
  })}),{message:'PROVISIONAL_STORAGE_CHECK_EOD_HRANA_WEBSOCKET_ERROR'});
  assert.equal(closed,true);
});

test('only temporary read errors are eligible for bounded retries',()=>{
  assert.equal(retryableRead({code:'SQLITE_UNKNOWN'}),true);
  assert.equal(retryableRead({status:503}),true);
  assert.equal(retryableRead({code:'SQLITE_CONSTRAINT'}),false);
  assert.equal(retryableRead({status:401}),false);
  assert.equal(retryableRead({code:'SQLITE_ERROR'}),false);
});

test('reject provisional research that includes the unconfirmed day as a historical outcome',()=>{
  const data=fixture(),v=data.result.items[0],q=data.quotes[0];
  const example={signal_day:'2026-11-02',entry_day:'2026-11-03',exit_day:reference,return_pct:3};
  const h={n:1,up_pct:100,cases:[example]};
  v.provisional_research={reference,chart:{asof:day,pattern_confirmed:false,data_frequency:'PROVISIONAL_DAILY',
    bars:[{t:day,o:q.open,h:q.high,l:q.low,c:q.close}]},stats:{asof:day,history_end:reference,
    setups:[{label:'test',horizons:{'5':h,'10':h,'20':h}}]}};
  assert.equal(validateSnapshot(data.result,data.quotes).rows.length,2);
  example.exit_day=day;
  assert.throws(()=>validateSnapshot(data.result,data.quotes),/INVALID_PROVISIONAL_RESEARCH_CASE/);
});

test('rejects inconsistent quote rejection totals while retaining legacy compatibility',()=>{
 const d=fixture();
 Object.assign(d.result.quote_coverage,{joinedRaw:4,rejectedCount:2,rejected:{PRE_CLOSE_OBSERVATION:2},quoteAgePolicy:'POST_CLOSE_DAILY_ONLY'});
 assert.equal(validateSnapshot(d.result,d.quotes).rows.length,2);
 d.result.quote_coverage.rejected.PRE_CLOSE_OBSERVATION=1;
 assert.throws(()=>validateSnapshot(d.result,d.quotes),/INVALID_PROVISIONAL_REJECTION_COVERAGE/);
 d.result.quote_coverage.rejected.PRE_CLOSE_OBSERVATION=2;
 d.result.quote_coverage.joinedRaw=5;
 assert.throws(()=>validateSnapshot(d.result,d.quotes),/INVALID_PROVISIONAL_REJECTION_COVERAGE/);
});

test('bounded compact OHLC prefix is validated before immutable publication',()=>{
 const data=fixture(),v=data.result.items[0],q=data.quotes[0];
 const bars=Array.from({length:106},(_,i)=>({t:new Date(Date.parse(day)-(105-i)*86400000).toISOString().slice(0,10),o:q.open,h:q.high,l:q.low,c:q.close}));
 v.provisional_research={reference,chart:{asof:day,pattern_confirmed:false,data_frequency:'PROVISIONAL_DAILY',bars:bars.slice(-60),mini_ohlc_prefix_v1:bars.slice(0,-60)},stats:{asof:day,history_end:reference,setups:[]}};
 assert.equal(JSON.parse(validateSnapshot(data.result,data.quotes).rows[0].raw).provisional_research.chart.mini_ohlc_prefix_v1.length,46);
 v.provisional_research.chart.mini_ohlc_prefix_v1[45]={...bars[46]};
 assert.throws(()=>validateSnapshot(data.result,data.quotes),/INVALID_PROVISIONAL_MINI_PREFIX/);
});
