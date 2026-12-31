import ContactFlowObservation from './ContactFlowObservation';
import {readSupplyContactObservation} from './supply-contact-observation';
import {signalGeometry,linkedFlowContext,supplementalGeometry} from './stock-linked-context';
import {publishedStockFlowReference} from './StockFlowReference';
import {SECTOR_FLOW_REFERENCE} from './sector-flow-data';
import {SECTOR_PRICE_REFERENCE} from './sector-price-data';
import {parseSectorFlow} from './sector-flow-reference';
import {parseSectorPrice} from './sector-price-reference';
import './stock-linked-context.css';
const sector=parseSectorFlow(SECTOR_FLOW_REFERENCE);
const prices=parseSectorPrice(SECTOR_PRICE_REFERENCE,sector);
const pct=(v:number|null)=>v===null?'미확인':(v>0?'+':'')+v.toFixed(2)+'%';
const cash=(v:number)=>v.toLocaleString('ko-KR',{maximumFractionDigits:2})+'원';
const krw=(v:number|null)=>v===null?'미확인':(v>0?'+':'')+(v/1e8).toLocaleString('ko-KR',{maximumFractionDigits:1})+'억';
const state:Record<string,string>={ABOVE:'구름 위',BELOW:'구름 아래',INSIDE_OR_EDGE:'구름 내부·경계'};
type Props={code:string;day:string;referencePrice:number|null;extras?:Record<string,unknown>;confirmed:boolean;classification:{market:string|null;industry:string|null;asof:string|null;labels:string[]};currentMatches:readonly {market:string;code:string;kind:string;label:string;change:number;relative:number}[];receiptDay?:string;compact?:boolean};
export default function LinkedStockContext({code,day,referencePrice,extras,confirmed,classification,currentMatches,receiptDay,compact=false}:Props){
 const geometry=signalGeometry(extras,day,referencePrice,confirmed);
 const {cloud,supply,supplyState,joint}=geometry;
 const supplement=supplementalGeometry(geometry,referencePrice,confirmed);
 const observation=confirmed?readSupplyContactObservation(extras?.supply_contact_observation_v1,day,referencePrice):null;
 const contact=observation?.contact;
 const zone=observation?.zone;
 const reasons:Record<string,string>={HISTORY_SHORT:'141봉 미만',HISTORY_UNAVAILABLE:'저장 일봉 미확보',OHLCV_INVALID:'가격·거래량 누락 또는 중복',ANCHOR_MISMATCH:'발견일·가격 불일치',PRICE_DISCONTINUITY:'가격 단절 확인 필요',PRICE_BASIS_REVIEW:'수정주가·기업행동 확인 필요',PROFILE_UNAVAILABLE:'과거 매물 추정 불가',NO_CONCENTRATION:'과거 기준 집중 구간 없음',NO_CONTACT:'고정 구간 상단 접촉 없음'};
 const {individual,group,industryPrice}=linkedFlowContext(day,code,confirmed,classification,publishedStockFlowReference,sector,prices);
 const d5=individual?.values.find(x=>x.horizon===5);
 const contactFlow=(small:boolean)=><ContactFlowObservation code={code} market={classification.market} day={day} date={contact?.day??null} close={contact?.close??null} discoveryClose={referencePrice} confirmed={confirmed} compact={small}/>;
 const shortFacts=[
  cloud?state[cloud.position]+' · 두께 '+cloud.thicknessPct.toFixed(1)+'%':null,
  supply?'추정 매물 '+supply.grade+' · 상단 '+cash(supply.high)+' (발견가 대비 '+pct(supply.upperDistance)+')':supplyState==='NO_UPPER_CONCENTRATION'?'기준 집중구간 없음':null,
  contact?'최근 20봉 중 과거 매물 상단 접촉 '+contact.count+'봉 · 거래량 최대 '+contact.ratio.toFixed(2)+'배':observation?.status==='NO_CONTACT'?'과거 상단 접촉 없음':observation?.status==='NO_CONCENTRATION'?'과거 집중구간 없음':null,
  contact?.post?(contact.post.defended?'저점 유지':'저점 이탈')+' · 거래량 '+contact.post.volumeRatio.toFixed(2)+'배':null,
  d5?.both?'기관·외국인 5일 동반 순매수':d5?.institution||d5?.foreign?'5일 개별 순매수 관측':null
 ].filter((x):x is string=>x!==null);
 const compactView=<div className="slc-compact" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
   {shortFacts.length>0?<div className="slc-facts">{shortFacts.map((x,i)=><span key={i}>{x}</span>)}</div>:<small>{confirmed?'보조 분석 자료 미수신':'장중 확정 자료 대기'}</small>}
   {contactFlow(true)}
   {confirmed&&(!cloud||!observation||!['CONTACT','NO_CONTACT','NO_CONCENTRATION'].includes(observation.status))&&shortFacts.length>0&&<small>일부 차트 근거 부족 · 기술·연구 상세에서 확인</small>}
  </div>;
 const overview=<div className="slc-supplement">
   <strong>기존 검색 신호 + 보조 관찰</strong>
   <small>{supplement.cloudText}{cloud&&' · 두께 '+cloud.thicknessPct.toFixed(2)+'%'}</small><small>{supplement.supplyText}{supply&&' · 강도 '+supply.grade+' · 상단 '+cash(supply.high)+' (발견가 대비 '+pct(supply.upperDistance)+')'}</small>
   {supplement.next&&<div><b>{supplement.next.label} {cash(supplement.next.price)}</b> · {pct(supplement.next.distancePct)}<small>확인된 구간 중 다음 관찰 경계</small></div>}
   {supplement.clearance&&supplement.clearance.price!==supplement.next?.price&&<small>확인된 구간 상단 통과 관찰 {cash(supplement.clearance.price)} ({pct(supplement.clearance.distancePct)})</small>}
   {supplement.overlap!==null&&<small>{supplement.overlap?'구름·매물 중첩 구간 관찰':'구름·매물 비중첩 관찰'}</small>}
   <div><b>매집봉·매물 소화 관찰</b>
    {contact?<><small>{contact.day.slice(5)} · 거래량 {contact.ratio.toFixed(2)}배 · {contact.highVolume?'고거래량 접촉 후보':'일반 거래량 접촉'}</small><small>이전 상단 {zone&&cash(zone.high)} · 접촉 {contact.count}봉 · {observation&&'above' in observation&&observation.above?'발견일 상단 이상':'발견일 상단 아래'}</small>{contact.post&&<small>접촉 후 거래량 {contact.post.volumeRatio.toFixed(2)}배 · {contact.post.defended?'이전 저점 유지':'이전 저점 이탈'}</small>}</>:<small>{!confirmed?'장중 확정 자료 대기':observation?reasons[observation.status]??'미확인':'상세 일봉 관찰값 미수신'}</small>}
    {contactFlow(false)}
   </div>
   <small>보조 정보 · 검색 포함/제외 및 추천 순위 유지</small>
 </div>;
 const content=<div className="slc-body">
   <small>신호일 {day} · {confirmed?'확정 기록 기준':'장중 · 확정 구조/마감 후 수급 표시 보류'}</small>
   <section><strong>가격 구조</strong>
    <div className="slc-grid">
     <div><small>구름대 위치</small><b>{cloud?state[cloud.position]:'미확인'}</b>{cloud&&<small>{cash(cloud.lower)} ~ {cash(cloud.upper)} · 두께 {cloud.thicknessPct.toFixed(2)}%</small>}</div>
     <div><small>상단 추정 매물대</small><b>{supply?String(supply.grade)+' · '+cash(supply.center):supplyState==='NO_UPPER_CONCENTRATION'?'기준 집중구간 없음':'미확인'}</b>{supply&&<small>{cash(supply.low)} ~ {cash(supply.high)} · 발견가 대비 상단 거리 {pct(supply.upperDistance)}</small>}</div>
    </div>
    {supply&&<small>과거 구간 추정 {supply.shares.toLocaleString('ko-KR')}주 · 최대 거래량 추정 구간 대비 {supply.relative.toFixed(1)}% · 기준가 거리 {pct(supply.centerDistance)} · 실제 매도잔량 아님 · 강 75% 이상, 중 50~75% 미만, 약 25~50% 미만</small>}
    {joint?<p><b>{joint.overlap?'구름대·매물대 중첩':'구름대·매물대 비중첩'}</b> · 두 상단 중 높은 가격 {cash(joint.upper)} ({pct(joint.distancePct)}) · 관찰 가격, 목표가 아님</p>:<small>중첩 판단: 두 구간 확인 필요</small>}
    {cloud&&<small>일목 9·26·52 / 기존 차트 +25 저장봉 기준 · V56 연구(+26 거래일)와 직접 일치 판정하지 않음 · 거래일·수정주가 독립 검증 전</small>}
   </section>
   <section><strong>이전 매물대 접촉 이력</strong>
    {zone&&observation&&'allocationMultiple' in observation&&<><small>기준일 {observation.anchor} · 이전 120봉 추정 · {cash(zone.low)} ~ {cash(zone.high)} · 강도 {zone.grade}</small><small>과거 추정 {zone.volume.toLocaleString('ko-KR')}주 · 이후 구간 배분 거래량 {observation.allocationMultiple.toFixed(2)}배 · 갭 상회 {observation.gapCount}봉</small></>}
    {contact&&<><small>대표 접촉 {contact.day} · 고가 {cash(contact.high)} · 종가 {cash(contact.close)} · {contact.closePosition==='ABOVE'?'상단 이상':contact.closePosition==='INSIDE'?'구간 내부':'구간 하단 미달'}</small><small>마지막 접촉 {contact.lastDay} · {contact.post?'접촉 후 '+contact.post.bars+'봉 · 접촉봉 저가 '+(contact.post.eventLowHeld?'유지':'이탈'):'후속 3봉 관찰 미충족'}</small>{contact.post&&<small>비교 지지 {cash(contact.post.pre5Low)} · 후속 최저 {cash(contact.post.low)}</small>}</>}
    <small>발견일보다 20개 저장봉 앞에서 고정한 과거 매물 상단을 이후 발견일까지 관찰합니다. 접촉 봉 수는 20봉 중 저가가 상단보다 낮고 고가가 상단 이상인 봉 수(연속일 아님)입니다. 대표 거래량 배수는 해당 접촉봉 직전 20봉 평균 대비입니다. 거래량 2배는 연구용 후보 기준입니다. 배분 거래량은 일봉 가격범위 균등 추정이며 실제 매집·매도잔량·소화율이 아닙니다. 거래일 연속성·기업행동 독립 검증 전.</small>
   </section>
   <section><strong>{classification.industry??'업종 미확인'} · 업종과 개별 수급 비교</strong>
    <small>분류 기준 {classification.asof??'미확인'} · 테마 {classification.labels.length?classification.labels.join(' · '):'미확인'}</small>
    <small>동일 기준일 5거래일 · 마감 후 검산 참고 · 신호 당시 이용 가능했다는 뜻이 아님</small>
    <div className="slc-grid">
     <div><small>공식 업종 가격 중앙값</small><b>{industryPrice?pct(industryPrice.rawMedian):'미확인'}</b>{industryPrice&&<small>시장 대비 {industryPrice.relativeMedian===null?'미확인':industryPrice.relativeMedian.toFixed(2)+'%p'} · 가격 확인 {industryPrice.priceKnown}/{industryPrice.eligible}종목</small>}</div>
     <div><small>업종 관측 기관·외국인합계</small><b>{group?'기관 '+krw(group.institution.net):'미확인'}</b>{group&&<><small>외국인 {krw(group.foreign_total.net)}</small><small>기관 {group.institution.known}/{group.eligible} · 외국인 {group.foreign_total.known}/{group.eligible}종목 확인</small></>}</div>
     <div><small>개별 종목 기관 (5일)</small><b>{d5?.institution?krw(d5.institution.netKrw):'미게시'}</b>{d5?.institution?.observedRank!=null&&<small>관측 양수 순위 {d5.institution.observedRank}위</small>}</div>
     <div><small>개별 종목 외국인합계 (5일)</small><b>{d5?.foreign?krw(d5.foreign.netKrw):'미게시'}</b>{d5?.foreign?.observedRank!=null&&<small>관측 양수 순위 {d5.foreign.observedRank}위</small>}</div>
    </div>
    {d5?.both&&<p>5일 기관·외국인 동반 순매수 관측</p>}
    <small>개별 자료는 검산된 양수 상위만 게시 · 미게시=미확인 · 관측 순위는 전시장 순위가 아님.</small>
    <small>공식 업종과 복수 시장 테마는 다릅니다. 테마 전체 순매수 미확인 · 업종 수급을 테마 수급으로 대체하지 않습니다.</small>
    {receiptDay&&currentMatches.length>0&&<div><strong>현재 동일명 지수 참고 · 수신 {receiptDay}</strong>{currentMatches.map(m=><small key={m.market+':'+m.code}>{m.kind==='THEME_INDEX'?'테마 지수':'업종 지수'} {m.label} {pct(m.change)} · 시장 대비 {m.relative.toFixed(2)}%p</small>)}<small>수신일 자료이며 실제 거래일·검색 당시 강세·테마 수급을 확인한 것은 아닙니다.</small></div>}
   </section>
   <p className="slc-limit">구조·업종·개별 수급을 나란히 관찰합니다. 자료 부족 또는 가격·수급 방향 차이는 판단 보류이며, 매수/제외/추천 점수로 사용하지 않습니다.</p>
 </div>;
 return compact?compactView:<div className="slc-card" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>{overview}{content}</div>;
}
