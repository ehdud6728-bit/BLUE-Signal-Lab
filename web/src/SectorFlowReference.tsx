import {useState} from 'react';
import {SECTOR_FLOW_REFERENCE} from './sector-flow-data';
import {parseSectorFlow,sectorFlowGroups,type Actor,type SectorGroup} from './sector-flow-reference';
import {SECTOR_PRICE_REFERENCE} from './sector-price-data';
import {parseSectorPrice,sectorPriceWindow,sectorPriceGroup,type PriceGroup} from './sector-price-reference';
const ref=parseSectorFlow(SECTOR_FLOW_REFERENCE);
const priceRef=parseSectorPrice(SECTOR_PRICE_REFERENCE,ref);
const pct=(x:number|null,unit='%')=>x===null?'미확인':(x>0?'+':'')+x.toFixed(2)+unit;
const krw=(x:number|null)=>x===null?'미확인':(x>0?'+':'')+(x/1e8).toLocaleString('ko-KR',{maximumFractionDigits:1})+'억';
const share=(x:number|null)=>x===null?'미확인':(x*100).toFixed(1)+'%';
function Row({group:g,actor,price}:{group:SectorGroup;actor:Actor;price:PriceGroup|null}){
 const a=g[actor],p=a.paired;
 return <div className="blue-research-card">
 <strong>{g.industry??'미분류'}</strong>
 <div className="blue-metrics"><div className="blue-metric"><small>관측 순매수</small><b>{krw(a.net)}</b></div><div className="blue-metric"><small>매수 종목 비율</small><b>{share(a.known?a.buy/a.known:null)}</b></div><div className="blue-metric"><small>최대 매수 종목 비중</small><b>{share(a.topShare)}</b></div></div>
 <p>수급 확인 {a.known}/{g.eligible}개 · 순매수 {a.buy} / 순매도 {a.sell} / 0 {a.zero} · 미확인 {g.eligible-a.known}</p>
 {a.top&&<p>최대 순매수 {a.top.name} ({a.top.code}) {krw(a.top.net)}</p>}
 <small>이 업종의 시장 관측 양수 금액 비중 {share(a.marketShare)} · 기관·외국인 동반 양수 {g.bothBuy}/{g.bothKnown}개 (공통 확인 범위)</small>
 {price&&<div className="blue-note"><strong>동일 기간 가격 관측</strong><div className="blue-metrics"><div className="blue-metric"><small>종가 변화 중앙값</small><b>{pct(price.rawMedian)}</b></div><div className="blue-metric"><small>시장 대비 중앙값</small><b>{pct(price.relativeMedian,'%p')}</b></div><div className="blue-metric"><small>시장 초과 종목</small><b>{price.outperform}/{price.priceKnown}</b></div></div><p>가격 확인 {price.priceKnown}/{price.eligible}{price.priceKnown<10?' · 소표본':''} · 상승 {price.up}개 · 당일 거래대금/직전 5일 평균 중앙 {price.amountMedian===null?'미확인':price.amountMedian.toFixed(2)+'배'} ({price.amountKnown}개)</p><details><summary>가격·수급 동시 확인 범위</summary><p>{price[actor].paired}개 · 관측 순매수 {krw(price[actor].net)}</p><p>순매수 {price[actor].buy}개 중앙 {pct(price[actor].buyMedian)} · 순매도 {price[actor].sell}개 중앙 {pct(price[actor].sellMedian)} · 0 {price[actor].zero}개</p></details></div>}
 {p&&<div className="blue-note"><strong>당일 변화 · 동일 관측 종목 {p.known}개</strong><p>직전 4일 합계 {krw(p.prior4)} → 당일 {krw(p.d0)}</p><small>5일 합계와 당일 수급을 모두 확인한 동일 종목만 비교</small></div>}
 </div>;
}
export default function SectorFlowReference(){
 const [market,setMarket]=useState('KOSPI'),[horizon,setHorizon]=useState(5),[actor,setActor]=useState<Actor>('institution'),[sort,setSort]=useState<'net'|'breadth'|'relative'>('net'),[all,setAll]=useState(false);
 const m=ref?.markets.find(x=>x.market===market),result=sectorFlowGroups(ref,market,horizon,actor,sort==='breadth'?'breadth':'net'),pw=sectorPriceWindow(priceRef,market,horizon);
 const groups=sort==='relative'&&pw?result.groups.slice().sort((a,b)=>(sectorPriceGroup(pw,b.industry)?.relativeMedian??-Infinity)-(sectorPriceGroup(pw,a.industry)?.relativeMedian??-Infinity)||String(a.industry).localeCompare(String(b.industry),'ko')):result.groups;
 return <section className="blue-research-card"><strong>공식 업종별 기관·외국인 수급 연구</strong>
 {!ref||!m?<p>검산된 업종 수급 자료 미게시</p>:<>
 <small>기준일 {ref.day} · 검산된 마감 후 참고 자료 · 실시간 아님 · <a href={'https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/'+ref.sourceRun} target="_blank" rel="noreferrer">원본 실행</a></small>
 <div className="blue-periods">{['KOSPI','KOSDAQ'].map(k=><button key={k} aria-pressed={market===k} onClick={()=>{setMarket(k);setAll(false);}}>{k}</button>)}</div>
 <div className="blue-periods">{[1,3,5].map(h=><button key={h} aria-pressed={horizon===h} onClick={()=>{setHorizon(h);setAll(false);}}>{h}일</button>)}</div>
 <div className="blue-periods">{(['institution','foreign_total'] as const).map(a=><button key={a} aria-pressed={actor===a} onClick={()=>{setActor(a);setAll(false);}}>{a==='institution'?'기관':'외국인합계'}</button>)}</div>
 <label>정렬 <select value={sort} onChange={e=>{setSort(e.target.value==='breadth'?'breadth':e.target.value==='relative'&&pw?'relative':'net');setAll(false);}}><option value="net">관측 순매수 금액</option><option value="breadth">관측 순매수 종목 비율</option>{pw&&<option value="relative">가격 시장 대비 중앙값</option>}</select></label>
 <p>대상일 업종 분류 {m.classified}/{m.members}개 · 미확인 금액은 0 아님 · 최대 종목 비중은 업종 내 양수 금액 기준</p>
 {pw&&priceRef?<p>가격 기준 {pw.start} 종가 → {ref.day} 종가 · 시장 {pct(pw.marketReturn)} · 가격 확인 10개 이상 업종 중 시장 초과 중앙값 {pw.groups.filter(g=>g.industry!==null&&g.priceKnown>=10&&(g.relativeMedian??-Infinity)>0).length}/{pw.groups.filter(g=>g.industry!==null&&g.priceKnown>=10).length} · <a href={'https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/'+priceRef.sourceRun} target="_blank" rel="noreferrer">가격 검산 기록</a></p>:<small>같은 수급 원천의 가격 관측 미게시</small>}
 {groups.slice(0,all?groups.length:5).map(g=><Row group={g} actor={actor} price={sectorPriceGroup(pw,g.industry)} key={g.industry}/>)}
 {groups.length>5&&<button onClick={()=>setAll(v=>!v)}>{all?'상위 5개만':'전체 업종 보기'}</button>}
 {result.unclassified&&<details><summary>미분류 관측 ({result.unclassified.eligible}개)</summary><Row group={result.unclassified} actor={actor} price={sectorPriceGroup(pw,null)}/></details>}
 <p className="blue-note">KRX 공식 업종은 로봇·보안 등 복수 시장 테마와 다릅니다. 수급은 확인된 부분집합이며 가격 강세나 상승 확산, 매수 추천을 뜻하지 않습니다. 외국인합계는 기타외국인을 포함합니다. 가격은 수정주가가 아닌 종가 관측으로, 기업행동 및 미래 성과는 미검증입니다. 동일 기간 수급과 가격의 동시 관측은 선행성·매수 추천이 아닙니다.</p>
 </>}
 </section>;
}
