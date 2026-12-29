import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {collectTursoProvisional,tursoProvisionalMode,provisionalStatements}
  from './src/turso-provisional.mjs';
import {getKisDailyQuote,getKisChartDailyQuote} from './src/core.mjs';
import {createExternalRequestBudget,WATCHDOG_CRON,MARKET_CRON} from './src/request-budget.mjs';
import {readFileSync} from 'node:fs';

const NOW=new Date('2026-11-19T00:05:12.000Z');
const POST_CLOSE=new Date('2026-11-19T11:44:12.000Z'); // 20:44 KST
const env=(extra={})=>({
  COLLECTOR_ENABLED:'true',
  TURSO_DATABASE_URL:'libsql://mock.example',TURSO_AUTH_TOKEN:'placeholder',
  TURSO_PROVISIONAL_PILOT_UNTIL_UTC:'2026-11-19T00:20:12.000Z',
  KIS_APP_KEY:'key',KIS_APP_SECRET:'secret',
  DB:new Proxy({},{get(){throw Error('D1_MUST_NOT_BE_READ');}}),
  ...extra
});
const marketsFor=()=>[['J','KRX_REGULAR']];
const quote=(overrides={})=>({rt_cd:'0',output:{
  stck_prpr:'66500',stck_oprc:'66300',stck_hgpr:'67200',
  stck_lwpr:'65400',acml_vol:'700000',prdy_ctrt:'0.8',
  ...overrides
}});

function mockDb({auditDay='2026-11-18',count=2601,expected=2601,pacing=null,
  research=null,
  currentAudit=null,currentCount=2601,rows=[
  {code:'005930',name:'삼성전자',close:'66000'},
  {code:'000660',name:'SK하이닉스',close:'160000'}
]}={}){
  const state={queries:[],batches:[],closed:false};
  const db={
    async execute(query){
      const sql=typeof query==='string'?query:query.sql;
      state.queries.push({sql,args:query.args||[]});
      if(sql.includes('SELECT row_count FROM blue_eod_ingest_audit_v1'))
        return {rows:currentAudit===null?[]:[{row_count:currentAudit}]};
      if(sql.includes('SELECT trade_day,row_count')&&sql.includes('FROM blue_eod_ingest_audit_v1'))
        return {rows:[{trade_day:auditDay,row_count:expected}]};
      if(sql.includes('SELECT trade_day,row_count')&&sql.includes('FROM blue_research_signal_audit_v1'))
        return {rows:research?[research]:[]};
      if(sql.includes('SELECT batch_cap,cooldown_until_utc'))return {rows:pacing?[pacing]:[]};
      if(sql.includes('CREATE TABLE IF NOT EXISTS blue_kis_provisional_pacing_v1')||
        sql.includes('INSERT INTO blue_kis_provisional_pacing_v1'))return {rows:[]};
      if(sql.includes('sqlite_master')&&sql.includes('blue_kis_provisional_daily_v1'))return {rows:[]};
      if(sql.includes('SELECT e.code,e.name,e.close'))return {rows:research?[{
        code:'000660',name:'SK하이닉스',close:'160000'}]:[]};
      if(sql.includes('SELECT COUNT(*) AS n'))
        return {rows:[{n:query.args?.[0]==='2026-11-19'?currentCount:count}]};
      if(sql.includes('SELECT code,name,close'))return {rows};
      if(sql.includes('SELECT ciphertext,expires_at_utc'))return {rows:[]};
      if(sql.includes('CREATE TABLE IF NOT EXISTS blue_kis_provisional_daily_v1'))return {rows:[]};
      throw Error('UNEXPECTED_TURSO_QUERY');
    },
    async batch(statements,mode){state.batches.push({statements,mode});},
    close(){state.closed=true;}
  };
  return {db,state};
}
const deps=(db,extra={})=>({clientFactory:()=>db,marketsFor,
  token:async()=> 'dummy-cached-token',quote:async()=>quote(),receivedAt:NOW,
  noPacing:true,...extra});

