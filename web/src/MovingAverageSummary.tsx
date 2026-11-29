import {movingAverageSummary,formatMAGap} from './moving-average-summary';
import './moving-average-summary.css';
export default function MovingAverageSummary({price,extras,provisional=false}:{price:unknown;extras?:Record<string,unknown>;provisional?:boolean}){
 const s=movingAverageSummary(price,extras);
 const tone=(a:string)=>a==='정배열'?'ma-up':a==='역배열'?'ma-down':'';
 if(!s.known)return <div className="ma-compact"><small>이평 배열 · 미확인 (저장된 이평값 없음)</small></div>;
 return <div className="ma-compact" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
  <div className="ma-compact-head"><strong>이평 배열</strong><small>{provisional?'검색 시점 KIS 잠정':'검색일 종가 기준'} · {s.known}/5</small></div>
  <div className="ma-compact-states"><span className={tone(s.mid)}>중기 {s.mid}</span><span className={tone(s.long)}>장기 {s.long}</span>{s.all==='정배열'||s.all==='역배열'?<span className={tone(s.all)}>전체 {s.all}</span>:null}</div>
  <div className="ma-compact-order" aria-label="가격이 높은 순서로 표시된 이동평균선과 검색 시점 주가">
   {s.groups.map((g,i)=><span key={g.value} className="ma-compact-group">{i>0&&<small>&gt;</small>}{g.labels.map((x,j)=><span key={x.label} className="ma-compact-member">{j>0&&<small>=</small>}<span className={x.isPrice?'ma-price':'ma-period'}>{x.label}</span></span>)}</span>)}
  </div>
  <div className="ma-compact-gaps">{s.lines.map(l=><div key={l.period} className="ma-compact-gap"><small>{l.period}일</small><b className={l.gap===null?'':l.gap>0?'ma-up':l.gap<0?'ma-down':''}>{formatMAGap(l.gap)}</b></div>)}</div>
  <details><summary>이평선 가격 · 배열 기준</summary><small>중기: 20·40·60일 / 장기: 60·112·224일. 큰 가격부터 표시하며 동일값은 =. 괴리율 = (검색 시점 주가 ÷ 이평선 - 1) × 100. 기울기나 향후 상승 예측은 아님.</small><div className="ma-compact-values">{s.lines.map(l=><span key={l.period}>{l.period}일 <b>{l.value===null?'미확인':l.value.toLocaleString('ko-KR',{maximumFractionDigits:2})+'원'}</b></span>)}</div></details>
 </div>;
}
