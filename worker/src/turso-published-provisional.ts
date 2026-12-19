import {readPriorRotation,priorRotationEvidence} from './provisional-rotation-reference.ts';
import {makeProvisionalMiniContext} from './provisional-mini-context.ts';
import {attachG80} from './g80-overlay.ts';
import {dojiWickTag} from '../../web/src/doji-wick-observation.ts';
/** Read-only, same-day published KIS pattern snapshot. Not verified EOD or research. */
import {createClient} from '@libsql/client/web';
import {parseResultPatterns} from '../../web/src/result-pattern-filter.ts';
import {InvalidProvisionalQuery} from './turso-provisional-search.ts';
import {matchedRecent,needsAuditedContext} from '../../web/src/recent-match.ts';
import {selectedCase,publishedCase,matchesSelectedCase,selectedCaseUnknown,buildAiFacets,searchAiMatches,isSearchPreset,facetSelectionCount} from '../../web/src/ai-case-selection.ts';
import {provisionalAiContext,type ProvisionalCandidate} from './audited-ai-context.ts';
import {RECENT_ASOF,RECENT_RECOMMENDATIONS} from '../../web/src/recent-pattern-data.ts';
import {attachStockCardClassification} from './stock-card-classification.ts';
type Env={TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string};
type Client=Pick<ReturnType<typeof createClient>,'execute'|'close'>;
type Factory=(options:{url:string;authToken:string;intMode:'string'})=>Client;
const kstDay=(d:Date)=>new Date(d.getTime()+9*3600000).toISOString().slice(0,10);
const count=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=10000;
const check=(ok:unknown)=>{if(!ok)throw Error('INVALID_PUBLISHED_PROVISIONAL');};
const CODE=/^[0-9A-Z]{6}$/;
const DAY=/^20\d{2}-\d{2}-\d{2}$/;
const HASH=/^[a-f0-9]{64}$/;
export function provisionalCandleFeatures(raw:unknown,price:number):string[]|null{
  if(!raw||typeof raw!=='object')return null;
  const b=raw as Record<string,unknown>;
  const [o,h,l,c]=[b.open,b.high,b.low,b.close];
  if(typeof o!=='number'||typeof h!=='number'||typeof l!=='number'||typeof c!=='number'||
    ![o,h,l,c].every(Number.isSafeInteger)||!(0<l&&l<=Math.min(o,c)&&Math.max(o,c)<=h)||c!==price)return null;
  const span=h-l,body=span?Math.abs(c-o)/span:0,lower=span?(Math.min(o,c)-l)/span:0,upper=span?(h-Math.max(o,c))/span:0,pos=span?(c-l)/span:0;
  const shape=!span?'FLAT':body<=0.1?'DOJI':lower>=0.6&&upper<=0.15?'LOWER_WICK':upper>=0.6&&lower<=0.15?'UPPER_WICK':body>=0.7?(c>o?'LONG_BULL':'LONG_BEAR'):(c>o?'BULL':'BEAR');
  const features=[shape];
  if(shape==='DOJI'){const tag=dojiWickTag(o,h,l,c);if(tag)features.push(tag);}
  if(shape==='BULL')features.push(body<0.3?'BODY_10_30':body<0.5?'BODY_30_50':'BODY_50_70',pos<0.33?'CLOSE_LOW':pos<0.67?'CLOSE_MID':'CLOSE_HIGH');
  return features;
}
// Only scanner diagnostics consumed by the standard result card and detail sheet.
// Do not include historical outcome statistics or unaudited recommendations.
const DIAGNOSTICS=['rsi','rsi_signal','rsi_gc','rsi_last_gc','slow_14_3_3_k','slow_14_3_3_d','slow_14_3_3_gc','slow_14_3_3_last_gc','slow_12_5_5_k','slow_12_5_5_d','slow_12_5_5_gc','slow_12_5_5_last_gc','slow_20_12_12_k','slow_20_12_12_d','slow_20_12_12_gc','slow_20_12_12_last_gc','macd_12_26_9','macd_signal_9','macd_gc','macd_last_gc','ma20','ma40','ma50','ma60','ma112','ma224','ma_to_up','ma50_cross','ma60_cross','ma112_cross','ma224_cross','amount_ratio20','valid_line_candidates_json','supply_strength_method','supply_strength_grade','supply_reference_price','supply_volume_est_shares','supply_bin_share_pct','supply_strength_relative_pct','env20_f_observation_v1'];
const diagnosticJson="json_object("+DIAGNOSTICS.map(k=>"'"+k+"',json_extract(record_json,'$."+k+"')").join(',')+")";
const GC:Record<string,string>={rsi:'rsi_gc',slow14:'slow_14_3_3_gc',slow12:'slow_12_5_5_gc',slow20:'slow_20_12_12_gc',macd:'macd_gc'};
const field=(key:string)=>"json_extract(record_json,'$."+key+"')";
const flag=(key:string)=>"LOWER(CAST("+field(key)+" AS TEXT)) IN ('true','1')";
const TECH:Record<string,string>={ma50:flag('ma50_cross'),ma60:flag('ma60_cross'),ma112:flag('ma112_cross'),ma224:flag('ma224_cross'),
 inverse:"("+['ma20','ma40','ma60'].map(k=>"json_type(record_json,'$."+k+"') IN ('integer','real') AND "+field(k)+">0").join(' AND ')+" AND "+field('ma20')+"<"+field('ma40')+" AND "+field('ma40')+"<"+field('ma60')+")"};
