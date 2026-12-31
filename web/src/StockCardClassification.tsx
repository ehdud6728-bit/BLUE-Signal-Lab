import {stockCardClassification,etfThemeReference} from './stock-card-classification';
import './stock-card-classification.css';
import {StockFlowCard} from './StockFlowReference';
import LinkedStockContext from './LinkedStockContext';
import {currentBusinessReference} from './business-theme-reference';
import {matchingStrength,reportedTheme,type MarketStrength} from './search-market-strength';
export default function StockCardClassification({code,name,day,extras,strength=null,compact=false,flowConfirmed=false,referencePrice}:{code:string;name:string;day:string;extras?:Record<string,unknown>;strength?:MarketStrength|null;compact?:boolean;flowConfirmed?:boolean;referencePrice?:number|null}){
 const c=stockCardClassification(code,name,day,extras);
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
 const today=`${parts.year}-${parts.month}-${parts.day}`;
 const matches=matchingStrength(strength,today,c),news=reportedTheme(code,name,today,Date.now());
 const business=currentBusinessReference(code,name,today),etf=etfThemeReference(code,name,today,extras);
 const tags=[...c.labels.map(label=>({label,key:'index:'+label,event:false})),...(c.event?[{label:c.event.label,key:'event:'+c.event.label,event:true}]:[])];
 if(compact){
   // Keep current business references distinct from dated membership.
   const businessLabels=tags.length===0?(business?.labels??[]):[];
   const visible=tags.length?tags.slice(0,2):businessLabels.slice(0,2).map(label=>({label,key:'business:'+label,event:false}));
   const count=tags.length||businessLabels.length;
   const strong=matches[0];
   return <div className="stock-classification search-card-context" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
     <div className="stock-classification-line">
      <span className="stock-classification-industry">{c.industry??'업종 미확인'}{c.asof&&c.asof!==day?' · 이전':''}</span>
      {visible.map(t=><span className={'stock-classification-tag'+(t.event?' stock-classification-event':'')} key={t.key}>{t.label}{t.event?' · 보도':t.key.startsWith('business:')?' · 사업 참고':''}</span>)}
      {count>2&&<small>+{count-2}</small>}
     </div>
     {(news||strong)&&<div className="stock-classification-line stock-current-strength">
       {news?<a className="stock-classification-tag stock-strength-tag" href={news.url} target="_blank" rel="noreferrer">{news.label} · 당일 보도</a>:strong&&<span className="stock-classification-tag stock-strength-tag" title="현재 수신 자료 · 실제 거래일 미확인">현재 동일명 지수 {strong.label} +{strong.change.toFixed(2)}%</span>}
       {matches.length>1&&<small>+{matches.length-1}개</small>}
     </div>}
     <StockFlowCard code={code} day={day} confirmed={flowConfirmed} compact/>
     {referencePrice!==undefined&&<LinkedStockContext code={code} day={day} referencePrice={referencePrice} extras={extras} classification={c} currentMatches={matches} receiptDay={strength?.receiptDay} confirmed={flowConfirmed} compact/>}
   </div>;
 }
 return <div className="stock-classification" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
   <div className="stock-classification-line"><span className="stock-classification-industry">{c.industry?c.industry:'업종 미확인'}</span>
   {tags.length===0?<small>시장 테마 미확인</small>:tags.slice(0,3).map(t=><span className={'stock-classification-tag'+(t.event?' stock-classification-event':'')} key={t.key}>{t.label}{t.event?' · 보도':''}</span>)}
   {tags.length>3&&<small>+{tags.length-3}</small>}</div>
   {(matches.length>0||news)&&<div className="stock-classification-line stock-current-strength"><small>현재 강세 참고</small>{news&&<a className="stock-classification-tag stock-strength-tag" href={news.url} target="_blank" rel="noreferrer">{news.label} · {news.day.slice(5)}</a>}{matches.map(x=><span key={x.market+":"+x.code} className="stock-classification-tag stock-strength-tag" title={`동일명 지수 참고 · 분류 ${x.classificationDay} · 거래일 미확인`}>{x.kind==='THEME_INDEX'?'동일명 테마 지수':'동일명 업종'} {x.label} {x.change>0?"+":""}{x.change.toFixed(2)}%</span>)}</div>}
   <StockFlowCard code={code} day={day} confirmed={flowConfirmed}/>
   {referencePrice!==undefined&&<LinkedStockContext code={code} day={day} referencePrice={referencePrice} extras={extras} classification={c} currentMatches={matches} receiptDay={strength?.receiptDay} confirmed={flowConfirmed}/>}
   {(c.asof||c.event)&&<details><summary>분류 근거{c.asof?' · '+c.asof.slice(5):''}</summary>
   {c.asof&&<small>KRX 업종 · {c.asof} 기준{c.asof!==day?' (이전 자료 참고)':''}. 테마는 일부 지수의 요청일 구성종목이며 과거 편입일 독립 확인 전입니다.</small>}
   {c.themes.map((t,i)=><small key={t.index+':'+i}>{t.label} · {t.index}</small>)}
   {c.event&&<small>{c.event.label} · {c.event.basis} ({c.event.day}) · <a href={c.event.url} target="_blank" rel="noreferrer">{c.event.source} 원문</a>. 현재 보유 여부와 당일 주가 상승 원인은 미확인입니다.</small>}
   </details>}
   {etf&&<div className="stock-business-reference"><div className="stock-classification-line"><small>ETF 테마 참고 · {etf.asof.slice(5)}</small>{etf.labels.map(t=><span className="stock-classification-tag" key={t}>{t}</span>)}</div><details><summary>ETF 편입 근거</summary>{etf.refs.map(t=><small key={t.fund_code}>{t.label} · {t.fund_name} ({t.fund_code})</small>)}<small>KIS {etf.asof} 조회 응답 기준. 조회 종목 일부일 수 있으며, 검색 당시 소속이나 사업 관련성·주도 테마를 보증하지 않습니다.</small></details></div>}
   {business&&<div className="stock-business-reference"><div className="stock-classification-line"><small>{business.datedEvidence?`공시 근거 · ${business.sourceDay??'날짜 미확인'} · 최신 변경 미확인`:`사업 참고 · ${business.reviewedOn.slice(5)}`}{business.reviewDue?' · 재검토 필요':''}</small>{business.labels.map(t=><span className="stock-classification-tag stock-business-tag" key={t}>{t}</span>)}{business.reviewedThemes?.filter(t=>t.relation==='POTENTIAL').map(t=><span className="stock-classification-tag stock-classification-event" key={'potential:'+t.label}>{t.label} · 개발/잠재</span>)}</div><details><summary>사업 분류 근거</summary><small>{business.basis} · {business.sourceDay??'원문 게시일 미확인'} · <a href={business.url} target="_blank" rel="noreferrer">{business.source}</a></small>{business.relatedUrls?.map((url,i)=><small key={url}><a href={url} target="_blank" rel="noreferrer">추가 공식 근거 {i+1}</a></small>)}{business.reviewedThemes?.map(t=><small key={t.label}>{t.label} · {t.relation==='CORE'?'핵심':t.relation==='RELATED'?'관련':'개발/잠재'} · {t.basis} · <a href={t.url} target="_blank" rel="noreferrer">{t.source}</a> ({t.sourceDay??'게시일 미확인'})</small>)}<small>{business.reviewedOn} 자료 검토. {business.datedEvidence?'표시된 공시 날짜의 사업 근거이며 최신 사업 지속 및 정정 여부는 미확인입니다.':'현재 사업 관련 참고입니다.'} 검색 당시의 시장 테마 소속 및 당일 강세 여부가 아닙니다.</small></details></div>}
 </div>;
}


