import {observedCandleWindow} from './observed-candles';
import type {PriceCompare} from './price-compare';
export default function ObservedPriceMiniChart({data,baseline,today,day,prior}:{data?:PriceCompare;baseline?:number|null;today:string;day:string;prior?:unknown}){
 const plot=observedCandleWindow(day,baseline,today,prior,data?.day===day?data.mini_path:undefined,data,data?.day===day?data.repeat_mini_path:undefined);
 if(!plot)return <small className="observed-candle-empty">발견 전후 확정 일봉 미확보</small>;
 const marker=plot.marker;
 const title=plot.candles.map(b=>b.t+' 시가 '+b.o+' 고가 '+b.h+' 저가 '+b.l+' 종가 '+b.c).join(' · ');
 return <figure className="observed-price-mini">
  <figcaption><span>{plot.repeatHits.length?'반복 검색 · 한 달 일봉':'발견 전후 일봉'}</span><small>{plot.repeatHits.length?`확인된 검색 ${plot.repeatHits.length}회`:`이전 ${plot.before}봉 · 이후 ${plot.after}봉 (최대 10)`}</small></figcaption>
  <svg viewBox={`0 0 ${plot.viewWidth} 144`} role="img" aria-label={title+' · 발견일 '+day+' · 저장 일봉과 별도 최신 관측'} className="observed-price-plot">
   <line x1="5" x2={plot.viewWidth-5} y1={plot.zeroY} y2={plot.zeroY} stroke="#a4b1c1" strokeDasharray="3 4"/>
   <rect x={plot.discoveryX-plot.bodyWidth} y="13" width={plot.bodyWidth*2} height="92" rx="3" fill="#dce8ff" opacity=".65"/>
   {plot.repeatHits.filter(h=>!h.selected).map(h=><g key={h.day}><title>{h.day} · 검색 {h.index}회차 · {h.price.toLocaleString('ko-KR')}원 · {h.signals.join(', ')}</title><line x1={h.x} x2={h.x} y1="13" y2="105" stroke="#bb8619" strokeDasharray="2 3" opacity=".8"/><circle cx={h.x} cy="8" r="3" fill="#bb8619"/></g>)}
   {plot.candles.map(b=>{const color=b.c>=b.o?'#e34055':'#2671e8';return <g key={b.t}>
    <title>{b.t} · 시 {b.o.toLocaleString('ko-KR')} · 고 {b.h.toLocaleString('ko-KR')} · 저 {b.l.toLocaleString('ko-KR')} · 종 {b.c.toLocaleString('ko-KR')}</title>
    <line x1={b.x} x2={b.x} y1={b.wickTop} y2={b.wickBottom} stroke={color} strokeWidth="1.3"/>
    <rect x={b.x-plot.bodyWidth/2} y={b.top} width={plot.bodyWidth} height={Math.max(1.3,b.bottom-b.top)} fill={color} rx=".5"/>
   </g>})}
   {marker&&<g>
    <title>{marker.day} · {marker.quote?'KIS 저장 시세 (잠정)':'확정 종가'} · {marker.price.toLocaleString('ko-KR')}원{marker.at?' · '+marker.at:''}</title>
    {marker.detached&&<line x1={plot.boundary} x2={plot.boundary} y1="13" y2="104" stroke="#a4b1c1" strokeDasharray="2 4"/>}
    {marker.provisional&&<g stroke={marker.provisional.c>=marker.provisional.o?'#e34055':'#2671e8'} strokeWidth="1.4" strokeDasharray="2 2">
     <line x1={marker.x} x2={marker.x} y1={marker.provisional.wickTop} y2={marker.provisional.wickBottom}/>
     <rect x={marker.x-4.5} y={marker.provisional.top} width="9" height={Math.max(1.3,marker.provisional.bottom-marker.provisional.top)} fill="none"/>
    </g>}
    <circle cx={marker.x} cy={marker.y} r="3.8" fill="#d97706" stroke="#fff" strokeWidth="1"/>
    {marker.detached&&<><text x={marker.x} y="114" fontSize="9" textAnchor="middle" fill="#b56b08">{marker.quote?'잠정':'최근'}</text><text x={marker.x} y="138" fontSize="10" textAnchor="middle" fill="#64748b">{marker.day.slice(5).replace('-','/')}</text></>}
   </g>}
   <path d={`M${plot.discoveryX-4} 6 L${plot.discoveryX+4} 6 L${plot.discoveryX} 12 Z`} fill="#245fe2"/>
   <text x={plot.discoveryX} y="114" textAnchor="middle" fontSize="9" fill="#245fe2">발견</text>
   {plot.dateLabels.map(label=><g key={label.day}>
    <title>{label.day}</title>
    <text x={label.x} y={label.row===0?126:138} textAnchor="middle" fontSize="10" fill={label.discovery?'#245fe2':'#64748b'} fontWeight={label.discovery?600:400}>{label.day.slice(5).replace('-','/')}</text>
   </g>)}
  </svg>
  <div className="observed-price-legend"><span>발견가 기준선</span><span><i className="observed-candle-up"/>양봉</span><span><i className="observed-candle-down"/>음봉</span><span>저장봉 기준</span>{plot.repeatHits.length>0&&<span>● 골드: 다른 검색일 · 파랑: 선택일</span>}{marker&&<span>● 최근 확인가{marker.provisional?' · 점선 잠정봉':''}</span>}</div>
  {marker&&<small className="price-summary-same-day">{marker.day} {marker.price.toLocaleString('ko-KR')}원 · {marker.quote?'KIS 저장 잠정 시세':'확정 종가'}{marker.at?' · 수신 '+new Date(marker.at).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}):''}{marker.detached?' · 별도 관측 (연속봉 아님)':''}</small>}
  {plot.missing>0&&<small className="price-summary-same-day">{plot.repeatHits.length?'기간 내':'이후'} 미확보 {plot.missing}봉 · 빈 칸 유지</small>}
  {plot.repeatHits.length>0&&<details className="repeat-mini-history" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}><summary>검색 이력 {plot.repeatHits.length}회 · {plot.repeatStart}~{plot.repeatEnd}</summary>
   {plot.repeatHits.map(h=><div key={h.day} className={h.selected?'repeat-mini-selected':''}><span>{h.index}. {h.day}{h.selected?' · 선택일':''}</span><strong>{h.price.toLocaleString('ko-KR')}원</strong><small>{h.signals.join(' · ')}</small></div>)}
   <small>저장된 확정 패턴 일치 기록만 표시 · 현재 검색 필터와 같지 않을 수 있음 · 누락일의 검색 여부 미확인</small>
  </details>}
 </figure>;
}
