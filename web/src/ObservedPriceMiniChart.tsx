import {observedCandleWindow} from './observed-candles';
import type {PriceCompare} from './price-compare';
export default function ObservedPriceMiniChart({data,baseline,today,day,prior}:{data?:PriceCompare;baseline?:number|null;today:string;day:string;prior?:unknown}){
 const plot=observedCandleWindow(day,baseline,today,prior,data?.day===day?data.mini_path:undefined);
 if(!plot)return <small className="observed-candle-empty">발견 전후 확정 일봉 미확보</small>;
 const title=plot.candles.map(b=>b.t+' 시가 '+b.o+' 고가 '+b.h+' 저가 '+b.l+' 종가 '+b.c).join(' · ');
 return <figure className="observed-price-mini">
  <figcaption><span>발견 전후 일봉</span><small>이전 {plot.before}봉 · 이후 {plot.after}봉 (최대 10)</small></figcaption>
  <svg viewBox="0 0 320 144" role="img" aria-label={title+' · 발견일 '+day+' · 저장된 일봉만 표시'} className="observed-price-plot">
   <line x1="5" x2="315" y1={plot.zeroY} y2={plot.zeroY} stroke="#a4b1c1" strokeDasharray="3 4"/>
   <rect x={plot.discoveryX-9} y="13" width="18" height="92" rx="3" fill="#dce8ff" opacity=".65"/>
   {plot.candles.map(b=>{const color=b.c>=b.o?'#e34055':'#2671e8';return <g key={b.t}>
    <title>{b.t} · 시 {b.o.toLocaleString('ko-KR')} · 고 {b.h.toLocaleString('ko-KR')} · 저 {b.l.toLocaleString('ko-KR')} · 종 {b.c.toLocaleString('ko-KR')}</title>
    <line x1={b.x} x2={b.x} y1={b.wickTop} y2={b.wickBottom} stroke={color} strokeWidth="1.3"/>
    <rect x={b.x-4.5} y={b.top} width="9" height={Math.max(1.3,b.bottom-b.top)} fill={color} rx=".5"/>
   </g>})}
   <path d={`M${plot.discoveryX-4} 6 L${plot.discoveryX+4} 6 L${plot.discoveryX} 12 Z`} fill="#245fe2"/>
   <text x={plot.discoveryX} y="114" textAnchor="middle" fontSize="9" fill="#245fe2">발견</text>
   {plot.dateLabels.map(label=><g key={label.day}>
    <title>{label.day}</title>
    <text x={label.x} y={label.row===0?126:138} textAnchor="middle" fontSize="10" fill={label.discovery?'#245fe2':'#64748b'} fontWeight={label.discovery?600:400}>{label.day.slice(5).replace('-','/')}</text>
   </g>)}
  </svg>
  <div className="observed-price-legend"><span>발견가 기준선</span><span><i className="observed-candle-up"/>양봉</span><span><i className="observed-candle-down"/>음봉</span><span>저장봉 기준</span></div>
  {plot.missing>0&&<small className="price-summary-same-day">이후 미확보 {plot.missing}봉 · 빈 칸 유지</small>}
 </figure>;
}
