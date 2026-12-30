// Read-only, current-session quote evidence. No KIS requests, writes or pattern ranking.
type Row=Record<string,unknown>;
type Query=(sql:string,args:(string|number)[])=>Promise<Row[]>;
const integer=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const n=(v:unknown)=>v===null||v===undefined?NaN:Number(v);
const pos=(v:unknown)=>Number.isSafeInteger(n(v))&&n(v)>0;
const dayRe=/^20\d{2}-\d{2}-\d{2}$/;
const codeRe=/^[0-9A-Z]{6}$/;
const structures={ALL:'1=1',ABOVE_PREV_HIGH:'close>previous_high',REJECTED_PREV_HIGH:'high>previous_high AND close<=previous_high',NOT_ABOVE_PREV_HIGH:'high<=previous_high',GAP_UP:'open>previous_close',BULLISH:'close>open',LONG_UPPER_WICK:'high-MAX(open,close)>ABS(close-open)'} as const;
type Structure=keyof typeof structures;
export function closebetParams(p:URLSearchParams){
 const min=p.get('min_amount_eok')||'', page=p.get('page')||'1',structure=p.get('structure')??'ALL',selection=p.get('selection')??'ALL';
 if(!/^\d{3,5}$/.test(min)||Number(min)<100||Number(min)>50000||!/^[1-9]\d{0,3}$/.test(page)||Number(page)>1000)return null;
 if(!Object.hasOwn(structures,structure)||!['ALL','RESEARCH'].includes(selection))return null;
 return {minEok:Number(min),page:Number(page),structure:structure as Structure,selection:selection as 'ALL'|'RESEARCH'};
}
const escaped=(s:string)=>'%'+s.replace(/[\\%_]/g,'\\$&')+'%';
export async function closebetLiveRead(run:Query,day:string,reference:string|null,referenceCount:number|null,query:string,params:{minEok:number;page:number;structure?:Structure;selection?:'ALL'|'RESEARCH'},now:Date){
 const {minEok,page,structure='ALL',selection='ALL'}=params,limit=10,close=Date.parse(day+'T15:30:00+09:00'),open=Date.parse(day+'T09:00:00+09:00');
 const research=selection==='RESEARCH',cap=400;
 const after=now.getTime()>=close,policy=after?'POST_CLOSE_DAILY_ONLY':'INTRADAY_MAX_90_MIN';
 const empty={storage:'TURSO',day,reference_day:reference,reference_market_count:referenceCount,complete_market:false,pattern_confirmed:false,
  data_status:'KIS_CLOSEBET_OBSERVATION',quote_policy:policy,structure,selection,candidate_status:'OK',screened_count:0,price_gate_count:0,history_missing_count:0,candidate_limit:cap,page,limit,total:0,raw_count:0,observed_count:0,turnover_available_count:0,
  oldest_observed_utc:null as string|null,latest_observed_utc:null as string|null,read_at_utc:now.toISOString(),items:[] as Row[]};
 const current=(await run('SELECT trade_day,row_count FROM blue_eod_ingest_audit_v1 WHERE trade_day=? AND row_count>=1700',[day]))[0];
 if(current){
  const count=n(current.row_count);
  if(!Number.isSafeInteger(count)||count<1700||count>10000||n((await run('SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?',[day]))[0]?.n)!==count)throw Error('INVALID_CLOSEBET_EOD');
  return {...empty,data_status:'VERIFIED_EOD_AVAILABLE'};
 }
 if(!reference||referenceCount===null||now.getTime()<open)return empty;
 const available=await run("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_kis_provisional_daily_v1','blue_kis_live_quotes_r141','blue_symbol_directory_v1')",[]);
 const tables=new Set(available.map(r=>String(r.name)));
 if(!tables.has('blue_kis_provisional_daily_v1')||!tables.has('blue_kis_live_quotes_r141'))return empty;
 // Same code and KRX listing market; directory is optional and must not multiply quotes.
 const directory=tables.has('blue_symbol_directory_v1');
 const named=(col:string)=>`NULLIF(NULLIF(TRIM(${col}),''),p.code)`;
 const display=`COALESCE(${directory?named('d.name')+',':''}${named('p.name')},${named('e.name')},p.code)`;
 const directoryJoin=directory?"LEFT JOIN blue_symbol_directory_v1 d ON d.code=p.code AND d.market=e.market AND d.asof_day<=p.trade_day":"";
 // A single bounded SQL result ties the coverage counts and page to the same read.
 // Raw receipt timestamps are validated before considering the exact payload evidence.
 const phase=after?"source='KIS_REST_INQUIRE_DAILY_PRICE_PROVISIONAL' AND date_basis='KIS_REPORTED_TRADE_DATE' AND julianday(observed_at_utc)>=julianday(?) AND json_extract(j,'$.reported_trade_date')=? AND json_extract(j,'$.source')='KIS_REST_INQUIRE_DAILY_PRICE' AND json_type(j,'$.is_confirmed_daily')='false'":
  "julianday(observed_at_utc)>=julianday(?) AND (source='KIS_REST_INQUIRE_PRICE_PROVISIONAL' OR (source='KIS_REST_INQUIRE_DAILY_PRICE_PROVISIONAL' AND date_basis='KIS_REPORTED_TRADE_DATE' AND json_extract(j,'$.reported_trade_date')=? AND json_extract(j,'$.source')='KIS_REST_INQUIRE_DAILY_PRICE' AND json_type(j,'$.is_confirmed_daily')='false'))";
 const since=new Date(after?close:Math.max(open,now.getTime()-90*60000)).toISOString();
 const gate=research?`close>previous_high AND close>open AND julianday(observed_at_utc)>=julianday(?)`:'1=1';
 const gateArgs=research?[new Date(after?close:Math.max(open,now.getTime()-15*60000)).toISOString()]:[];
 const sql=`WITH base AS (
 SELECT p.code,${display} AS name,p.open,p.high,p.low,p.close,p.volume,p.observed_at_utc,p.source,p.date_basis,e.close AS previous_close,e.high AS previous_high,
 CASE WHEN json_valid(l.payload_json) THEN l.payload_json ELSE '{}' END AS j
 FROM blue_kis_provisional_daily_v1 p JOIN blue_eod_daily_v1 e ON e.trade_day=p.reference_day AND e.code=p.code
 ${directoryJoin}
 LEFT JOIN blue_kis_live_quotes_r141 l ON l.trade_date=p.trade_day AND l.market=p.market AND l.code=p.code AND l.received_at_utc=p.observed_at_utc
 WHERE p.trade_day=? AND p.reference_day=? AND p.market='J'
 AND p.date_basis IN ('KIS_REPORTED_TRADE_DATE','COLLECTOR_KST_REGULAR_SESSION')
 AND p.source IN ('KIS_REST_INQUIRE_PRICE_PROVISIONAL','KIS_REST_INQUIRE_DAILY_PRICE_PROVISIONAL')
 ), valid AS (
 SELECT *,CASE WHEN json_type(j,'$.accumulated_amount_krw')='integer' AND json_extract(j,'$.accumulated_amount_krw') BETWEEN 1 AND 9007199254740991 THEN json_extract(j,'$.accumulated_amount_krw') ELSE NULL END AS amount
 FROM base WHERE length(code)=6 AND code NOT GLOB '*[^0-9A-Z]*'
 AND date(observed_at_utc,'+9 hours')=? AND julianday(observed_at_utc)<=julianday(?)
 AND ${phase}
 AND json_extract(j,'$.code')=code AND json_extract(j,'$.trade_date_kst')=?
 AND json_extract(j,'$.received_at_utc')=observed_at_utc
 AND typeof(open)='integer' AND typeof(high)='integer' AND typeof(low)='integer' AND typeof(close)='integer' AND typeof(volume)='integer'
 AND low>0 AND low<=open AND low<=close AND high>=open AND high>=close AND volume>0
 AND json_type(j,'$.price')='integer' AND json_extract(j,'$.price')=close
 AND json_type(j,'$.open')='integer' AND json_extract(j,'$.open')=open
 AND json_type(j,'$.high')='integer' AND json_extract(j,'$.high')=high
 AND json_type(j,'$.low')='integer' AND json_extract(j,'$.low')=low
 AND json_type(j,'$.accumulated_volume')='integer' AND json_extract(j,'$.accumulated_volume')=volume
 ), filtered AS (
 SELECT * FROM valid WHERE amount>=? AND (${structures[structure]}) AND (code LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')
 ), prequalified AS (SELECT * FROM filtered WHERE ${gate}), stats AS (
 SELECT (SELECT COUNT(*) FROM base) AS raw_count,(SELECT COUNT(DISTINCT code) FROM base) AS unique_count,
 (SELECT COUNT(*) FROM valid) AS observed_count,(SELECT COUNT(amount) FROM valid) AS turnover_available_count,
 (SELECT MIN(observed_at_utc) FROM valid) AS oldest_observed_utc,(SELECT MAX(observed_at_utc) FROM valid) AS latest_observed_utc,
 (SELECT COUNT(*) FROM filtered) AS screened_count,(SELECT COUNT(*) FROM prequalified) AS total
 ), paged AS (
 SELECT code,name,open,high,low,close,observed_at_utc,source,amount,previous_close,previous_high FROM prequalified ORDER BY amount DESC,code LIMIT ? OFFSET ?
 ) SELECT stats.*,paged.* FROM stats LEFT JOIN paged ON 1=1 ORDER BY paged.amount DESC,paged.code`;
 const data=await run(sql,[day,reference,day,now.toISOString(),since,day.replaceAll('-',''),day,minEok*1e8,escaped(query),escaped(query),...gateArgs,research?cap+1:limit,research?0:(page-1)*limit]);
 const s=data[0];if(!s)throw Error('INVALID_CLOSEBET_COUNTS');
 const raw_count=n(s.raw_count),observed_count=n(s.observed_count),turnover_available_count=n(s.turnover_available_count),total=n(s.total);
 if(![raw_count,observed_count,turnover_available_count,total].every(integer)||raw_count!==n(s.unique_count)||raw_count>referenceCount||observed_count>raw_count||turnover_available_count>observed_count||total>turnover_available_count)throw Error('INVALID_CLOSEBET_COUNTS');
 const screened_count=n(s.screened_count);
 if(!integer(screened_count)||screened_count<total||screened_count>turnover_available_count)throw Error('INVALID_CLOSEBET_SCREEN_COUNTS');
 const coverage={...empty,raw_count,observed_count,turnover_available_count,screened_count,price_gate_count:total,oldest_observed_utc:s.oldest_observed_utc?String(s.oldest_observed_utc):null,latest_observed_utc:s.latest_observed_utc?String(s.latest_observed_utc):null};
 const rows=data.filter(r=>r.code!==null&&r.code!==undefined);
 if(rows.length!==(research?Math.min(cap+1,total):Math.max(0,Math.min(limit,total-(page-1)*limit))))throw Error('INVALID_CLOSEBET_PAGE');
 if(research&&total>cap)return {...coverage,candidate_status:'LIMIT_EXCEEDED'};
 // Research: evaluate every prequalified code before pagination, at most 400 x 20.
 // Raw: retain the original 10 x 20 query. No silent truncation.

 const dates=rows.length?await run('SELECT trade_day FROM blue_eod_ingest_audit_v1 WHERE trade_day<=? AND row_count>=1700 ORDER BY trade_day DESC LIMIT 20',[reference]):[];
 const sessions=dates.map(r=>String(r.trade_day));
 if(sessions.some((d,i)=>!dayRe.test(d)||(i>0&&d>=sessions[i-1]))||(sessions.length&&sessions[0]!==reference))throw Error('INVALID_CLOSEBET_HISTORY_DATES');
 const bars=rows.length&&sessions.length===20?await run('WITH codes(code) AS (VALUES '+rows.map(()=>'(?)').join(',')+'), sessions(trade_day) AS (VALUES '+sessions.map(()=>'(?)').join(',')+') SELECT e.code,e.trade_day,e.open,e.high,e.low,e.close,e.amount FROM codes CROSS JOIN sessions CROSS JOIN blue_eod_daily_v1 e ON e.code=codes.code AND e.trade_day=sessions.trade_day ORDER BY e.code,e.trade_day DESC',[...rows.map(r=>String(r.code)),...sessions]):[];
 const byCode=new Map<string,Row[]>();
 for(const b of bars){const k=String(b.code),list=byCode.get(k)??[];list.push(b);byCode.set(k,list);}
 let history_missing_count=0;
 const items=rows.flatMap(r=>{
  const code=String(r.code),price=n(r.close),at=String(r.observed_at_utc),high=n(r.high),low=n(r.low),o=n(r.open),amount=n(r.amount),prev=n(r.previous_close),prevHigh=n(r.previous_high);
  if(!codeRe.test(code)||![price,high,low,o,amount,prev,prevHigh].every(pos)||low>Math.min(o,price)||high<Math.max(o,price)||amount<minEok*1e8||!Number.isFinite(Date.parse(at))||Date.parse(at)>now.getTime()||Date.parse(at)<Date.parse(since))throw Error('INVALID_CLOSEBET_ROW');
  const prior=byCode.get(code)??[];
  const historyOk=prior.length===20&&prior.every((b,i)=>b.trade_day===sessions[i]&&[b.high,b.low,b.close,b.amount].every(pos)&&n(b.low)<=n(b.close)&&n(b.close)<=n(b.high))&&n(prior[0].close)===prev&&n(prior[0].high)===prevHigh;
  const mean=(v:number[])=>v.reduce((a,b)=>a+b,0)/v.length;
  if(research&&!historyOk){history_missing_count++;return [];}
  const priorHigh=historyOk?Math.max(...prior.map(b=>n(b.high))):null;
  const priorMa=historyOk?mean(prior.map(b=>n(b.close))):null;
  const ma=historyOk?mean([price,...prior.slice(0,19).map(b=>n(b.close))]):null;
  const ratio=historyOk?amount/mean(prior.map(b=>n(b.amount))):null;
  // Relative turnover >= 1 is a fixed exploratory condition, NOT a validated threshold.
  const candidate_kind=research&&ratio!==null&&ratio>=1&&ma!==null&&price>ma&&price>prevHigh&&price>o
   ?priorHigh!==null&&price>priorHigh?'BREAKOUT20':priorMa!==null&&prev<=priorMa?'RECOVER_MA20':null:null;
  if(research&&candidate_kind===null)return [];
  // The same archive read used for selection supplies the exact candles. No new DB query.
  const chart=historyOk&&prior.every(b=>pos(b.open)&&n(b.low)<=n(b.open)&&n(b.open)<=n(b.high))
   ?[...prior].reverse().map(b=>({t:String(b.trade_day),o:n(b.open),h:n(b.high),l:n(b.low),c:n(b.close),a:n(b.amount)})).concat({t:day,o,h:high,l:low,c:price,a:amount}):null;
  const chartBars=chart&&chart.every((b,i)=>i===0||Math.abs(b.o/chart[i-1].c-1)<.4)?chart:null;
  return [{code,name:String(r.name||code).slice(0,70),price,open:o,high,low,observed_at_utc:at,source:String(r.source),traded_amount_krw:amount,previous_close:prev,previous_high:prevHigh,
   prior20_high:priorHigh,prior20_low:historyOk?Math.min(...prior.map(b=>n(b.low))):null,
   ma20:ma,previous_ma20:priorMa,amount_ratio20:ratio,candidate_kind,chart_bars:chartBars,prior_bar_count:historyOk?20:0,provisional:true,pattern_confirmed:false}];
 });
 if(research){items.sort((a,b)=>(b.amount_ratio20??0)-(a.amount_ratio20??0)||b.traded_amount_krw-a.traded_amount_krw||a.code.localeCompare(b.code));return {...coverage,history_missing_count,total:items.length,items:items.slice((page-1)*limit,page*limit)};}
 return {...coverage,total,items};
}