test('provisional quotes are opt-in, max 30 minutes, with emergency pause',()=>{
  assert.equal(tursoProvisionalMode({},NOW),'OFF');
  assert.equal(tursoProvisionalMode(env(),NOW),'PILOT');
  assert.equal(tursoProvisionalMode(env({TURSO_PROVISIONAL_PILOT_UNTIL_UTC:'2026-11-19T01:05:12.000Z'}),NOW),'OFF');
  assert.equal(tursoProvisionalMode(env({TURSO_PROVISIONAL_PILOT_UNTIL_UTC:'2026-11-19T00:04:00.000Z'}),NOW),'OFF');
  assert.equal(tursoProvisionalMode(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),NOW),'FULL');
  assert.equal(tursoProvisionalMode(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true',TURSO_PROVISIONAL_PAUSED:'true'}),NOW),'OFF');
});

test('audited previous KRX day drives bounded provisional KIS observations, never EOD tables',async()=>{
  const {db,state}=mockDb();const calls=[];
  const result=await collectTursoProvisional(env(),NOW,deps(db,{quote:async(_env,_token,market,code)=>{
    calls.push([market,code]);return quote();
  }}));
  assert.equal(result.status,'SAVED');
  assert.equal(result.mode,'PILOT');
  assert.equal(result.saved,2);
  assert.deepEqual(calls,[['J','005930'],['J','000660']]);
  const select=state.queries.find(q=>q.sql.includes('SELECT code,name,close'));
  assert.deepEqual(select.args,['2026-11-18',10,50]); // 09:05 KST, sixth page
  assert.equal(state.batches.length,1);
  assert.equal(state.batches[0].statements.length,6); // latest, history, provisional per symbol
  const insertProvisional=state.batches[0].statements.filter(q=>q.sql.includes('INSERT INTO blue_kis_provisional_daily_v1'));
  assert.equal(insertProvisional.length,2);
  assert.equal(insertProvisional[0].args[11],'COLLECTOR_KST_REGULAR_SESSION');
  assert.ok(!state.batches[0].statements.some(q=>/blue_eod_daily_v1|blue_eod_ingest_audit_v1|blue_research_signals_v1/.test(q.sql)));
  assert.equal(state.closed,true);
});

test('provider-reported matching date is retained only as provisional, mismatch is rejected',async()=>{
  const {db,state}=mockDb();
  let n=0;
  const result=await collectTursoProvisional(env(),NOW,deps(db,{quote:async()=>{
    n++;return quote({stck_bsop_date:n===1?'20261119':'20261118'});
  }}));
  assert.equal(result.status,'SAVED');
  assert.equal(result.saved,1);assert.equal(result.rejected,1);
  const stored=state.batches[0].statements.find(q=>q.sql.includes('INSERT INTO blue_kis_provisional_daily_v1'));
  assert.equal(stored.args[11],'KIS_REPORTED_TRADE_DATE');
  const payload=JSON.parse(state.batches[0].statements[0].args[4]);
  assert.equal(payload.is_confirmed_daily,false);
  assert.equal(payload.provisional_status,'IN_PROGRESS');
});

test('post-close KIS daily OHLCV continues until 22:00 only when verified KRX EOD is unavailable',async()=>{
  const {db,state}=mockDb();const requested=[];
  const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),
    POST_CLOSE,deps(db,{receivedAt:POST_CLOSE,
      quote:async()=>{throw Error('CURRENT_PRICE_NOT_ALLOWED_AFTER_CLOSE');},
      quoteDaily:async(_env,_token,market,code,day)=>{
        requested.push([market,code,day]);return quote({stck_bsop_date:'20261119'});
      }}));
  assert.equal(result.status,'SAVED');
  assert.equal(result.phase,'KRX_POST_CLOSE');
  assert.equal(result.saved,2);
  assert.deepEqual(requested,[['J','005930','2026-11-19'],['J','000660','2026-11-19']]);
  assert.ok(state.queries.some(q=>q.sql.includes('SELECT row_count FROM blue_eod_ingest_audit_v1')));
  const batch=state.batches[0].statements;
  const payload=JSON.parse(batch[0].args[4]);
  assert.equal(payload.source,'KIS_REST_INQUIRE_DAILY_PRICE');
  assert.equal(payload.provisional_date_basis,'KIS_REPORTED_TRADE_DATE');
  assert.equal(payload.is_confirmed_daily,false);
  const provisional=batch.find(q=>q.sql.includes('INSERT INTO blue_kis_provisional_daily_v1'));
  assert.equal(provisional.args[12],'KIS_REST_INQUIRE_DAILY_PRICE_PROVISIONAL');
  assert.ok(!batch.some(q=>/UPDATE blue_eod|INSERT INTO blue_eod/.test(q.sql)));
});

test('post-close fallback skips KIS if same-day independently audited KRX EOD is complete',async()=>{
  const {db,state}=mockDb({currentAudit:2601,currentCount:2601});
  const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),
    POST_CLOSE,{clientFactory:()=>db,
      quoteDaily:async()=>{throw Error('KIS_MUST_NOT_BE_CALLED');}});
  assert.equal(result.status,'VERIFIED_EOD_ALREADY_AVAILABLE');
  assert.equal(state.queries.length,2);
  assert.equal(state.batches.length,0);
});

test('post-close incomplete EOD audit permits date-verified KIS fallback',async()=>{
  const {db,state}=mockDb({currentAudit:2601,currentCount:2500});
  const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),
    POST_CLOSE,deps(db,{receivedAt:POST_CLOSE,
      quoteDaily:async()=>quote({stck_bsop_date:'20261119'})}));
  assert.equal(result.status,'SAVED');
  assert.equal(result.saved,2);
  assert.equal(state.batches.length,1);
});

test('FULL mode ramps from 20 to 25 per minute without raising the 10-symbol pilot',async()=>{
  const {db,state}=mockDb();
  const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),
    POST_CLOSE,deps(db,{receivedAt:POST_CLOSE,
      quoteDaily:async()=>quote({stck_bsop_date:'20261119'})}));
  assert.equal(result.status,'SAVED');
  assert.equal(result.batch_cap,20);
  const select=state.queries.find(q=>q.sql.includes('SELECT code,name,close'));
  assert.deepEqual(select.args,['2026-11-18',40,1760]); // read full page; only the KIS batch is capped. 20:44 KST, page 44 of 66
  const ramp=state.queries.find(q=>q.sql.includes('INSERT INTO blue_kis_provisional_pacing_v1'));
  assert.equal(ramp.args[1],25);
  assert.equal(state.batches.length,1);
});

