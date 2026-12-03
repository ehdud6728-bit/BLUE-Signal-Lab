import {test} from 'node:test';
import assert from 'node:assert/strict';
import {InvalidEodQuery,tursoEodCompare} from '../worker/src/turso-eod.ts';

const env={TURSO_DATABASE_URL:'libsql://test.invalid',TURSO_AUTH_TOKEN:'test-only'};

function mock(rows,failed=false,quoteRows=[]){
 const calls=[];let closed=0;
 return {calls,get closed(){return closed;},factory:()=>({
  async execute(query){
   calls.push(query);
   assert.equal(typeof query.sql,'string');
   assert.match(query.sql,/^SELECT\b/);
   if(failed)throw Error('TURSO_PROVIDER_DOWN');
   const codes=new Set(query.args.slice(0,-2));
   if(query.sql.includes('FROM blue_kis_live_quotes_r141')){
     return {rows:quoteRows.filter(row=>codes.has(row.code)&&
       row.trade_date>=query.args.at(-2)&&row.trade_date<=query.args.at(-1))};
   }
   assert.match(query.sql,/JOIN blue_eod_ingest_audit_v1/);
   return {rows:rows.filter(row=>codes.has(row.code)&&
     row.trade_day>=query.args.at(-2)&&row.trade_day<=query.args.at(-1))};
  },close(){closed++;}
 })};
}

const prices=[
 {trade_day:'2026-11-17',code:'225190',close:'4480',high:'4550',low:'4280'},
 {trade_day:'2026-11-18',code:'225190',close:'4500',high:'4700',low:'4350'},
 {trade_day:'2026-11-18',code:'005930',close:'194700',high:'199950',low:'193000'}
];

test('LK Samyang Nov 17 discovery uses only Nov 18 verified EOD',async()=>{
 const db=mock(prices);
 const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),'2026-11-19',db.factory);
 assert.equal(data.storage,'TURSO');
 const r=data.items[0];
 assert.equal(r.latest_price,4500);
 assert.equal(r.latest_day,'2026-11-18');
 assert.equal(r.period_high,4700);
 assert.equal(r.period_high_day,'2026-11-18');
 assert.equal(r.period_low,4350);
 assert.equal(r.period_low_day,'2026-11-18');
 assert.equal(r.period_low_source,'KRX_VERIFIED_EOD_LOW');
 assert.equal(r.low_complete,false);
 assert.equal(r.low_coverage_to,'2026-11-18');
 assert.equal(r.latest_source,'KRX_VERIFIED_EOD_CLOSE');
 assert.equal(r.high_complete,false);
 assert.equal(r.high_coverage_from,'2026-11-18');
 assert.equal(db.calls.length,2);
 assert.deepEqual(db.calls[0].args,['225190','2026-11-17','2026-11-19']);
 assert.equal(db.closed,1);
});

test('same code discovered on different days has independent subsequent highs',async()=>{
 const db=mock(prices);
 const data=await tursoEodCompare(env,new URLSearchParams({items:
  '225190:2026-11-16,225190:2026-11-17,225190:2026-11-18,005930:2026-11-17'}),
 '2026-11-19',db.factory);
 assert.equal(data.items[0].high_coverage_from,'2026-11-17');
 assert.equal(data.items[0].period_low,4280);
 assert.equal(data.items[0].latest_price,4500);
 assert.equal(data.items[1].high_coverage_from,'2026-11-18');
 assert.equal(data.items[1].period_high,4700);
 assert.equal(data.items[1].period_low,4350);
 assert.equal(data.items[2].status,'NO_LATER_PRICE');
 assert.equal(data.items[2].latest_price,null);
 assert.equal(data.items[2].period_high,null);
 assert.equal(data.items[2].period_low,null);
 assert.equal(data.items[3].latest_price,194700);
 assert.deepEqual(db.calls[0].args,['225190','005930','2026-11-16','2026-11-19']);
});

test('no valid later row stays unverified rather than copying discovery price',async()=>{
 const db=mock([]);
 const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
 '2026-11-19',db.factory);
 assert.equal(data.items[0].status,'NO_LATER_PRICE');
 assert.equal(data.items[0].latest_price,null);
 assert.equal(data.items[0].period_low,null);
 assert.equal(data.items[0].high_complete,false);
});

