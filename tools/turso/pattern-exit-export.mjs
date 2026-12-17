/** Select-only Turso export for offline short/long first-touch exit research.
 * Calendar holidays, corporate actions and sector benchmarks are NOT verified.
 * A bounded dataset can generate descriptive results, never trade advice.
 */
import {createClient} from '@libsql/client';
import {mkdir,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';

const WINDOWS=new Set([5,10,20,60,120,250,500]);
const DATE=/^20\d{2}-\d{2}-\d{2}$/;
const CODE=/^[0-9A-Z]{6}$/;
const TOKEN=/^[A-Z0-9_]{2,60}$/;
const assert=(ok,reason)=>{if(!ok)throw Error(reason);};
function validDay(value){if(typeof value!=='string'||!DATE.test(value))return false;
  const parsed=new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;}
function n(value,min,max){const x=Number(value);
  assert(Number.isSafeInteger(x)&&x>=min&&x<=max,'INVALID_EXIT_EXPORT_COUNT');return x;}

export async function exportPatternExitSource(client,{sessions=60,mode='plan',expected=null}={}){
  assert(WINDOWS.has(sessions)&&['plan','study'].includes(mode),'INVALID_EXIT_EXPORT_MODE');
  if(mode==='plan')return {status:'PLAN_ONLY',storage:'TURSO',turso_sql_queries:0,
    d1_sql_queries:0,requested_sessions:sessions};
  assert(client?.execute,'EXIT_EXPORT_CLIENT_REQUIRED');
  const audit=await client.execute({sql:`SELECT trade_day,row_count,source,day_sha256
    FROM blue_eod_ingest_audit_v1 ORDER BY trade_day DESC LIMIT ?`,args:[sessions]});
  const eod=audit.rows.map(r=>({day:String(r.trade_day),
    expected:n(r.row_count,1700,10000),source:String(r.source),hash:String(r.day_sha256)}));
  assert(eod.length>0,'EXIT_EXPORT_NO_EOD_AUDIT');
  eod.reverse();let prior='';
  for(const d of eod){assert(validDay(d.day)&&d.day>prior&&d.source.startsWith('KRX_')&&
    /^[a-f0-9]{64}$/.test(d.hash),'EXIT_EXPORT_BAD_EOD_AUDIT');prior=d.day;}
  const start=eod[0].day,end=eod.at(-1).day;
  if(expected){
    assert(validDay(expected.day)&&/^[a-f0-9]{64}$/.test(expected.hash)&&Number.isSafeInteger(expected.rows)&&expected.rows>=1700&&expected.rows<=10000,'EXIT_EXPORT_INVALID_TARGET');
    // Only cheap keyed audit reads before any multi-day price scan.
    if(end!==expected.day)return {status:'WAIT_EXACT_EOD_TARGET',asof_day:end,target:expected.day};
    const latest=eod.at(-1);
    assert(latest.hash===expected.hash&&latest.expected===expected.rows,'EXIT_EXPORT_TARGET_RECEIPT_MISMATCH');
    const target=await client.execute({sql:'SELECT trade_day,observed_stocks FROM blue_research_signal_audit_v1 WHERE trade_day=?',args:[end]});
    if(target.rows.length!==1||Number(target.rows[0].observed_stocks)!==latest.expected)return {status:'WAIT_EXACT_SIGNAL_AUDIT',asof_day:end,target:expected.day};
  }
  const actualEod=await client.execute({sql:`SELECT trade_day,COUNT(*) AS n
    FROM blue_eod_daily_v1 WHERE trade_day BETWEEN ? AND ? GROUP BY trade_day`,args:[start,end]});
  const counts=new Map(actualEod.rows.map(r=>[String(r.trade_day),n(r.n,0,10000)]));
  const eodSet=new Set(eod.map(x=>x.day));
  assert(actualEod.rows.length===eod.length&&
    actualEod.rows.every(r=>eodSet.has(String(r.trade_day)))&&
    eod.every(r=>counts.get(r.day)===r.expected),'EXIT_EXPORT_INCOMPLETE_EOD');
  const audited=await client.execute({sql:`SELECT trade_day,row_count,observed_stocks,
    signal_events,source_payload_sha256 FROM blue_research_signal_audit_v1
    WHERE trade_day BETWEEN ? AND ? ORDER BY trade_day`,args:[start,end]});
  const researchDays=new Map();
  const excludedResearchDays=[];
  const seenResearchDays=new Set();
  for(const r of audited.rows){const day=String(r.trade_day);
    assert(eodSet.has(day)&&!seenResearchDays.has(day),'EXIT_EXPORT_RESEARCH_WITHOUT_EOD');
    seenResearchDays.add(day);
    const matched=n(r.row_count,0,10000),observed=n(r.observed_stocks,1700,10000);
    const events=n(r.signal_events,0,300000);
    const hash=String(r.source_payload_sha256);
    assert(matched<=observed&&events>=matched&&events<=matched*30&&/^[a-f0-9]{64}$/.test(hash),
      'EXIT_EXPORT_BAD_RESEARCH_AUDIT');
    if(observed!==counts.get(day)){
      excludedResearchDays.push({day,reason:'RESEARCH_UNIVERSE_EOD_COUNT_MISMATCH',
        observed_stocks:observed,eod_stocks:counts.get(day)});
      continue;
    }
    researchDays.set(day,{matched,events,hash});
  }
  if(expected)assert(researchDays.has(end),'EXIT_EXPORT_TARGET_SIGNAL_CHANGED');
  const excludedSet=new Set(excludedResearchDays.map(r=>r.day));
  const research=await client.execute({sql:`SELECT s.trade_day,s.code,s.signal_names,
    s.source_payload_sha256,e.name AS stock_name
    FROM blue_research_signals_v1 s
    JOIN blue_eod_daily_v1 e ON e.trade_day=s.trade_day AND e.code=s.code
    WHERE s.trade_day BETWEEN ? AND ?
    ORDER BY s.trade_day,s.code LIMIT 100001`,args:[start,end]});
  assert(research.rows.length<=100000,'EXIT_EXPORT_TOO_MANY_SIGNALS');
  const signals=[],signalCount=new Map(),eventsCount=new Map();
  for(const r of research.rows){const day=String(r.trade_day),code=String(r.code);
    // The earlier importer checked the close of selected stocks but did not
    // compare total observed vs independently audited KRX universe. These
    // historical partial-universe signals are not valid study outcomes.
    if(excludedSet.has(day))continue;
    const names=String(r.signal_names).split(',');const proof=researchDays.get(day);
    assert(proof&&CODE.test(code)&&String(r.source_payload_sha256)===proof.hash&&
      names.length>0&&names.length<=30&&names.every(x=>TOKEN.test(x))&&
      names.join(',')===[...new Set(names)].sort().join(','),'EXIT_EXPORT_UNVERIFIED_SIGNAL');
    // A display name is taken from the SAME audited KRX EOD row as the
    // signal's close. No live directory/current name or external API lookup.
    const stockName=String(r.stock_name??'').trim();
    assert(stockName.length<=100&&!/[\u0000-\u001f\u007f]/.test(stockName),
      'EXIT_EXPORT_BAD_STOCK_NAME');
    signals.push({day,code,names,stock_name_at_signal:stockName||null});
    signalCount.set(day,(signalCount.get(day)||0)+1);
    eventsCount.set(day,(eventsCount.get(day)||0)+names.length);
  }
  for(const [day,proof] of researchDays){
    assert((signalCount.get(day)||0)===proof.matched&&
      (eventsCount.get(day)||0)===proof.events,'EXIT_EXPORT_SIGNAL_AUDIT_MISMATCH');
  }
  // Scan each audited day exactly once in primary-key order. The old OFFSET
  // query repeated the multi-day DISTINCT signal subquery and skipped an
  // increasing prefix of the EOD range for every page. Filter the already
  // verified signal universe locally instead (same union, same day/code order).
  const bars=[];const PAGE=2000;
  const selectedCodes=new Set(signals.map(s=>s.code));
  // Reuse each full audited day for both candidate paths and whole-market
  // breadth. Retain only five prior audited dates (not per-symbol LAG).
  const marketBreadth=[],priorCloses=[];
  for(const d of eod){
    const closes=new Map(),scopes=new Map();
    const prev1=priorCloses.at(-1),prev5=priorCloses.length===5?priorCloses[0]:undefined;
    let cursor='',read=0;
    while(true){
      const result=await client.execute({sql:`SELECT e.trade_day AS day,e.code,e.market,e.open,e.high,e.low,e.close,e.amount
        FROM blue_eod_daily_v1 e WHERE e.trade_day=? AND e.code>?
        ORDER BY e.code LIMIT ?`,args:[d.day,cursor,PAGE]});
      assert(result.rows.length<=PAGE,'EXIT_EXPORT_BAD_PAGE_SIZE');
      for(const r of result.rows){
        const day=String(r.day),code=String(r.code);
        assert(day===d.day&&CODE.test(code)&&code>cursor,'EXIT_EXPORT_BAD_BAR_KEY');
        cursor=code;
        assert(++read<=d.expected,'EXIT_EXPORT_INCOMPLETE_EOD');
        const marketScope=String(r.market),close=Number(r.close);
        assert(['KOSPI','KOSDAQ'].includes(marketScope),'EXIT_EXPORT_BAD_MARKET_SCOPE');
        assert(Number.isSafeInteger(close)&&close>0,'EXIT_EXPORT_BAD_MARKET_BREADTH');
        closes.set(code,close);
        const p1=prev1?.get(code),p5=prev5?.get(code);
        for(const scope of ['ALL',marketScope]){
          let m=scopes.get(scope);
          if(!m){m={day,scope,universe:0,matched1:0,up1:0,down1:0,matched5:0,up5:0,down5:0};scopes.set(scope,m);}
          m.universe++;
          if(p1>0){m.matched1++;if(close>p1)m.up1++;else if(close<p1)m.down1++;}
          if(p5>0){m.matched5++;if(close>p5)m.up5++;else if(close<p5)m.down5++;}
        }
        if(!selectedCodes.has(code))continue;
        const prices={};
        for(const key of ['open','high','low','close'])prices[key]=n(r[key],1,10000000000);
        assert(prices.low<=Math.min(prices.open,prices.close)&&
          prices.high>=Math.max(prices.open,prices.close),'EXIT_EXPORT_INVALID_OHLC');
        bars.push({day,code,market:marketScope,...prices,amount:r.amount==null?null:n(r.amount,0,Number.MAX_SAFE_INTEGER)});
        assert(bars.length<=350000,'EXIT_EXPORT_TOO_MANY_BARS');
      }
      if(result.rows.length<PAGE)break;
    }
    assert(read===d.expected,'EXIT_EXPORT_INCOMPLETE_EOD');
    assert(scopes.get('ALL')?.universe===d.expected,'EXIT_EXPORT_MARKET_UNIVERSE_MISMATCH');
    for(const scope of [...scopes.keys()].sort()){
      const m=scopes.get(scope);
      assert(m.up1+m.down1<=m.matched1&&m.matched1<=m.universe&&
        m.up5+m.down5<=m.matched5&&m.matched5<=m.universe,'EXIT_EXPORT_BAD_MARKET_BREADTH');
      marketBreadth.push(m);
    }
    priorCloses.push(closes);if(priorCloses.length>5)priorCloses.shift();
  }
  return {format:'BLUE_TURSO_EXIT_SOURCE_V1',storage:'TURSO',asof_day:end,
    eod_days:eod.map(d=>({day:d.day,expected:d.expected,actual:counts.get(d.day)})),
    research_audited_days:researchDays.size,research_audited_dates:[...researchDays.keys()].sort(),research_excluded_days:excludedResearchDays,
    signals,bars,market_breadth_by_day:marketBreadth,
    market_breadth_method:'AUDITED_KRX_EQUAL_WEIGHT_ADVANCERS_VS_PRIOR_1_AND_5_AUDITED_EOD_DATES',
    audits_readback_verified:true,trading_calendar_verified:false,
    corporate_actions_verified:false,
    note:'종목 수가 KRX EOD와 다른 구 연구일은 신호 성과에서 제외. 시장 구분은 감사된 전체 종목의 1/5감사일 상승 비율이며 코스피/코스닥 공식 지수 수익률이 아니다. KRX EOD/남은 연구 감사 및 해시 확인; 거래소 휴장일·기업행동·유동성·지수/섹터 독립 기준선은 검증 전.'};
}

async function main(){
  const args=process.argv.slice(2);
  const mode=(args.find(s=>s.startsWith('--mode='))||'--mode=plan').slice(7);
  const sessions=Number((args.find(s=>s.startsWith('--sessions='))||'--sessions=60').slice(11));
  const out=(args.find(s=>s.startsWith('--out='))||'--out=output/exit_study/source.json').slice(6);
  assert(WINDOWS.has(sessions)&&['plan','study'].includes(mode),'INVALID_EXIT_EXPORT_MODE');
  if(mode==='plan'){
    console.log('BLUE_PATTERN_EXIT_EXPORT',JSON.stringify(await exportPatternExitSource(null,{sessions,mode})));
    return;
  }
  const url=String(process.env.TURSO_DATABASE_URL||''),authToken=String(process.env.TURSO_AUTH_TOKEN||'');
  assert(/^(libsql|https):\/\//.test(url)&&authToken,'EXIT_EXPORT_MISSING_CONFIG');
  const client=createClient({url,authToken,intMode:'string'});
  try{
    const arg=k=>args.find(s=>s.startsWith('--expected-'+k+'='))?.slice(k.length+12);
    const expected=args.some(s=>s.startsWith('--expected-'))?{day:arg('day'),hash:arg('hash'),rows:Number(arg('rows'))}:null;
    const result=await exportPatternExitSource(client,{sessions,mode,expected});
    if(result.status?.startsWith('WAIT_')){console.log('BLUE_PATTERN_EXIT_WAIT',JSON.stringify(result));return;}
    await mkdir(dirname(out),{recursive:true});
    await writeFile(out,JSON.stringify(result)+'\n','utf8');
    console.log('BLUE_PATTERN_EXIT_SOURCE',`asof=${result.asof_day}`,
      `eod_days=${result.eod_days.length}`,`research_days=${result.research_audited_days}`,
      `signal_stock_days=${result.signals.length}`,`bars=${result.bars.length}`,
      'D1_SQL=0','TURSO_WRITES=0');
  }finally{client.close();}
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
  main().catch(()=>{console.error('BLUE_PATTERN_EXIT_EXPORT_FAILED');process.exitCode=1;});
}