test('FULL mode backs off and persists cooldown on KIS throttle, saving valid earlier quotes',async()=>{
  const {db,state}=mockDb();let count=0;
  const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),
    POST_CLOSE,deps(db,{receivedAt:POST_CLOSE,quoteDaily:async()=>{
      if(++count===2)throw Error('KIS_RATE_LIMIT');
      return quote({stck_bsop_date:'20261119'});
    }}));
  assert.equal(result.status,'SAVED_WITH_KIS_COOLDOWN');
  assert.equal(result.saved,1);assert.equal(result.rejected,1);
  const slowdown=state.queries.find(q=>q.sql.includes('INSERT INTO blue_kis_provisional_pacing_v1'));
  assert.equal(slowdown.args[1],10);
  assert.equal(slowdown.args[2],new Date(POST_CLOSE.getTime()+3*60_000).toISOString());
  assert.equal(state.batches.length,1);
});

test('FULL mode honors persisted cooldown without making a KIS request',async()=>{
  const {db,state}=mockDb({pacing:{batch_cap:10,
    cooldown_until_utc:new Date(POST_CLOSE.getTime()+180000).toISOString()}});
  const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),
    POST_CLOSE,{clientFactory:()=>db,quoteDaily:async()=>{throw Error('MUST_NOT_CALL_KIS');}});
  assert.equal(result.status,'KIS_RATE_LIMIT_COOLDOWN');
  assert.equal(state.batches.length,0);
  assert.ok(!state.queries.some(q=>q.sql.includes('SELECT code,name,close')));
});

test('KIS HTTP 429 and official EGW00201 have a distinct throttle signal',async()=>{
  const input=[env(),'cached-token','J','005930','2026-11-19'];
  await assert.rejects(()=>getKisDailyQuote(...input,async()=>new Response('',{status:429})),
    /KIS_RATE_LIMIT/);
  await assert.rejects(()=>getKisDailyQuote(...input,async()=>Response.json({rt_cd:'1',msg_cd:'EGW00201'})),
    /KIS_RATE_LIMIT/);
});

test('FULL mode prioritizes independently audited research symbols every five minutes',async()=>{
  const {db,state}=mockDb({research:{trade_day:'2026-11-18',row_count:189}});
  const codes=[];
  const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),
    NOW,deps(db,{quote:async(_env,_token,_market,code)=>{
      codes.push(code);return quote();
    }}));
  assert.equal(result.status,'SAVED');
  assert.equal(codes[0],'000660');
  assert.equal(new Set(codes).size,codes.length);
  assert.equal(state.batches.length,1);
});

test('post-close rejects missing or stale business dates and never fabricates today',async()=>{
  for(const businessDate of ['', '20261118']){
    const {db,state}=mockDb();
    const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),
      POST_CLOSE,deps(db,{receivedAt:POST_CLOSE,
        quoteDaily:async()=>quote({stck_bsop_date:businessDate})}));
    assert.equal(result.status,'NO_VALID_QUOTES');
    assert.equal(result.rejected,2);
    assert.equal(result.reasons.KIS_DAILY_DATE_MISSING??result.reasons.PROVIDER_TRADE_DAY_MISMATCH,2);
    assert.equal(state.batches.length,0);
  }
});

test('zero valid KIS quotes expose sanitized reason counts, never raw provider text',async()=>{
  const {db}=mockDb();
  const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),
    POST_CLOSE,deps(db,{receivedAt:POST_CLOSE,quoteDaily:async()=>{throw Error('KIS_DAILY_EXACT_DATE_MISSING');}}));
  assert.equal(result.status,'NO_VALID_QUOTES');
  assert.equal(result.attempted,2);
  assert.deepEqual(result.reasons,{KIS_DAILY_EXACT_DATE_MISSING:2});
});

test('incomplete EOD audit or stale reference fails closed before any provider request',async()=>{
  for(const setup of [{count:2500},{auditDay:'2026-11-01'}]){
    const {db,state}=mockDb(setup);
    const result=await collectTursoProvisional(env(),NOW,deps(db,{
      quote:async()=>{throw Error('KIS_MUST_NOT_BE_CALLED');}
    }));
    assert.ok(['INCOMPLETE_EOD_REFERENCE','STALE_EOD_REFERENCE'].includes(result.status));
    assert.equal(state.batches.length,0);
    assert.equal(state.closed,true);
  }
});

test('missing cached token does not issue tokenP or write data',async()=>{
  const {db,state}=mockDb();
  const result=await collectTursoProvisional(env(),NOW,{
    clientFactory:()=>db,marketsFor,quote:async()=>{throw Error('KIS_MUST_NOT_BE_CALLED');}
  });
  assert.equal(result.status,'TURSO_TOKEN_MISSING');
  assert.equal(state.batches.length,0);
});

