import {useState} from 'react';
import {STOCK_FLOW_REFERENCE} from './stock-flow-data';
import {FLOW_HORIZONS,parseFlowReference,stockFlowEvidence,type FlowActor} from './stock-flow-reference';
export const publishedStockFlowReference=parseFlowReference(STOCK_FLOW_REFERENCE);
const ref=publishedStockFlowReference;
const amount=(x:number)=>(x/100000000).toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:1})+'억';
const actorLabel:Record<FlowActor,string>={institution:'기관',foreign_total:'외국인합계'};
export function StockFlowCard({code,day,confirmed=false,compact=false,market}:{code:string;day:string;confirmed?:boolean;compact?:boolean;market?:'KOSPI'|'KOSDAQ'}){
 const e=stockFlowEvidence(ref,day,code,confirmed,market);
 if(!e)return !compact&&confirmed?<small>종목별 수급 · 해당 기준일 검산 자료 미게시</small>:null;
 if(!e.any)return compact?null:<small>{day} 마감 후 수급 · 해당 종목 검산 순매수 금액 미게시 (순매도라는 의미 아님)</small>;
 if(compact)return <div className="stock-classification-line"><span className="stock-classification-tag">{e.both?'기관·외국인 동반 순매수':'검산 순매수 관측'} · 마감 후</span><small>{e.values.filter(v=>v.both||!e.both&&(v.institution||v.foreign)).map(v=>v.horizon+'일').join(' · ')}</small></div>;
 return <div className="stock-business-reference"><strong>{day} 기관·외국인 수급 · 마감 후 확인</strong>{e.values.map(v=><div className="stock-classification-line" key={v.horizon}><small>{v.horizon}거래일</small><span>기관 {v.institution?amount(v.institution.netKrw):'미게시'}</span><span>외국인 {v.foreign?amount(v.foreign.netKrw):'미게시'}</span>{v.both&&<span className="stock-classification-tag">동반 순매수</span>}</div>)}<small>직접 검산된 양수 금액만 표시 · 미게시=미확인 · 신호일 종가 매매 당시 이용 가능했다는 뜻이 아님</small></div>;
}
export default function StockFlowBoard(){
 const [market,setMarket]=useState<'KOSPI'|'KOSDAQ'>('KOSPI'),[horizon,setHorizon]=useState<number>(5),[actor,setActor]=useState<FlowActor>('institution'),[pool,setPool]=useState(false);
 const m=ref?.markets.find(x=>x.market===market),g=m?.groups.find(x=>x.actor===actor&&x.horizon===horizon);
 return <section className="blue-research-card">
 <strong>기관·외국인 종목별 순매수 관찰</strong>
 {!ref||!g||!m?<p>검산된 수급 자료 미게시</p>:<>
 <small>기준일 {ref.day} · 마감 후 보관 자료 · 실시간 아님 · <a href={'https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/'+ref.sourceRun} target="_blank" rel="noreferrer">수집 기록</a></small>
 <div className="blue-periods">{(['KOSPI','KOSDAQ'] as const).map(x=><button type="button" key={x} aria-pressed={market===x} onClick={()=>setMarket(x)}>{x}</button>)}</div>
 <div className="blue-periods">{FLOW_HORIZONS.map(x=><button type="button" key={x} aria-pressed={horizon===x} onClick={()=>setHorizon(x)}>{x}일</button>)}</div>
 <div className="blue-periods">{(['institution','foreign_total'] as const).map(x=><button type="button" key={x} aria-pressed={actor===x} onClick={()=>setActor(x)}>{actorLabel[x]}</button>)}</div>
 <label><input type="checkbox" checked={pool} onChange={e=>setPool(e.target.checked)}/> 직접 검산 후보 풀 순위</label>
 <p>원천 확인 {g.known.toLocaleString()}/{g.eligible.toLocaleString()}종목 ({(100*g.known/g.eligible).toFixed(1)}%) · 직접 검산 {m.samples}종목</p>
 <small>{pool?'검산 후보 풀 '+g.poolKnown+'종목 중 양수 상위 (시장 순위 아님)':'원천 확인 종목 내 양수 상위 (전시장 순위 아님)'}</small>
 {(pool?g.poolRows:g.rows).map(r=><div key={r.code} className="blue-metric"><b>{r.rank}위 · {r.code} · {amount(r.netKrw)}</b><small>{r.checked?'직접 검산 일치':'개별 검산 미실시'}</small></div>)}
 {(pool?g.poolBoundaryTie:g.boundaryTie)&&<small>10위와 동일 금액인 미표시 종목 있음</small>}
 <small>외국인합계는 기타외국인을 포함 · 종목명 매핑 미확인으로 종목코드 표시 · 누락은 0이 아님 · 추천/자동 선별 아님</small>
 </>}
 </section>;
}