test('invalid requests cannot query Turso; malformed verified prices fail closed',async()=>{
 const db=mock(prices);
 for(const pairs of ['', 'BAD:2026-11-17','225190:2026-11-20',
   Array.from({length:25},(_,i)=>`${String(i).padStart(6,'0')}:2026-11-17`).join(',')]){
  await assert.rejects(()=>tursoEodCompare(env,new URLSearchParams({items:pairs}),
   '2026-11-19',db.factory),InvalidEodQuery);
 }
 assert.equal(db.calls.length,0);
 const bad=mock([{trade_day:'2026-11-18',code:'225190',close:'5000',high:'4000',low:'4900'}]);
 await assert.rejects(()=>tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
   '2026-11-19',bad.factory),/INVALID_PRICE/);
 assert.equal(bad.closed,1);
 const badLow=mock([{trade_day:'2026-11-18',code:'225190',close:'5000',high:'5100',low:'5200'}]);
 await assert.rejects(()=>tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
  '2026-11-19',badLow.factory),/INVALID_PRICE/);
});

test('provider failure closes Turso connection, no fallback write',async()=>{
 const db=mock(prices,true);
 await assert.rejects(()=>tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
 '2026-11-19',db.factory),/PROVIDER_DOWN/);
 assert.equal(db.closed,1);
 assert.equal(db.calls.every(x=>/^SELECT\b/.test(x.sql)),true);
});

const snapshot=(day='2026-11-19',price=23700,high=23950,code='225190')=>{
 const at=day+'T03:03:00.000Z';
 return {trade_date:day,code,market:'J',received_at_utc:at,
  payload_json:JSON.stringify({code,market:'J',trade_date_kst:day,received_at_utc:at,
   source:'KIS_REST_INQUIRE_PRICE',research_only:true,reported_trade_date:day.replaceAll('-',''),
   price,high,low:price-300,phase:'KRX_REGULAR',exchange_tick_time_verified:false})};
};
const postCloseSnapshot=(overrides={})=>{
 const day='2026-11-19',at='2026-11-19T11:44:12.000Z',code='225190';
 return {trade_date:day,code,market:'J',received_at_utc:at,
  payload_json:JSON.stringify({code,market:'J',trade_date_kst:day,received_at_utc:at,
   source:'KIS_REST_INQUIRE_DAILY_PRICE',research_only:true,
   reported_trade_date:'20261119',provisional_status:'IN_PROGRESS',
   is_confirmed_daily:false,provisional_date_basis:'KIS_REPORTED_TRADE_DATE',
   price:25000,high:25100,low:24800,phase:'KRX_POST_CLOSE',...overrides})};
};

test('newer KIS saved quote overrides old audited EOD with exact receive time, not a live claim',async()=>{
 const db=mock(prices,false,[snapshot()]);
 const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
  '2026-11-19',db.factory);
 const row=data.items[0];
 assert.equal(row.latest_price,23700);
 assert.equal(row.latest_day,'2026-11-19');
 assert.equal(row.latest_source,'KIS_TURSO_SNAPSHOT');
 assert.equal(row.latest_at,'2026-11-19T03:03:00.000Z');
 assert.equal(row.latest_market,'J');
 assert.equal(row.period_high,23950);
 assert.equal(row.period_high_source,'KIS_TURSO_DAY_HIGH');
 assert.equal(row.period_low,4350);
 assert.equal(row.period_low_source,'KRX_VERIFIED_EOD_LOW');
 assert.equal(row.high_complete,false);
 assert.equal(row.high_coverage_to,'2026-11-19');
 assert.equal(db.calls.length,2);
 assert.equal(db.closed,1);
});

test('same-day audited EOD wins over any saved intraday quote',async()=>{
 const db=mock(prices,false,[snapshot('2026-11-18',4400,5000)]);
 const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
  '2026-11-19',db.factory);
 assert.equal(data.items[0].latest_price,4500);
 assert.equal(data.items[0].latest_source,'KRX_VERIFIED_EOD_CLOSE');
 assert.equal(data.items[0].period_high,4700);
 assert.equal(data.items[0].period_low,4350);
});

test('today discovery may show same-day KIS quote without inventing post-discovery high',async()=>{
 const db=mock([],false,[snapshot('2026-11-19')]);
 const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-19'}),
  '2026-11-19',db.factory);
 assert.equal(data.items[0].status,'READY');
 assert.equal(data.items[0].latest_price,23700);
 assert.equal(data.items[0].latest_source,'KIS_TURSO_SNAPSHOT');
 assert.equal(data.items[0].period_high,null);
 assert.equal(data.items[0].period_low,null);
 assert.equal(data.items[0].high_coverage_to,null);
});

test('same-day audited KRX close supersedes intraday KIS on today search',async()=>{
 const db=mock([{trade_day:'2026-11-19',code:'225190',close:'23400',high:'24300',low:'23200'}],
   false,[snapshot('2026-11-19')]);
 const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-19'}),
  '2026-11-19',db.factory);
 assert.equal(data.items[0].latest_price,23400);
 assert.equal(data.items[0].latest_source,'KRX_VERIFIED_EOD_CLOSE');
 assert.equal(data.items[0].period_high,null);
 assert.equal(data.items[0].period_low,null);
});