test('market gating excludes pre-open, 22:00 and non-trading dates without accessing Turso',async()=>{
  const {db,state}=mockDb();
  for(const when of [new Date('2026-11-18T23:59:00.000Z'),
    new Date('2026-11-19T13:00:00.000Z'),new Date('2026-11-21T11:05:00.000Z')]){
    const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),when,{
      clientFactory:()=>db,marketsFor:when.getUTCDay()===6?()=>[]:marketsFor
    });
    assert.equal(result.status,'OUTSIDE_COLLECTION_WINDOW');
  }
  assert.equal((await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true',CLOSED_DATES:'2026-11-19'}),
    POST_CLOSE,{clientFactory:()=>db})).status,'OUTSIDE_COLLECTION_WINDOW');
  assert.equal(state.queries.length,0);
});

test('invalid stock codes and malformed quotes never get saved',async()=>{
  const {db,state}=mockDb({rows:[
    {code:'00-88K',name:'bad',close:'1234'},
    {code:'005930',name:'Samsung',close:'66000'}]});
  const result=await collectTursoProvisional(env(),NOW,deps(db,{
    quote:async()=>quote({stck_hgpr:'1'})
  }));
  assert.equal(result.status,'NO_VALID_QUOTES');
  assert.equal(result.rejected,2);
  assert.equal(state.batches.length,0);
});

test('provisional writer rejects a final-day or non-KRX quote even with valid OHLCV',()=>{
  const sample={trade_date_kst:'2026-11-19',market:'J',phase:'KRX_REGULAR',code:'005930',
    received_at_utc:NOW.toISOString(),price:66500,accumulated_volume:700000,
    eod_asof:'2026-11-18',name:'Samsung',open:66300,high:67200,low:65400,
    provisional_status:'IN_PROGRESS',provisional_date_basis:'COLLECTOR_KST_REGULAR_SESSION',
    source:'KIS_REST_INQUIRE_PRICE'};
  assert.equal(provisionalStatements([sample]).length,3);
  assert.throws(()=>provisionalStatements([{...sample,eod_asof:sample.trade_date_kst}]),/INVALID_PROVISIONAL_QUOTE/);
  assert.throws(()=>provisionalStatements([{...sample,market:'NX'}]),/INVALID_PROVISIONAL_QUOTE/);
  const afterClose={...sample,phase:'KRX_POST_CLOSE',
    source:'KIS_REST_INQUIRE_DAILY_PRICE',is_confirmed_daily:false,
    reported_trade_date:'20261119',provisional_date_basis:'KIS_REPORTED_TRADE_DATE'};
  assert.equal(provisionalStatements([afterClose]).length,3);
  assert.throws(()=>provisionalStatements([{...afterClose,reported_trade_date:'20261118'}]),
    /INVALID_PROVISIONAL_QUOTE/);
  assert.throws(()=>provisionalStatements([{...afterClose,is_confirmed_daily:true}]),
    /INVALID_PROVISIONAL_QUOTE/);
});

 test('production configuration enables full mode and preserves emergency pause',async()=>{
 const {readFileSync}=await import('node:fs');
 const config=JSON.parse(readFileSync(new URL('./wrangler.jsonc',import.meta.url),'utf8'));
 assert.equal(tursoProvisionalMode(config.vars,NOW),'FULL');
 assert.equal(tursoProvisionalMode({...config.vars,TURSO_PROVISIONAL_PAUSED:'true'},NOW),'OFF');
 assert.equal(config.vars.TURSO_MIRROR_ENABLED,'false');
 });
 test('counts actual turnover and missing turnover separately',async()=>{
 const {db}=mockDb();let n=0;
 const r=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),NOW,deps(db,{quote:async()=>quote(++n===1?{acml_tr_pbmn:'123456'}:{})}));
 assert.equal(r.turnover_valid,1);assert.equal(r.turnover_missing,1);
 });

test('chart daily uses exact date, raw price and actual turnover',async()=>{
 const day='2026-11-19';
 const row={stck_bsop_date:'20261119',stck_clpr:'66500',stck_oprc:'66300',stck_hgpr:'67200',stck_lwpr:'65400',acml_vol:'700000',acml_tr_pbmn:'46550000000'};
 const q=await getKisChartDailyQuote(env(),'cached','J','005930',day,async(url,opts)=>{
  assert.ok(url.pathname.endsWith('/inquire-daily-itemchartprice'));
  assert.equal(opts.headers.tr_id,'FHKST03010100');
  assert.equal(url.searchParams.get('FID_ORG_ADJ_PRC'),'1');
  assert.equal(url.searchParams.get('FID_INPUT_DATE_1'),'20261119');
  assert.equal(url.searchParams.get('FID_INPUT_DATE_2'),'20261119');
  return Response.json({rt_cd:'0',output2:[row]});
 });
 assert.equal(q.output.acml_tr_pbmn,'46550000000');
 assert.equal(q.output.stck_prpr,'66500');
 await assert.rejects(()=>getKisChartDailyQuote(env(),'cached','J','005930',day,async()=>Response.json({rt_cd:'0',output2:[{...row,stck_bsop_date:'20261118'}]})),/KIS_DAILY_EXACT_DATE_MISSING/);
 await assert.rejects(()=>getKisChartDailyQuote(env(),'cached','J','005930',day,async()=>new Response('',{status:429})),/KIS_RATE_LIMIT/);
});

