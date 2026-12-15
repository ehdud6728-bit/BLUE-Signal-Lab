import {patternLabel} from './research-pattern-label';
import AiPatternSymbols from './AiPatternSymbols';
import type {AiCaseSelection} from './ai-case-selection';
import './adaptive-research.css';
import {useState} from 'react';
import {RECENT_ASOF,RECENT_ROWS,RECENT_SESSIONS,RECENT_RECOMMENDATIONS} from './recent-pattern-data';
export default function RecentPatternRanking({section='ranking',api,latestDay,onSearchToday}:{section?:'ranking'|'recommend';api:string;latestDay:string|null;onSearchToday?:(s:AiCaseSelection)=>void}){
 const [h,setH]=useState(3);
 const [sort,setSort]=useState('up');
 const [limit,setLimit]=useState(12),[query,setQuery]=useState('');
 const rows=Object.entries(RECENT_ROWS).flatMap(([name,rs])=>rs.filter(r=>r[0]===h).map(r=>({name,r}))).sort((a,b)=>b.r[sort==='median'?5:sort==='mean'?4:sort==='sample'?1:3]-a.r[sort==='median'?5:sort==='mean'?4:sort==='sample'?1:3]||a.name.localeCompare(b.name));
 const filtered=rows.filter(x=>!query.trim()||(patternLabel(x.name)+' '+x.name).toLowerCase().includes(query.trim().toLowerCase()));
 return <div className="r15106-search-pattern-evidence blue-research rc-ranking-view">
 <strong>{section==='ranking'?'최근 기술패턴 순위':'단기 추천 조건'}</strong>
 <small>{RECENT_ASOF} 기준 · 검증 일봉 {RECENT_SESSIONS}일 · 탐색적 연구</small>
 <div className="blue-periods">{[1,2,3,5,10,20].map(n=><button type="button" key={n} aria-pressed={h===n} onClick={()=>{setH(n);setLimit(12)}} style={{fontWeight:h===n?700:400}}>{n}일</button>)}</div>
 {section==='ranking'&&<><div className="rc-filter rc-ranking-controls"><label>패턴 찾기<input type="search" value={query} placeholder="예: 엔벨, RSI" onChange={e=>{setQuery(e.target.value);setLimit(12)}}/></label><label>정렬 <select value={sort} onChange={e=>{setSort(e.target.value);setLimit(12)}}><option value="up">상승 관측률</option><option value="median">중앙 수익률</option><option value="mean">평균 수익률</option><option value="sample">표본 수</option></select></label></div>
 <small>{filtered.length}개 조건 · {Math.min(limit,filtered.length)}개 표시</small>{!filtered.length&&<p>해당 패턴이 없습니다.</p>}
 {filtered.slice(0,limit).map(({name,r},i)=><div key={name} className="blue-research-card"><strong>{i+1}. {patternLabel(name)}</strong><div className="blue-metrics">{[['상승 관측률',r[3]],['중앙 수익률',r[5]],['평균 수익률',r[4]]].map(([label,value],i)=><div className="blue-metric" key={String(label)}><small>{label}</small><b className={i===0?'':Number(value)>0?'gain':Number(value)<0?'loss':''}>{Number(value).toFixed(2)}%</b></div>)}</div><small className="blue-meta">표본 {r[1]}건 · 신호일 {r[2]}일</small><AiPatternSymbols key={name+'|'+h} selection={{asof:RECENT_ASOF,group:'rankings',pattern:name,horizon:h}} expected={r[1]} api={api} latestDay={latestDay} onSearchToday={onSearchToday}/></div>)}
 {filtered.length>limit&&<button type="button" className="rc-action" onClick={()=>setLimit(v=>v+12)}>12개 더 보기 ({filtered.length-limit}개 남음)</button>}
 {limit>12&&<button type="button" className="rc-action" onClick={()=>setLimit(12)}>처음 12개만 보기</button>}
 </>}
 {section==='recommend'&&<>{(RECENT_RECOMMENDATIONS as Array<{group:string;pattern:string;horizon_trading_days:number;tier:string;positive_return_probability_pct:number;sample_count:number;median_return_pct:number}>).filter(r=>r.tier==='SHORT_RECOMMENDATION'&&r.horizon_trading_days===h).map(r=><div className="blue-research-card recommended" key={r.group+'|'+r.pattern+'|'+r.horizon_trading_days}><strong title={r.pattern}>{patternLabel(r.pattern)}</strong><div className="blue-metrics"><div className="blue-metric"><small>상승 관측률</small><b>{r.positive_return_probability_pct.toFixed(2)}%</b></div><div className="blue-metric"><small>중앙 수익률</small><b className="gain">+{r.median_return_pct.toFixed(2)}%</b></div><div className="blue-metric"><small>표본</small><b>{r.sample_count}건</b></div></div><AiPatternSymbols key={r.group+'|'+r.pattern+'|'+h} selection={{asof:RECENT_ASOF,group:r.group,pattern:r.pattern,horizon:h}} expected={r.sample_count} api={api} latestDay={latestDay} onSearchToday={onSearchToday}/></div>)}<small>추천은 표본 내 관측 기준이며 종목 일치 검증과 별개입니다.</small></>}
 <small>과거 관측 결과이며 미래 확률이 아닙니다. 기업행동 조정 및 독립 검증 미완료. 기간별 표본이 다릅니다.</small>
 </div>;
}
