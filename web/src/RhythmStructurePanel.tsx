import {validRhythmStructure,type RhythmStructure,type Transition} from './rhythm-structure.mjs';
export const lineName=(id:string)=>id.startsWith('MA')?id.slice(2)+'일선':id.replace(/^BB/,'BLUE').replace('_LOW',' 하단').replace('_HIGH',' 상단').replace('_MID',' 중심선').replace('ICHIMOKU_CURRENT','일목 현재');
const names=(a:string[])=>a.map(lineName).join(' · ')||'없음';
const cash=(n:number)=>n.toLocaleString('ko-KR',{maximumFractionDigits:1})+'원';
const signed=(n:number|null)=>n===null?'미확인':(n>0?'+':'')+n.toFixed(2)+'%';
const ratio=(n:number|null)=>n===null?'미확인':n.toFixed(2)+'배';
const direction=(x:Transition)=>({HIGHER:'상향 이동',LOWER:'하향 이동',EQUAL:'동일 가격',MULTIPLE:'복수 기준선 변화'}[x.height]);
const oldState=(x:Transition)=>({INTACT:'이전 반응선 유지',BROKEN:'이전 반응선 이탈 기록',MIXED:'이전 구간 일부 이탈'}[x.oldState]);
function changeText(t:Transition){return names(t.from)+' → '+names(t.to)}
const compactLine=(id:string)=>lineName(id).replace(/^BLUE(?=\d)/,'B').replace(' 중심선',' 중심');
function ReactionColumn({side,lines}:{side:'support'|'resistance';lines:RhythmStructure['support']}){
 return <div className={'line-reaction-column '+side}>
  <div className="line-reaction-title">{side==='support'?'지지 반응 유지':'저항 반응 유지'}</div>
  {lines.length?lines.slice(0,2).map(x=><div key={x.id} className="line-reaction-name">{compactLine(x.id)}</div>):<small>미확인</small>}
  {lines.length>2&&<small>외 {lines.length-2}개</small>}
 </div>;
}
function TransitionFlow({side,value}:{side:'support'|'resistance';value:Transition}){
 return <div className={'line-transition '+side}>
  <div className="line-transition-title"><b>{side==='support'?'지지선 변화':'저항선 변화'}</b><small>{value.toDay.slice(5).replace('-','.')} · {direction(value)}</small></div>
  <div className="line-transition-flow">
   <div>{value.from.map(compactLine).join(' · ')}</div>
   <span aria-label="에서 다음 기준선으로">→</span>
   <div>{value.to.map(compactLine).join(' · ')}</div>
  </div>
 </div>;
}
export function RhythmStructureSummary({value,day,baseline}:{value:unknown;day:string;baseline:number}){
 if(!validRhythmStructure(value,day,baseline))return <small className="rhythm-structure-missing">기준선 변화 · 저장 이력 미확인</small>;
 const q=value,t=q.transition.SUPPORT,r=q.transition.RESISTANCE;
 return <div className="rhythm-structure-summary">
  <div className="line-analysis-heading"><b>발견일 지지·저항</b><small>{q.asof.slice(5).replace('-','.')}</small></div>
  <div className="line-reaction-grid"><ReactionColumn side="support" lines={q.support}/><ReactionColumn side="resistance" lines={q.resistance}/></div>
  <div className="line-transition-section">
   <b>최근 기준선 변화</b>
   {t&&<TransitionFlow side="support" value={t}/>}
   {r&&<TransitionFlow side="resistance" value={r}/>}
   {!t&&!r&&<small>확인된 기준선 변화 없음</small>}
  </div>
  <details className="line-analysis-details" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
   <summary>유지 가격·변화 날짜 상세</summary>
   {([['SUPPORT','지지',q.support],['RESISTANCE','저항',q.resistance]] as const).map(([key,title,lines])=><div key={key} className="line-role-evidence">
    <b>{title} 반응 유지</b>
    {lines.length?lines.map(x=><small key={x.id}>{lineName(x.id)} · {cash(x.price)} · {x.day}부터 {x.age}봉</small>):<small>미확인</small>}
    {q.transition[key]&&<small>{q.transition[key]!.fromDay} → {q.transition[key]!.toDay} · {changeText(q.transition[key]!)} ({direction(q.transition[key]!)}) · {oldState(q.transition[key]!)}</small>}
   </div>)}
   <small>저장 {q.bars}봉 ({q.segmentStart}~{q.asof}) · 종가 이탈 전까지 유지된 과거 반응 후보이며 확정 지지·저항이나 매매 신호가 아닙니다.</small>
  </details>
  <small className="line-role-await">저장 {q.bars}봉 · 관찰용, 예측력 미검증</small>
 </div>;
}
export default function RhythmStructurePanel({value,day,baseline}:{value:unknown;day:string;baseline:number}){
 if(!validRhythmStructure(value,day,baseline))return <p className="rhythm-muted">기준선 리듬 미확인 · 정확한 저장 일봉/가격 또는 21봉 이력 필요 (기업행위 검토 자료 제외)</p>;
 const q=value,w=q.wave,nearestAbove=q.levels.filter(x=>x.price>q.baseline).sort((a,b)=>a.price-b.price)[0],nearestBelow=q.levels.filter(x=>x.price<q.baseline).sort((a,b)=>b.price-a.price)[0];
 return <section className="rhythm-structure-detail">
  <h4>가격·기준선 구조 · {q.asof}</h4>
  <RhythmStructureSummary value={q} day={day} baseline={baseline}/>
  {w&&<p>최근 확정 {w.anchor==='H'?'고점':'저점'} {w.day} ({cash(w.price)}) · 확인 {w.confirmed} · {w.elapsed}봉 · 변동 {signed(w.move)} · 봉당 {signed(w.speed)}. 이전 같은 방향 완료 파동 {w.history}회{w.history>0?' · 중앙 기간 '+w.priorDuration+'봉 · 폭 '+signed(w.priorMove)+' · 속도 '+signed(w.priorSpeed):''}</p>}
  <div className="rhythm-grid"><div><small>가까운 하방 기준선 (반응 미확정)</small><b>{nearestBelow?lineName(nearestBelow.id):'미확인'}</b><small>{nearestBelow?cash(nearestBelow.price)+' · '+signed(nearestBelow.distance):'계산 가능한 선 없음'}</small></div><div><small>가까운 상방 기준선 (반응 미확정)</small><b>{nearestAbove?lineName(nearestAbove.id):'미확인'}</b><small>{nearestAbove?cash(nearestAbove.price)+' · '+signed(nearestAbove.distance):'계산 가능한 선 없음'}</small></div></div>
  {([['SUPPORT','지지'],['RESISTANCE','저항']] as const).map(([k,title])=>{const t=q.transition[k],a=k==='SUPPORT'?q.support:q.resistance;return <div key={k}><b>{title} 반응 관찰</b>{t&&<p>{t.fromDay} → {t.toDay} · {changeText(t)} · {direction(t)} · {oldState(t)} (전환일 동시 가격 비교)</p>}
   {a.length?a.map(x=><p key={x.id}>{lineName(x.id)} {cash(x.price)} · {x.day}부터 {x.age}봉 유지</p>):<p>확정된 반응 유지 후보 없음</p>}</div>})}
  <details><summary>구름대 · 기울기 · 모멘텀</summary>
   {q.cloud.map(x=><p key={x.id}><b>{lineName(x.id)}</b> · {x.position==='UNKNOWN'?'이력 부족':(x.position==='ABOVE'?'주가 위쪽':x.position==='BELOW'?'주가 아래쪽':'구름 내부')+' · '+cash(x.low!)+' ~ '+cash(x.high!)+' · 폭 '+signed(x.width)+' · 5봉 폭 변화 '+(x.change5===null?'미확인':x.change5.toFixed(2)+'%p')}</p>)}
   {q.levels.map(x=><p key={x.id}>{lineName(x.id)} · {cash(x.price)} · 거리 {signed(x.distance)} · 5봉 기울기 {signed(x.slope)}</p>)}
   {([['RSI',q.momentum.rsi],['MACD',q.momentum.macd],['Slow',q.momentum.slow]] as const).map(([k,v])=><p key={k}>{k} {v.value===null?'미확인':v.value.toFixed(2)} · 시그널 {v.signal===null?'미확인':v.signal.toFixed(2)} · {({UP:'상향 교차',DOWN:'하향 교차',NONE:'당일 교차 없음',UNKNOWN:'미확인'} as const)[v.cross]}</p>)}
   <p>직전 20봉 대비 거래대금 {ratio(q.momentum.amountRatio)} · 거래량 {ratio(q.momentum.volumeRatio)}. 거래대금 원본이 없으면 추정하지 않습니다.</p>
  </details>
  <details><summary>최근 기준선 반응·이탈 ({q.events.length}건)</summary>{[...q.events].reverse().map((x,i)=><p key={x.day+x.side+i}><b>{x.day} · {x.side==='SUPPORT'?'지지':'저항'}</b>{x.reactions.length?' · 반응 '+names(x.reactions):''}{x.breaks.length?' · 이탈 '+names(x.breaks):''}{x.clouds.length?' · 구름 '+names(x.clouds):''}</p>)}</details>
  <small>저장봉 {q.bars}개 ({q.segmentStart}~{q.asof}) 재계산 · 장기 이력 부족/거래일 연속성 및 기업행위 독립 검증 전. 기존 250연속봉·30억원 연구와 동일 모집단이 아니며 지지·저항 후보는 매매 신호가 아닙니다. 모멘텀은 저장 구간 초기화 기준입니다.</small>
 </section>;
}