test('nightly exact-day KIS fallback after 22:00 is visible as provisional',async()=>{
 const old=postCloseSnapshot({phase:'KRX_FAILED_KIS_SECONDARY',
   received_at_utc:'2026-11-19T14:14:12.000Z'});
 const row={...old,received_at_utc:'2026-11-19T14:14:12.000Z'};
 const db=mock([],false,[row]);
 const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
  '2026-11-19',db.factory);
 assert.equal(data.items[0].latest_price,25000);
 assert.equal(data.items[0].latest_source,'KIS_TURSO_SNAPSHOT');
});

test('verified-date KIS post-close daily fallback is visible but never counted as audited EOD',async()=>{
 const db=mock(prices,false,[postCloseSnapshot()]);
 const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
  '2026-11-19',db.factory);
 assert.equal(data.items[0].latest_price,25000);
 assert.equal(data.items[0].latest_source,'KIS_TURSO_SNAPSHOT');
 assert.equal(data.items[0].latest_day,'2026-11-19');
 assert.equal(data.items[0].high_complete,false);
 assert.equal(data.items[0].period_high_source,'KIS_TURSO_DAY_HIGH');
 assert.equal(data.items[0].period_low,4350);
});

test('post-close snapshot without same-day date and provisional flags fails closed',async()=>{
 for(const mutation of [{reported_trade_date:'20261118'},{is_confirmed_daily:true},
   {provisional_date_basis:'COLLECTOR_KST_REGULAR_SESSION'},{phase:'KRX_REGULAR'}]){
  const db=mock([],false,[postCloseSnapshot(mutation)]);
  const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
   '2026-11-19',db.factory);
  assert.equal(data.items[0].status,'NO_LATER_PRICE');
 }
 const morning=postCloseSnapshot({received_at_utc:'2026-11-19T03:44:12.000Z'});
 const db=mock([],false,[{...morning,received_at_utc:'2026-11-19T03:44:12.000Z'}]);
 const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
  '2026-11-19',db.factory);
 assert.equal(data.items[0].status,'NO_LATER_PRICE');
});

test('malformed, future-day, and pre-discovery KIS records never create an observed price',async()=>{
 const malformed={...snapshot(),payload_json:'{"price":999999}'};
 const future=snapshot('2026-11-20');
 const before=snapshot('2026-11-17');
 const db=mock([],false,[malformed,future,before]);
 const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
  '2026-11-19',db.factory);
 assert.equal(data.items[0].status,'NO_LATER_PRICE');
 assert.equal(data.items[0].latest_price,null);
 assert.equal(data.items[0].period_low,null);
 assert.equal(db.closed,1);
});

test('KIS-only later low is provisional, never mixed with a discovery-day low',async()=>{
 const db=mock([],false,[snapshot('2026-11-17',4100,4300),snapshot('2026-11-19',4650,4790)]);
 const data=await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
  '2026-11-19',db.factory);
 const row=data.items[0];
 assert.equal(row.period_low,4350);
 assert.equal(row.period_low_day,'2026-11-19');
 assert.equal(row.period_low_source,'KIS_TURSO_DAY_LOW');
 assert.equal(row.low_complete,false);
});

test('later-day EOD low supersedes even a lower saved KIS snapshot on the same day',async()=>{
 const db=mock(prices,false,[snapshot('2026-11-18',4400,5000)]);
 const row=(await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),
  '2026-11-19',db.factory)).items[0];
 assert.equal(row.period_low,4350);
 assert.equal(row.period_low_source,'KRX_VERIFIED_EOD_LOW');
});

test('optional rhythm paths share batch reads and reject missing audited sessions',async()=>{
 const days=['2026-11-17','2026-11-18','2026-11-19'];
 const rows=days.map((trade_day,i)=>({trade_day,code:'225190',market:'KOSDAQ',open:4480+i,close:4480+i,high:4550+i,low:4280+i}));
 let calls=0;
 const factory=()=>({execute:async q=>{calls++;if(q.sql.includes('FROM blue_kis_live_quotes'))return {rows:[]};if(q.sql.includes('SELECT trade_day AS day'))return {rows:days.map(day=>({day}))};return {rows};},close(){}});
 const params=new URLSearchParams({items:'225190:2026-11-17',include_rhythm:'1'});
 const d=await tursoEodCompare(env,params,'2026-11-19',factory);
 assert.equal(calls,3);
 assert.deepEqual(d.items[0].rhythm_path.bars.map(x=>x.t),days);
 assert.equal(d.items[0].rhythm_path.asof,'2026-11-19');
 assert.equal(d.items[0].latest_price,4482);
 rows.splice(1,1);
 const missing=await tursoEodCompare(env,params,'2026-11-19',factory);
 assert.equal(missing.items[0].rhythm_path,null);
 assert.equal(missing.items[0].latest_price,4482);
});

