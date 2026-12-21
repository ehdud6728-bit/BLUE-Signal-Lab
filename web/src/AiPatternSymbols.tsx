import {useEffect,useState} from 'react';
import {caseParams,matchesSelectedCase,type AiCaseSelection} from './ai-case-selection';
import {patternLabel} from './research-pattern-label';
import StockChart from './StockChart';
import ObservedPriceMiniChart from './ObservedPriceMiniChart';
import {historicalMiniData,historicalDisplayBars,HISTORICAL_FOLLOWUP_MAX,type HistoricalFollowup} from './historical-mini-chart';
import './r1593-price-compare.css';
import './research-center.css';
type Bar={day:string;open:number;high:number;low:number;close:number};
type Row={code:string;day:string;name:string|null;display_name?:string|null;name_source?:string;name_asof_day?:string|null;market?:string;close:number;end_day?:string;end_close?:number;path?:Bar[]|null;followup?:HistoricalFollowup};
type Result={rows:Row[];total:number;unknown:number|null;asof:string;snapshot?:string};
const fmt=(v:number)=>v.toLocaleString('ko-KR')+'원';
const pct=(v:number)=>(v>0?'+':'')+v.toFixed(2)+'%';
const price=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const dayOK=(v:unknown):v is string=>typeof v==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(v);
const codeOK=(v:unknown):v is string=>typeof v==='string'&&/^[0-9A-Z]{6}$/.test(v);
function OutcomePath({row,horizon,api}:{row:Row;horizon:number;api:string}){
 const [context,setContext]=useState<unknown>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[loaded,setLoaded]=useState(false),[request,setRequest]=useState(0);
 useEffect(()=>{
  if(!request)return;
  const ctrl=new AbortController(),timer=window.setTimeout(()=>ctrl.abort(),15000);
  let active=true;setLoading(true);setError('');
  const q=new URLSearchParams({items:row.code+':'+row.day});
  fetch(api.replace(/\/+$/,'')+'/api/eod/chart-context?'+q,{credentials:'include',cache:'no-store',signal:ctrl.signal})
   .then(async r=>{if(!r.ok)throw Error('발견 전 일봉 조회 실패');return r.json();})
   .then(d=>{if(!active)return;const item=d.items?.[0];
    if(d.storage!=='TURSO'||d.status!=='OK'||!Array.isArray(d.items)||d.items.length!==1||item?.code!==row.code||item?.day!==row.day)throw Error('발견일 차트 자료 불일치');
    if(!historicalMiniData(row,horizon,item.chart_context_v1)?.chart_context_v1)throw Error('일치하는 발견 전 일봉 자료 미확보');
    setContext(item.chart_context_v1);setLoaded(true);
   }).catch(e=>{if(active)setError(ctrl.signal.aborted?'발견 전 자료 조회 시간 초과':e.message);})
   .finally(()=>{window.clearTimeout(timer);if(active)setLoading(false);});
  return()=>{active=false;ctrl.abort();window.clearTimeout(timer);};
 },[request,api,row,horizon]);
 const data=historicalMiniData(row,horizon,context),bars=historicalDisplayBars(row,horizon);
 if(!data||!bars?.length||!row.end_day)return <small>기간 중 연속 가격 경로 미확인 · 종료 종가만 확인</small>;
 const extended=bars.length>horizon+1,last=bars.at(-1)!,after=bars.slice(1);
 const peak=after.reduce((best,b)=>b.high>best.high?b:best);
 return <>
 <ObservedPriceMiniChart historical historicalHorizon={horizon} data={data} baseline={row.close} today={last.day} day={row.day}/>
 <small>연구 D+{horizon} 종가 {pct(100*(row.end_close!/row.close-1))} · {extended?'추후 D+'+(bars.length-1)+'까지 확인':horizon<HISTORICAL_FOLLOWUP_MAX?'추후 일봉 미확보':'연구 구간 전체 표시'} (저장봉 기준)</small>
 {extended&&<div className="rc-filter" aria-label="후속 종가 수익률">{[5,10,15].filter(n=>n>horizon&&n<bars.length).map(n=><small key={n}>D+{n} <b className={bars[n].close>row.close?'rc-up':bars[n].close<row.close?'rc-down':''}>{pct(100*(bars[n].close/row.close-1))}</b></small>)}{![5,10,15].includes(bars.length-1)&&<small>D+{bars.length-1} <b className={last.close>row.close?'rc-up':last.close<row.close?'rc-down':''}>{pct(100*(last.close/row.close-1))}</b></small>}</div>}
 <small>표시 구간 최고 고가 수익률 {pct(100*(peak.high/row.close-1))} · {peak.day} (D+{bars.indexOf(peak)}) · 장중 고가 기준</small>
 {!loaded&&<button type="button" disabled={loading} onClick={()=>setRequest(v=>v+1)}>{loading?'발견 전 일봉 조회 중…':'발견 전 일봉·비교선 확장'}</button>}
 {error&&<small role="status">{error} · 저장된 연구 기간 차트는 유지됩니다.</small>}
 <small>다음 시가 {fmt(bars[1].open)} · 표시 구간 최고 {fmt(Math.max(...bars.slice(1).map(b=>b.high)))} · 최저 {fmt(Math.min(...bars.slice(1).map(b=>b.low)))}</small>
 <details><summary>일별 OHLC 확인</summary>{bars.map(b=><small key={b.day}>{b.day} · 시 {fmt(b.open)} / 고 {fmt(b.high)} / 저 {fmt(b.low)} / 종 {fmt(b.close)}</small>)}</details></>;
}
export default function AiPatternSymbols({selection,expected,api,latestDay,onSearchToday}:{selection:AiCaseSelection;expected:number;api:string;latestDay:string|null;onSearchToday?:(s:AiCaseSelection)=>void}){
 const [mode,setMode]=useState<'history'|'current'|null>(null),[page,setPage]=useState(1),[queryDay,setQueryDay]=useState(''),[day,setDay]=useState(''),[result,setResult]=useState<Result|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false),[chart,setChart]=useState<Row|null>(null),[rev,setRev]=useState(0);
 function show(m:'history'|'current'){
  setPage(1);setResult(null);setChart(null);setError('');
  if(m==='current'){const d=latestDay||'';setDay(d);setQueryDay(d);}
  setMode(m);setRev(v=>v+1);
 }
 useEffect(()=>{
  if(!mode||mode==='current'&&!queryDay)return;
  const ctrl=new AbortController(),timeout=window.setTimeout(()=>ctrl.abort(),30000);
  let active=true;setResult(null);setChart(null);setLoading(true);setError('');
  const q=caseParams(selection);q.set('page',String(page));
  if(mode==='history')q.set('include_followup','1');
  if(mode==='current'){q.set('date',queryDay);q.set('mode','single');q.set('ai_only','1');q.set('limit','20');q.set('sort','recent');}
  const route=mode==='history'?'/api/research/private-ai-cases':'/api/research/search';
  const same=(s:any)=>s?.asof===selection.asof&&s?.group===selection.group&&s?.pattern===selection.pattern&&s?.horizon===selection.horizon;
  fetch(api.replace(/\/+$/,'')+route+'?'+q,{credentials:'include',cache:'no-store',signal:ctrl.signal}).then(async r=>{
   if(!r.ok)throw Error(r.status===401?'Access 로그인이 필요합니다.':'종목 조회 실패 · API 배포/자료 확인');
   return r.json();
  }).then(d=>{
   if(!active)return;
   if(mode==='history'){
    if(!same(d.selection))throw Error('연구 기준일/조건 불일치');
    if(d.status==='NOT_CAPTURED'){setError('동일 연구일의 정확한 과거 종목 자료가 아직 저장되지 않았습니다.');return;}
    if(d.status!=='READY'||d.total!==expected||d.page!==page||!Array.isArray(d.rows)||d.rows.length!==Math.min(20,expected-(page-1)*20)||d.rows.some((x:any)=>!codeOK(x.code)||!dayOK(x.day)||!price(x.close)||!price(x.end_close)||!dayOK(x.end_day)||x.end_day>selection.asof))throw Error('과거 표본 검증 불일치');
    setResult({rows:d.rows,total:d.total,unknown:null,asof:selection.asof,snapshot:d.snapshot});
   }else{
    if(!same(d.ai_case)||d.start!==queryDay||d.end!==queryDay||d.storage!=='TURSO'||d.ai_only!==true)throw Error('선택 조건/일자 불일치');
    if(d.data_status!=='AVAILABLE'){setError('해당 날짜 확정 연구 자료 미확보');return;}
    if(d.page!==page||!Number.isSafeInteger(d.total)||d.total<0||!Array.isArray(d.items)||d.items.some((x:any)=>!codeOK(x.code)||x.day!==queryDay||!price(x.close_price)||!Array.isArray(x.signals)||!matchesSelectedCase(selection,x.day,x.signals,x.extras?.audited_candle_features)))throw Error('현재 일치 종목 검증 실패');
    setResult({rows:d.items.map((x:any)=>({code:x.code,day:x.day,name:typeof x.name==='string'?x.name:null,close:x.close_price})),total:d.total,unknown:Number.isSafeInteger(d.ai_case_unknown)?d.ai_case_unknown:null,asof:queryDay});
   }
  }).catch(e=>{if(active)setError(ctrl.signal.aborted?'조회 시간 초과 · 다시 조회해 주세요.':e.message);}).finally(()=>{window.clearTimeout(timeout);if(active)setLoading(false);});
  return()=>{active=false;ctrl.abort();window.clearTimeout(timeout);};
 },[mode,page,queryDay,rev,selection.asof,selection.group,selection.pattern,selection.horizon,expected,api]);
 return <div className="rc-section">
 <div className="rc-filter"><button className="rc-action" type="button" aria-pressed={mode==='history'} onClick={()=>show('history')}>과거 종목보기 ({expected}건)</button><button className="rc-action" type="button" aria-pressed={mode==='current'} onClick={()=>show('current')}>확정일 일치 종목보기</button>{onSearchToday&&<button type="button" className="rc-action" onClick={()=>onSearchToday(selection)}>당일 검색에 적용</button>}{mode&&<button type="button" onClick={()=>{setMode(null);setResult(null);setChart(null);}}>닫기</button>}</div>
 {mode&&<div className="rc-note"><strong>{patternLabel(selection.pattern)} · {selection.horizon}일</strong>
 {mode==='history'?<small>{selection.asof} 기준 실제 연구 표본 · 발견일 종가 → 연구 종료 종가 · 체결 수익 아님 · 미니차트 후속 최대 D+15</small>:<><small>확정 기술검색 신호 중 동일 조건 일치 · 기존 과거 표본과 별개</small><label>확정 검색일 <input type="date" value={day} max={latestDay||undefined} onChange={e=>setDay(e.target.value)}/></label><button type="button" disabled={!day||loading} onClick={()=>{setPage(1);setResult(null);setQueryDay(day);setRev(v=>v+1);}}>조회</button>{!queryDay&&<small>확정 검색 날짜를 선택하세요.</small>}</>}
 {loading&&<small>조회 중…</small>}{error&&<p role="status">{error}</p>}
 {result&&<><small>{result.asof} · 확인 {result.total}건{result.unknown?' · 세부조건 미확인 '+result.unknown+'건':''}</small>{!result.total&&<p>확인된 일치 종목이 없습니다. 미확인 자료는 제외됩니다.</p>}
 {result.rows.map(row=><article key={row.day+'/'+row.code} className="rc-profit-row"><div className="rc-heading"><strong>{(row.name_source==='UNKNOWN'?null:row.display_name||row.name)||'종목명 미확인'} ({row.code})</strong>{row.end_close&&<b className={row.end_close>row.close?'rc-up':row.end_close<row.close?'rc-down':''}>{pct(100*(row.end_close/row.close-1))}</b>}</div><small>발견일 {row.day} · 발견가 {fmt(row.close)}{row.end_close?' · 종료 '+row.end_day+' '+fmt(row.end_close):''}</small>{row.name_source==='SYMBOL_DIRECTORY'&&<small>종목 사전 명칭 · {row.name_asof_day} 기준 · 발견일 명칭 미확인</small>}
 {mode==='history'&&<OutcomePath key={row.code+':'+row.day+':'+row.end_day} row={row} horizon={selection.horizon} api={api}/>}
 <button type="button" onClick={()=>setChart(chart?.day===row.day&&chart.code===row.code?null:row)}>{chart?.day===row.day&&chart.code===row.code?'차트 닫기':'발견일 차트'}</button>
 {chart?.day===row.day&&chart.code===row.code&&<StockChart key={row.day+'/'+row.code} code={row.code} name={(row.name_source==='UNKNOWN'?null:row.display_name||row.name)||row.code} day={row.day} researchBackend="turso" discoveryClose={row.close}/>}</article>)}
 <div className="rc-filter"><button type="button" disabled={page===1||loading} onClick={()=>setPage(v=>v-1)}>이전</button><small>{page} / {Math.max(1,Math.ceil(result.total/20))}</small><button type="button" disabled={page*20>=result.total||loading} onClick={()=>setPage(v=>v+1)}>다음</button></div></>}
 </div>}
 </div>;
}