test('rotating post-close collector stops after 22:00 without saving a late response',async()=>{
 const {db,state}=mockDb();
 const before=new Date('2026-11-19T12:59:50.000Z');
 const late=new Date('2026-11-19T13:00:01.000Z');
 const stamps=[before,before,before,late];let calls=0;
 const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),before,
   deps(db,{clock:()=>stamps.shift()||late,quoteDaily:async()=>{calls++;return quote({stck_bsop_date:'20261119'});}}));
 assert.equal(calls,2);assert.equal(result.saved,1);assert.equal(result.rejected,1);
 assert.equal(result.window_ended,true);assert.equal(result.reasons.RESPONSE_OUTSIDE_COLLECTION_WINDOW,1);
 assert.equal(state.batches.length,1);
 assert.equal(state.batches[0].statements.filter(x=>x.sql.includes('INSERT INTO blue_kis_provisional_daily_v1')).length,1);
});
test('no provider call if the request window already expired during setup',async()=>{
 const {db,state}=mockDb();const before=new Date('2026-11-19T12:59:59.000Z');
 const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),before,
   deps(db,{clock:()=>new Date('2026-11-19T13:00:00.000Z'),quoteDaily:async()=>{throw Error('MUST_NOT_CALL_KIS');}}));
 assert.equal(result.status,'COLLECTION_WINDOW_ENDED');assert.equal(result.attempted,0);
 assert.equal(result.window_ended,true);assert.equal(state.batches.length,0);
});
test('regular phase response crossing 15:20 is not mislabeled as a regular observation',async()=>{
 const {db,state}=mockDb();const before=new Date('2026-11-19T06:19:59.000Z');
 const after=new Date('2026-11-19T06:20:00.000Z');const stamps=[before,after];
 const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),before,
   deps(db,{clock:()=>stamps.shift()||after}));
 assert.equal(result.status,'COLLECTION_WINDOW_ENDED');assert.equal(result.rejected,1);
 assert.equal(result.reasons.RESPONSE_OUTSIDE_COLLECTION_WINDOW,1);assert.equal(state.batches.length,0);
});

test('registered quote joins the same bounded request list and provisional write batch',async()=>{
 const {db,state}=mockDb(),execute=db.execute.bind(db),calls=[];
 db.execute=async q=>{
   if(typeof q==='string'&&q.startsWith('SELECT r.roster_json'))return {rows:[{roster_json:JSON.stringify([{code:'028050',precise:false}])}]};
   if(q.sql?.includes('AND code IN')){assert.deepEqual(q.args,['2026-11-18','028050']);return {rows:[{code:'028050',name:'fixture',close:66000}]};}
   return execute(q);
 };
 const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),NOW,deps(db,{
   quote:async(_env,_token,_venue,code)=>{calls.push(code);return quote();}
 }));
 assert.equal(result.status,'SAVED');assert.equal(calls[0],'028050');
 assert.equal(calls.filter(c=>c==='028050').length,1);
 assert.ok(calls.length<=result.batch_cap);
 assert.ok(state.batches.some(b=>b.statements.some(q=>q.sql.includes('INSERT INTO blue_kis_provisional_daily_v1')&&q.args[1]==='028050')));
});


for (const rosterSize of [10, 20, 50]) {
  test('full collector covers market with '+rosterSize+' tracked symbols at normal and reduced capacity', async()=>{
    for (const cap of [20, 10]) {
      const market=Array.from({length:1703},(_,i)=>({code:String(i+1).padStart(6,'0'),name:'test',close:66000}));
      const roster=market.slice(0,rosterSize).map((r,i)=>({code:r.code,precise:i<10}));
      const receipts=new Map(),last=new Map(),gaps=[];
      for(let minute=0;minute<380;minute++){
        const now=new Date(Date.UTC(2026,10,19,0,minute));
        const {db}=mockDb({count:market.length,expected:market.length,pacing:{batch_cap:cap,cooldown_until_utc:'2026-11-18T00:00:00Z'}});
        const execute=db.execute.bind(db);
        db.execute=async query=>{
          const sql=typeof query==='string'?query:query.sql;
          if(sql.startsWith('SELECT r.roster_json'))return {rows:[{roster_json:JSON.stringify(roster)}]};
          if(sql.includes('sqlite_master')&&sql.includes('blue_kis_provisional_daily_v1'))return {rows:[{name:'blue_kis_provisional_daily_v1'}]};
          if(sql.includes('LEFT JOIN blue_kis_provisional_daily_v1')){
            const pivot=query.args[3],width=query.args[4];
            return {rows:[...market].sort((a,b)=>(receipts.get(a.code)||'').localeCompare(receipts.get(b.code)||'')||
              Number(a.code<pivot)-Number(b.code<pivot)||a.code.localeCompare(b.code)).slice(0,width).map(r=>({...r,universe_count:market.length}))};
          }
          if(sql.includes('SELECT code,name,close')){
            if(sql.includes('OFFSET'))return {rows:market.slice(query.args[2],query.args[2]+query.args[1])};
            return {rows:market.filter(r=>query.args.slice(1).includes(r.code))};
          }
          return execute(query);
        };
        db.batch=async statements=>{
          for(const q of statements)if(q.sql.includes('INSERT INTO blue_kis_provisional_daily_v1'))
            receipts.set(q.args[1],q.args[10]);
        };
        const calls=[];
        const run=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),now,deps(db,{
          receivedAt:now,quote:async(_env,_token,_market,code)=>{calls.push(code);return quote();}
        }));
        assert.equal(run.status,'SAVED');assert.ok(calls.length<=cap);assert.equal(new Set(calls).size,calls.length);
        for(const {code} of roster)if(calls.includes(code)){
          gaps.push(minute-(last.get(code)??-1)); last.set(code,minute);
        }
      }
      assert.equal(receipts.size,market.length);assert.equal(last.size,rosterSize);
      for(const m of last.values())gaps.push(379-m);
      const maxGap=Math.max(...gaps);
      assert.ok(maxGap<=(cap===10&&rosterSize===50?10:5));
      console.log('roster=%d budget=%d market=%d/%d max_minutes=%d',rosterSize,cap,receipts.size,market.length,maxGap);
    }
  });
}

