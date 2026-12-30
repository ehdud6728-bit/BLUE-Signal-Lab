/** Readable display projection only; never changes evidence selection or verdict. */
import {patternLabel} from './research-pattern-label.ts';
type Profit={pattern:string;horizon:number;n:number;up_pct:number;median_pct:number;worst_5pct_mean_pct:number;min_pct:number};
type Synthesis={label:string;positive:readonly string[];risk:readonly string[];limits:readonly string[];opposing:boolean};
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const signed=(x:unknown)=>finite(x)?(x>0?'+':'')+x.toFixed(2)+'%':'미확인';
const rate=(x:unknown)=>finite(x)&&x>=0&&x<=100?x.toFixed(1)+'%':'미확인';
export function compactResearchSummary(s:Synthesis,profits:readonly Profit[],high:readonly {status:string}[],retrospective:boolean,provisional:boolean,allProfits:readonly Profit[]=profits){
 // Already selected by specificity and sample, never by highest return.
 const r=profits[0];
 const title=s.opposing?'연구 결과 엇갈림':s.label==='과거 수익성 주의'?'과거 손실 주의':s.positive.length?'과거 성과 양호':'판단 자료 부족';
 const tail=allProfits.map(p=>p.worst_5pct_mean_pct).filter(v=>finite(v)&&v<0);
 const worst=allProfits.map(p=>p.min_pct).filter(v=>finite(v)&&v<0);
 const risk=tail.length||worst.length?[tail.length?'하위 5% 평균 '+signed(Math.min(...tail)):null,worst.length?'최악 종료 '+signed(Math.min(...worst)):null].filter(Boolean).join(' · '):null;
 const limits=[provisional?'장중 잠정':null,retrospective?'사후 참고':null,high.some(x=>x.status==='HOLDOUT_DISAGREES')?'후속 결과 불일치':null,high.some(x=>x.status==='INSUFFICIENT_HOLDOUT')?'후속 표본 부족':null,'독립 검증·비용 확인 필요'].filter(Boolean).join(' · ');
 return {title,pattern:r?patternLabel(r.pattern):null,scope:r?r.horizon+'일 종가 · '+r.n+'건'+(profits.length>1?' (대표 1/'+profits.length+'개 조건)':''):null,up:r?rate(r.up_pct):null,median:r?signed(r.median_pct):null,risk,riskScope:allProfits.length>1?'일치 수익성 조건 중 최저값':'해당 조건',caution:s.opposing?'조건마다 성과가 달라 일괄 판단하기 어렵습니다.':s.label==='과거 수익성 주의'?'과거 손실 근거가 있습니다.':s.risk.length&&!risk?'상세 손실 근거를 확인하세요.':null,limits};
}

