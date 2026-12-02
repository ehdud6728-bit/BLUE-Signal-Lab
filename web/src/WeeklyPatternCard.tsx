import {WEEKLY_PATTERN_DATA} from './weekly-pattern-data';
import {RECENT_ASOF} from './recent-pattern-data';
import {weeklyMatches,type WeeklyRow} from './weekly-pattern-match';
import {patternLabel} from './research-pattern-label';
import './weekly-pattern-card.css';
const pct=(n:number)=>n.toFixed(1)+'%';
const signed=(n:number)=>(n>0?'+':'')+n.toFixed(2)+'%';
export default function WeeklyPatternCard({day,signals,features,provisional}:{day:string;signals:string[];features:unknown;provisional?:boolean}){
 const result=weeklyMatches(WEEKLY_PATTERN_DATA,RECENT_ASOF,day,signals,features);
 if(!result?.rows.length)return null;
 const [r,...others]=result.rows;
 const details=(x:WeeklyRow)=><div className="weekly-pattern-detail" key={x.group+'|'+x.pattern}><b>{patternLabel(x.pattern)}</b><small>{x.tier==='WATCH'?'표본 부족 · 관찰':'표본 기준 충족'} · {x.wins}/{x.n} 상승 · {x.stocks}종목 · {x.dates}발생일</small><small>3봉 상승 {pct(x.up_pct)} · 중앙 {signed(x.median_pct)} · 평균 {signed(x.mean_pct)}</small><div className="weekly-daily">{x.daily.map(d=><span key={d.day}>{d.day.slice(5)} <b>{d.n?d.wins+'/'+d.n:'—'}</b></span>)}</div></div>;
 return <div className={'weekly-pattern-card '+(r.tier==='WATCH'?'weekly-watch':'')}>
 <div className="weekly-pattern-title">{r.tier==='WATCH'?'최근 5거래일 성과 관찰 · 표본 부족':'최근 5거래일 강세 패턴'}</div>
 <b className="weekly-pattern-name">{patternLabel(r.pattern)}</b>
 <div className="weekly-pattern-metrics"><div><small>과거 3봉 상승 관측률</small><strong>{pct(r.up_pct)}</strong></div><div><small>과거 중앙 수익률</small><strong>{signed(r.median_pct)}</strong></div></div>
 <small>{r.baseline_up_pct===null?'28일 비교 표본 없음':`동일 실행 28일 연구 ${pct(r.baseline_up_pct)} · 차이 ${r.up_pct>=r.baseline_up_pct?'+':''}${(r.up_pct-r.baseline_up_pct).toFixed(1)}%p · 기간 일부 중복`}</small>
 <small>{r.wins}/{r.n} 상승 · {r.stocks}종목 · {r.dates}발생일</small>
 <small>연구 {result.asof} · {result.retrospective?'사후 비교 · ':''}{provisional?'현재 신호 잠정 · ':''}과거 관측 결과 · 향후 재현성 미확인</small>
 <details onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}><summary>일별 성과 및 일치 조건 {result.rows.length}건</summary><small>성숙 신호일 {result.signalDays[0]}~{result.signalDays[4]} · 신호일 종가→3번째 감사 저장봉 종가. 과거 성과가 신규 표본에서도 반복되는지는 아직 확인되지 않았습니다. 실제 체결·수수료·거래일 연속성·기업행위 미검증.</small>{details(r)}{others.map(details)}</details>
 </div>;
}