test('whole-market sweep recovers skipped pages and prioritizes missing current-phase receipts with real SQLite',async()=>{
 const {db,state}=mockDb({pacing:{batch_cap:10,cooldown_until_utc:'2026-11-18T00:00:00Z'}});
 const sqlite=new DatabaseSync(':memory:');
 try{
  sqlite.exec(`CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,name TEXT,close INTEGER,PRIMARY KEY(trade_day,code));
    CREATE TABLE blue_kis_provisional_daily_v1(trade_day TEXT,code TEXT,market TEXT,reference_day TEXT,source TEXT,observed_at_utc TEXT,PRIMARY KEY(trade_day,code));`);
  const e=sqlite.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?)');
  const p=sqlite.prepare('INSERT INTO blue_kis_provisional_daily_v1 VALUES(?,?,?,?,?,?)');
  for(let i=1;i<=2601;i++){
    const code=String(i).padStart(6,'0');
    e.run('2026-11-18',code,'fixture',66000);
    if(i>20)p.run('2026-11-19',code,'J','2026-11-18','KIS_REST_INQUIRE_PRICE_PROVISIONAL','2026-11-19T00:01:00.000Z');
  }
  const execute=db.execute.bind(db);
  db.execute=async q=>{
    const sql=typeof q==='string'?q:q.sql;
    if(sql.includes('sqlite_master')||sql.includes('LEFT JOIN blue_kis_provisional_daily_v1')||sql.includes('SELECT code,name,close')){
      state.queries.push({sql,args:q.args||[]});
      const rows=sqlite.prepare(sql).all(...(q.args||[]));
      if(sql.includes('LEFT JOIN blue_kis_provisional_daily_v1')){
        const legacy=sqlite.prepare(sql.replace(',COUNT(*) OVER () AS universe_count','')).all(...q.args).map(r=>({...r}));
        assert.deepEqual(rows.map(({universe_count,...r})=>({...r})),legacy);
      }
      return {rows};
    }
    return execute(q);
  };
  const calls=[];
  const r=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),NOW,deps(db,{
    quote:async(_env,_token,_market,code)=>{calls.push(code);return quote();}
  }));
  assert.equal(r.sweep_mode,'MISSING_THEN_OLDEST');
  assert.equal(r.saved,10);
  assert.deepEqual(calls,Array.from({length:10},(_,i)=>String(i+1).padStart(6,'0')));
  // Current regular observations cannot count as post-close daily receipts.
  calls.length=0;
  const after=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),POST_CLOSE,deps(db,{
    receivedAt:POST_CLOSE,quoteDaily:async(_env,_token,_market,code)=>{calls.push(code);return quote({stck_bsop_date:'20261119'});}
  }));
  assert.equal(after.saved,10);assert.equal(after.sweep_mode,'MISSING_THEN_OLDEST');
  assert.equal(calls[0],String(1761).padStart(6,'0'));
  assert.equal(state.batches.length,2);
  // Make every cached receipt except 000005 a real post-close observation.
  // A 15:29 daily endpoint record is missing 15:30 proof, irrespective of source.
  sqlite.exec("DELETE FROM blue_kis_provisional_daily_v1");
  sqlite.exec("INSERT INTO blue_kis_provisional_daily_v1 SELECT '2026-11-19',code,'J','2026-11-18','KIS_REST_INQUIRE_DAILY_PRICE_PROVISIONAL','2026-11-19T06:40:00.000Z' FROM blue_eod_daily_v1");
  sqlite.exec("UPDATE blue_kis_provisional_daily_v1 SET observed_at_utc='2026-11-19T06:29:59.000Z' WHERE code='000005'");
  calls.length=0;
  const closingSweep=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),POST_CLOSE,deps(db,{
    receivedAt:POST_CLOSE,quoteDaily:async(_env,_token,_market,code)=>{calls.push(code);return quote({stck_bsop_date:'20261119'});}
  }));
  assert.equal(closingSweep.saved,10);
  assert.equal(calls[0],'000005');
  assert.ok(calls.length<=closingSweep.batch_cap);
  assert.equal(state.batches.length,3);
  // No separate reference-day COUNT when the full sweep already verifies it.
  assert.ok(!state.queries.some(q=>q.sql.includes('SELECT COUNT(*) AS n')&&q.args[0]==='2026-11-18'));
  // Independently remove an EOD row: the actual SQLite window count, not the
  // mock audit, must refuse any provider call on a partial universe.
  sqlite.exec("DELETE FROM blue_eod_daily_v1 WHERE trade_day='2026-11-18' AND code='002601'");
  const broken=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),NOW,deps(db,{
    quote:async()=>{throw Error('KIS_MUST_NOT_BE_CALLED');}
  }));
  assert.equal(broken.status,'INCOMPLETE_EOD_REFERENCE');
  assert.equal(state.batches.length,3);
 }finally{sqlite.close();}
});

