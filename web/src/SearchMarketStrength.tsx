import {useEffect,useState} from 'react';
import {marketStrength,reportedMarketTheme,type MarketStrength} from './search-market-strength';
const todayKst=()=>new Date(Date.now()+32400000).toISOString().slice(0,10);
const fmt=(n:number)=> (n>0?'+':'')+n.toFixed(2);
export function useSearchMarketStrength(api:string,active:boolean,busy:boolean){
 const [snapshot,setSnapshot]=useState<MarketStrength|null>(null),[loading,setLoading]=useState(false),[revision,setRevision]=useState(0);
 const today=todayKst();
 useEffect(()=>{
  if(!active||busy)return;
  const c=new AbortController();
  setLoading(true);setSnapshot(null);
  fetch(api+'/api/research/market-rotation',{credentials:'include',cache:'no-store',signal:c.signal})
   .then(r=>{if(!r.ok)throw Error('MARKET_UNAVAILABLE');return r.json();})
   .then(p=>{if(!c.signal.aborted)setSnapshot(marketStrength(p,todayKst(),Date.now()));})
   .catch(()=>{if(!c.signal.aborted)setSnapshot(null);})
   .finally(()=>{if(!c.signal.aborted)setLoading(false);});
  return ()=>c.abort();
 },[api,active,busy,revision,today]);
 return {snapshot:snapshot?.receiptDay===today?snapshot:null,loading,refresh:()=>setRevision(x=>x+1)};
}
export default function SearchMarketStrength({view}:{view:ReturnType<typeof useSearchMarketStrength>}){
 const s=view.snapshot,news=reportedMarketTheme(todayKst(),Date.now());
 return <div className="stock-classification search-market-strength">
  <div className="stock-classification-line"><strong>현재 시장 강세 관측</strong><button type="button" className="filter-toggle" disabled={view.loading} onClick={view.refresh}>새로고침</button></div>
  {news&&<div className="stock-classification-line"><span className="stock-classification-tag stock-strength-tag">{news.label}</span><small>당일 보도 · <a href={news.url} target="_blank" rel="noreferrer">{news.source}</a></small></div>}
  {view.loading?<small>시장 자료 조회 중…</small>:!s?<small>오늘 수신한 시장 자료 미확인</small>:<>
   <small>{new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(s.observedAt))} 수신 · 실제 거래일 미확인{s.partial?' · 일부 응답':''}</small>
   <div className="stock-classification-line"><small>시장 지수 참고</small>{s.indexes.map(x=><span key={x.market} className="stock-classification-tag">{x.market} {fmt(x.change)}%</span>)}</div>
   {s.rows.length===0?<small>양의 등락률 및 시장 초과 조건을 동시에 충족한 지수 없음</small>:['KOSPI','KOSDAQ'].map(m=><div className="stock-classification-line" key={m}><small>{m}</small>{s.rows.filter(x=>x.market===m).map(x=><span key={x.code} className="stock-classification-tag stock-strength-tag">{x.name} {fmt(x.change)}%</span>)}</div>)}
   <small>수신된 지수 중 시장 초과강도 상위 3개씩 · 시장 테마 전체 순위 아님</small>
  </>}
  <small>검색일과 별개인 현재 참고 · 매매 추천이나 향후 상승 확률이 아닙니다.</small>
 </div>;
}
