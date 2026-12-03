import LineRoleSummary from './LineRoleSummary';
import {RhythmStructureSummary} from './RhythmStructurePanel';
import RhythmCaseEvidence, {rhythmPhase,rhythmEvidenceStatus} from './RhythmCaseEvidence';
import {validRhythmRecord} from './rhythm-observation.mjs';
import './rhythm-observation.css';
const pct=(n:number)=>(n>0?'+':'')+n.toFixed(2)+'%';
export default function RhythmCardSummary({day,baseline,extras,signals,provisional}:{day:string;baseline:number|null;extras:Record<string,unknown>;signals?:string[];provisional?:boolean}){
 const raw=extras?.rhythm_observation_v1;
 if(provisional||baseline===null||!validRhythmRecord(raw,day,baseline)||raw.version!==2||raw.capture!=='DISPLAY')return <div className="rhythm-card-summary"><b>발견일 리듬</b><div className="rhythm-entry-status"><strong>진입 판단 보류</strong><small>{provisional?'잠정 신호 · 확정봉 대기':'저장 리듬 미확인'}</small></div><LineRoleSummary day={day} baseline={baseline} extras={extras} signals={signals} provisional={provisional}/></div>;
 const r=raw,last=r.band.at(-1);
 const values=[0,...r.band.flatMap(p=>[p.low,p.high])],lo=Math.min(...values),hi=Math.max(...values),span=Math.max(hi-lo,1);
 const x=(i:number)=>5+i*11,y=(n:number)=>66-60*(n-lo)/span;
 const line=r.band.map(p=>x(p.step)+','+y(p.mid)).join(' ');
 const area=[...r.band.map(p=>x(p.step)+','+y(p.high)),...[...r.band].reverse().map(p=>x(p.step)+','+y(p.low))].join(' ');
 return <div className="rhythm-card-summary">
 <div className="rhythm-card-head"><b>발견일 리듬</b><small>{day.slice(5)} · 고점 정정</small></div>
 <div className="rhythm-entry-status"><strong>진입 판단 보류</strong><small>{last?'예측력 미검증 · 과거 사례 참고':rhythmEvidenceStatus(r)}</small></div>
 <div className="rhythm-card-body"><div>
 <strong>{!last?rhythmPhase(r):last.mid>0?'과거 10봉 중앙 상승':last.mid<0?'과거 10봉 중앙 하락':'과거 10봉 중앙 보합'}</strong>
 <small>상승 {r.up===null?'—':r.up.toFixed(2)+'배'} · 하락 {r.down===null?'—':r.down<0?'고점 상회':r.down.toFixed(2)+'배'}</small>
 <small>{r.sampleDays.length?'최근 사례 '+r.sampleDays[0]+' · '+r.sampleDays.length+'건':rhythmEvidenceStatus(r)}</small>
 {last&&<b className={last.mid>0?'r1593-delta-up':last.mid<0?'r1593-delta-down':''}>10봉 중앙 {pct(last.mid)} · {r.sampleDays.length}건</b>}
 </div>{last&&<svg viewBox="0 0 120 80" role="img" aria-label="발견일 기준 과거 유사 구간 참고 경로"><line x1="5" x2="115" y1={y(0)} y2={y(0)} stroke="#a7b5c5" strokeDasharray="3 3"/><polygon points={area} fill="#e65a4930"/><polyline points={line} fill="none" stroke={last.mid>=0?'#c84637':'#2467c6'} strokeWidth="2" strokeDasharray="4 3"/><text x="5" y="78" fontSize="9">0</text><text x="115" y="78" textAnchor="end" fontSize="9">10봉</text></svg>}</div>
 <section className="line-analysis-card" aria-label="발견일 기준선 분석">
  <b className="line-analysis-title">기준선 분석</b>
  <LineRoleSummary day={day} baseline={baseline} extras={extras} signals={signals}/>
  <RhythmStructureSummary value={r.structure} day={day} baseline={baseline}/>
 </section>
 <small>발견일 기준 · 현재 매수·매도 신호 아님</small>
 <details className="rhythm-sample-details" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}><summary>과거 사례 날짜 · 선택 기준 ({r.sampleDays.length}건)</summary>
 <p>{r.sampleDays.length?r.sampleDays.join(' · '):'선택된 사례 없음'}</p>
 <RhythmCaseEvidence record={r}/>
 <p>각 비교일 당시 가장 최근 확정 고점 이후 동일 경과 {r.elapsed??'—'}봉 및 고점 대비 같은 방향. 후속 10봉이 이미 끝난 비중첩 최근 최대 5개.</p>
 <p>정량 유사도 점수 없음. 파동 모양·거래량·시장·검색 신호의 유사성은 이 선택 기준에 포함되지 않습니다.</p>
 </details>
 </div>;
}
