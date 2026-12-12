import {readMiniContexts} from './mini-chart-context.ts';
import {CLOUD_LOOKBACK,buildCloudPoints,type CloudBar} from '../../web/src/cloud-sequence.ts';
/** Read-only, audited KRX daily candles from Turso. Never synthesize signals. */
import {createClient} from '@libsql/client/web';
import {decodePairs,type PriceCompareRow} from './price-compare.ts';
import {validMiniCandle,type MiniCandle,type MiniPath,type RepeatMiniPath} from '../../web/src/observed-candles.ts';

type TursoConfig = {TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string};
type DbClient = Pick<ReturnType<typeof createClient>,'execute'|'close'>;
type ClientFactory = (options:{url:string;authToken:string;intMode:'string'})=>DbClient;

const dayPattern=/^20\d{2}-\d{2}-\d{2}$/;

export class InvalidEodQuery extends Error {
  constructor(){super('INVALID_EOD_QUERY');}
}

function validDay(day:string):boolean {
  if(!dayPattern.test(day))return false;
  const d=new Date(day+'T00:00:00Z');
  return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===day;
}

async function withTurso<T>(env:TursoConfig,query:(client:DbClient)=>Promise<T>,factory:ClientFactory=createClient):Promise<T> {
  const url=env.TURSO_DATABASE_URL?.trim()||'';
  const authToken=env.TURSO_AUTH_TOKEN?.trim()||'';
  if(!/^(libsql|https):\/\//.test(url)||!authToken)throw Error('TURSO_EOD_NOT_CONFIGURED');
  const client=factory({url,authToken,intMode:'string'});
  try{return await query(client);}finally{client.close();}
}

export async function tursoEodDates(env:TursoConfig,factory?:ClientFactory){
  return withTurso(env,async client=>{
    const result=await client.execute(`SELECT trade_day AS day, row_count AS rows, source
      FROM blue_eod_ingest_audit_v1 WHERE row_count>=1700
      ORDER BY trade_day DESC LIMIT 400`);
    const items=result.rows.map(r=>({day:String(r.day),rows:Number(r.rows),source:String(r.source)}));
    return {storage:'TURSO',data_status:'VERIFIED_EOD_ONLY',items,latest:items[0]?.day||null};
  },factory);
}

export async function tursoEodSearch(env:TursoConfig,params:URLSearchParams,factory?:ClientFactory){
  const day=params.get('day')||'';
  const q=(params.get('q')||'').trim();
  const pageText=params.get('page')||'1',limitText=params.get('limit')||'50';
  if(!validDay(day)||q.length>50||/[\u0000-\u001f]/.test(q)||
    !/^[1-9]\d{0,3}$/.test(pageText)||!/^[1-9]\d{0,2}$/.test(limitText))throw new InvalidEodQuery();
  const page=Number(pageText),limit=Number(limitText);
  if(limit>100)throw new InvalidEodQuery();
  return withTurso(env,async client=>{
    const audit=await client.execute({sql:`SELECT row_count, source FROM blue_eod_ingest_audit_v1
      WHERE trade_day=? AND row_count>=1700 LIMIT 1`,args:[day]});
    if(!audit.rows.length)return {storage:'TURSO',data_status:'NOT_VERIFIED',day,q,page,limit,total:0,items:[]};
    // The EOD provider's exact-date price API may not include company names.
    // Keep immutable audited EOD candles untouched; join the independently
    // validated name directory when it exists, without querying D1.
    const directoryTable=await client.execute(`SELECT 1 AS ok FROM sqlite_master
      WHERE type='table' AND name='blue_symbol_directory_v1' LIMIT 1`);
    const withNames=directoryTable.rows.length>0;
    const from=withNames?`FROM blue_eod_daily_v1 e LEFT JOIN blue_symbol_directory_v1 n
      ON n.code=e.code AND n.market=e.market`:'FROM blue_eod_daily_v1 e';
    const displayName=withNames?`(CASE WHEN TRIM(COALESCE(e.name,''))<>'' AND e.name<>e.code
      THEN e.name ELSE COALESCE(NULLIF(n.name,e.code),'') END)`:'e.name';
    const nameAsOf=withNames?'n.asof_day':'NULL';
    const escaped=q.replace(/[\\%_]/g,'\\$&');
    const conditions=q?` AND (e.code LIKE ? ESCAPE '\\' OR ${displayName} LIKE ? ESCAPE '\\')`:'';
    const args=q?[day,`%${escaped}%`,`%${escaped}%`]:[day];
    const count=await client.execute({sql:`SELECT COUNT(*) AS n ${from}
      WHERE e.trade_day=?${conditions}`,args});
    const total=Number(count.rows[0]?.n||0);
    // When no search filter is applied, the complete audited day must agree
    // with its day-level import proof. Never show a partial day as exhaustive.
    if(!q&&total!==Number(audit.rows[0].row_count))throw Error('TURSO_EOD_AUDIT_ROW_COUNT_MISMATCH');
    const result=await client.execute({sql:`SELECT e.trade_day AS day,e.code,${displayName} AS name,
      ${nameAsOf} AS name_asof_day,e.market,e.open,e.high,e.low,e.close,e.volume,e.amount,e.source
      ${from} WHERE e.trade_day=?${conditions}
      ORDER BY e.amount DESC,e.code ASC LIMIT ? OFFSET ?`,args:[...args,limit,(page-1)*limit]});
    const items=result.rows.map(r=>({
      day:String(r.day),code:String(r.code),name:String(r.name||''),
      name_asof_day:r.name_asof_day?String(r.name_asof_day):null,market:String(r.market),
      open:Number(r.open),high:Number(r.high),low:Number(r.low),close:Number(r.close),
      volume:String(r.volume),amount_krw:String(r.amount),source:String(r.source)
    }));
    return {storage:'TURSO',data_status:'VERIFIED_EOD_ONLY',day,q,page,limit,
      total,items};
  },factory);
}

/** Compare user-owned discovery dates against *later*, audited KRX daily rows
 * and separately validated KIS saved snapshots. Neither is an exchange feed.
 * This does not require the discovery day to exist in Turso: older basket
 * baselines belong to the user's preserved local/D1 discovery evidence.
 * A KIS saved price is never labelled a confirmed close or full-period high.
 */
export async function tursoEodCompare(env:TursoConfig,params:URLSearchParams,
  today:string,factory?:ClientFactory){
  const pairs=decodePairs(params.get('items')||'',today);
  if(!pairs||!pairs.length)throw new InvalidEodQuery();
  const includeRhythm=params.get('include_rhythm')==='1';
  return withTurso(env,async client=>{
    const codes=[...new Set(pairs.map(p=>p.code))];
    const earliest=pairs.reduce((a,b)=>a<b.day?a:b.day,pairs[0].day);
    const result=await client.execute({sql:`SELECT e.trade_day,e.code,e.close,e.high,e.low,e.open,e.market
      FROM blue_eod_daily_v1 e
      JOIN blue_eod_ingest_audit_v1 a ON a.trade_day=e.trade_day AND a.row_count>=1700
      WHERE e.code IN (${codes.map(()=>'?').join(',')}) AND e.trade_day>=?
        AND e.trade_day<=?
      ORDER BY e.trade_day ASC,e.code ASC LIMIT 5001`,args:[...codes,earliest,today]});
    if(result.rows.length>5000)throw Error('TURSO_EOD_COMPARE_RANGE_TOO_LARGE');
    const snapshots=await client.execute({sql:`SELECT trade_date,code,market,received_at_utc,payload_json
      FROM blue_kis_live_quotes_r141
      WHERE code IN (${codes.map(()=>'?').join(',')}) AND trade_date>=?
        AND trade_date<=?
      ORDER BY trade_date ASC,received_at_utc DESC LIMIT 5001`,
      args:[...codes,earliest,today]});
    if(snapshots.rows.length>5000)throw Error('TURSO_KIS_COMPARE_RANGE_TOO_LARGE');
    const byCode=new Map<string,{day:string;close:number;high:number;low:number}[]>();
    for(const r of result.rows){
      const day=String(r.trade_day),code=String(r.code);
      const close=Number(r.close),high=Number(r.high),low=Number(r.low);
      if(!validDay(day)||!codes.includes(code)||!Number.isSafeInteger(close)||close<=0||
        !Number.isSafeInteger(high)||high<close||
        !Number.isSafeInteger(low)||low<=0||low>close)throw Error('TURSO_EOD_COMPARE_INVALID_PRICE');
      const rows=byCode.get(code)||[];rows.push({day,close,high,low});byCode.set(code,rows);
    }
    // Mini candles and optional basket rhythm share one bounded audit-calendar read per batch.
    // Failure must not hide the already verified price comparison.
    let rhythmDays:string[]|null=null;
    const rhythmRows=new Map<string,typeof result.rows>();
    if(includeRhythm||result.rows.some(x=>Number(x.open)>0&&['KOSPI','KOSDAQ'].includes(String(x.market)))){
      try{
        const a=await client.execute({sql:`SELECT trade_day AS day FROM blue_eod_ingest_audit_v1
          WHERE row_count>=1700 AND trade_day>=? AND trade_day<=?
          ORDER BY trade_day ASC LIMIT 501`,args:[earliest,today]});
        const days=a.rows.map(x=>String(x.day));
        if(days.length<=500&&days.every((d,i)=>validDay(d)&&d>=earliest&&d<=today&&(i===0||days[i-1]<d))){
          rhythmDays=days;
          for(const x of result.rows){const key=String(x.code)+':'+String(x.trade_day);const group=rhythmRows.get(key)||[];group.push(x);rhythmRows.set(key,group);}
        }
      }catch{/* Optional reference path remains unavailable. */}
    }
    const rhythmPath=(code:string,day:string)=>{
      if(!rhythmDays)return null;
      const days=rhythmDays.filter(d=>d>=day).slice(0,12);
      if(!days.length||days[0]!==day)return null;
      let market='';const bars=[];
      for(const t of days.slice(0,11)){
        const rows=rhythmRows.get(code+':'+t);
        if(!rows||rows.length!==1)return null;
        const x=rows[0],m=String(x.market),o=Number(x.open),h=Number(x.high),l=Number(x.low),c=Number(x.close);
        if(!['KOSPI','KOSDAQ'].includes(m)||(market&&market!==m)||![o,h,l,c].every(n=>Number.isSafeInteger(n)&&n>0)||h<Math.max(o,l,c)||l>Math.min(o,h,c))return null;
        market=m;bars.push({t,o,h,l,c});
      }
      return {basis:'AUDITED_STORED_BARS_NOT_EXCHANGE_CALENDAR',asof:bars[bars.length-1].t,truncated:days.length===12,bars};
    };
    const miniPath=(code:string,day:string):MiniPath|null=>{
      if(!rhythmDays)return null;
      const days=rhythmDays.filter(d=>d>=day).slice(0,11);
      if(!days.length||days[0]!==day)return null;
      const bars:MiniCandle[]=[];let market='';
      for(const t of days){
        const rows=rhythmRows.get(code+':'+t);
        if(!rows||rows.length!==1)continue;
        const x=rows[0],m=String(x.market),b={t,o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close)};
        if(!['KOSPI','KOSDAQ'].includes(m)||!validMiniCandle(b)||![b.o,b.h,b.l,b.c].every(Number.isSafeInteger))continue;
        if(market&&market!==m)break;
        market=m;bars.push(b);
      }
      if(bars[0]?.t!==day)return null;
      return {basis:'AUDITED_STORED_SESSIONS',days,bars};
    };
    // Opt-in only from confirmed search cards. The per-pair window contains
    // at most 31 calendar dates, never scans an unbounded symbol history.
    // A single additional read per batch; the original comparison is untouched.
    const repeats=new Map<string,RepeatMiniPath>();
    if(params.get('include_repeats')==='1'){
      try{
        const bounds=pairs.map(({code,day})=>{
          const shift=(d:string,n:number)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
          const end=[today,shift(day,20)].sort()[0],start=shift(end,-30);
          return {code,day,start,end};
        });
        const r=await client.execute({sql:`WITH wanted(code,anchor,start_day,end_day) AS (VALUES ${bounds.map(()=>'(?,?,?,?)').join(',')})
          SELECT w.code AS wanted_code,w.anchor,a.trade_day AS day,e.code,e.market,e.open,e.high,e.low,e.close,
            s.close_price AS matched_close,s.signal_names AS signals
          FROM wanted w JOIN blue_eod_ingest_audit_v1 a ON a.trade_day BETWEEN w.start_day AND w.end_day AND a.row_count>=1700
          LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=a.trade_day AND e.code=w.code
          LEFT JOIN blue_research_signal_audit_v1 sa ON sa.trade_day=a.trade_day
          LEFT JOIN blue_research_signals_v1 s ON s.trade_day=a.trade_day AND s.code=w.code
            AND s.source_payload_sha256=sa.source_payload_sha256
          ORDER BY w.anchor,w.code,a.trade_day LIMIT 745`,args:bounds.flatMap(x=>[x.code,x.day,x.start,x.end])});
        if(r.rows.length>pairs.length*31)throw Error('REPEAT_RANGE');
        for(const w of bounds){
          const rows=r.rows.filter(x=>String(x.wanted_code)===w.code&&String(x.anchor)===w.day);
          const days=rows.map(x=>String(x.day));
          if(!days.length||days.length>31||!days.includes(w.day)||days.some((d,i)=>!validDay(d)||d<w.start||d>w.end||i>0&&days[i-1]>=d))continue;
          const bars:MiniCandle[]=[],hits:RepeatMiniPath['hits']=[];let market='',conflict=false;
          for(const x of rows){
            const t=String(x.day),m=String(x.market),bar={t,o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close)};
            if(String(x.code)!==w.code||!['KOSPI','KOSDAQ'].includes(m)||!validMiniCandle(bar)||![bar.o,bar.h,bar.l,bar.c].every(Number.isSafeInteger))continue;
            if(market&&market!==m||bars.length&&Math.abs(bar.o/bars.at(-1)!.c-1)>=.4){conflict=true;break;}
            market=m;bars.push(bar);
            const names=typeof x.signals==='string'?x.signals.split(','):[];
            if(Number(x.matched_close)===bar.c&&names.length>=1&&names.length<=80&&names.every(n=>/^[A-Z0-9_]{2,60}$/.test(n))&&new Set(names).size===names.length)hits.push({day:t,price:bar.c,signals:names});
          }
          if(!conflict&&hits.length>=2&&hits.some(h=>h.day===w.day))repeats.set(w.code+':'+w.day,{basis:'AUDITED_REPEAT_SESSIONS',start:w.start,end:w.end,days,bars,hits});
        }
      }catch{/* Optional repeat reference is unavailable; original 10-session chart stays intact. */}
    }
    type QuoteSnapshot={day:string;price:number;high:number;low:number;at:string;market:string;open:number|null};
    const quotesByCode=new Map<string,QuoteSnapshot[]>();
    for(const r of snapshots.rows){
      try{
        const code=String(r.code),day=String(r.trade_date),market=String(r.market);
        const at=String(r.received_at_utc);
        const payload=JSON.parse(String(r.payload_json)) as Record<string,unknown>;
        const price=Number(payload.price),high=Number(payload.high),low=Number(payload.low);
        const timestamp=Date.parse(at);
        const receivedKstDay=new Date(timestamp+9*3600_000).toISOString().slice(0,10);
        const kstClockSeconds=((timestamp+9*3600_000)%86400_000)/1000;
        // Verify stored row keys AND the original KIS evidence. Invalid rows
        // are omitted, never converted to prices or allowed to hide audited EOD.
        const quoteSource=payload.source==='KIS_REST_INQUIRE_PRICE';
        const fallbackDaily=payload.phase==='KRX_FAILED_KIS_SECONDARY'&&
          receivedKstDay>=day&&
          (Date.parse(receivedKstDay+'T00:00:00Z')-Date.parse(day+'T00:00:00Z'))<=7*86400_000;
        const postCloseSource=payload.source==='KIS_REST_INQUIRE_DAILY_PRICE'&&
          payload.provisional_status==='IN_PROGRESS'&&payload.is_confirmed_daily===false&&
          payload.provisional_date_basis==='KIS_REPORTED_TRADE_DATE'&&
          market==='J'&&(
            (payload.phase==='KRX_POST_CLOSE'&&receivedKstDay===day&&
              kstClockSeconds>=15*3600+20*60&&kstClockSeconds<22*3600)||fallbackDaily)&&
          payload.reported_trade_date===day.replaceAll('-','');
        if(!codes.includes(code)||!validDay(day)||day>today||
          !['J','NX'].includes(market)||payload.code!==code||
          payload.trade_date_kst!==day||payload.market!==market||
          payload.received_at_utc!==at||(!quoteSource&&!postCloseSource)||
          payload.research_only!==true||!Number.isFinite(timestamp)||
          (receivedKstDay!==day&&!fallbackDaily)||
          !Number.isSafeInteger(price)||price<=0||
          !Number.isSafeInteger(high)||high<price||
          !Number.isSafeInteger(low)||low<=0||low>price||
          (payload.reported_trade_date!=null&&payload.reported_trade_date!==day.replaceAll('-','')))continue;
        const rows=quotesByCode.get(code)||[];
        const open=typeof payload.open==='number'&&Number.isSafeInteger(payload.open)&&payload.open>=low&&payload.open<=high?payload.open:null;
        rows.push({day,price,high,low,at,market,open});quotesByCode.set(code,rows);
      }catch{/* A corrupt or unverified snapshot does not invalidate audited EOD. */}
    }
    const items=pairs.map(({code,day})=>{
      const later=(byCode.get(code)||[]).filter(r=>r.day>day);
      // A same-day KIS observation may fill today's "recent price" while
      // never counting as a *later* realized gain or a post-discovery high.
      const quoteRows=(quotesByCode.get(code)||[]).filter(r=>r.day>day||
        (day===today&&r.day===day));
      const eodLatest=later.at(-1)||
        (day===today?(byCode.get(code)||[]).find(r=>r.day===day):null)||null;
      const quoteLatest=quoteRows.sort((a,b)=>b.day.localeCompare(a.day)||b.at.localeCompare(a.at)||
        (a.market==='J'?-1:1))[0]||null;
      // Confirmed EOD supersedes a same-day intraday quote. A later KIS
      // snapshot supersedes an older confirmed EOD, never vice versa.
      const useQuote=!!quoteLatest&&(!eodLatest||quoteLatest.day>eodLatest.day);
      const latestDay=useQuote?quoteLatest!.day:eodLatest?.day??null;
      const auditedDays=new Set(later.map(r=>r.day));
      const highs=[...later.map(r=>({day:r.day,high:r.high,source:'KRX_VERIFIED_EOD_HIGH'})),
        // Audited full-day high supersedes the same-day partial KIS high.
        ...quoteRows.filter(r=>r.day>day&&!auditedDays.has(r.day))
          .map(r=>({day:r.day,high:r.high,source:'KIS_TURSO_DAY_HIGH'}))];
      const high=highs.sort((a,b)=>b.high-a.high||a.day.localeCompare(b.day))[0]||null;
      const lows=[...later.map(r=>({day:r.day,low:r.low,source:'KRX_VERIFIED_EOD_LOW'})),
        // The audited full-day low supersedes same-day partial KIS snapshots.
        ...quoteRows.filter(r=>r.day>day&&!auditedDays.has(r.day))
          .map(r=>({day:r.day,low:r.low,source:'KIS_TURSO_DAY_LOW'}))];
      const low=lows.sort((a,b)=>a.low-b.low||a.day.localeCompare(b.day))[0]||null;
      const observedDays=[...later.map(r=>r.day),...quoteRows.filter(r=>r.day>day).map(r=>r.day)].sort();
      return {code,day,status:latestDay?'READY':'NO_LATER_PRICE',
        latest_price:useQuote?quoteLatest!.price:eodLatest?.close??null,latest_day:latestDay,
        latest_source:useQuote?'KIS_TURSO_SNAPSHOT':eodLatest?'KRX_VERIFIED_EOD_CLOSE':null,
        latest_at:useQuote?quoteLatest!.at:null,latest_market:useQuote?quoteLatest!.market:null,
        period_high:high?.high??null,period_high_day:high?.day??null,
        period_high_source:high?.source??null,
        period_low:low?.low??null,period_low_day:low?.day??null,
        period_low_source:low?.source??null,
        high_coverage_from:observedDays[0]??null,
        high_coverage_to:observedDays.at(-1)??null,
        low_coverage_from:observedDays[0]??null,
        low_coverage_to:observedDays.at(-1)??null,
        // Import range is currently short; it cannot establish complete
        // coverage for arbitrary older local basket discovery dates.
        high_complete:false,low_complete:false,
        mini_path:miniPath(code,day),
        ...(params.get('include_repeats')==='1'?{repeat_mini_path:repeats.get(code+':'+day)??null}:{}),
        latest_plot:useQuote&&quoteLatest!.open!==null?{t:quoteLatest!.day,o:quoteLatest!.open,h:quoteLatest!.high,l:quoteLatest!.low,c:quoteLatest!.price,market:quoteLatest!.market,at:quoteLatest!.at,basis:'KIS_SAVED_OHLC_PROVISIONAL' as const}:null,
        ...(includeRhythm?{rhythm_path:rhythmPath(code,day)}:{})} satisfies PriceCompareRow & {
          high_coverage_from:string|null;low_coverage_from:string|null;mini_path:MiniPath|null;repeat_mini_path?:RepeatMiniPath|null;latest_plot:import('../../web/src/observed-candles.ts').LatestPlot|null;rhythm_path?:ReturnType<typeof rhythmPath>};
    });
    const hasSavedQuotes=[...quotesByCode.values()].some(rows=>rows.length>0);
    return {status:'OK',storage:'TURSO',
      source:hasSavedQuotes?'KRX_VERIFIED_EOD_PLUS_KIS_SAVED':'KRX_VERIFIED_EOD_ONLY',items,
      note:hasSavedQuotes?
        'KRX 확정 종가와 별도로 수집된 KIS 저장 시세를 날짜·시각과 함께 구분합니다. 실시간 체결가가 아니며 최고·최저가는 부분 관측입니다.':
        '검증된 KRX 확정 일봉만 사용합니다. 장중 현재가가 아니며 기간 최고·최저가는 부분 관측입니다.'};
  },factory);
}

