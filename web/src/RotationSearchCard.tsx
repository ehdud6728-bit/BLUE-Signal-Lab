import type {RotationMeta,RotationObservation,PriorRotationEvidence} from './rotation-search';
import {validatedContext} from './mini-chart-context';
import './stock-card-classification.css';
const fmt=(n:number)=> (n>0?'+':'')+n.toFixed(2);
export default function RotationSearchCard({day,code,close,extras,meta,provisional,compact=false}:{day:string;code:string;close:number|null;extras:Record<string,unknown>;meta:RotationMeta|null;provisional?:boolean;compact?:boolean}){
 if(provisional)return <PriorRotationCard day={day} code={code} close={close} extras={extras} compact={compact}/>;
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

function PriorRotationCard({day,code,close,extras,compact}:{day:string;code:string;close:number|null;extras:Record<string,unknown>;compact:boolean}){
 const p=extras.prior_rotation_v1 as PriorRotationEvidence|undefined;
 const ctx=validatedContext(extras.provisional_mini_context_v1,day,close??0,true);
 const b=ctx?.bars.at(-2);
 const ready=p?.basis==='ARCHIVED_REFERENCE_V1'&&p.reference_day<day&&b?.t===p.reference_day&&b.c===p.reference_close&&Array.isArray(p.rows)&&typeof p.recorded_at==='string'&&Number.isFinite(Date.parse(p.recorded_at))&&typeof p.receipt_day==='string'&&p.receipt_day<=day;
 const rows=ready&&p.status==='MATCHED'?p.rows.filter(r=>r.code===code&&r.close===b.c&&r.market===p.market&&['leader','follower'].includes(r.role)&&typeof r.sector==='string'&&[r.rs10,r.momentum,r.r5,r.r10].every(Number.isFinite)):[];
 if(compact&&!rows.length)return null;
 return <div className="stock-classification search-card-context" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
 <div className="stock-classification-line">{!compact&&<small>전일 확정 순환매 참고</small>}
 {rows.map(r=><span key={r.market+':'+r.group_code+':'+r.role} className="stock-classification-tag">전일 {r.role==='leader'?'대장주':'후발주'} 후보 · {r.sector}{r.entry==='NEW_ENTRY'?' · 신규 개선':''}</span>)}
 {!compact&&!rows.length&&<small>{ready&&p.status==='NOT_LISTED'?'전일 후보 목록 미등록 · 조건 미충족 아님':ready&&p.status==='PRICE_OR_MARKET_MISMATCH'?'전일 가격/시장 불일치 · 미판정':'전일 검증 원장 또는 가격 자료 미확보'}</small>}</div>
 {!!rows.length&&<small>{p?.reference_day} 기준 · {p?.receipt_day} 기록{p?.partial?' · 부분 매핑':''} · 당일 순환매 미판정</small>}
 {!compact&&!!rows.length&&<details><summary>전일 연구 근거</summary>{rows.map(r=><small key={r.market+':'+r.group_code+':'+r.role}>{r.sector} · 상대성과 {fmt(r.rs10)}%p · 변화 {fmt(r.momentum)}%p · 5/10일 {fmt(r.r5)}% / {fmt(r.r10)}%</small>)}<small>전일 저장 종가와 원장 종가 일치 · 기록 시점 이후에만 사용 · 추천 순위 미반영</small></details>}
 </div>;
}
