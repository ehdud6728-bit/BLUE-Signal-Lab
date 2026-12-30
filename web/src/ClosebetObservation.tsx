import StockCardClassification from './StockCardClassification';
import type {MarketStrength} from './search-market-strength';
import ClosebetMiniChart from './ClosebetMiniChart';
import {useEffect,useRef,useState} from 'react';
import {CLOSEBET_VERSION,CLOSEBET_RAW_VERSION,CLOSEBET_STRUCTURES,type ClosebetStructure,closebetReview,closebetPhase,kstDay,makeClosebetQuery,makeClosebetRawQuery,readClosebetPage,readClosebetRawPage,type ObservationPage} from './closebet-observation';
const labels={BREAKOUT_WATCH:'전일 고가·20일선 상회',REBOUND_WATCH:'회복 여부 관찰',INSUFFICIENT_HISTORY:'차트/20일선 자료 부족'};
const price=(v:number|null)=>v===null?'미확인':v.toLocaleString('ko-KR',{maximumFractionDigits:2})+'원';
const pct=(v:number|null)=>v===null?'미확인':(v>0?'+':'')+v.toFixed(2)+'%';
const time=(v:string)=>new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false});
export default function ClosebetObservation({api,strength=null}:{api:string;strength?:MarketStrength|null}){
 const [structure,setStructure]=useState<ClosebetStructure>('ALL');
 const [scope,setScope]=useState<'candidate'|'raw'|'pattern'>('candidate');
 const [q,setQ]=useState(''),[min,setMin]=useState('300'),[data,setData]=useState<ObservationPage|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[filter,setFilter]=useState('all'),[capturedAt,setCapturedAt]=useState(''),[query,setQuery]=useState<{q:string;min:number;scope:'candidate'|'raw'|'pattern';structure:ClosebetStructure}>({q:'',min:300,scope:'candidate',structure:'ALL'});
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 async function search(page:number,criteria:{q:string;min:number;scope:'candidate'|'raw'|'pattern';structure:ClosebetStructure}){
  if(controller.current)return;
  const abort=new AbortController();controller.current=abort;setBusy(true);setError('');setData(null);setCapturedAt('');
  try{
   const day=kstDay(new Date()),u=criteria.scope!=='pattern'?makeClosebetRawQuery(api,day,criteria.q,criteria.min,page,criteria.structure,criteria.scope==='candidate'?'RESEARCH':'ALL'):makeClosebetQuery(api,day,criteria.q,criteria.min,page);
   const res=await fetch(u,{credentials:'include',cache:'no-store',signal:abort.signal});
   if(!res.ok)throw Error('검색 요청 실패 ('+res.status+')');
   const raw:unknown=await res.json(),now=new Date();
   const result=criteria.scope!=='pattern'?readClosebetRawPage(raw,day,page,now,criteria.min,criteria.structure,criteria.scope==='candidate'?'RESEARCH':'ALL'):readClosebetPage(raw,day,page,now,criteria.min);
   if(!abort.signal.aborted){setData(result);setQuery(criteria);setCapturedAt(now.toISOString());}
  }catch(e){if(!abort.signal.aborted)setError(e instanceof Error?e.message:'검색 실패');}
  finally{controller.current=null;if(!abort.signal.aborted)setBusy(false);}
 }
 function save(){
  if(!data||!['KIS_PROVISIONAL_PATTERNS','KIS_CLOSEBET_OBSERVATION'].includes(data.status))return;
  const blob=new Blob([JSON.stringify({version:query.scope!=='pattern'?CLOSEBET_RAW_VERSION:CLOSEBET_VERSION,purpose:'RESEARCH_ONLY',captured_at_utc:capturedAt,query,data},null,2)],{type:'application/json'});
  const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download='closebet-'+data.day+'-page'+data.page+'-'+capturedAt.replace(/[:.]/g,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
 }
 const rows=data?.rows.filter(r=>query.scope==='candidate'||filter==='all'||r.kind===filter)??[];
 return <section className="rc-section">
  <h2>종가베팅 후보 관찰 · 연구용</h2>
  <small>기술 후보 자동 선별 · 가격 구조와 현재 분류 참고 · 연구용, 매수 추천 아님.</small>
  <p className="rc-note">14:50 / 15:20 등 원하는 시각에 직접 검색하고 관찰본을 저장하세요. 자동 수집·주문은 하지 않습니다. 종가 확정 이후에는 장중 조회가 종료됩니다. 거래대금 300억 기본값과 15분 경과 표시는 탐색 편의용이며 검증된 매매 조건이 아닙니다.</p>
  <form onSubmit={e=>{e.preventDefault();void search(1,{q:q.trim(),min:Number(min),scope,structure:scope==='raw'?structure:'ALL'});}}>
   <div className="rc-filter"><label>검색 범위<select value={scope} disabled={busy} onChange={e=>{setScope(e.target.value as typeof scope);setData(null);setError('');}}><option value="candidate">기술 후보 자동 선별 (연구용)</option><option value="raw">저장 시세 전체 (대조군)</option><option value="pattern">기존 게시 패턴만</option></select></label><label>종목명 / 코드 (선택)<input value={q} maxLength={50} onChange={e=>setQ(e.target.value)} disabled={busy}/></label><label>최소 누적 거래대금 (억원)<input type="number" min={100} max={50000} step={1} required value={min} onChange={e=>setMin(e.target.value)} disabled={busy}/></label></div>
   {scope!=='pattern'&&<div className="rc-filter">{scope==='raw'&&<label>가격 구조 (전체 관측 대상)<select value={structure} disabled={busy} onChange={e=>setStructure(e.target.value as ClosebetStructure)}>{Object.entries(CLOSEBET_STRUCTURES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}<button type="button" className="rc-action" disabled={busy} onClick={()=>setMin('500')}>강의 참고 500억 설정</button></div>}
  {scope==='candidate'&&<p className="rc-note">양봉·전일 고가 상회·20일선 상회·직전 20봉 하루 평균 거래대금 이상에 더해 20봉 고가 돌파 또는 전일 20일선 아래/같음에서 회복한 종목만 선별합니다. 장중 15분 이내 수신, 마감 후 복기 전용. 후보는 상대 거래대금 순이며 성과 순위가 아닙니다.</p>}
   <button type="submit" className="rc-action"  disabled={busy}>{busy?'저장 자료 조회 중…':'후보 검색'}</button>
  </form>
  {error&&<p role="alert" className="rc-note">{error} · 이전 결과를 사용하지 않습니다.</p>}
  {data?.status==='NOT_PUBLISHED'&&<p role="status">오늘 게시된 잠정 자료 없음. 후보가 0개라는 뜻은 아닙니다.</p>}
  {data?.status==='VERIFIED_EOD_AVAILABLE'&&<p role="status">확정 일봉이 게시되어 장중 조회가 종료됐습니다. 장중 후보를 종가 자료로 소급 생성하지 않습니다.</p>}
  {data&&(data.status==='KIS_PROVISIONAL_PATTERNS'||data.status==='KIS_CLOSEBET_OBSERVATION')&&<>
   {data.status==='KIS_CLOSEBET_OBSERVATION'?<div className="rc-note" role="status">
    <strong>유효 관측 {data.observedCount} / 이전 확정 {data.referenceCount??'미확인'}종목 {data.referenceCount?('('+((data.observedCount??0)/data.referenceCount*100).toFixed(1)+'%)'):''}</strong>
    {query.scope==='candidate'&&<><strong>자동 선별 {data.total}개</strong><p>거래대금·선택조건 {data.screenedCount}개 → 가격·시각 조건 {data.priceGateCount}개 → 이력 부족 {data.historyMissingCount}개 제외{data.candidateStatus==='OK'?(' · 이력 확인 후 조건 미충족 '+((data.priceGateCount??0)-(data.historyMissingCount??0)-data.total)+'개'):''}</p>{data.candidateStatus==='LIMIT_EXCEEDED'&&<p role="alert">가격 조건 일치 {data.priceGateCount}개로 조회 한도 {data.candidateLimit}개 초과. 거래대금 또는 종목 조건을 좁혀 다시 조회하세요. 후보 0개라는 뜻이 아닙니다.</p>}</>}
    <p>가격 구조: {CLOSEBET_STRUCTURES[query.structure]} · 거래대금 {query.min}억 이상</p><p>저장 대조 {data.rawCount}개 · 거래대금 확인 {data.turnoverCount}개 · 조건 일치 {data.total}개 · {data.page}페이지</p>
    <p>{data.quotePolicy==='POST_CLOSE_DAILY_ONLY'?'마감 이후 정확일 일봉 잠정 관측만':'장중 최대 90분 이내 관측만'} · {data.oldestAt&&data.latestAt?time(data.oldestAt)+' ~ '+time(data.latestAt):'유효 관측 없음'}</p>
    <p>이전 확정일 {data.referenceDay??'미확인'} · 조회 {time(capturedAt)}</p><small>분모는 이전 확정일 감사된 거래 종목입니다. 종목별 관측 시각이 다르며 전체 시장 순위가 아닙니다. 미게시 기술 패턴도 포함 · 데이터 부족/거래대금 미확인 종목은 제외.</small>
   </div>:<p className="rc-note">게시 시각 {time(data.scanAt!)} · 이전 확정일 {data.referenceDay} · 조회 {time(capturedAt)}<br/>게시 후보 {data.matchedCount}개 / 원천 관측 {data.observedCount}개 · 거래대금 조건 일치 {data.total}개 · {data.page}페이지 (종목코드 순, 페이지별 별도 스냅샷)</p>}
   {query.scope!=='candidate'&&<div className="rc-filter"><label>현재 페이지 분류<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">전체</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>}
   {!rows.length&&data.candidateStatus!=='LIMIT_EXCEEDED'&&<p role="status">조건에 맞는 유효 관측이 없습니다. 전시장 후보가 0개라는 뜻은 아닙니다.</p>}
   {rows.map(r=>{const review=closebetReview(r,data.day),phase=closebetPhase(r,data.day);return <article key={r.code} className="rc-profit-row">
    <strong>{r.name===r.code?r.code+' · 종목명 미확인':r.name+' ('+r.code+')'}</strong><small>{r.candidateKind==='BREAKOUT20'?'20봉 고가 돌파형 · 거래대금 증가':r.candidateKind==='RECOVER_MA20'?'20일선 회복형 · 거래대금 증가':labels[r.kind]} · {review.isPostClose?'마감 후 일봉 수신':'장중 시세 수신'} {time(r.observedAt)}{!review.isPostClose&&r.stale?' · 조회 당시 15분 초과':''}</small>
    {review.isPostClose&&<p className="rc-note">마감 후 복기 전용 · 당일 종가 진입 근거로 사용 불가</p>}
    <ClosebetMiniChart r={r} postClose={review.isPostClose}/>
    <div className="rc-note"><strong>개별 가격 위험 및 파동 구조</strong><p>{phase.label}{phase.impulseDay?' · 선행 급등 '+phase.impulseDay+' '+pct(phase.impulsePct)+' · '+phase.age+'관측봉 경과':''}</p>
    {phase.impulseDay&&<><p>직전 급등 이후 종가 고점 {price(phase.priorPeak)} / 거리 {pct(phase.priorPeakDistance)}</p><p>조정 구간 저가 {price(phase.pullLow)} · 급등일 시가 {price(phase.impulseOpen)} · 급등일 저가 {price(phase.impulseLow)}</p></>}
    <p>당일 범위 저가 {price(phase.signalLow)} · {r.candle?.upperLongerThanBody===true?'몸통보다 긴 윗꼬리 관측':r.candle?'긴 윗꼬리 미관측':'꼬리 자료 부족'}</p>
    <small>선행 8관측봉 중 +10% 급등은 탐색 정의입니다. 이 가격들은 수평 관찰 기준이며 자동 손절·매수 기준이나 실제 매물대가 아닙니다. 종목 공시 위험·거래정지·기업행위는 미검증.</small></div>
    <div className="rc-note"><strong>업종·테마 및 수급 확인</strong><StockCardClassification code={r.code} name={r.name} day={data.day} strength={strength}/><small>위 분류/현재 강세는 참고이며 종목 관측 시각의 섹터 강세나 대장주 판정이 아닙니다. 종목 기관·외국인 순매수 및 시장 내 순위, 재료와 실제 매물대는 미확인입니다. 미확인은 순매도 또는 안전 판정이 아닙니다.</small></div><div className="rc-note"><strong>{review.strength} · {review.pullback}</strong><p>{review.candle}</p><p>{review.assessment}</p><p>{review.priceStructure}</p><p>{review.relativeHigh}</p><p>{review.liquidity}</p><p><strong>다음 확인:</strong> {review.nextCheck}</p><small>{review.missing}</small></div><div className="rc-note"><strong>강의 조건 대조 · 적합 판정 아님</strong>{review.sourceChecks.map(c=><div key={c.name}><b>{c.name}</b><p>{c.evidence}</p><small>{c.missing}</small></div>)}<small>출처: 260928 종베정리특강 2~5쪽, 2026년 기법별 총정리 14쪽. 500억은 유형별 참고 값이며 공통 필수 조건이 아닙니다.</small></div>
    <div className="rc-metrics"><div><span>관측가</span><b>{price(r.price)}</b></div><div><span>전일 대비</span><b>{pct(r.changePct)}</b></div><div><span>누적 거래대금</span><b>{r.turnoverEok?.toLocaleString('ko-KR',{maximumFractionDigits:1})??'미확인'}억</b></div></div>
    <details><summary>상세 수치 및 비교 가격</summary><dl className="rc-detail"><dt>전일 고가 / 관측가 기준 거리</dt><dd>{price(r.prevHigh)} / {pct(r.prevHighDistancePct)}</dd><dt>직전 20봉 고가 / 거리</dt><dd>{price(r.prior20High)} / {pct(r.prior20HighDistancePct)}</dd><dt>직전 20봉 저가</dt><dd>{price(r.prior20Low)}</dd><dt>당일 고가 대비 관측가</dt><dd>{pct(r.highPullbackPct)}</dd><dt>당일 범위 내 가격 위치 (0~100%)</dt><dd>{r.closePositionPct===null?'미확인':r.closePositionPct.toFixed(1)+'%'}</dd><dt>{query.scope!=='pattern'?'관측 20일선 / 역배열':'게시 20일선 / 20·40·60 역배열'}</dt><dd>{price(r.ma20)} / {r.inverse===null?'미확인':r.inverse?'역배열':'역배열 아님'}</dd><dt>{query.scope!=='pattern'?'직전 20봉 평균 대비 거래대금 / 저장 이력':'게시 거래대금 비율 / 차트 봉 수'}</dt><dd>{r.amountRatio20===null?'미확인':r.amountRatio20.toFixed(2)+'배'} / {r.historyBars}봉</dd>{r.candle&&<><dt>당일 시가 갭 / 몸통 변동률</dt><dd>{pct(r.candle.gapPct)} / {pct(r.candle.bodyPct)}</dd><dt>윗꼬리 / 아래꼬리 (전체 봉 길이 대비)</dt><dd>{r.candle.upperWickShare===null?'미확인':r.candle.upperWickShare.toFixed(1)+'%'} / {r.candle.lowerWickShare===null?'미확인':r.candle.lowerWickShare.toFixed(1)+'%'}</dd><dt>직전 20봉 고가 구조</dt><dd>{{ABOVE:'상회 유지',REJECTED:'돌파 후 밀림',NOT_ABOVE:'미돌파',UNKNOWN:'미확인'}[r.candle.priorHighState]}</dd></>}<dt>기관·외국인 수급 / 시황·재료 / 실제 매물대</dt><dd>미확인 / 미확인 / 미확인</dd></dl>
    <small>{query.scope!=='pattern'?'장기 바닥권·신고가·기간조정·주도 테마 미평가':('기존 잠정 패턴: '+(r.signals.join(', ')||'없음'))} · 고저점은 관찰 기준이며 매물대·손절가·목표가가 아닙니다.</small></details>
   </article>})}
   <div className="rc-filter"><button type="button" className="rc-action" disabled={busy||data.page<=1} onClick={()=>void search(data.page-1,query)}>이전 페이지 조회</button><button type="button" className="rc-action" disabled={busy||data.page*10>=data.total||data.page>=1000} onClick={()=>void search(data.page+1,query)}>다음 페이지 조회</button><button type="button" className="rc-action" onClick={save}>현재 페이지 관찰본 저장 (JSON)</button></div>
   <small>저장은 표시 필터와 관계없이 현재 페이지 전부를 포함합니다. 저장 시세 모드는 페이지마다 독립 조회이며 20봉은 저장 감사일 기준(거래일 완전성 미검증)입니다. 확정 종가 이후 D+1·3·5·10·15·20 경로는 별도 연구 대상입니다. 익일 강제 매도 또는 한 달 자동 보유 조건이 아닙니다.</small>
  </>}
 </section>;
}