/** One bounded SELECT, regardless of later scanner matches. Audit days only;
 * the archive is not an independently complete exchange calendar. */
export async function tursoRhythmPath(env:TursoConfig,p:URLSearchParams,today:string,factory?:ClientFactory){
 const code=p.get('code')||'',day=p.get('day')||'',through=p.get('through')||'',scope=p.get('scope');
 const structure=scope==='structure',cap=structure?500:11;
 if(!/^[0-9A-Z]{6}$/.test(code)||!validDay(day)||!validDay(through)||day>through||through>today||
    (scope!==null&&!structure)||p.getAll('scope').length>1||[...p.keys()].some(k=>!['code','day','through','scope'].includes(k))||
    ['code','day','through'].some(k=>p.getAll(k).length!==1))throw new InvalidEodQuery();
 return withTurso(env,async client=>{
  const result=await client.execute({sql:`SELECT a.trade_day AS day,e.code,e.market,e.open,e.high,e.low,e.close${structure?',e.volume,e.amount':''}
   FROM (SELECT trade_day FROM blue_eod_ingest_audit_v1
         WHERE trade_day>=? AND trade_day<=? AND row_count>=1700
         ORDER BY trade_day ASC LIMIT ${cap+1}) a
   LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=a.trade_day AND e.code=?
   ORDER BY a.trade_day ASC`,args:[day,through,code]});
  const rows=result.rows;
  const missing=()=>({status:'NOT_AVAILABLE',storage:'TURSO',code,day,through,
   reason:'DISCOVERY_OR_PATH_NOT_AUDITED'});
  if(!rows.length||String(rows[0].day)!==day)return missing();
  if(rows.length>cap+1||rows.some((x,i)=>!validDay(String(x.day))||String(x.day)<day||String(x.day)>through||
     (i>0&&String(rows[i-1].day)>=String(x.day))))throw Error('RHYTHM_PATH_DATE_CONFLICT');
  const market=String(rows[0].market);
  if(!['KOSPI','KOSDAQ'].includes(market))return missing();
  const bars=[];
  for(const x of rows.slice(0,cap)){
   if(String(x.code)!==code||String(x.market)!==market)return missing();
   const o=Number(x.open),h=Number(x.high),l=Number(x.low),c=Number(x.close);
   if(![o,h,l,c].every(n=>Number.isSafeInteger(n)&&n>0)||h<Math.max(o,l,c)||l>Math.min(o,h,c))return missing();
   const v=x.volume==null?null:Number(x.volume),a=x.amount==null?null:Number(x.amount);
   bars.push({t:String(x.day),o,h,l,c,...(structure?{v:Number.isSafeInteger(v)&&v!>=0?v:null,a:Number.isSafeInteger(a)&&a!>=0?a:null}:{})});
  }
  return {status:'READY',storage:'TURSO',code,day,through,market,asof:bars[bars.length-1].t,
   ...(structure?{scope:'structure'}:{}),truncated:rows.length===cap+1,basis:'AUDITED_STORED_BARS_NOT_EXCHANGE_CALENDAR',bars};
 },factory);
}


