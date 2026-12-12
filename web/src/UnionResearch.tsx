import {G135_GROUPS,g135Matches,type ComboMode} from './g135-combo-filter';
import {decodeIndicators,emptyIndicators,filterUnionRow,withUnionEvidence,triGroup,type CommonFilters,type IndicatorEvidence} from './union-common-filters';
import {rotationSnapshot,type RotationSnapshot,type RotationMeta} from './rotation-search';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {fetchUnion,SEARCH_LABELS,type SearchKind,type UnionOptions,type UnionRow} from './search-union';
import {WATERMELON_COLORS,WATERMELON_STATES,WATERMELON_LABELS,WATERMELON_STATE_LABELS,type WatermelonColor,type WatermelonState} from './watermelon-state';
type Props={api:string;day:string;amount:number;kinds:SearchKind[];signals:string[];logic:string;trigger:number;onVisibleRows:(rows:UnionRow[])=>void;renderRows:(rows:UnionRow[])=>ReactNode;filters:CommonFilters;commonFilters:ReactNode;onRotationMeta:(meta:RotationMeta|null)=>void};
const blueLabels:Record<WatermelonState,string>={on:'당일 상향 돌파',maintain:'점선 위 유지',off:'당일 하향 이탈',reappear:'최근 10봉 재돌파',active:'현재 점선 위'};
export default function UnionResearch({api,day,amount,kinds,signals,logic,trigger,onVisibleRows,renderRows,filters,commonFilters,onRotationMeta}:Props){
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
 const [ind,setInd]=useState<IndicatorEvidence>(emptyIndicators),[indLoading,setIndLoading]=useState(false);
 const [rot,setRot]=useState<RotationSnapshot|null>(null),[tomato,setTomato]=useState<Map<string,UnionRow>|null>(null),[tomatoLoading,setTomatoLoading]=useState(false);
 const [combo,setCombo]=useState<ComboMode>('all');
 const [nameQuery,setNameQuery]=useState(''),[sort,setSort]=useState('amount'),[showUnknown,setShowUnknown]=useState(false);
 useEffect(()=>{
  setRot(null);onRotationMeta(null);
  const ctrl=new AbortController();
  void fetch(api+'/api/research/rotation-leaders',{credentials:'include',cache:'no-store',signal:ctrl.signal}).then(async r=>{if(!r.ok)throw Error('rotation');return r.json()}).then(v=>{if(!ctrl.signal.aborted){const s=rotationSnapshot(v,day,new Date());setRot(s);onRotationMeta(s.meta)}}).catch(()=>{});
  return ()=>ctrl.abort();
 },[api,day,result,onRotationMeta]);
 useEffect(()=>{
  setInd(emptyIndicators());setIndLoading(false);if(!result)return;
  const ctrl=new AbortController();setIndLoading(true);
  void fetch(api+'/api/research/union-indicators?'+new URLSearchParams({day}),{credentials:'include',cache:'no-store',signal:ctrl.signal}).then(async r=>{if(!r.ok)throw Error('indicators');return decodeIndicators(await r.json(),day)}).then(v=>{if(!ctrl.signal.aborted)setInd(v)}).catch(()=>{if(!ctrl.signal.aborted)setInd({status:'FAILED',items:new Map()})}).finally(()=>{if(!ctrl.signal.aborted)setIndLoading(false)});
  return ()=>ctrl.abort();
 },[api,day,result]);
 useEffect(()=>{
  setTomato(null);setTomatoLoading(false);if(!result||!query||filters.threshold===null)return;
  const ctrl=new AbortController();setTomatoLoading(true);
  void fetchUnion(api,{...query,kinds:['technical'],signals:[],logic:'any',patternFloor:filters.floor,evidenceOnly:true},ctrl.signal,()=>{}).then(v=>{
   if(result.proofs.technical&&v.proofs.technical?.proof!==result.proofs.technical.proof)throw Error('원장 불일치');
   if(!ctrl.signal.aborted)setTomato(new Map(v.rows.map(x=>[x.code,x])));
  }).catch(()=>{}).finally(()=>{if(!ctrl.signal.aborted)setTomatoLoading(false)});
  return ()=>ctrl.abort();
 },[api,result,query,filters.floor,filters.threshold===null]);
 const filterKey=JSON.stringify([filters,combo]);
 const classified=useMemo(()=>{
  const yes:UnionRow[]=[],unknown:UnionRow[]=[];let no=0;
  for(const row of result?.rows??[]){
   const decision=triGroup([filterUnionRow(row,filters,ind,rot,tomato),g135Matches(row,combo)],'all');
   if(decision===false){no++;continue}
   (decision===true?yes:unknown).push(withUnionEvidence(row,ind,tomato,rot));
  }
  return {yes,unknown,no};
 },[result,filterKey,ind,rot,tomato]);
 const filtered=useMemo(()=>{
  const q=nameQuery.trim().toLowerCase(),a=(showUnknown?classified.unknown:classified.yes).filter(r=>!q||r.code.includes(q.toUpperCase())||r.name.toLowerCase().includes(q));
  const ratio=(r:UnionRow)=>{const v=r.extras.amount_ratio20;return v===null||v===undefined||v===''?null:Number.isFinite(Number(v))?Number(v):null};
  if(sort==='name')a.sort((x,y)=>x.name.localeCompare(y.name,'ko')||x.code.localeCompare(y.code));
  if(sort==='surge'||sort==='decline')a.sort((x,y)=>{const u=ratio(x),v=ratio(y);return u===null?v===null?x.code.localeCompare(y.code):1:v===null?-1:(sort==='surge'?v-u:u-v)||x.code.localeCompare(y.code)});
  return a;
 },[classified,nameQuery,showUnknown,sort]);
 const total=filtered.length,limit=30,activePage=Math.min(page,Math.max(1,Math.ceil(total/limit)));
 useEffect(()=>setPage(1),[filterKey,nameQuery,sort,showUnknown]);
 const visible=useMemo(()=>filtered.slice((activePage-1)*limit,activePage*limit),[filtered,activePage]);
 useEffect(()=>{onVisibleRows(visible);return ()=>onVisibleRows([])},[visible,onVisibleRows]);
 return <div className="g139-independent-result" aria-label="독립 및 통합 검색">
  <details className="g139-filter-group" open><summary>선택 유형 세부 조건</summary>
   <div className="g139-filter-body gc-filter-options">
    {kinds.includes('blue')&&<label className="gc-filter-chip"><span>파란점선</span><select value={blueState} onChange={e=>{clear();setBlueState(e.target.value as WatermelonState)}}>{WATERMELON_STATES.map(v=><option key={v} value={v}>{blueLabels[v]}</option>)}</select></label>}
    {kinds.includes('watermelon')&&<><label className="gc-filter-chip"><span>수박 색상</span><select value={waterColor} onChange={e=>{clear();setWaterColor(e.target.value as WatermelonColor)}}>{WATERMELON_COLORS.map(v=><option key={v} value={v}>{WATERMELON_LABELS[v]}</option>)}</select></label><label className="gc-filter-chip"><span>수박 상태</span><select value={waterState} onChange={e=>{clear();setWaterState(e.target.value as WatermelonState)}}>{WATERMELON_STATES.map(v=><option key={v} value={v}>{WATERMELON_STATE_LABELS[v]}</option>)}</select></label></>}
    {kinds.includes('ema112')&&<><label className="gc-filter-chip"><span>EMA112 아래</span><select value={emaRange} onChange={e=>{clear();setEmaRange(e.target.value)}}>{['5','10','15','20','10-20','30'].map(v=><option key={v} value={v}>{v==='10-20'?'10% 초과~20%':'0~'+v+'%'}</option>)}</select></label><label className="gc-filter-chip"><input type="checkbox" checked={rising} onChange={e=>{clear();setRising(e.target.checked)}}/>5봉 주가 상승 접근만</label></>}
   </div>
  </details>
  <small>선택 유형의 합집합(OR) → 공통 필터 → 페이지 분할</small>
  <button type="button" className="primary search-submit" disabled={busy} onClick={run}>{busy?'조회 중…':kinds.length===1?SEARCH_LABELS[kinds[0]]+' 검색':kinds.length+'개 유형 통합 검색'}</button>
  {busy&&<p role="status">{progress} · 모든 페이지 확인 후 결과 표시</p>}
  {error&&<p role="alert">{error} · 일부 검색 결과를 전체 결과로 표시하지 않습니다.</p>}
  {commonFilters}
  <details className="g139-filter-group"><summary>성과 연구 조합 <span>{combo==='all'?'조건 없음':G135_GROUPS.find(x=>x.id===combo)?.label}</span></summary>
   <div className="g139-filter-body">
    <div className="g142-chip-grid"><button type="button" className={combo==='all'?'active':''} aria-pressed={combo==='all'} onClick={()=>setCombo('all')}>조건 없음</button>{G135_GROUPS.map(x=><button key={x.id} type="button" className={combo===x.id?'active':''} aria-pressed={combo===x.id} onClick={()=>setCombo(x.id)}>{x.label}</button>)}</div>
    {combo!=='all'&&G135_GROUPS.filter(x=>x.id===combo).map(x=><div key={x.id} className="g140-union-summary"><strong>G135 과거 관측 · D+20</strong><small>완료 {x.n.toLocaleString()}건 · 평균 {x.mean.toFixed(2)}% · 중앙 {x.median.toFixed(2)}%</small><small>기간 중 +20% 도달 {x.hit20.toFixed(2)}% · -10% 도달 {x.down10.toFixed(2)}%</small></div>)}
    <details className="g142-help"><summary>연구 근거 및 한계 ⓘ</summary><small>G135: 550종목, 2024-01-02~2026-12-02 자료, 다음 거래일 시가 기준 D+20 종가, 비용 미반영. 중첩 관측 포함, 별도 미사용 기간 검증 전. 모든 집단 중앙 수익률 음수. 상단 수박은 상단 녹색 또는 상단 빨간색의 신규 발생이며 하단 빨강은 파란점선 돌파와 중복됩니다. 원형 공식 미확정. 현재 선택 검색 결과 내 교집합이며, 보관 G80 11봉이 없으면 미판정. 연구 원본과 운영 데이터의 완전한 수치 일치 미검증. 매수 추천 아님.</small></details>
   </div>
  </details>
  {result&&<>
   <div className="g140-union-summary"><strong>{classified.yes.length.toLocaleString()}종목 일치 / {result.rows.length.toLocaleString()}종목</strong><small>불충족 {classified.no.toLocaleString()} · 미판정 {classified.unknown.length.toLocaleString()} · 조건 적용 전 유형별 건수</small><div>{kinds.map(k=><span key={k}>{SEARCH_LABELS[k]} {result.counts[k]?.toLocaleString()}건</span>)}</div><small>전 시장 기술지표: {indLoading?'검증 조회 중':ind.status==='READY'?'원장 검증 완료':ind.status==='FAILED'?'검증 실패 · 기존 저장값만 사용':'미수집 · 기존 저장값만 사용'}{filters.threshold!==null?' · 과거 패턴: '+(tomatoLoading?'조회 중':tomato?'확인':'미확인'):''}</small></div>
   <div className="gc-quick-actions"><button type="button" className={!showUnknown?'active':''} onClick={()=>setShowUnknown(false)}>조건 일치</button><button type="button" className={showUnknown?'active':''} onClick={()=>setShowUnknown(true)}>미판정 {classified.unknown.length}건</button></div>
   <div className="r15125-result-tools"><label className="result-quick-search"><input type="search" placeholder="전체 결과에서 종목명·코드 찾기" value={nameQuery} onChange={e=>setNameQuery(e.target.value)}/></label><label className="r15125-result-sort"><span>전체 결과 정렬</span><select value={sort} onChange={e=>setSort(e.target.value)}><option value="amount">거래대금순</option><option value="surge">20일 평균 대비 거래대금 증가율순</option><option value="decline">20일 평균 대비 거래대금 감소율순</option><option value="name">종목명순</option></select></label></div>
   {total===0&&<p>{showUnknown?'미판정 종목 없음':'선택 조건에 확인된 일치 종목 없음'}</p>}
   {renderRows(visible)}
   {total>limit&&<div className="pager"><button type="button" disabled={activePage<=1} onClick={()=>setPage(activePage-1)}>이전</button><span>{activePage} / {Math.ceil(total/limit)}</span><button type="button" disabled={activePage*limit>=total} onClick={()=>setPage(activePage+1)}>다음</button></div>}
  </>}
  <details className="ai-search-help"><summary>연구 및 저장 안내 ⓘ</summary><small>기준일 확정 종가만 사용합니다. 공통 필터는 전체 합집합에 적용하며 미판정은 일치/불충족과 구분합니다. AI 추천 및 수익률 전체 정렬은 단일 기술 검색에서 이용할 수 있습니다. 차트와 가격은 확인된 자료만 표시하며 미확인 기술·AI 근거는 표시하지 않습니다. 장바구니에는 검증된 종가와 원본 기술 신호만 저장하며 독립 유형 라벨은 카드 표시용입니다. 매수 추천이 아닙니다.</small></details>
 </div>
}
