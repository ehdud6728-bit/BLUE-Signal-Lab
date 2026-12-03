import {activeRoleSignals,classifyLineSignal,validLineRoles,CONTEXT_FLAGS,PRICE_SIGNALS,type RoleKind} from './line-role.mjs';
import {validRhythmRecord} from './rhythm-observation.mjs';
import {lineName} from './RhythmStructurePanel';
const kind:Record<RoleKind,string>={RESISTANCE_BREAK:'기존 저항선 돌파',SUPPORT_RECLAIM:'이탈한 지지선 회복',PRIOR_SUPPORT_CROSS:'과거 지지선 교차',MIXED:'지지·저항 혼재',CROSS_ONLY:'단순 교차 · 반응 근거 없음',UNKNOWN:'이전 반응 이력 부족',UNVERIFIED:'원본 신호·일봉 교차 미확인',SUPPORT_REACTION:'당일 지지 반응',TOUCH_BELOW:'하단 접촉 후 종가 이탈',TOUCH_ONLY:'하단 접촉 · 지지 미확인'};
const label=(id:string)=>id==='BB30_LOWER_RECLAIM'?'BLUE30 하단 반등':id==='ENV20_LOWER_TOUCH'?'ENV20 하단 터치':lineName(PRICE_SIGNALS[id]||id).replace('_ALT',' (대체)');
const shortLabel=(s:string)=>s.replace(/^BLUE(?=\d)/,'B').replace(' 중심선',' 중심');
const tone=(role:RoleKind|undefined)=>role==='RESISTANCE_BREAK'?'resistance':role==='SUPPORT_RECLAIM'||role==='SUPPORT_REACTION'||role==='PRIOR_SUPPORT_CROSS'?'support':role==='TOUCH_BELOW'?'warning':'neutral';
const shortKind:Record<RoleKind,string>={...kind,RESISTANCE_BREAK:'기존 저항 돌파',SUPPORT_RECLAIM:'지지선 회복',PRIOR_SUPPORT_CROSS:'과거 지지선 교차',CROSS_ONLY:'단순 교차',UNVERIFIED:'돌파 미확인',UNKNOWN:'이력 부족',TOUCH_BELOW:'접촉 후 종가 이탈',TOUCH_ONLY:'접촉 · 지지 미확인'};
const cash=(x:number)=>x.toLocaleString('ko-KR',{maximumFractionDigits:2})+'원';
export default function LineRoleSummary({day,baseline,extras,signals,provisional}:{day:string;baseline:number|null;extras:Record<string,unknown>;signals?:string[];provisional?:boolean}){
 const {price,context}=activeRoleSignals(signals,extras);
 if(!price.length&&!context.length)return null;
 const raw=extras?.rhythm_observation_v1;
 const q=baseline!==null&&validRhythmRecord(raw,day,baseline)&&raw.capture==='DISPLAY'?raw.structure?.lineRoles:undefined;
 if(provisional||baseline===null||!validLineRoles(q,day,baseline))return <div className="line-role-summary"><b>기술 패턴 · 기준선 역할</b><small>{provisional?'잠정 신호 · 확정봉 대기':'저장 기준선 이력 미확인'}</small></div>;
 const rows=price.map(id=>({id,v:classifyLineSignal(id,q,day,baseline)}));
 const support=q.rows.filter(x=>x.supportToday),resistance=q.rows.filter(x=>x.resistanceToday);
 const activeS=q.rows.filter(x=>x.activeS&&x.closeSide!=='BELOW').sort((a,b)=>Math.abs(a.price-baseline)-Math.abs(b.price-baseline));
 const activeR=q.rows.filter(x=>x.activeR&&x.closeSide!=='ABOVE').sort((a,b)=>Math.abs(a.price-baseline)-Math.abs(b.price-baseline));
 return <div className="line-role-summary">
  <div className="line-analysis-heading"><b>돌파 기준선 역할</b><small>{day.slice(5).replace('-','.')} 기준</small></div>
  {rows.map(({id,v})=><div key={id} className="line-role-row"><span>{shortLabel(label(id))}</span><strong className={'line-role-kind '+tone(v?.role)}>{v?shortKind[v.role]:'이력 부족'}</strong></div>)}
  {rows.some(x=>x.v?.role==='RESISTANCE_BREAK')&&<small className="line-role-await">저항 돌파 후 지지 전환은 확인 대기</small>}
  {context.length>0&&<div className="line-role-context"><small>동반 신호</small><div className="line-role-context-tags">{context.map(x=><span key={x}>{CONTEXT_FLAGS[x]}</span>)}</div></div>}
  <details className="line-analysis-details" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}><summary>돌파·당일 반응 근거</summary>
   {context.length>0&&<div className="line-role-evidence"><b>동반 신호의 가격선 맥락</b><small>당일 지지 반응 {support.length?support.map(x=>lineName(x.id)).join(' · '):'미확인'}</small><small>당일 저항 반응 {resistance.length?resistance.map(x=>lineName(x.id)).join(' · '):'미확인'}</small><small>가까운 기존 반응선: 지지 {activeS[0]?lineName(activeS[0].id):'미확인'} / 저항 {activeR[0]?lineName(activeR[0].id):'미확인'}</small><small>최근 최대 60 저장봉 역할 계산 기준. 아래 유지 반응선과 관찰 범위가 다릅니다.</small></div>}
   {rows.map(({id,v})=><div key={id} className="line-role-evidence"><b>{label(id)}</b>{v?<><small>{kind[v.role]}</small><small>선 {cash(v.price)} · 이전 관찰 {v.observed}봉{v.from?' ('+v.from+'~발견 전일)':''}</small><small>지지 episode {v.support}회{v.lastS?' · 최근 '+v.lastS:''}</small><small>저항 episode {v.resistance}회{v.lastR?' · 최근 '+v.lastR:''}</small>{v.lastBreakS&&<small>최근 지지 이탈 {v.lastBreakS}</small>}{v.role==='RESISTANCE_BREAK'&&<small>지지 전환: 후속 눌림 반응 확인 대기</small>}</>:<small>충분한 기준선 이력 없음</small>}</div>)}
   <small>발견일 이전 최대 60 저장봉, 같은 반응 episode는 종가 이탈 전까지 1회. 현재 반응은 별도이며 장래 지지·수익률 보장 없음. 거래일 완전성·기업행위 독립 미검증.</small>
  </details>
 </div>;
}