/** G144: display-only exact discovery-day OHLCV. No research record is required.
 * Audit dates are stored sessions, not proof of a continuous exchange calendar.
 * Never fill missing bars, synthesize indicators or use future dates.
 */
export async function tursoDiscoveryChart(env:TursoConfig,p:URLSearchParams,today:string,factory?:ClientFactory){
 const code=p.get('code')??'',day=p.get('day')??'',baseline=Number(p.get('close'));
 if(!/^[0-9A-Z]{6}$/.test(code)||!validDay(day)||day>today||
    !Number.isSafeInteger(baseline)||baseline<=0||
    [...p.keys()].some(k=>!['code','day','close'].includes(k))||
    ['code','day','close'].some(k=>p.getAll(k).length!==1))throw new InvalidEodQuery();
 return withTurso(env,async client=>{
  const result=await client.execute({sql:`SELECT a.trade_day AS day,e.code,e.market,e.open,e.high,e.low,e.close,e.volume
   FROM (SELECT trade_day FROM blue_eod_ingest_audit_v1
         WHERE trade_day<=? AND row_count>=1700 ORDER BY trade_day DESC LIMIT 250) a
   LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=a.trade_day AND e.code=?
   ORDER BY a.trade_day DESC`,args:[day,code]});
  const rows=result.rows;
  const missing=()=>({status:'NOT_AVAILABLE',storage:'TURSO',code,day,reason:'DISCOVERY_OHLC_NOT_VERIFIED',message:'선택일 확정 일봉을 확인하지 못했습니다.'});
  if(!rows.length||rows[0].day!==day||rows[0].code!==code)return missing();
  if(rows.length>250||rows.some((x,i)=>!validDay(String(x.day))||String(x.day)>day||(i>0&&String(rows[i-1].day)<=String(x.day))))throw Error('G144_DATE_CONFLICT');
  if(Number(rows[0].close)!==baseline)throw Error('G144_DISCOVERY_PRICE_CONFLICT');
  const market=String(rows[0].market);
  if(!['KOSPI','KOSDAQ'].includes(market))return missing();
  const bars=[];
  let truncatedAtGap=false;
  for(const x of rows){
   if(x.code!==code||x.market!==market){truncatedAtGap=true;break;}
   const o=Number(x.open),h=Number(x.high),l=Number(x.low),c=Number(x.close),v=Number(x.volume);
   if(![o,h,l,c].every(n=>Number.isSafeInteger(n)&&n>0)||h<Math.max(o,l,c)||l>Math.min(o,h,c)||x.volume==null||!Number.isSafeInteger(v)||v<0)throw Error('G144_OHLCV_CONFLICT');
   bars.push({t:String(x.day),o,h,l,c,v,r:null,rs:null,sk:null,sd:null,m:null,ms:null,env20:null,env40:null,bb40:null});
  }
  bars.reverse();
  return {status:'READY',storage:'TURSO',code,day,baseline,basis:'AUDITED_STORED_EOD_DISPLAY_ONLY',truncatedAtGap,
    chart:{asof:day,bars,price_adjusted:false,corporate_action_status:'UNVERIFIED_DISPLAY_ONLY'},
    message:'정밀분석 기록 없이 저장된 확정 일봉 '+bars.length+'개를 표시합니다. 거래일 연속성·기업행위 독립 검증 전이며, 미계산 지표 및 과거 성과는 생성하지 않습니다.'};
 },factory);
}


