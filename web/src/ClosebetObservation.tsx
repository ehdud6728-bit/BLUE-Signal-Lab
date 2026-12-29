import {useEffect,useRef,useState} from 'react';
import {CLOSEBET_VERSION,kstDay,makeClosebetQuery,readClosebetPage,type ObservationPage} from './closebet-observation';
const labels={BREAKOUT_WATCH:'전일 고가·20일선 상회',REBOUND_WATCH:'회복 여부 관찰',INSUFFICIENT_HISTORY:'차트/20일선 자료 부족'};
const price=(v:number|null)=>v===null?'미확인':v.toLocaleString('ko-KR',{maximumFractionDigits:2})+'원';
const pct=(v:number|null)=>v===null?'미확인':(v>0?'+':'')+v.toFixed(2)+'%';
const time=(v:string)=>new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false});
export default function ClosebetObservation({api}:{api:string}){
 const [q,setQ]=useState(''),[min,setMin]=useState('300'),[data,setData]=useState<ObservationPage|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[filter,setFilter]=useState('all'),[capturedAt,setCapturedAt]=useState(''),[query,setQuery]=useState({q:'',min:300});
 const controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 async function search(page:number,criteria:{q:string;min:number}){
  if(controller.current)return;
  const abort=new AbortController();controller.current=abort;setBusy(true);setError('');setData(null);setCapturedAt('');
  try{
   const day=kstDay(new Date()),u=makeClosebetQuery(api,day,criteria.q,criteria.min,page);
   const res=await fetch(u,{credentials:'include',cache:'no-store',signal:abort.signal});
   if(!res.ok)throw Error('검색 요청 실패 ('+res.status+')');
   const raw:unknown=await res.json(),now=new Date();
   const result=readClosebetPage(raw,day,page,now,criteria.min);
   if(!abort.signal.aborted){setData(result);setQuery(criteria);setCapturedAt(now.toISOString());}
  }catch(e){if(!abort.signal.aborted)setError(e instanceof Error?e.message:'검색 실패');}
  finally{controller.current=null;if(!abort.signal.aborted)setBusy(false);}
 }
 function save(){
  if(!data||data.status!=='KIS_PROVISIONAL_PATTERNS')return;
  const blob=new Blob([JSON.stringify({version:CLOSEBET_VERSION,purpose:'RESEARCH_ONLY',captured_at_utc:capturedAt,query,data},null,2)],{type:'application/json'});
  const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download='closebet-'+data.day+'-page'+data.page+'-'+capturedAt.replace(/[:.]/g,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
 }
 const rows=data?.rows.filter(r=>filter==='all'||r.kind===filter)??[];
 return <section className="rc-section">
  <h2>종가베팅 후보 관찰 · 연구용</h2>
  <small>기존 게시 장중 검색 후보만 조회 · 전시장 거래대금 순위/매수 추천이 아닙니다.</small>
  <p className="rc-note">14:50 / 15:20 등 원하는 시각에 직접 검색하고 관찰본을 저장하세요. 자동 수집·주문은 하지 않습니다. 종가 확정 이후에는 장중 조회가 종료됩니다. 거래대금 300억 기본값과 15분 경과 표시는 탐색 편의용이며 검증된 매매 조건이 아닙니다.</p>
  <form onSubmit={e=>{e.preventDefault();void search(1,{q:q.trim(),min:Number(min)});}}>
   <div className="rc-filter"><label>종목명 / 코드 (선택)<input value={q} maxLength={50} onChange={e=>setQ(e.target.value)} disabled={busy}/></label><label>최소 누적 거래대금 (억원)<input type="number" min={100} max={50000} step={1} required value={min} onChange={e=>setMin(e.target.value)} disabled={busy}/></label></div>
   <button type="submit" className="rc-action" disabled={busy}>{busy?'게시 자료 조회 중…':'후보 검색'}</button>
  </form>
  {error&&<p role="alert" className="rc-note">{error} · 이전 결과를 사용하지 않습니다.</p>}
  {data?.status==='NOT_PUBLISHED'&&<p role="status">오늘 게시된 잠정 자료 없음. 후보가 0개라는 뜻은 아닙니다.</p>}
  {data?.status==='VERIFIED_EOD_AVAILABLE'&&<p role="status">확정 일봉이 게시되어 장중 조회가 종료됐습니다. 장중 후보를 종가 자료로 소급 생성하지 않습니다.</p>}
  {data?.status==='KIS_PROVISIONAL_PATTERNS'&&<>
   <p className="rc-note">게시 시각 {time(data.scanAt!)} · 이전 확정일 {data.referenceDay} · 조회 {time(capturedAt)}<br/>게시 후보 {data.matchedCount}개 / 원천 관측 {data.observedCount}개 · 거래대금 조건 일치 {data.total}개 · {data.page}페이지 (종목코드 순, 페이지별 별도 스냅샷)</p>
   <div className="rc-filter"><label>현재 페이지 분류<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">전체</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
   {!rows.length&&<p role="status">이 페이지에서 표시할 후보가 없습니다.</p>}
   {rows.map(r=><article key={r.code} className="rc-profit-row">
    <strong>{r.name} ({r.code})</strong><small>{labels[r.kind]} · 시세 {time(r.observedAt)}{r.stale?' · 조회 당시 15분 초과':''}</small>
    <div className="rc-metrics"><div><span>관측가</span><b>{price(r.price)}</b></div><div><span>전일 대비</span><b>{pct(r.changePct)}</b></div><div><span>누적 거래대금</span><b>{r.turnoverEok?.toLocaleString('ko-KR',{maximumFractionDigits:1})??'미확인'}억</b></div></div>
    <dl className="rc-detail"><dt>전일 고가 / 관측가 기준 거리</dt><dd>{price(r.prevHigh)} / {pct(r.prevHighDistancePct)}</dd><dt>직전 20봉 고가 / 거리</dt><dd>{price(r.prior20High)} / {pct(r.prior20HighDistancePct)}</dd><dt>직전 20봉 저가</dt><dd>{price(r.prior20Low)}</dd><dt>당일 고가 대비 관측가</dt><dd>{pct(r.highPullbackPct)}</dd><dt>당일 범위 내 가격 위치 (0~100%)</dt><dd>{r.closePositionPct===null?'미확인':r.closePositionPct.toFixed(1)+'%'}</dd><dt>게시 20일선 / 20·40·60 역배열</dt><dd>{price(r.ma20)} / {r.inverse===null?'미확인':r.inverse?'역배열':'역배열 아님'}</dd><dt>게시 거래대금 비율 / 차트 봉 수</dt><dd>{r.amountRatio20===null?'미확인':r.amountRatio20.toFixed(2)+'배'} / {r.historyBars}봉</dd><dt>기관·외국인 수급 / 시황·재료 / 실제 매물대</dt><dd>미확인 / 미확인 / 미확인</dd></dl>
    <small>기존 잠정 패턴: {r.signals.join(', ')||'없음'} · 고저점은 관찰 기준이며 매물대·손절가·목표가가 아닙니다.</small>
   </article>)}
   <div className="rc-filter"><button type="button" className="rc-action" disabled={busy||data.page<=1} onClick={()=>void search(data.page-1,query)}>이전 페이지 조회</button><button type="button" className="rc-action" disabled={busy||data.page*10>=data.total||data.page>=1000} onClick={()=>void search(data.page+1,query)}>다음 페이지 조회</button><button type="button" className="rc-action" onClick={save}>현재 페이지 관찰본 저장 (JSON)</button></div>
   <small>저장은 표시 필터와 관계없이 현재 페이지 전부를 포함합니다. D0 확정 종가·D+1 성과는 별도 연구 대상입니다.</small>
  </>}
 </section>;
}