const SIGNALS=new Set(['BB20','BB30','BB40','ENV20','ENV40','BB20_LOWER','BB30_LOWER','BB40_LOWER','BB20_ALT','BB30_ALT','BB40_ALT','BB20_LOWER_ALT','BB30_LOWER_ALT','BB40_LOWER_ALT','BB30_LOWER_RECLAIM','ENV20_LOWER_TOUCH']);
const own=(o:object,k:string)=>Object.prototype.hasOwnProperty.call(o,k);
function names(raw:string,allowed:(k:string)=>boolean,max:number){
 const values=raw?raw.split(','):[];
 if(values.length>max||new Set(values).size!==values.length||values.some(k=>!allowed(k)))throw new InvalidProvisionalQuery();
 return values;
}
function logic(p:URLSearchParams,key:string){
 const v=p.get(key)||'any';if(v!=='any'&&v!=='all')throw new InvalidProvisionalQuery();return v==='all'?' AND ':' OR ';
}

export async function tursoPublishedProvisional(env:Env,p:URLSearchParams,factory:Factory=createClient,now=new Date()){
  const day=p.get('date')||'',q=(p.get('q')||'').trim(),pageText=p.get('page')||'1';
  if(day!==kstDay(now)||!DAY.test(day)||q.length>50||/[\u0000-\u001f]/.test(q)||
    !/^[1-9]\d{0,2}$/.test(pageText)||Number(pageText)>1000)throw new InvalidProvisionalQuery();
  const page=Number(pageText),limit=10;
  const resultPatterns=parseResultPatterns(p.get('result_signals')||'');
  if(resultPatterns===null||p.getAll('result_signals').length>1)throw new InvalidProvisionalQuery();
  const selected=names(p.get('signals')||'',k=>SIGNALS.has(k),20);
  const gc=names(p.get('gc')||'',k=>own(GC,k),5),tech=names(p.get('tech')||'',k=>own(TECH,k),5);
  const signalLogic=logic(p,'logic'),gcLogic=logic(p,'gc_logic'),techLogic=logic(p,'tech_logic');
  const amountText=p.get('min_amount_eok')||'0',amount=Number(amountText);
  const sort=p.get('sort')||'recent',aiOnly=p.get('ai_only')||'0';
  const aiFacetsRequested=p.get('ai_facets')==='1';
  if(p.getAll('ai_facets').length>1||!['0','1'].includes(p.get('ai_facets')??'0'))throw new InvalidProvisionalQuery();
  const exactRequested=['ai_case_asof','ai_case_group','ai_case_pattern','ai_case_h'].some(k=>p.has(k));
  const aiCase=exactRequested?selectedCase(p,true):null;
  if(exactRequested&&(!aiCase||aiOnly!=='1'||isSearchPreset(aiCase)&&!aiFacetsRequested))throw new InvalidProvisionalQuery();
  const floor=Number(p.get('min_pattern_n')||'8'),highlight=p.get('highlight_up')||'70',onlyPattern=p.get('only_pattern')||'0';
  if(![3,4,5,6,7,8,10,15,20,30].includes(floor)||!['off','60','70','80','90'].includes(highlight)||!['0','1'].includes(onlyPattern))throw new InvalidProvisionalQuery();
  if(!/^\d{1,5}$/.test(amountText)||amount>50000||!['recent','amount_surge','amount_decline','recommended'].includes(sort)||!['0','1'].includes(aiOnly))throw new InvalidProvisionalQuery();
  const empty={storage:'TURSO',result_signals:resultPatterns.join(','),day,pattern_confirmed:false,complete_market:false,
    data_status:'NOT_PUBLISHED',page,limit,total:0,matched_count:0,observed_count:0,ai_count:null as number|null,ai_asof:RECENT_ASOF,ai_facets:null,ai_case:aiCase,ai_case_unknown:null as number|null,ai_context_unknown:null as number|null,ai_only:false,ai_evidence_count:0,unfiltered_total:0,history_ready:false,pattern_filter_applied:false,
    eligible_count:0,turnover_available_count:0,reference_day:null as string|null,
    scan_asof_utc:null as string|null,latest_observed_utc:null as string|null,items:[] as unknown[]};
  const url=env.TURSO_DATABASE_URL?.trim()||'',authToken=env.TURSO_AUTH_TOKEN?.trim()||'';
  if(!/^(https|libsql):\/\//.test(url)||!authToken)throw Error('TURSO_PROVISIONAL_NOT_CONFIGURED');
  const db=factory({url,authToken,intMode:'string'});
  try{
    const run=(sql:string,args:(string|number)[]=[])=>db.execute({sql,args});
    // An EOD ingest may finish several minutes before the research snapshot.
    // Keep the KIS snapshot readable until both audited row counts agree.
    const proofTables=await run("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_eod_daily_v1','blue_eod_ingest_audit_v1','blue_research_signal_audit_v1','blue_research_signals_v1')");
    const eod=async()=>proofTables.rows.length!==4?{rows:[]}:run(`SELECT e.trade_day
      FROM blue_eod_ingest_audit_v1 e JOIN blue_research_signal_audit_v1 a ON a.trade_day=e.trade_day
      WHERE e.trade_day=? AND e.row_count BETWEEN 1700 AND 10000
      AND a.observed_stocks=e.row_count AND a.row_count BETWEEN 0 AND e.row_count
      AND (SELECT COUNT(*) FROM blue_eod_daily_v1 d WHERE d.trade_day=e.trade_day)=e.row_count
      AND (SELECT COUNT(*) FROM blue_research_signals_v1 s WHERE s.trade_day=a.trade_day)=a.row_count
      AND (SELECT COUNT(*) FROM blue_research_signals_v1 s WHERE s.trade_day=a.trade_day
           AND s.source_payload_sha256=a.source_payload_sha256)=a.row_count`,[day]);
    if((await eod()).rows.length)return {...empty,data_status:'VERIFIED_EOD_AVAILABLE'};
    if(aiCase&&day<=RECENT_ASOF)return empty;
    const tables=await run("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_provisional_pattern_head_v1','blue_provisional_pattern_rows_v1')");
    if(tables.rows.length!==2)return empty;
    const heads=await run('SELECT reference_day,snapshot_id,latest_observed_utc,scan_asof_utc,row_count,metadata_json FROM blue_provisional_pattern_head_v1 WHERE trade_day=?',[day]);
    const head=heads.rows[0];if(!head)return empty;
    const id=String(head.snapshot_id),reference=String(head.reference_day),scan=String(head.scan_asof_utc),latest=String(head.latest_observed_utc),matched=Number(head.row_count);
    const stamp=(s:string)=>Number.isFinite(Date.parse(s))&&kstDay(new Date(s))===day&&Date.parse(s)<=now.getTime();
    const meta=JSON.parse(String(head.metadata_json));
    check(HASH.test(id)&&DAY.test(reference)&&reference<day&&stamp(scan)&&stamp(latest)&&Date.parse(latest)<=Date.parse(scan)&&
      meta.day===day&&meta.status==='KIS_PROVISIONAL'&&meta.pattern_confirmed===false&&meta.quote_coverage?.reference===reference&&meta.history_metadata?.reference===reference&&
      Date.parse(meta.scan_asof_utc)===Date.parse(scan)&&count(matched)&&count(meta.observed)&&count(meta.eligible)&&count(meta.quote_coverage?.turnoverAvailable)&&
      meta.audit?.matched_stocks===matched&&matched<=meta.eligible&&meta.eligible<=meta.observed&&meta.quote_coverage.turnoverAvailable<=meta.observed);
    const refs=await run('SELECT trade_day FROM blue_eod_ingest_audit_v1 WHERE trade_day<? AND row_count>=1700 ORDER BY trade_day DESC LIMIT 1',[day]);
    if(String(refs.rows[0]?.trade_day)!==reference)return empty;
    const rows=await run('SELECT COUNT(*) AS n FROM blue_provisional_pattern_rows_v1 WHERE snapshot_id=?',[id]);
    check(Number(rows.rows[0]?.n)===matched);
    const directory=await run("SELECT name FROM sqlite_master WHERE type='table' AND name='blue_symbol_directory_v1'");
    // Stored KIS names can be ticker placeholders. Resolve names before
    // filtering and pagination, not just on the displayed page.
    const storedName="NULLIF(NULLIF(TRIM(json_extract(record_json,'$.name')),''),code)";
    const directoryName=directory.rows.length?
      "(SELECT NULLIF(TRIM(n.name),'') FROM blue_symbol_directory_v1 n WHERE n.code=blue_provisional_pattern_rows_v1.code AND n.market=json_extract(record_json,'$.market') AND n.name<>n.code ORDER BY n.asof_day DESC LIMIT 1)":'NULL';
    const displayName="COALESCE("+storedName+","+directoryName+",code)";
    const filters:string[]=[],args:(string|number)[]=[id];
    if(q){const needle='%'+q.replace(/[\\%_]/g,'\\$&')+'%';
      filters.push("(code LIKE ? ESCAPE '\\' OR "+displayName+" LIKE ? ESCAPE '\\')");args.push(needle,needle);}
    if(selected.length){filters.push('('+selected.map(()=>"instr(','||"+field('signals')+"||',',?)>0").join(signalLogic)+')');args.push(...selected.map(s=>','+s+','));}
    if(resultPatterns.length){filters.push('('+resultPatterns.map(()=>"instr(','||"+field('signals')+"||',',?)>0").join(' OR ')+')');args.push(...resultPatterns.map(k=>','+k+','));}
    if(aiCase&&!aiFacetsRequested){filters.push("instr(','||"+field('signals')+"||',',?)>0");args.push(','+aiCase.pattern.split('|')[0]+',');}
    if(gc.length)filters.push('('+gc.map(k=>flag(GC[k])).join(gcLogic)+')');
    if(tech.length)filters.push('('+tech.map(k=>TECH[k]).join(techLogic)+')');
    if(amount>0){filters.push(field('turnover_available')+'=1 AND '+field('traded_amount_krw')+'>=?');args.push(amount*100000000);}
    const filter=filters.length?' AND '+filters.join(' AND '):'';
    const ratio=field('amount_ratio20');
    const ordering=sort==='recent'||sort==='recommended'?'code':ratio+(sort==='amount_surge'?' DESC':' ASC')+' NULLS LAST,code';
    const total=filters.length?Number((await run('SELECT COUNT(*) AS n FROM blue_provisional_pattern_rows_v1 WHERE snapshot_id=?'+filter,args)).rows[0]?.n):matched;
    check(count(total)&&total<=matched);
    // Match over the full filtered pool, before paging. Read compact evidence
    // in bounded pages instead of fetching every large diagnostic record.
    type Best={n:number;up:number;mean:number|null;median:number|null;label:string;days:string[]};
    const candidates:{code:string;signals:string[];features:string[]|null;rate:number|null;history:boolean;best:Best|null;proof:ProvisionalCandidate|null;needsContext:boolean}[]=[];
    // Select the same 10d best setup as the verified EOD search, without
    // returning large chart/case JSON for every stock.
    const h="json_extract(s.value,'$.horizons.\"10\".";
    const bestSql="(SELECT json_object('n',"+h+"n'),'up',"+h+"up_pct'),'mean',"+h+"mean_return_pct'),'median',"+h+"median_return_pct'),'label',json_extract(s.value,'$.label'),'days',json((SELECT json_group_array(json_extract(z.value,'$.signal_day')) FROM json_each(s.value,'$.horizons.\"10\".cases') z))) FROM json_each(record_json,'$.provisional_research.stats.setups') s WHERE "+h+"n')>=? AND "+h+"up_pct') BETWEEN 0 AND 100 ORDER BY "+h+"up_pct') DESC,COALESCE("+h+"median_return_pct'),0) DESC,COALESCE("+h+"mean_return_pct'),0) DESC,"+h+"n') DESC LIMIT 1)";
    for(let offset=0;offset<total;offset+=10){
      const chunk=await run("SELECT code,"+field('signals')+" AS signals,"+field('close')+" AS price,"+field('kis_candle')+" AS candle,"+field('code')+" AS payload_code,"+field('date')+" AS trade_day,"+field('observed_at_utc')+" AS observed_at_utc,"+field('source')+" AS source,"+field('provisional')+" AS provisional,"+field('pattern_confirmed')+" AS confirmed,"+field('turnover_available')+" AS turnover,"+field('traded_amount_krw')+" AS amount,"+field('provisional_research.reference')+" AS research_ref,"+bestSql+" AS best FROM blue_provisional_pattern_rows_v1 WHERE snapshot_id=?"+filter+' ORDER BY '+ordering+' LIMIT 10 OFFSET ?',[floor,...args,offset]);
      for(const r of chunk.rows){
        let raw:unknown=null;
        if(typeof r.candle==='string'){try{raw=JSON.parse(r.candle);}catch{/* fail closed */}}
        const code=String(r.code),price=Number(r.price),at=String(r.observed_at_utc),signals=String(r.signals||'').split(',');
        const trusted=CODE.test(code)&&r.payload_code===code&&r.trade_day===day&&stamp(at)&&Date.parse(at)<=Date.parse(latest)&&r.source==='KIS_PROVISIONAL'&&Number(r.provisional)===1&&r.confirmed!=null&&Number(r.confirmed)===0&&signals.every(s=>/^[A-Z0-9_]{2,60}$/.test(s))&&new Set(signals).size===signals.length;
        const features=trusted?provisionalCandleFeatures(raw,price):null;
        const amount=r.amount==null?null:Number(r.amount);
        const proof=features?{code,day,close:price,amount:Number(r.turnover)===1&&amount!==null&&Number.isSafeInteger(amount)&&amount>0?amount:null}:null;
        const history=r.research_ref===reference;
        const best:Best|null=history&&typeof r.best==='string'?JSON.parse(r.best):null;
        if(best)check(count(best.n)&&best.n>=floor&&typeof best.up==='number'&&best.up>=0&&best.up<=100&&typeof best.label==='string'&&Array.isArray(best.days)&&best.days.every(d=>DAY.test(d)&&d<=reference));
        candidates.push({code,signals,features,rate:null,history,best,proof,needsContext:!!features&&needsAuditedContext(signals,features)});
      }
    }
    check(candidates.length===total&&new Set(candidates.map(r=>r.code)).size===total);
    const contexts=await provisionalAiContext(db,reference,candidates.flatMap(r=>r.needsContext&&r.proof?[r.proof]:[]));
    for(const r of candidates){const tags=contexts.get(r.code)?.tags;if(r.features&&tags)r.features.push(...tags);
      const rec=r.features?(aiFacetsRequested?searchAiMatches(day,r.signals,r.features):matchedRecent(day,r.signals,r.features))[0]:undefined;
      r.rate=aiCase&&!isSearchPreset(aiCase)?(matchesSelectedCase(aiCase,day,r.signals,r.features)?publishedCase(aiCase)!.up:null):rec?.positive_return_probability_pct??null;
    }
    const historyReady=candidates.every(r=>r.history);
    const hot=(r:typeof candidates[number])=>highlight!=='off'&&r.best!==null&&r.best.up>=Number(highlight);
    const appliedPattern=onlyPattern==='1'&&highlight!=='off'&&historyReady;
    const basePool=appliedPattern?candidates.filter(hot):candidates;
    const evidenceCount=basePool.filter(r=>r.features!==null).length;
    const aiReady=day>RECENT_ASOF&&(aiFacetsRequested||!!aiCase||evidenceCount===basePool.length);
    const facets=aiFacetsRequested&&aiReady?buildAiFacets(day,basePool.map(r=>({day,code:r.code,signals:r.signals,features:r.features})),false,aiCase):null;
    const selectedMatch=(r:typeof basePool[number])=>aiCase&&isSearchPreset(aiCase)?matchesSelectedCase(aiCase,day,r.signals,r.features):r.rate!==null;
    const aiCount=aiReady?basePool.filter(selectedMatch).length:null;
    const caseUnknown=aiCase?basePool.filter(r=>selectedCaseUnknown(aiCase,r.signals,r.features,day)).length:null;
    const contextUnknown=basePool.filter(r=>RECENT_RECOMMENDATIONS.some(rec=>rec.tier==='SHORT_RECOMMENDATION'&&selectedCaseUnknown({asof:RECENT_ASOF,group:rec.group,pattern:rec.pattern,horizon:rec.horizon_trading_days},r.signals,r.features))).length;
    // Legacy snapshots without exact candle evidence must not report zero
    // recommendations or silently pretend to honor an AI-only request.
    const appliedAiOnly=aiOnly==='1'&&aiReady;
    const pool=appliedAiOnly?basePool.filter(selectedMatch):basePool;
    if(facets){
      const expected=aiCase?facetSelectionCount(facets,aiCase)??0:facets.ai_count;
      check(facets.base_count===basePool.length&&expected===aiCount);
    }
    const rank=(r:typeof candidates[number])=>(aiReady&&r.rate!==null?2:0)+(historyReady&&hot(r)?1:0);
    if(sort==='recommended')pool.sort((a,b)=>rank(b)-rank(a)||(aiReady?b.rate??-1:-1)-(aiReady?a.rate??-1:-1)||(historyReady&&hot(b)?b.best!.up:0)-(historyReady&&hot(a)?a.best!.up:0)||a.code.localeCompare(b.code));
    const slice=pool.slice((page-1)*limit,page*limit);
    const codes=slice.map(r=>r.code);
    const featuresByCode=new Map(slice.map(r=>[r.code,r.features]));
    const bestByCode=new Map(slice.map(r=>[r.code,r.best]));
    // Project only display fields and bounded chart OHLC for the selected page.
    const records=codes.length?await run("SELECT code,json_extract(record_json,'$.code') AS payload_code,"+displayName+" AS name,json_extract(record_json,'$.market') AS market,"+diagnosticJson+" AS diagnostics,json_extract(record_json,'$.date') AS day,json_extract(record_json,'$.close') AS price,json_extract(record_json,'$.signals') AS signals,json_extract(record_json,'$.observed_at_utc') AS observed_at_utc,json_extract(record_json,'$.traded_amount_krw') AS amount,json_extract(record_json,'$.turnover_available') AS turnover,json_extract(record_json,'$.provisional') AS provisional,json_extract(record_json,'$.pattern_confirmed') AS confirmed,json_extract(record_json,'$.source') AS source,json_extract(record_json,'$.kis_candle') AS mini_candle,json_extract(record_json,'$.provisional_research.reference') AS mini_reference,json_extract(record_json,'$.provisional_research.chart') AS mini_chart FROM blue_provisional_pattern_rows_v1 WHERE snapshot_id=? AND code IN ("+codes.map(()=>'?').join(',')+')',[id,...codes]):{rows:[]};
    const items=records.rows.map(r=>{
      const code=String(r.code),price=Number(r.price),at=String(r.observed_at_utc);
      const signals=String(r.signals||'').split(',');
      const available=Number(r.turnover)===1,amount=r.amount==null?null:Number(r.amount);
      check(CODE.test(code)&&r.payload_code===code&&r.day===day&&Number.isSafeInteger(price)&&price>0&&stamp(at)&&Date.parse(at)<=Date.parse(latest)&&
        signals.every(s=>/^[A-Z0-9_]{2,60}$/.test(s))&&new Set(signals).size===signals.length&&
        r.provisional!=null&&Number(r.provisional)===1&&r.confirmed!=null&&Number(r.confirmed)===0&&r.source==='KIS_PROVISIONAL'&&
        r.turnover!=null&&[0,1].includes(Number(r.turnover))&&
        (available?amount!==null&&Number.isSafeInteger(amount)&&amount>0:amount===null));
      const diagnostics=JSON.parse(String(r.diagnostics));
      if(!available)diagnostics.amount_ratio20=null;
      const best=bestByCode.get(code);
      const historical=historyReady&&best?{r159_pattern_n_10d:best.n,r159_pattern_up_10d:best.up,r159_pattern_label_10d:best.label.slice(0,150),r159_pattern_mean_10d:best.mean,r159_pattern_median_10d:best.median,r159_pattern_signal_days_10d_json:JSON.stringify(best.days)}:{};
      let mini=null;try{if(r.mini_reference===reference&&typeof r.mini_chart==='string'&&typeof r.mini_candle==='string')mini=makeProvisionalMiniContext(JSON.parse(r.mini_chart),JSON.parse(r.mini_candle),day,reference,price);}catch{/* optional display unavailable */}
      return {code,market:String(r.market||''),name:String(r.name||code).slice(0,70),price,signals,observed_at_utc:at,turnover_available:available,traded_amount_krw:amount,
        extras:{...diagnostics,...historical,traded_amount_krw:amount,provisional_candle_features:featuresByCode.get(code)??null,provisional_research_reference:historyReady?reference:null,provisional_snapshot_id:id,provisional_mini_context_v1:mini,prior_rotation_v1:undefined as ReturnType<typeof priorRotationEvidence>|undefined},provisional:true,pattern_confirmed:false};
    });
    items.sort((a,b)=>codes.indexOf(a.code)-codes.indexOf(b.code));
    check(items.length===codes.length&&items.every((r,i)=>r.code===codes[i]));
    // Only audited prior-day G80, never compute or label today's provisional watermelon.
    const priorG80=items.flatMap(r=>{const ctx=r.extras.provisional_mini_context_v1;const b=ctx?.bars.at(-2);return b&&b.t===reference?[{day:reference,code:r.code,close_price:b.c,extras:{} as Record<string,unknown>}]:[];});
    try{await attachG80(db,priorG80);for(const x of priorG80){const ctx=items.find(r=>r.code===x.code)?.extras.provisional_mini_context_v1;const raw=x.extras.g80_overlay_v1 as {bars?:{t:string;o:number;h:number;l:number;c:number}[]}|undefined;if(ctx&&x.extras.g80_overlay_status==='READY'&&Array.isArray(raw?.bars)&&raw.bars.length===11&&raw.bars.every(b=>ctx.bars.some(c=>c.t===b.t&&c.o===b.o&&c.h===b.h&&c.l===b.l&&c.c===b.c)))ctx.g80_windows=[raw];}}catch{/* display-only prior overlay unavailable */}
    if(p.get('include_classification')==='1'){
      // Existing page only. Reuse the validated mini context's previous close.
      const archive=items.some(r=>r.extras.provisional_mini_context_v1?.bars.at(-2)?.t===reference)?await readPriorRotation(db,reference,day,scan):null;
      for(const r of items){
        const b=r.extras.provisional_mini_context_v1?.bars.at(-2);
        r.extras.prior_rotation_v1=priorRotationEvidence(archive,reference,r.code,r.market,b?.t===reference?b.c:null,r.observed_at_utc);
      }
      await attachStockCardClassification(db,items,reference);
    }
    // EOD takes priority even if it arrived while reading this generation.
    if((await eod()).rows.length)return {...empty,data_status:'VERIFIED_EOD_AVAILABLE'};
    return {...empty,data_status:'KIS_PROVISIONAL_PATTERNS',q,sort,total:pool.length,unfiltered_total:basePool.length,history_ready:historyReady,pattern_filter_applied:appliedPattern,ai_count:aiCount,ai_facets:facets,ai_case_unknown:caseUnknown,ai_context_unknown:contextUnknown,ai_only:appliedAiOnly,ai_evidence_count:evidenceCount,matched_count:matched,
      observed_count:meta.observed,eligible_count:meta.eligible,turnover_available_count:meta.quote_coverage.turnoverAvailable,
      reference_day:reference,scan_asof_utc:scan,latest_observed_utc:latest,snapshot_id:id,items};
  }finally{db.close();}
}

/** Exact snapshot detail; never substitute another scan or confirmed day. */
export async function tursoProvisionalDetail(env:Env,p:URLSearchParams,factory:Factory=createClient,now=new Date()){
  const day=p.get('date')||'',code=p.get('code')||'',id=p.get('snapshot_id')||'';
  if(day!==kstDay(now)||!DAY.test(day)||!CODE.test(code)||!HASH.test(id))throw new InvalidProvisionalQuery();
  const unavailable={status:'NOT_AVAILABLE',message:'해당 잠정 스냅샷의 차트가 없습니다. 검색 결과를 새로고침해 주세요.'};
  const url=env.TURSO_DATABASE_URL?.trim()||'',authToken=env.TURSO_AUTH_TOKEN?.trim()||'';
  if(!/^(https|libsql):\/\//.test(url)||!authToken)throw Error('TURSO_PROVISIONAL_NOT_CONFIGURED');
  const db=factory({url,authToken,intMode:'string'});
  try{
    const run=(sql:string,args:string[])=>db.execute({sql,args});
    const head=async()=>run('SELECT reference_day FROM blue_provisional_pattern_head_v1 WHERE trade_day=? AND snapshot_id=? AND NOT EXISTS (SELECT 1 FROM blue_eod_ingest_audit_v1 WHERE trade_day=? AND row_count>=1700)',[day,id,day]);
    const first=(await head()).rows[0];if(!first)return unavailable;
    const read=async(key:string)=> (await run("SELECT "+field(key)+" AS payload FROM blue_provisional_pattern_rows_v1 WHERE snapshot_id=? AND code=?",[id,code])).rows[0]?.payload;
    const rawChart=await read('provisional_research.chart'),rawStats=await read('provisional_research.stats');
    if(typeof rawChart!=='string'||typeof rawStats!=='string'||!(await head()).rows.length)return unavailable;
    const chart=JSON.parse(rawChart),stats=JSON.parse(rawStats);
    check(chart.asof===day&&chart.pattern_confirmed===false&&chart.data_frequency==='PROVISIONAL_DAILY'&&Array.isArray(chart.bars)&&chart.bars.at(-1)?.t===day&&stats.asof===day&&stats.history_end<=String(first.reference_day));
    return {status:'READY',chart,stats,provisional:true,reference_day:String(first.reference_day)};
  }finally{db.close();}
}
