import {useState} from 'react';
import {SECTOR_FLOW_REFERENCE} from './sector-flow-data';
import {parseSectorFlow,sectorFlowGroups,type Actor,type SectorGroup} from './sector-flow-reference';
const ref=parseSectorFlow(SECTOR_FLOW_REFERENCE);
const krw=(x:number|null)=>x===null?'미확인':(x>0?'+':'')+(x/1e8).toLocaleString('ko-KR',{maximumFractionDigits:1})+'억';
const share=(x:number|null)=>x===null?'미확인':(x*100).toFixed(1)+'%';
function Row({group:g,actor}:{group:SectorGroup;actor:Actor}){
 const a=g[actor],p=a.paired;
 return <div className="blue-research-card">
 <strong>{g.industry??'미분류'}</strong>
 <div className="blue-metrics"><div className="blue-metric"><small>관측 순매수</small><b>{krw(a.net)}</b></div><div className="blue-metric"><small>매수 종목 비율</small><b>{share(a.known?a.buy/a.known:null)}</b></div><div className="blue-metric"><small>최대 매수 종목 비중</small><b>{share(a.topShare)}</b></div></div>
 <p>수급 확인 {a.known}/{g.eligible}개 · 순매수 {a.buy} / 순매도 {a.sell} / 0 {a.zero} · 미확인 {g.eligible-a.known}</p>
 {a.top&&<p>최대 순매수 {a.top.name} ({a.top.code}) {krw(a.top.net)}</p>}
 <small>이 업종의 시장 관측 양수 금액 비중 {share(a.marketShare)} · 기관·외국인 동반 양수 {g.bothBuy}/{g.bothKnown}개 (공통 확인 범위)</small>
 {p&&<div className="blue-note"><strong>당일 변화 · 동일 관측 종목 {p.known}개</strong><p>직전 4일 합계 {krw(p.prior4)} → 당일 {krw(p.d0)}</p><small>5일 합계와 당일 수급을 모두 확인한 동일 종목만 비교</small></div>}
 </div>;
}
export default function SectorFlowReference(){
 const [market,setMarket]=useState('KOSPI'),[horizon,setHorizon]=useState(5),[actor,setActor]=useState<Actor>('institution'),[sort,setSort]=useState<'net'|'breadth'>('net'),[all,setAll]=useState(false);
 const m=ref?.markets.find(x=>x.market===market),result=sectorFlowGroups(ref,market,horizon,actor,sort);
 return <section className="blue-research-card"><strong>공식 업종별 기관·외국인 수급 연구</strong>
 {!ref||!m?<p>검산된 업종 수급 자료 미게시</p>:<>
 <small>기준일 {ref.day} · 검산된 마감 후 참고 자료 · 실시간 아님 · <a href={'https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/'+ref.sourceRun} target="_blank" rel="noreferrer">원본 실행</a></small>
 <div className="blue-periods">{['KOSPI','KOSDAQ'].map(k=><button key={k} aria-pressed={market===k} onClick={()=>{setMarket(k);setAll(false);}}>{k}</button>)}</div>
 <div className="blue-periods">{[1,3,5].map(h=><button key={h} aria-pressed={horizon===h} onClick={()=>{setHorizon(h);setAll(false);}}>{h}일</button>)}</div>
 <div className="blue-periods">{(['institution','foreign_total'] as const).map(a=><button key={a} aria-pressed={actor===a} onClick={()=>{setActor(a);setAll(false);}}>{a==='institution'?'기관':'외국인합계'}</button>)}</div>
 <label>정렬 <select value={sort} onChange={e=>{setSort(e.target.value==='breadth'?'breadth':'net');setAll(false);}}><option value="net">관측 순매수 금액</option><option value="breadth">관측 순매수 종목 비율</option></select></label>
 <p>대상일 업종 분류 {m.classified}/{m.members}개 · 미확인 금액은 0 아님 · 최대 종목 비중은 업종 내 양수 금액 기준</p>
 {result.groups.slice(0,all?result.groups.length:5).map(g=><Row group={g} actor={actor} key={g.industry}/>)}
 {result.groups.length>5&&<button onClick={()=>setAll(v=>!v)}>{all?'상위 5개만':'전체 업종 보기'}</button>}
 {result.unclassified&&<details><summary>미분류 관측 ({result.unclassified.eligible}개)</summary><Row group={result.unclassified} actor={actor}/></details>}
 <p className="blue-note">KRX 공식 업종은 로봇·보안 등 복수 시장 테마와 다릅니다. 수급은 확인된 부분집합이며 가격 강세나 상승 확산, 매수 추천을 뜻하지 않습니다. 외국인합계는 기타외국인을 포함합니다.</p>
 </>}
 </section>;
}
