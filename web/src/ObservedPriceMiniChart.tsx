import {observedPricePlot} from './observed-extremes';
import type {PriceCompare} from './price-compare';
const colors={prior:'#64748b',baseline:'#64748b',high:'#c44b3c',low:'#296ab9',latest:'#173655'};
const labels={prior:'발견 전 종가',baseline:'발견가',high:'관측 최고가',low:'관측 최저가',latest:'최근 확인가'};
export default function ObservedPriceMiniChart({data,baseline,today,prior}:{data?:PriceCompare;baseline?:number|null;today:string;prior?:unknown}){
 const plot=observedPricePlot(data,baseline,today,prior);
 if(!plot)return null;
 const hasPrior=plot.firstDay!==plot.discoveryDay;
 const title=plot.points.map(p=>labels[p.kind]+' '+p.day+' '+p.price.toLocaleString('ko-KR')+'원').join(' · ');
 return <figure className="observed-price-mini">
  <figcaption><span>{hasPrior?'발견 전후 가격 관찰':'발견 이후 관측 가격'}</span><small>{hasPrior?'발견 전 종가 · 이후 관측점':'일봉 경로 아님'}</small></figcaption>
  <svg viewBox="0 0 320 91" role="img" aria-label={title+(plot.sameDay?' · 수직선은 동일일 관측 범위, 장중 순서 미확인':' · 점선은 관측값 연결')} className="observed-price-plot">
   <line x1="10" x2="310" y1={plot.zeroY} y2={plot.zeroY} stroke="#a4b1c1" strokeDasharray="3 4"/>
   {plot.segments.map(({from,to})=><line key={from.day+'-'+to.day} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#7790ac" strokeWidth="1.7" strokeDasharray={to.day<=plot.discoveryDay?undefined:'4 4'}/>)}
   {plot.ranges.map(r=><g key={r.day}><line x1={r.x} x2={r.x} y1={r.top} y2={r.bottom} stroke="#a4b1c1" strokeWidth="2" strokeLinecap="round"/></g>)}
   {hasPrior&&<line x1={plot.discoveryX} x2={plot.discoveryX} y1="5" y2="76" stroke="#a4b1c1" strokeDasharray="2 3"/>}
   {plot.points.map(p=><g key={p.kind+'-'+p.day}><title>{labels[p.kind]} · {p.day} · {p.price.toLocaleString('ko-KR')}원 · {p.ret>0?'+':''}{p.ret.toFixed(2)}%</title>
    {p.kind==='latest'?<circle cx={p.x} cy={p.y} r="5.5" stroke={colors.latest} strokeWidth="1.6" fill="none"/>:
     <circle cx={p.x} cy={p.y} r={p.kind==='prior'?2.5:p.kind==='baseline'?4:4} fill={colors[p.kind]} stroke="#f4f8ff" strokeWidth="1"/>}
   </g>)}
   <text x="10" y="87" fontSize="10" fill="#64748b">{plot.firstDay.slice(5)} {hasPrior?'시작':'발견'}</text>
   {hasPrior&&<text x={Math.min(253,Math.max(67,plot.discoveryX))} y="8" fontSize="9" textAnchor="middle" fill="#64748b">발견 {plot.discoveryDay.slice(5)}</text>}
   <text x="310" y="87" textAnchor="end" fontSize="10" fill="#64748b">{plot.lastDay.slice(5)} {plot.lastDay===plot.discoveryDay?'발견':'관측'}</text>
  </svg>
  <div className="observed-price-legend"><span>회색 점선 0% 기준</span><span><i className="observed-high-dot"/>최고</span><span><i className="observed-low-dot"/>최저</span><span><i className="observed-latest-dot"/>최근</span></div>
  {plot.sameDay&&<small className="price-summary-same-day">수직선: 동일일 관측 범위 · 장중 순서 미확인</small>}
 </figure>;
}
