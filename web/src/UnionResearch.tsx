import {useEffect,useRef,useState} from 'react';
import {fetchUnion,SEARCH_LABELS,type SearchKind,type UnionOptions,type UnionRow} from './search-union';
import {WATERMELON_COLORS,WATERMELON_STATES,WATERMELON_LABELS,WATERMELON_STATE_LABELS,type WatermelonColor,type WatermelonState} from './watermelon-state';
type Props={api:string;day:string;amount:number;kinds:SearchKind[];signals:string[];logic:string;trigger:number;onBasket:(row:UnionRow)=>void;basketStatus:(row:UnionRow)=>{disabled:boolean;label:string}};
const blueLabels:Record<WatermelonState,string>={on:'당일 상향 돌파',maintain:'점선 위 유지',off:'당일 하향 이탈',reappear:'최근 10봉 재돌파',active:'현재 점선 위'};
const fmt=(n:number)=>n.toLocaleString('ko-KR',{maximumFractionDigits:2});
export default function UnionResearch({api,day,amount,kinds,signals,logic,trigger,onBasket,basketStatus}:Props){
 const [emaRange,setEmaRange]=useState('20'),[rising,setRising]=useState(false),[blueState,setBlueState]=useState<WatermelonState>('on'),[waterColor,setWaterColor]=useState<WatermelonColor>('upper_green'),[waterState,setWaterState]=useState<WatermelonState>('on');
 const [query,setQuery]=useState<UnionOptions|null>(null),[result,setResult]=useState<Awaited<ReturnType<typeof fetchUnion>>|null>(null),[page,setPage]=useState(1),[error,setError]=useState(''),[progress,setProgress]=useState(''),[busy,setBusy]=useState(false);
 const lastTrigger=useRef(trigger);
 const clear=()=>{setQuery(null);setResult(null);setError('');setBusy(false);setPage(1);setProgress('')};
 const run=()=>{setResult(null);setPage(1);setError('');setBusy(true);setProgress('원장 확인 중');setQuery({day,amount,kinds:[...kinds],signals:[...signals],logic,emaRange,rising,blueState,waterColor,waterState})};
 useEffect(()=>{if(lastTrigger.current!==trigger){lastTrigger.current=trigger;run()}},[trigger]);
 useEffect(()=>{
  if(!query)return;
  const ctrl=new AbortController();
  const timer=window.setTimeout(()=>{ctrl.abort();setError('통합 검색 시간 초과 · 일부 자료를 결과로 표시하지 않습니다.');setBusy(false);setProgress('')},120000);
  void fetchUnion(api,query,ctrl.signal,s=>{if(!ctrl.signal.aborted)setProgress(s)}).then(v=>{if(!ctrl.signal.aborted)setResult(v)}).catch(e=>{if(!ctrl.signal.aborted){setError(e instanceof Error?e.message:'통합 조회 실패');ctrl.abort();setBusy(false);setProgress('')}}).finally(()=>{window.clearTimeout(timer);if(!ctrl.signal.aborted){setBusy(false);setProgress('')}});
  return ()=>{window.clearTimeout(timer);ctrl.abort()};
 },[api,query]);
 const total=result?.rows.length??0,limit=30;
 return <div className="g139-independent-result" aria-label="복수 유형 통합 검색">
  <details className="g139-filter-group" open><summary>선택 유형 세부 조건</summary>
   <div className="g139-filter-body gc-filter-options">
    {kinds.includes('blue')&&<label className="gc-filter-chip"><span>파란점선</span><select value={blueState} onChange={e=>{clear();setBlueState(e.target.value as WatermelonState)}}>{WATERMELON_STATES.map(v=><option key={v} value={v}>{blueLabels[v]}</option>)}</select></label>}
    {kinds.includes('watermelon')&&<><label className="gc-filter-chip"><span>수박 색상</span><select value={waterColor} onChange={e=>{clear();setWaterColor(e.target.value as WatermelonColor)}}>{WATERMELON_COLORS.map(v=><option key={v} value={v}>{WATERMELON_LABELS[v]}</option>)}</select></label><label className="gc-filter-chip"><span>수박 상태</span><select value={waterState} onChange={e=>{clear();setWaterState(e.target.value as WatermelonState)}}>{WATERMELON_STATES.map(v=><option key={v} value={v}>{WATERMELON_STATE_LABELS[v]}</option>)}</select></label></>}
    {kinds.includes('ema112')&&<><label className="gc-filter-chip"><span>EMA112 아래</span><select value={emaRange} onChange={e=>{clear();setEmaRange(e.target.value)}}>{['5','10','15','20','10-20','30'].map(v=><option key={v} value={v}>{v==='10-20'?'10% 초과~20%':'0~'+v+'%'}</option>)}</select></label><label className="gc-filter-chip"><input type="checkbox" checked={rising} onChange={e=>{clear();setRising(e.target.checked)}}/>5봉 주가 상승 접근만</label></>}
   </div>
  </details>
  <small>선택 유형 중 하나라도 충족(OR) · 기존 기술 검색은 선택한 기술 신호/조합만 적용 · GC·추세·순환매·토마토·AI 필터는 통합 모드 미지원</small>
  <button type="button" className="compact-run" disabled={busy} onClick={run}>{busy?'조회 중…':kinds.length+'개 유형 통합 검색'}</button>
  {busy&&<p role="status">{progress} · 모든 페이지 확인 후 결과 표시</p>}
  {error&&<p role="alert">{error} · 일부 검색 결과를 전체 결과로 표시하지 않습니다.</p>}
  {result&&<>
   <div className="g140-union-summary"><strong>{total.toLocaleString()}종목</strong><small>중복 제거 후 · 거래대금 내림차순 (추천 순위 아님)</small><div>{kinds.map(k=><span key={k}>{SEARCH_LABELS[k]} {result.counts[k]?.toLocaleString()}건</span>)}</div><small>확정 G80 이력 미충족 종목은 독립 조건 미판정입니다.</small></div>
   {total===0&&<p>선택 조건에 해당하는 종목 없음</p>}
   {result.rows.slice((page-1)*limit,page*limit).map(row=>{const basket=basketStatus(row);return <article className="g140-union-card" key={row.code}>
    <div className="g140-card-head"><div><strong>{row.name}</strong><small>{row.code} · {row.day}</small></div><strong>{fmt(row.close)}원</strong></div>
    <div className="g140-source-tags">{row.sources.map(k=><span key={k}>{SEARCH_LABELS[k]}</span>)}</div>
    {row.signals.length>0&&<small>기존 기술 신호: {row.signals.join(' · ')}</small>}
    <small>거래대금 {row.amount===null?'미확인':fmt(row.amount/100000000)+'억원'}{row.ema===undefined?'':' · EMA112 '+fmt(row.ema)}{row.gap===undefined?'':' ('+row.gap.toFixed(2)+'%)'}{row.blue===undefined?'':' · 파란점선 '+fmt(row.blue)}</small>
    <button type="button" className="filter-toggle" disabled={basket.disabled} onClick={()=>onBasket(row)}>{basket.label}</button>
   </article>})}
   {total>limit&&<div className="pager"><button type="button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>이전</button><span>{page} / {Math.ceil(total/limit)}</span><button type="button" disabled={page*limit>=total} onClick={()=>setPage(p=>p+1)}>다음</button></div>}
  </>}
  <details className="ai-search-help"><summary>연구 및 저장 안내 ⓘ</summary><small>기준일 확정 종가만 사용합니다. 기존 기술 검색의 별도 필터, 차트 및 AI 성과 표시는 단일 기술 검색에서 이용할 수 있습니다. 장바구니에는 검증된 종가와 원본 기술 신호만 저장하며 독립 유형 라벨은 카드 표시용입니다. 매수 추천이 아닙니다.</small></details>
 </div>
}