test('provisional failure reports bounded stage/code, preserves rejection and closes client',async()=>{
  const {db,state}=mockDb(); const reports=[];
  const failure=Object.assign(Error('sensitive simulated URL and token'),{code:'SQLITE_BUSY'});
  db.batch=async()=>{throw failure;};
  await assert.rejects(()=>collectTursoProvisional(env(),NOW,deps(db,{
    onFailure:r=>reports.push(r)
  })),e=>e===failure);
  assert.deepEqual(reports,[{stage:'BATCH_WRITE',code:'SQLITE_BUSY',attempted:2,valid:2}]);
  assert.equal(state.closed,true);
});

test('unknown diagnostic details cannot leak even when observer throws',async()=>{
  const {db,state}=mockDb();const reports=[];
  const failure=Object.assign(Error('simulated-secret'),{code:'simulated-secret'});
  db.execute=async()=>{throw failure;};
  await assert.rejects(()=>collectTursoProvisional(env(),NOW,deps(db,{
    onFailure:r=>{reports.push(r);throw Error('observer error');}
  })),e=>e===failure);
  assert.deepEqual(reports,[{stage:'REFERENCE_AUDIT',code:'UNCLASSIFIED',attempted:0,valid:0}]);
  assert.equal(state.closed,true);
});

test('wrapped Cloudflare external request limit is recognized without leaking the message',async()=>{
  const {db,state}=mockDb();const reports=[];
  const error=new Error('outer simulated secret',{cause:new Error('Too many subrequests by single Worker invocation. private detail')});
  db.batch=async()=>{throw error;};
  await assert.rejects(()=>collectTursoProvisional(env(),NOW,deps(db,{onFailure:r=>reports.push(r)})),e=>e===error);
  assert.deepEqual(reports,[{stage:'BATCH_WRITE',code:'CF_SUBREQUEST_LIMIT',attempted:2,valid:2}]);
  assert.equal(state.closed,true);
});
test('FULL existing provisional table skips redundant schema call and retains quote persistence',async()=>{
  const {db,state}=mockDb();const execute=db.execute.bind(db);
  db.execute=async q=>{
    const sql=typeof q==='string'?q:q.sql;
    if(sql.includes('sqlite_master'))return {rows:[{name:'blue_kis_provisional_daily_v1'}]};
    if(sql.includes('LEFT JOIN blue_kis_provisional_daily_v1'))return {rows:[{code:'005930',name:'fixture',close:66000,universe_count:2601}]};
    if(sql.includes('CREATE TABLE IF NOT EXISTS blue_kis_provisional_daily_v1'))throw Error('REDUNDANT_SCHEMA_REQUEST');
    return execute(q);
  };
  const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),POST_CLOSE,deps(db,{
    receivedAt:POST_CLOSE,quoteDaily:async()=>quote({stck_bsop_date:'20261119'})
  }));
  assert.equal(result.status,'SAVED');assert.equal(result.saved,1);
  assert.equal(state.batches.length,1);
  assert.equal(state.batches[0].statements.length,3);
});

test('per-invocation external budget reserves storage, caps legacy and forbids redirects',async()=>{
  let calls=0;const budget=createExternalRequestBudget({fetchFn:async(_url,init)=>{
    calls++;assert.equal(init.redirect,'manual');return {};
  },limit:48,reserve:6,legacyCap:16});
  await Promise.all(Array.from({length:16},()=>budget.legacy('https://mock.invalid')));
  await assert.rejects(()=>budget.legacy('https://mock.invalid'),/LOCAL_EXTERNAL_REQUEST_BUDGET/);
  await Promise.all(Array.from({length:26},()=>budget.normal('https://mock.invalid')));
  assert.equal(budget.available(),0);
  await assert.rejects(()=>budget.normal('https://mock.invalid'),/LOCAL_EXTERNAL_REQUEST_BUDGET/);
  await Promise.all(Array.from({length:6},()=>budget.storage('https://mock.invalid')));
  assert.equal(calls,48);assert.equal(budget.stats().spent,48);
  budget.release();
  await assert.rejects(()=>budget.legacy('https://mock.invalid'),/LOCAL_EXTERNAL_REQUEST_BUDGET/);
  const fresh=createExternalRequestBudget({fetchFn:async()=>({})});
  assert.equal(fresh.stats().spent,0);
});