test('mini candles cap at ten audited later sessions, preserve missing slots and do not change full-period prices',async()=>{
 const days=Array.from({length:15},(_,i)=>new Date(Date.UTC(2026,10,2+i)).toISOString().slice(0,10));
 const rows=days.map((trade_day,i)=>({trade_day,code:'225190',market:'KOSDAQ',open:100+i,close:101+i,high:102+i,low:99+i})).filter((_,i)=>i!==2);
 let calls=0;
 const factory=()=>({execute:async q=>{calls++;if(q.sql.includes('FROM blue_kis_live_quotes'))return {rows:[]};if(q.sql.includes('SELECT trade_day AS day'))return {rows:days.map(day=>({day}))};return {rows};},close(){}});
 const result=await tursoEodCompare(env,new URLSearchParams({items:'225190:'+days[0]}),days.at(-1),factory);
 const r=result.items[0];assert.equal(calls,3);assert.equal(r.mini_path.days.length,11);assert.equal(r.mini_path.bars.length,10);
 assert.equal(r.mini_path.bars.at(-1).t,days[10]);assert.ok(!r.mini_path.bars.some(b=>b.t===days[2]));
 assert.equal(r.latest_day,days[14]);assert.equal(r.period_high,116);assert.equal(r.rhythm_path,undefined);
});

test('latest optional candle uses the exact validated KIS snapshot open; missing open stays absent',async()=>{
 const q=snapshot(),payload=JSON.parse(q.payload_json);
 const run=async(open)=>{const db=mock(prices,false,[{...q,payload_json:JSON.stringify({...payload,open})}]);return (await tursoEodCompare(env,new URLSearchParams({items:'225190:2026-11-17'}),'2026-11-19',db.factory)).items[0]};
 const good=await run(23600);assert.deepEqual(good.latest_plot,{t:'2026-11-19',o:23600,h:23950,l:23400,c:23700,market:'J',at:q.received_at_utc,basis:'KIS_SAVED_OHLC_PROVISIONAL'});
 for(const bad of [null,0,25000,'23600'])assert.equal((await run(bad)).latest_plot,null);
});

test('opt-in repeat history only uses matched audit and EOD close, one extra bounded read, original performance unchanged',async()=>{
 const days=Array.from({length:25},(_,i)=>new Date(Date.UTC(2026,10,1+i)).toISOString().slice(0,10)),anchor=days[10],today=days.at(-1);
 const rows=days.map((trade_day,i)=>({trade_day,code:'225190',market:'KOSDAQ',open:100+i,close:101+i,high:102+i,low:99+i}));
 const repeat=rows.map((r,i)=>({...r,wanted_code:r.code,anchor,day:r.trade_day,matched_close:[0,10,20].includes(i)?r.close:i===12?999:null,signals:[0,10,12,20].includes(i)?'BB20':null}));
 let calls=[];
 const factory=()=>({execute:async q=>{calls.push(q);if(q.sql.includes('WITH wanted'))return {rows:repeat};if(q.sql.includes('FROM blue_kis_live_quotes'))return {rows:[]};if(q.sql.includes('SELECT trade_day AS day'))return {rows:days.filter(d=>d>=anchor).map(day=>({day}))};return {rows:rows.filter(r=>r.trade_day>=anchor)};},close(){}});
 const params=new URLSearchParams({items:'225190:'+anchor});
 const old=(await tursoEodCompare(env,params,today,factory)).items[0];assert.equal(calls.length,3);assert.equal(old.repeat_mini_path,undefined);
 calls=[];params.set('include_repeats','1');
 const next=(await tursoEodCompare(env,params,today,factory)).items[0];assert.equal(calls.length,4);
 assert.match(calls[3].sql,/s.source_payload_sha256=sa.source_payload_sha256/);
 assert.deepEqual(next.repeat_mini_path.hits.map(x=>x.day),[days[0],days[10],days[20]]);
 assert.equal(next.repeat_mini_path.bars.length,25);const {repeat_mini_path,...same}=next;assert.deepEqual(same,old);
 repeat[10].matched_close=999;
 assert.equal((await tursoEodCompare(env,params,today,factory)).items[0].repeat_mini_path,null);
});
