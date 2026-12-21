import {W03_PRESETS,type W03Preset} from './w03-research';
import {w03Filter} from './w03-source';
import {SEQUENCE_PRESETS,type SequenceMode} from './cloud-sequence';
import {fetchSequenceEvidence,sequenceDecision} from './cloud-sequence-filter';
import {G135_GROUPS,g135Matches,type ComboMode} from './g135-combo-filter';
import {decodeIndicators,emptyIndicators,filterUnionRow,unionFilterDecisions,unionActiveFilterLabels,withUnionEvidence,triGroup,type CommonFilters,type IndicatorEvidence} from './union-common-filters';
import {rotationSnapshot,type RotationSnapshot,type RotationMeta} from './rotation-search';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {fetchUnion,fetchUnionPeriod,SEARCH_LABELS,type SearchKind,type UnionOptions,type UnionRow,type UnionPeriod} from './search-union';
import {WATERMELON_COLORS,WATERMELON_STATES,WATERMELON_LABELS,WATERMELON_STATE_LABELS,type WatermelonColor,type WatermelonState} from './watermelon-state';
type Props={api:string;day:string;period?:UnionPeriod;amount:number;kinds:SearchKind[];signals:string[];logic:string;trigger:number;onVisibleRows:(rows:UnionRow[])=>void;renderRows:(rows:UnionRow[])=>ReactNode;filters:CommonFilters;commonFilters:ReactNode;onRotationMeta:(meta:RotationMeta|null)=>void;onExcludeW03:()=>void;onClearCommonFilters:()=>void};
const blueLabels:Record<WatermelonState,string>={on:'당일 상향 돌파',maintain:'점선 위 유지',off:'당일 하향 이탈',reappear:'최근 10봉 재돌파',active:'현재 점선 위'};
export default function UnionResearch({api,day,period,amount,kinds,signals,logic,trigger,onVisibleRows,renderRows,filters:draftFilters,commonFilters,onRotationMeta,onExcludeW03,onClearCommonFilters}:Props){
 const [emaRange,setEmaRange]=useState('20'),[rising,setRising]=useState(false),[blueState,setBlueState]=useState<WatermelonState>('on'),[waterColor,setWaterColor]=useState<WatermelonColor>('upper_green'),[waterState,setWaterState]=useState<WatermelonState>('on');
 const [query,setQuery]=useState<UnionOptions|null>(null),[result,setResult]=useState<Awaited<ReturnType<typeof fetchUnionPeriod>>|null>(null),[page,setPage]=useState(1),[error,setError]=useState(''),[progress,setProgress]=useState(''),[busy,setBusy]=useState(false);
 const lastTrigger=useRef(trigger);
 const tomatoSelection={floor:draftFilters.floor,threshold:draftFilters.threshold,tomato:draftFilters.tomato};
 const [appliedTomato,setAppliedTomato]=useState(tomatoSelection);
 const tomatoPending=JSON.stringify(tomatoSelection)!==JSON.stringify(appliedTomato);
 const filters={...draftFilters,...appliedTomato};

 const clear=()=>{setQuery(null);setResult(null);setError('');setBusy(false);setPage(1);setProgress('')};
 const run=()=>{setAppliedTomato(tomatoSelection);setSequence(draftSequence);setResult(null);setPage(1);setError('');setBusy(true);setProgress('원장 확인 중');setView('all');setQuery({day,amount,kinds:[...kinds],signals:[...signals],logic,emaRange,rising,blueState,waterColor,waterState})};
 useEffect(()=>{if(lastTrigger.current!==trigger){lastTrigger.current=trigger;run()}},[trigger]);
 useEffect(()=>{
  if(!query)return;
  const ctrl=new AbortController();
  const timer=window.setTimeout(()=>{ctrl.abort();setError('통합 검색 시간 초과 · 일부 자료를 결과로 표시하지 않습니다.');setBusy(false);setProgress('')},period?600000:240000);
  void fetchUnionPeriod(api,query,period,ctrl.signal,s=>{if(!ctrl.signal.aborted)setProgress(s)}).then(v=>{if(!ctrl.signal.aborted)setResult(v)}).catch(e=>{if(!ctrl.signal.aborted){setError(e instanceof Error?e.message:'통합 조회 실패');ctrl.abort();setBusy(false);setProgress('')}}).finally(()=>{window.clearTimeout(timer);if(!ctrl.signal.aborted){setBusy(false);setProgress('')}});
  return ()=>{window.clearTimeout(timer);ctrl.abort()};
 },[api,query,period]);
 const [indByDay,setIndByDay]=useState<Map<string,IndicatorEvidence>>(()=>new Map()),[indLoading,setIndLoading]=useState(false);
 const [rot,setRot]=useState<RotationSnapshot|null>(null),[tomato,setTomato]=useState<Map<string,Map<string,UnionRow>>|null>(null),[tomatoLoading,setTomatoLoading]=useState(false);
 const [combo,setCombo]=useState<ComboMode>('all');
 const [w03Preset,setW03Preset]=useState<'all'|W03Preset>(kinds.length===1&&kinds[0]==='w03'?'base':'all');
 const w03Audit=result?.w03Audit??null;
 const [sequence,setSequence]=useState<SequenceMode>('all'),[draftSequence,setDraftSequence]=useState<SequenceMode>('all');
 const [seqRead,setSeqRead]=useState<{source:NonNullable<typeof result>;mode:SequenceMode;status:'loading'|'ready'|'failed';done:number;total:number;evidence:Awaited<ReturnType<typeof fetchSequenceEvidence>>|null}|null>(null);
 const [seqRetry,setSeqRetry]=useState(0);
 useEffect(()=>{
  setSeqRead(null);
  if(!result||sequence==='all')return;
  const source=result,mode=sequence,ctrl=new AbortController();
  const update=(status:'loading'|'ready'|'failed',done:number,total:number,evidence:Awaited<ReturnType<typeof fetchSequenceEvidence>>|null)=>setSeqRead({source,mode,status,done,total,evidence});
  let done=0,total=0;
  update('loading',done,total,null);
  const timer=window.setTimeout(()=>{ctrl.abort();update('failed',done,total,null)},period?600000:120000);
  void (async()=>{const all:Awaited<ReturnType<typeof fetchSequenceEvidence>>=new Map();let offsetDone=0,offsetTotal=0;for(const [d,part] of source.byDay){const v=await fetchSequenceEvidence(api,d,part.rows,mode,ctrl.signal,(n,t)=>{done=offsetDone+n;total=offsetTotal+t;if(!ctrl.signal.aborted)update('loading',done,total,null)});for(const [k,val] of v)all.set(k,val);offsetDone=done;offsetTotal=total;}return all})().then(v=>{if(!ctrl.signal.aborted)update('ready',done,total,v)}).catch(()=>{if(!ctrl.signal.aborted)update('failed',done,total,null)}).finally(()=>window.clearTimeout(timer));
  return ()=>{window.clearTimeout(timer);ctrl.abort()};
 },[api,day,result,sequence,seqRetry,period]);
 const sequenceState=seqRead?.source===result&&seqRead?.mode===sequence?seqRead:null;
 const sequenceEvidence=sequenceState?.status==='ready'?sequenceState.evidence:null;
 const sequenceNeedsRed=sequence.endsWith('_red');
 const sequenceSourceSelected=sequenceNeedsRed?kinds.includes('watermelon'):kinds.includes('blue');
 const sequenceSourceReady=sequenceNeedsRed?waterColor==='upper_red'&&waterState==='on':blueState==='on';
 const selectSequenceSource=()=>{clear();if(sequenceNeedsRed){setWaterColor('upper_red');setWaterState('on')}else setBlueState('on')};
 const [nameQuery,setNameQuery]=useState(''),[sort,setSort]=useState('amount'),[view,setView]=useState<'all'|'match'|'unknown'|'no'>('all');
 useEffect(()=>{
  setRot(null);onRotationMeta(null);
  if(period||!query)return; // Only an explicit run needs a rotation receipt.
  const ctrl=new AbortController();
  void fetch(api+'/api/research/rotation-leaders',{credentials:'include',cache:'no-store',signal:ctrl.signal}).then(async r=>{if(!r.ok)throw Error('rotation');return r.json()}).then(v=>{if(!ctrl.signal.aborted){const s=rotationSnapshot(v,day,new Date());setRot(s);onRotationMeta(s.meta)}}).catch(()=>{});
  return ()=>ctrl.abort();
 },[api,day,query,onRotationMeta,period]);
 useEffect(()=>{
  setIndByDay(new Map());setIndLoading(false);if(!result)return;
  const ctrl=new AbortController();setIndLoading(true);
  void (async()=>{const all=new Map<string,IndicatorEvidence>();for(const [day,part] of result.byDay){if(ctrl.signal.aborted)break;if(!part.rows.length)continue;
   try{const r=await fetch(api+'/api/research/union-indicators?'+new URLSearchParams({day}),{credentials:'include',cache:'no-store',signal:ctrl.signal});if(!r.ok)throw Error('indicators');all.set(day,decodeIndicators(await r.json(),day))}
   catch{all.set(day,{status:'FAILED',items:new Map()})}
  }if(!ctrl.signal.aborted)setIndByDay(all)})().finally(()=>{if(!ctrl.signal.aborted)setIndLoading(false)});
  return ()=>ctrl.abort();
 },[api,result]);
 useEffect(()=>{
  setTomato(null);setTomatoLoading(false);if(!result||!query||filters.threshold===null)return;
  const ctrl=new AbortController();setTomatoLoading(true);
  void (async()=>{const all=new Map<string,Map<string,UnionRow>>();for(const [day,part] of result.byDay){if(ctrl.signal.aborted)break;if(!part.rows.length)continue;
   try{const v=await fetchUnion(api,{...query,day,kinds:['technical'],signals:[],logic:'any',patternFloor:filters.floor,evidenceOnly:true},ctrl.signal,()=>{});
   if(part.proofs.technical&&v.proofs.technical?.proof!==part.proofs.technical.proof)throw Error('원장 불일치');
   all.set(day,new Map(v.rows.map(x=>[x.code,x])))}catch{/* evidence remains unknown */}
  }if(!ctrl.signal.aborted)setTomato(all)})().finally(()=>{if(!ctrl.signal.aborted)setTomatoLoading(false)});
  return ()=>ctrl.abort();
 },[api,result,query,filters.floor,filters.threshold===null]);
 const filterKey=JSON.stringify([filters,combo,sequence,w03Preset]);
 const activeLabels=[...unionActiveFilterLabels(filters),...(combo!=='all'?['G135 '+combo]:[]),...(sequence!=='all'?['G145 '+sequence]:[]),...(w03Preset!=='all'?['W03 '+w03Preset]:[])];
 const classified=useMemo(()=>{
  const yes:UnionRow[]=[],unknown:UnionRow[]=[],rejected:UnionRow[]=[],all:UnionRow[]=[];
  const diagnostics=new Map<string,{yes:number;no:number;unknown:number}>();
  for(const row of result?.rows??[]){
   const ind=indByDay.get(row.day)??emptyIndicators(),rowTomato=tomato?.get(row.day)??null,w03Audit=result?.byDay.get(row.day)?.w03Audit??null;
   const decision=triGroup([filterUnionRow(row,filters,ind,rot,rowTomato),g135Matches(row,combo),sequenceDecision(row,sequence,sequenceEvidence),w03Filter(row,w03Preset,w03Audit)],'all');
   const enriched=withUnionEvidence(row,ind,rowTomato,rot);all.push(enriched);
   (decision===true?yes:decision===false?rejected:unknown).push(enriched);
   for(const item of [...unionFilterDecisions(row,filters,ind,rot,rowTomato),{label:'G135',active:combo!=='all',decision:g135Matches(row,combo)},{label:'G145',active:sequence!=='all',decision:sequenceDecision(row,sequence,sequenceEvidence)},{label:'W03',active:w03Preset!=='all',decision:w03Filter(row,w03Preset,w03Audit)}]){if(!item.active)continue;const d=diagnostics.get(item.label)??{yes:0,no:0,unknown:0};d[item.decision===true?'yes':item.decision===false?'no':'unknown']++;diagnostics.set(item.label,d);}
  }
  return {yes,unknown,no:rejected.length,rejected,all,diagnostics};
 },[result,filterKey,indByDay,rot,tomato,sequenceEvidence]);
 const filtered=useMemo(()=>{
  const q=nameQuery.trim().toLowerCase(),a=(view==='all'?classified.all:view==='unknown'?classified.unknown:view==='no'?classified.rejected:classified.yes).filter(r=>!q||r.code.includes(q.toUpperCase())||r.name.toLowerCase().includes(q));
  const ratio=(r:UnionRow)=>{const v=r.extras.amount_ratio20;return v===null||v===undefined||v===''?null:Number.isFinite(Number(v))?Number(v):null};
  if(sort==='recent')a.sort((x,y)=>y.day.localeCompare(x.day)||(y.amount??-1)-(x.amount??-1)||x.code.localeCompare(y.code));
  if(sort==='name')a.sort((x,y)=>x.name.localeCompare(y.name,'ko')||x.code.localeCompare(y.code));
  if(sort==='surge'||sort==='decline')a.sort((x,y)=>{const u=ratio(x),v=ratio(y);return u===null?v===null?x.code.localeCompare(y.code):1:v===null?-1:(sort==='surge'?v-u:u-v)||x.code.localeCompare(y.code)});
  return a;
 },[classified,nameQuery,view,sort]);
 const prevFilterKey=useRef(filterKey);
 useEffect(()=>{if(prevFilterKey.current!==filterKey){prevFilterKey.current=filterKey;setView(activeLabels.length?'match':'all')}},[filterKey]);
 const ind=indByDay.get(day)??emptyIndicators();
 const total=filtered.length,limit=30,activePage=Math.min(page,Math.max(1,Math.ceil(total/limit)));
 useEffect(()=>setPage(1),[filterKey,nameQuery,sort,view]);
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
  <small>{period?'날짜별 검증 → 발견일·종목코드 단위 합집합(OR) → 공통 필터 → 페이지 분할':'선택 유형의 합집합(OR) → 공통 필터 → 페이지 분할'}</small>
  <button type="button" className="primary search-submit" disabled={busy} onClick={run}>{busy?'조회 중…':kinds.length+'개 검색'}</button>
  {busy&&<p role="status">{progress} · 모든 페이지 확인 후 결과 표시</p>}
  {error&&<div className="g148-search-error" role="alert"><strong>검색을 완료하지 못했습니다.</strong><small>{error}</small><small>선택한 전체 유형의 결과가 확인되지 않았습니다. 미완료 결과는 표시하지 않습니다.</small>{kinds.includes('w03')&&<button type="button" className="filter-toggle" onClick={onExcludeW03}>W03 제외하고 검색 조건 변경</button>}<small>{kinds.includes('w03')?'제외 후 검색 버튼을 누르면 남은 유형만 새로 조회합니다.':''}</small></div>}
  {result?.w03Failure&&<div className="g148-search-error" role="alert"><strong>W03 미완료 · 나머지 {kinds.length-1}개 유형 결과</strong><small>{result.w03Failure}</small><small>아래 종목은 확인된 유형의 결과입니다. W03는 0건으로 간주하지 않으며 전체 5개 검색 완료가 아닙니다.</small><button type="button" className="filter-toggle" disabled={busy} onClick={run}>선택한 유형 다시 검색</button></div>}
  {period&&result&&result.byDay.size===0&&<p role="alert">조회 가능한 원천 결과를 확인하지 못했습니다. 아래 날짜별 오류를 확인하세요. 0건으로 판정하지 않습니다.</p>}
  {period&&result&&<div className="g140-union-summary"><strong>조회 시도 {result.requestedDays.length}일 · 전체 유형 확인 {result.byDay.size-result.partialDays.length}일 · 일부 확인 {result.partialDays.length}일 · 조회 실패 {result.failedDays.length}일</strong><small>EOD 날짜 목록 미등재 {result.unlistedDays.length}일 (휴장 포함). 미등재 평일도 원천 검색을 직접 조회합니다. 누락/실패를 0건으로 해석하지 않습니다.</small><details open={result.failedDays.length>0||result.partialDays.length>0||result.byDay.size===0}><summary>날짜별 확인 범위</summary>{result.requestedDays.map(d=>{const part=result.byDay.get(d);return <div key={d}>{d} · {part?part.w03Failure?'일부 확인 · '+part.w03Failure:'전체 유형 확인 · '+part.rows.length+'건':result.failedDays.find(x=>x.day===d)?.reason??'미확인'}</div>})}{result.unlistedDays.length>0&&<small>EOD 목록 미등재: {result.unlistedDays.join(', ')}</small>}</details></div>}
  <div className="g140-union-summary"><strong>추가 필터: {activeLabels.length?activeLabels.length+'개 적용':'없음'}</strong><small>{activeLabels.length?activeLabels.join(' · '):'원천 검색 조건만 적용합니다.'}</small>{activeLabels.length>0&&<button type="button" className="filter-toggle" onClick={()=>{onClearCommonFilters();setAppliedTomato(v=>({...v,tomato:false}));setCombo('all');setSequence('all');setDraftSequence('all');setW03Preset('all');setView('all')}}>추가 필터 전체 해제</button>}</div>
  {commonFilters}
  {tomatoPending&&<div className="g140-union-summary" role="status"><strong>토마토 조건 변경 미적용</strong><small>여러 조건을 선택한 뒤 한 번에 적용합니다.</small><button type="button" className="primary" disabled={busy} onClick={()=>setAppliedTomato(tomatoSelection)}>토마토 필터 적용</button></div>}
  <details className="g139-filter-group"><summary>성과 연구 조합 <span>{combo==='all'&&sequence==='all'&&w03Preset==='all'?'조건 없음':((combo!=='all'?1:0)+(sequence!=='all'?1:0)+(w03Preset!=='all'?1:0))+'개 적용'}</span></summary>
   <div className="g139-filter-body">
    <strong>파란점선·수박 발생 조합 (G135)</strong>
    <div className="g142-chip-grid"><button type="button" className={combo==='all'?'active':''} aria-pressed={combo==='all'} onClick={()=>setCombo('all')}>조건 없음</button>{G135_GROUPS.map(x=><button key={x.id} type="button" className={combo===x.id?'active':''} aria-pressed={combo===x.id} onClick={()=>setCombo(x.id)}>{x.label}</button>)}</div>
    {combo!=='all'&&G135_GROUPS.filter(x=>x.id===combo).map(x=><div key={x.id} className="g140-union-summary"><strong>G135 과거 관측 · D+20</strong><small>완료 {x.n.toLocaleString()}건 · 평균 {x.mean.toFixed(2)}% · 중앙 {x.median.toFixed(2)}%</small><small>기간 중 +20% 도달 {x.hit20.toFixed(2)}% · -10% 도달 {x.down10.toFixed(2)}%</small></div>)}
    <details className="g142-help"><summary>연구 근거 및 한계 ⓘ</summary><small>G135: 550종목, 2024-01-02~2026-12-02 자료, 다음 거래일 시가 기준 D+20 종가, 비용 미반영. 중첩 관측 포함, 별도 미사용 기간 검증 전. 모든 집단 중앙 수익률 음수. 상단 수박은 상단 녹색 또는 상단 빨간색의 신규 발생이며 하단 빨강은 파란점선 돌파와 중복됩니다. 원형 공식 미확정. 현재 선택 검색 결과 내 교집합이며, 보관 G80 11봉이 없으면 미판정. 연구 원본과 운영 데이터의 완전한 수치 일치 미검증. 매수 추천 아님.</small></details>
    <hr className="g139-filter-divider"/>
    <strong>구름대 돌파 순서 (G145 탐색)</strong>
    <div className="g142-chip-grid"><button type="button" className={draftSequence==='all'?'active':''} aria-pressed={draftSequence==='all'} onClick={()=>{setDraftSequence('all');setSequence('all')}}>조건 없음</button>{SEQUENCE_PRESETS.map(x=><button key={x.id} type="button" className={draftSequence===x.id?'active':''} aria-pressed={draftSequence===x.id} onClick={()=>setDraftSequence(x.id)}>{x.label}</button>)}</div>
    {draftSequence!==sequence&&<div className="g140-union-summary" role="status"><small>구름대 조건 변경 미적용</small><button type="button" className="primary" disabled={busy} onClick={()=>setSequence(draftSequence)}>구름대 조건 적용</button></div>}
    {sequence!=='all'&&<>
     <small>현재 검색 결과 전체에서 조건을 적용합니다. G135 조합과 공통 필터도 선택한 경우 모두 충족해야 합니다.</small>
     {!sequenceSourceSelected?<p className="r159-data-note">전체 후보를 빠뜨리지 않으려면 검색 유형에서 {sequenceNeedsRed?'수박지표':'파란점선'}를 포함하세요.</p>:!sequenceSourceReady?<><p className="r159-data-note">현재 원천 검색 설정에서는 일부 패턴이 빠질 수 있습니다.</p><button type="button" className="primary search-submit" disabled={busy} onClick={selectSequenceSource}>{sequenceNeedsRed?'상단 빨강 신규 발생':'파란점선 당일 돌파'} 검색 조건으로 설정</button><small>설정 후 검색 버튼을 눌러 다시 조회하세요.</small></>:<small>원천 검색 조건: {sequenceNeedsRed?'상단 빨강 신규 발생':'파란점선 당일 돌파'} · 동일 기준일</small>}
     {result&&(sequenceState?.status==='failed'?<p role="alert">구름대 자료 조회 실패 · 해당 후보는 미판정입니다. <button type="button" onClick={()=>setSeqRetry(n=>n+1)}>다시 확인</button></p>:sequenceState?.status==='ready'?<p role="status">구름대 조회 종료 · {sequenceState.evidence?.size??0}/{sequenceState.total}개 응답 · 부족한 이력은 미판정</p>:<p role="status">구름대 이력 확인 중 {sequenceState?.done??0}/{sequenceState?.total??0} · 완료 전에는 일치로 판정하지 않습니다.</p>)}
     {SEQUENCE_PRESETS.filter(x=>x.id===sequence).map(x=><div key={x.id} className="g140-union-summary"><strong>G131 과거 성과표 참고 · D+20</strong><small>완료 {x.n.toLocaleString()}건 · 평균 {x.mean.toFixed(2)}% · 중앙 {x.median.toFixed(2)}% · 양수 {x.positive.toFixed(2)}%</small><small>+20% 도달 {x.hit20.toFixed(2)}% · 2026년 평균 {x.y2026.toFixed(2)}%</small><small>이전 연구의 유사 조건 통계이며 G145 운영 판정과 전수 일치 검증 전입니다.</small></div>)}
    </>}
    <details className="g142-help"><summary>구름대 판정식 및 한계 ⓘ</summary><small>일목 9/26/52, +25봉 이동. 선행: 1~20개 저장 거래일 전에 종가가 구름 상단 이하에서 초과하고 당일까지 계속 상단 초과. 동시: 당일 최초 상향 교차와 선택한 G111 상단 빨강 신규 발생 또는 파란점선 당일 돌파가 함께 발생. G80 보관 11봉과 OHLC 일치 확인, 98봉 필요. 거래일 달력·수정주가·기업행위 독립 검증 전. G131 원본 실행 코드 확보 전이므로 기존 성과를 그대로 재현했다고 보지 않습니다. 모두 탐색용이며 매수 추천 아님.</small></details>
    <hr className="g139-filter-divider"/>
    <strong>두 점선 수렴 연구 (G147 / W03)</strong>
    {!kinds.includes('w03')?<small>상단 검색 유형에서 ‘두 점선 수렴 연구’를 선택하면 기존 후보와 독립적으로 조회한 뒤 이 필터를 사용할 수 있습니다.</small>:<>
     <div className="g142-chip-grid"><button type="button" className={w03Preset==='all'?'active':''} aria-pressed={w03Preset==='all'} onClick={()=>setW03Preset('all')}>조건 없음 · 선택 유형 전체</button>{W03_PRESETS.map(x=><button type="button" key={x.id} className={w03Preset===x.id?'active':''} aria-pressed={w03Preset===x.id} onClick={()=>setW03Preset(x.id)}>{x.label}</button>)}</div>
     {W03_PRESETS.filter(x=>x.id===w03Preset).map(x=><div key={x.id} className="g140-union-summary"><strong>G103/G146 과거 W03 참고 성과</strong><small>{x.n}건 · 양수 순수익 {x.win.toFixed(2)}% · 평균 {x.mean.toFixed(2)}% · 중앙 {x.median.toFixed(2)}%</small><small>엄격 G106 눌림목 충족 0/{x.n}건. 매수 추천이나 원래 목표 패턴의 성과가 아닙니다.</small></div>)}
     {result?.w03Failure&&<small>W03 판정 자료가 없으므로 해당 필터는 미판정 처리됩니다.</small>}
     {w03Audit&&<div className="g140-union-summary"><strong>W03 사전 계산 원장</strong><small>G80 적격 {w03Audit.eligible.toLocaleString()} / 관측 {w03Audit.observed.toLocaleString()} · 수렴 선별 {w03Audit.seeds} · W03 일치 {result?.counts.w03??0} · 불일치 {w03Audit.rejected.size} · 이력 미판정 {w03Audit.unknown.size}</small><small>G80 미적격 {w03Audit.observed-w03Audit.eligible}건은 W03 미판정. 이력 미판정 후보를 일치 종목에 포함하지 않습니다.</small></div>}
     <details className="g142-help"><summary>정확한 조건 및 연구 한계 ⓘ</summary><small>W03 신규/기존 점선별 225봉 준비, 상향 돌파 앵커 간 40봉, 20봉 이내 최초 엄격 지지, 발견일 저가&gt;EMA112·종가&gt;해당 점선. 두 점선 이격 1% 이하, 당일 대금/직전 20봉 평균 1 이상. 저점 대비 상승률은 발견일 포함 61봉, 15% 이상 30% 미만. 가격·기간 비율은 국소 3/3 확정 피벗의 조정/상승 0.8~1.2. 관측 조정 저점은 확정 피벗이 아닙니다. 장 마감 G79·G80 원본 구간에서 이력과 선·당일 확정 일봉을 대조해 사전 계산한 결과를 조회합니다. 미수집·불일치는 미판정. 미래 40봉 조건 없음. 과거 550종목의 동일 표본 재현이며 수정주가·기업행위·독립 거래일 달력·OOS·운영 데이터 전수 일치 미검증. 기존 10% 익절/5% 손절/20거래일/비용 0.25%p 성과는 참고만 합니다.</small></details>
    </>}

   </div>
  </details>
  {result&&result.byDay.size>0&&<>
   <div className="g140-union-summary"><strong>{result.w03Failure?'확인된 유형 · ':''}{classified.yes.length.toLocaleString()}{period?'건':'종목'} 일치 / {result.rows.length.toLocaleString()}{period?'건':'종목'}</strong><small>불충족 {classified.no.toLocaleString()} · 미판정 {classified.unknown.length.toLocaleString()} · 조건 적용 전 유형별 건수{w03Audit?' · W03 원천 이력 미판정 '+w03Audit.unknown.size+'건 별도':''}</small><div>{kinds.map(k=><span key={k}>{SEARCH_LABELS[k]} {result.counts[k]===undefined?'미완료':result.counts[k]?.toLocaleString()+'건'}</span>)}</div><small>전 시장 기술지표: {period?(indLoading?'날짜별 검증 조회 중':Array.from(indByDay.values()).filter(x=>x.status==='READY').length+'일 원장 확인 · 나머지는 저장값 또는 미판정'):indLoading?'검증 조회 중':ind.status==='READY'?'원장 검증 완료':ind.status==='FAILED'?'검증 실패 · 기존 저장값만 사용':'미수집 · 기존 저장값만 사용'}{filters.threshold!==null?' · 과거 패턴: '+(tomatoLoading?'조회 중':tomato?'확인':'미확인'):''}</small></div>
   <small>원천 후보는 추가 조건의 불충족·미판정과 무관하게 모두 보존됩니다. {view==='all'?'현재 전체 원천 후보 표시 (추가 조건 미적용).':'현재 추가 조건 판정별 표시.'}</small>{classified.diagnostics.size>0&&<details><summary>추가 필터별 판정 건수</summary>{Array.from(classified.diagnostics,([label,d])=><div key={label}>{label} · 일치 {d.yes} / 불충족 {d.no} / 미판정 {d.unknown}</div>)}</details>}
   <div className="gc-quick-actions">{([['all','전체 후보',classified.all.length],['match','조건 일치',classified.yes.length],['unknown','미판정',classified.unknown.length],['no','불충족',classified.no]] as const).map(([v,label,n])=><button key={v} type="button" className={view===v?'active':''} aria-pressed={view===v} onClick={()=>setView(v)}>{label} {n}건</button>)}</div>
   <div className="r15125-result-tools"><label className="result-quick-search"><input type="search" placeholder="전체 결과에서 종목명·코드 찾기" value={nameQuery} onChange={e=>setNameQuery(e.target.value)}/></label><label className="r15125-result-sort"><span>전체 결과 정렬</span><select value={sort} onChange={e=>setSort(e.target.value)}><option value="amount">거래대금순</option>{period&&<option value="recent">발견일 최신순</option>}<option value="surge">20일 평균 대비 거래대금 증가율순</option><option value="decline">20일 평균 대비 거래대금 감소율순</option><option value="name">종목명순</option></select></label></div>
   {total===0&&<p>{period&&(result.failedDays.length>0||result.partialDays.length>0||result.unlistedDays.length>0)?'확인된 날짜에서 표시할 결과 없음 · 미확인 날짜/유형은 별도':result.w03Failure?'현재 확인된 유형에서 표시할 종목 없음 · W03 결과는 미확인':view==='unknown'?'미판정 종목 없음':view==='no'?'불충족 종목 없음':view==='all'?'원천 후보 없음':'선택 조건에 확인된 일치 종목 없음 · 전체 후보에서 원천 결과 확인'}</p>}
   {renderRows(visible)}
   {total>limit&&<div className="pager"><button type="button" disabled={activePage<=1} onClick={()=>setPage(activePage-1)}>이전</button><span>{activePage} / {Math.ceil(total/limit)}</span><button type="button" disabled={activePage*limit>=total} onClick={()=>setPage(activePage+1)}>다음</button></div>}
  </>}
  <details className="ai-search-help"><summary>연구 및 저장 안내 ⓘ</summary><small>기준일 확정 종가만 사용합니다. 공통 필터는 전체 합집합에 적용하며 미판정은 일치/불충족과 구분합니다. AI 추천 및 수익률 전체 정렬은 단일 기술 검색에서 이용할 수 있습니다. 차트와 가격은 확인된 자료만 표시하며 미확인 기술·AI 근거는 표시하지 않습니다. 장바구니에는 검증된 종가와 원본 기술 신호만 저장하며 독립 유형 라벨은 카드 표시용입니다. 매수 추천이 아닙니다.</small></details>
 </div>
}

