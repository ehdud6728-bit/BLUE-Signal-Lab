import type {RotationMeta,RotationObservation} from './rotation-search';
import './stock-card-classification.css';
const fmt=(n:number)=> (n>0?'+':'')+n.toFixed(2);
export default function RotationSearchCard({day,code,close,extras,meta,provisional,compact=false}:{day:string;code:string;close:number|null;extras:Record<string,unknown>;meta:RotationMeta|null;provisional?:boolean;compact?:boolean}){
 const raw=extras.rotation_search_v1;
 const ready=!provisional&&meta?.status==='READY'&&meta.day===day&&Array.isArray(raw);
 const rows=ready&&Array.isArray(raw)?raw.filter((r):r is RotationObservation=>r?.code===code&&r.close===close&&['leader','follower'].includes(r.role)&&typeof r.sector==='string'&&Number.isFinite(r.r5)&&Number.isFinite(r.r10)&&Number.isFinite(r.rs10)&&Number.isFinite(r.momentum)):[];
 if(compact){
   if(!rows.length)return null;
   const r=rows[0];
   return <div className="stock-classification search-card-context" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
    <div className="stock-classification-line"><span className="stock-classification-tag">{r.role==='leader'?'대장주 후보':'후발주 후보'} · {r.sector}{r.entry==='NEW_ENTRY'?' · 신규 개선':''}</span>{rows.length>1&&<small>+{rows.length-1}</small>}</div>
   </div>;
 }
 return <div className="stock-classification" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
 <div className="stock-classification-line"><small>순환매 관찰</small>
 {!ready?<small>{provisional?'확정 일봉 전 미판정':'동일 기준일 후보 자료 미확인'}</small>:!rows.length?<small>{extras.rotation_search_status==='PRICE_MISMATCH'?'종가 불일치 · 미판정':extras.rotation_search_status==='NOT_LISTED'?'후보 미등록 · 전체 평가 아님':'후보 자료 미확인'}</small>:rows.map(r=><span className="stock-classification-tag" key={r.market+':'+r.group_code+':'+r.role}>{r.role==='leader'?'대장주 후보':'후발주 후보'} · {r.sector}{r.entry==='NEW_ENTRY'?' · 신규 개선':''}</span>)}</div>
 {!!rows.length&&<details><summary>순환매 관찰 근거 · {day.slice(5)}</summary>{rows.map(r=><small key={r.market+':'+r.group_code+':'+r.role}>{r.sector} · 업종 상대성과 {fmt(r.rs10)}%p · 변화 {fmt(r.momentum)}%p · 종목 5/10관측일 {fmt(r.r5)}% / {fmt(r.r10)}% · 거래대금 {r.amount_ratio===null?'미확인':r.amount_ratio.toFixed(2)+'배'}</small>)}<small>기준일 {day} · 수신일 {meta?.receipt_day} · {meta?.partial?'부분 매핑 · ':''}{meta?.exact_benchmark?'지수 관측일 일치':'거래일 연속성 미검증'} · 연구용 후보, 추천 아님</small></details>}
 </div>;
}