/** G145: on-demand, bounded history of only selected event candidates.
 * No write or future-day data; no assumptions about missing exchange sessions.
 */
export async function tursoCloudSequence(env:TursoConfig,p:URLSearchParams,today:string,factory?:ClientFactory){
 const day=p.get('day')??'',raw=p.get('pairs')??'';
 if(!validDay(day)||day>today||raw.length>1100||[...p.keys()].some(k=>!['day','pairs'].includes(k))||['day','pairs'].some(k=>p.getAll(k).length!==1))throw new InvalidEodQuery();
 const pairs=raw.split(',').map(v=>v.split(':'));
 if(!pairs.length||pairs.length>40||pairs.some(v=>v.length!==2||! /^[0-9A-Z]{6}$/.test(v[0])||! /^[1-9]\d{0,11}$/.test(v[1])||!Number.isSafeInteger(Number(v[1])))||new Set(pairs.map(v=>v[0])).size!==pairs.length)throw new InvalidEodQuery();
 return withTurso(env,async c=>{
  const audit=async()=>c.execute({sql:`SELECT trade_day,row_count,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day<=? AND row_count>=1700 ORDER BY trade_day DESC LIMIT ${CLOUD_LOOKBACK}`,args:[day]});
  const a=await audit();
  const absent=()=>({status:'NOT_AVAILABLE',storage:'TURSO',day,reason:'CLOUD_HISTORY_NOT_VERIFIED',items:[]});
  if(a.rows.length!==CLOUD_LOOKBACK||a.rows[0]?.trade_day!==day)return absent();
  const days=a.rows.map(v=>String(v.trade_day)).reverse();
  if(days.some((d,i)=>!validDay(d)||d>day||(i>0&&d<=days[i-1]))||a.rows.some(v=>!Number.isSafeInteger(Number(v.row_count))||Number(v.row_count)<1700||Number(v.row_count)>10000||! /^[a-f0-9]{64}$/.test(String(v.day_sha256))))throw Error('G145_AUDIT_CONFLICT');
  const snapshot=JSON.stringify(a.rows.map(v=>[v.trade_day,Number(v.row_count),v.day_sha256]));
  const proof=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(snapshot))),v=>v.toString(16).padStart(2,'0')).join('');
  const codes=pairs.map(v=>v[0]);
  const history=await c.execute({sql:`SELECT trade_day,code,market,open,high,low,close FROM blue_eod_daily_v1 WHERE trade_day IN (${days.map(()=>'?').join(',')}) AND code IN (${codes.map(()=>'?').join(',')}) ORDER BY code,trade_day LIMIT ${CLOUD_LOOKBACK*40+1}`,args:[...days,...codes]});
  if(history.rows.length>CLOUD_LOOKBACK*codes.length)throw Error('G145_HISTORY_COUNT');
  const by=new Map<string,typeof history.rows>();
  const dates=new Set(days),wanted=new Set(codes);
  for(const x of history.rows){
   const code=String(x.code),d=String(x.trade_day);
   if(!wanted.has(code)||!dates.has(d))throw Error('G145_HISTORY_SCOPE');
   const list=by.get(code)??[];
   if(list.length&&String(list.at(-1)!.trade_day)>=d)throw Error('G145_HISTORY_DUPLICATE');
   list.push(x);by.set(code,list);
  }
  const items=pairs.map(([code,close])=>{
   const baseline=Number(close),rows=by.get(code)??[];
   const missing={code,baseline,points:null};
   if(rows.length!==CLOUD_LOOKBACK||rows.some((x,i)=>String(x.trade_day)!==days[i]))return missing;
   if(Number(rows.at(-1)!.close)!==baseline)return missing;
   const market=rows[0].market;
   if(!['KOSPI','KOSDAQ'].includes(String(market))||rows.some(x=>x.market!==market))return missing;
   const bars:CloudBar[]=rows.map(x=>({t:String(x.trade_day),o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close)}));
   if(bars.some(b=>![b.o,b.h,b.l,b.c].every(Number.isSafeInteger)))return missing;
   return {code,baseline,points:buildCloudPoints(bars)};
  });
  if(JSON.stringify((await audit()).rows.map(v=>[v.trade_day,Number(v.row_count),v.day_sha256]))!==snapshot)throw Error('G145_AUDIT_CHANGED');
  return {status:'READY',storage:'TURSO',basis:'G145_STORED_SESSIONS_CLOUD_9_26_52_SHIFT25',day,proof,items};
 },factory);
}

/** Separate display request. A context read failure cannot fail saved price comparison. */
export async function tursoEodChartContext(env:TursoConfig,p:URLSearchParams,today:string,factory?:ClientFactory){
 const pairs=decodePairs(p.get('items')||'',today);
 if(!pairs||!pairs.length||pairs.length>8||p.getAll('items').length!==1||[...p.keys()].some(k=>k!=='items'))throw new InvalidEodQuery();
 return withTurso(env,async c=>{
  const contexts=await readMiniContexts(c,pairs,today);
  return {storage:'TURSO',status:'OK',items:pairs.map(({code,day})=>({code,day,chart_context_v1:contexts.get(code+':'+day)??null}))};
 },factory);
}
