import {validRhythmRecord} from './rhythm-observation.mjs';
import './rhythm-observation.css';
const pct=(n:number)=>(n>0?'+':'')+n.toFixed(2)+'%';
export default function RhythmCardSummary({day,baseline,extras,provisional}:{day:string;baseline:number|null;extras:Record<string,unknown>;provisional?:boolean}){
 const raw=extras?.rhythm_observation_v1;
 if(provisional||baseline===null||!validRhythmRecord(raw,day,baseline)||raw.capture!=='DISPLAY')return <div className="rhythm-card-summary"><b>발견일 리듬</b><small>{provisional?'잠정 신호 · 확정봉 대기':'저장 리듬 미확인'}</small></div>;
 const r=raw,last=r.band.at(-1);
 const values=[0,...r.band.flatMap(p=>[p.low,p.high])],lo=Math.min(...values),hi=Math.max(...values),span=Math.max(hi-lo,1);
 const x=(i:number)=>5+i*11,y=(n:number)=>66-60*(n-lo)/span;
 const line=r.band.map(p=>x(p.step)+','+y(p.mid)).join(' ');
 const area=[...r.band.map(p=>x(p.step)+','+y(p.high)),...[...r.band].reverse().map(p=>x(p.step)+','+y(p.low))].join(' ');
 return <div className="rhythm-card-summary">
 <div className="rhythm-card-head"><b>발견일 리듬</b><small>{day.slice(5)} · 참고 분석</small></div>
 <div className="rhythm-card-body"><div>
 <strong>{!last?'경로 자료 부족':last.mid>0?'과거 유사 경로 상승':last.mid<0?'과거 유사 경로 하락':'과거 유사 경로 보합'}</strong>
 <small>상승 {r.up===null?'—':r.up.toFixed(2)+'배'} · 하락 {r.down===null?'—':r.down<0?'고점 상회':r.down.toFixed(2)+'배'}</small>
 {last&&<b className={last.mid>0?'r1593-delta-up':last.mid<0?'r1593-delta-down':''}>10봉 중앙 {pct(last.mid)} · {r.sampleDays.length}건</b>}
 </div>{last&&<svg viewBox="0 0 120 80" role="img" aria-label="발견일 기준 과거 유사 구간 참고 경로"><line x1="5" x2="115" y1={y(0)} y2={y(0)} stroke="#a7b5c5" strokeDasharray="3 3"/><polygon points={area} fill="#e65a4930"/><polyline points={line} fill="none" stroke={last.mid>=0?'#c84637':'#2467c6'} strokeWidth="2" strokeDasharray="4 3"/><text x="5" y="78" fontSize="9">0</text><text x="115" y="78" textAnchor="end" fontSize="9">10봉</text></svg>}</div>
 <small>진입 판단 보류 · 과거 사례, 현재 예측 아님</small>
 </div>;
}
