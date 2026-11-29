import {exploratorySearchTip,SEARCH_TIP_REPLICATION} from './exploratory-search-tip';
import './exploratory-search-tip.css';
export default function ExploratorySearchTip({day,extras,provisional}:{day:string;extras?:Record<string,unknown>;provisional?:boolean}){
 const tip=exploratorySearchTip(day,extras,provisional);
 if(!tip)return null;
 const e=tip.evidence,r=SEARCH_TIP_REPLICATION;
 const pct=(n:number,d:number)=>(100*n/d).toFixed(1)+'%';
 return <aside className="blue-exploratory-tip" aria-label="연구 진행 중 참고 정보" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
   <strong>{tip.title} · 기간별 결과 엇갈림</strong>
   <span>11월 초 재검증: 10일 +15% 도달 {pct(r.ten.yesHit15,r.ten.yes)} vs {pct(r.ten.noHit15,r.ten.no)}</span>
   <small>GC 발생 vs 미발생 · 전체 우위 미재현 · 추천 아님</small>
   <details><summary>기간별 연구 근거</summary>
     <small>11/16~26 초기 연구 · 5일 최고수익 평균 +{e.yesPeak.toFixed(2)}% vs +{e.noPeak.toFixed(2)}% · {e.yes} vs {e.no}건</small>
     <small>+15% 도달 {pct(e.yesHit15,e.yes)} vs {pct(e.noHit15,e.no)} · -10% 도달 {pct(e.yesDown10,e.yes)} vs {pct(e.noDown10,e.no)}</small>
     <small>11/2~13 재검증 · 5일 최고수익 평균 +{r.five.yesPeak.toFixed(2)}% vs +{r.five.noPeak.toFixed(2)}% · {r.five.yes} vs {r.five.no}건</small>
     <small>+15% 도달 {pct(r.five.yesHit15,r.five.yes)} vs {pct(r.five.noHit15,r.five.no)} · -10% 도달 {pct(r.five.yesDown10,r.five.yes)} vs {pct(r.five.noDown10,r.five.no)}</small>
     <small>10일 최고수익 평균 +{r.ten.yesPeak.toFixed(2)}% vs +{r.ten.noPeak.toFixed(2)}% · {r.ten.yes} vs {r.ten.no}건 · -10% 도달 {pct(r.ten.yesDown10,r.ten.yes)} vs {pct(r.ten.noDown10,r.ten.no)}</small>
     <small>11/27 관찰 기준 · 다음날 시가 기준 재현 신호 · {tip.retrospective?'사후 참고 · ':''}초기 기간 10일 미성숙 · 관찰 기간 일부 중복 · 운영 이력 전수 검증 전</small>
   </details>
 </aside>;
}