test('exhausted collection budget saves valid partial batch with reserved HTTP requests, not KIS cooldown',async()=>{
  const {db,state}=mockDb({pacing:{batch_cap:40,cooldown_until_utc:'2026-11-18T00:00:00Z'},
    rows:Array.from({length:40},(_,i)=>({code:String(i+1).padStart(6,'0'),name:'fixture',close:66000}))});
  let outbound=0,quoteCalls=0;
  const budget=createExternalRequestBudget({limit:18,reserve:6,legacyCap:2,fetchFn:async()=>{
    outbound++;return {};
  }});
  await budget.legacy('https://mock.invalid');
  await budget.legacy('https://mock.invalid');
  const execute=db.execute.bind(db),batch=db.batch.bind(db);
  const result=await collectTursoProvisional(env({TURSO_PROVISIONAL_QUOTES_ENABLED:'true'}),POST_CLOSE,deps(db,{
    requestBudget:budget,receivedAt:POST_CLOSE,clientFactory:config=>{
      db.execute=async q=>{await config.fetch('https://mock.invalid');return execute(q);};
      db.batch=async(...args)=>{await config.fetch('https://mock.invalid');return batch(...args);};
      return db;
    },quoteDaily:async(_env,_token,_market,_code,_day,request)=>{
      await request('https://mock.invalid');quoteCalls++;return quote({stck_bsop_date:'20261119'});
    }
  }));
  assert.equal(result.status,'SAVED');assert.equal(result.budget_limited,true);
  assert.ok(quoteCalls>0&&quoteCalls<40);assert.equal(result.saved,quoteCalls);
  assert.equal(result.rate_limited,false);assert.equal(state.batches.length,1);
  assert.equal(state.batches[0].statements.length,3*quoteCalls);
  assert.equal(state.queries.find(q=>q.sql.includes('INSERT INTO blue_kis_provisional_pacing_v1')).args[1],40);
  assert.ok(outbound<=18);
});

test('watchdog and market schedules are distinct, control does not invoke market collectors',async()=>{
  const config=JSON.parse(readFileSync(new URL('./wrangler.jsonc',import.meta.url),'utf8'));
  assert.deepEqual(config.triggers.crons,[MARKET_CRON,WATCHDOG_CRON]);
  const {default:handler}=await import('./src/handler.mjs');
  const waits=[];
  await handler.scheduled({cron:WATCHDOG_CRON,scheduledTime:NOW.getTime()},
    {COLLECTOR_ENABLED:'false',get DB(){throw Error('CONTROL_MUST_NOT_READ_D1');}},
    {waitUntil:p=>waits.push(p)});
  assert.equal(waits.length,1);await Promise.all(waits);
});

test('installed libsql HTTP transport actually uses the invocation budget custom fetch',async()=>{
  const {createClient}=await import('@libsql/client/http');
  let calls=0;
  const budget=createExternalRequestBudget({limit:8,reserve:2,fetchFn:async(_input,init)=>{
    calls++;
    assert.equal(init.redirect,'manual');
    throw Error('SIMULATED_TRANSPORT_FAILURE_NO_NETWORK');
  }});
  const client=createClient({url:'https://fixture.invalid',authToken:'fixture',fetch:budget.normal});
  try{
    await assert.rejects(()=>client.execute('SELECT 1'));
    assert.ok(calls>0,'SDK must use the injected fetch');
    assert.equal(budget.stats().spent,calls);
    assert.ok(calls<=6);
  }finally{client.close();}
});

test('native receiver failure is classified without exposing provider details',async()=>{
  const budget=createExternalRequestBudget({fetchFn:async()=>{
    throw new TypeError('Illegal invocation: private fixture details');
  }});
  await assert.rejects(()=>budget.normal('https://fixture.invalid'),e=>e.code==='CF_FETCH_RECEIVER'&&e.message==='CF_FETCH_RECEIVER');
  assert.equal(budget.stats().spent,1);
});

test('manual redirect policy rejects all redirect statuses without following or leaking headers',async()=>{
  const calls=[];
  const budget=createExternalRequestBudget({limit:8,fetchFn:async(input,init)=>{
    calls.push(input);assert.equal(init.redirect,'manual');
    return new Response(null,{status:Number(input.split('/').pop()),headers:{location:'https://never-contact.invalid/secret'}});
  }});
  for(const status of [301,302,303,307,308]){
    await assert.rejects(()=>budget.normal('https://fixture.invalid/'+status),
      e=>e.code==='HTTP_REDIRECT_REJECTED'&&e.message==='HTTP_REDIRECT_REJECTED');
  }
  assert.equal((await budget.normal('https://fixture.invalid/304')).status,304);
  assert.equal(calls.length,6);
  assert.equal(budget.stats().spent,6);
  assert.ok(calls.every(x=>x.startsWith('https://fixture.invalid/')));
});
test('unsupported redirect mode is distinct from a real redirect response',async()=>{
  const budget=createExternalRequestBudget({fetchFn:async()=>{throw TypeError('Invalid redirect value: private fixture');}});
  await assert.rejects(()=>budget.normal('https://fixture.invalid'),e=>e.code==='CF_REDIRECT_MODE_UNSUPPORTED');
});
