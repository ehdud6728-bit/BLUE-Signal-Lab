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
 const {individual,group,industryPrice}=linkedFlowContext(day,code,confirmed,classification,publishedStockFlowReference,sector,prices);
 const d5=individual?.values.find(x=>x.horizon===5);
 const headline=[cloud?state[cloud.position]:'구름 미확인',supply?'매물 상단 '+pct(supply.upperDistance):supplyState==='NO_UPPER_CONCENTRATION'?'기준 집중구간 없음':'매물 미확인',group?'업종 수급 확인':'업종 수급 미확인',d5?.both?'5일 동반 순매수':d5?.institution||d5?.foreign?'5일 개별 순매수 관측':'5일 개별 수급 미확인'].join(' · ');
 const overview=<div className="slc-supplement">
   <strong>기존 검색 신호 + 보조 관찰</strong>
   <small>{supplement.cloudText}{cloud&&' · 두께 '+cloud.thicknessPct.toFixed(2)+'%'}</small><small>{supplement.supplyText}{supply&&' · 강도 '+supply.grade+' · 상단 '+pct(supply.upperDistance)}</small>
   {supplement.next&&<div><b>{supplement.next.label} {cash(supplement.next.price)}</b> · {pct(supplement.next.distancePct)}<small>확인된 구간 중 다음 관찰 경계</small></div>}
   {supplement.clearance&&supplement.clearance.price!==supplement.next?.price&&<small>확인된 구간 상단 통과 관찰 {cash(supplement.clearance.price)} ({pct(supplement.clearance.distancePct)})</small>}
   {supplement.overlap!==null&&<small>{supplement.overlap?'구름·매물 중첩 구간 관찰':'구름·매물 비중첩 관찰'}</small>}
   <small>매집봉·매물 소화: {supplement.absorption}</small>
   <small>보조 정보 · 검색 포함/제외 및 추천 순위 유지</small>
 </div>;
 const content=<div className="slc-body">
   <small>신호일 {day} · {confirmed?'확정 기록 기준':'장중 · 확정 구조/마감 후 수급 표시 보류'}</small>
   <section><strong>가격 구조</strong>
    <div className="slc-grid">
     <div><small>구름대 위치</small><b>{cloud?state[cloud.position]:'미확인'}</b>{cloud&&<small>{cash(cloud.lower)} ~ {cash(cloud.upper)} · 두께 {cloud.thicknessPct.toFixed(2)}%</small>}</div>
     <div><small>상단 추정 매물대</small><b>{supply?String(supply.grade)+' · '+cash(supply.center):supplyState==='NO_UPPER_CONCENTRATION'?'기준 집중구간 없음':'미확인'}</b>{supply&&<small>{cash(supply.low)} ~ {cash(supply.high)} · 상단 거리 {pct(supply.upperDistance)}</small>}</div>
    </div>
    {supply&&<small>과거 구간 추정 {supply.shares.toLocaleString('ko-KR')}주 · 최대 구간 대비 {supply.relative.toFixed(1)}% · 기준가 거리 {pct(supply.centerDistance)} · 실제 매도잔량 아님</small>}
    {joint?<p><b>{joint.overlap?'구름대·매물대 중첩':'구름대·매물대 비중첩'}</b> · 두 상단 중 높은 가격 {cash(joint.upper)} ({pct(joint.distancePct)}) · 관찰 가격, 목표가 아님</p>:<small>중첩 판단: 두 구간 확인 필요</small>}
    {cloud&&<small>일목 9·26·52 / 기존 차트 +25 저장봉 기준 · V56 연구(+26 거래일)와 직접 일치 판정하지 않음 · 거래일·수정주가 독립 검증 전</small>}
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
 return <div className="slc-card" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>{overview}{compact?<details><summary>가격·업종·수급 상세 <small>{headline}</small></summary>{content}</details>:content}</div>;
}
