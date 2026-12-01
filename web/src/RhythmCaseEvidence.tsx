import type {RhythmRecord} from './rhythm-observation.mjs';
const pct=(n:number)=>(n>0?'+':'')+n.toFixed(2)+'%';
const cash=(n:number)=>n.toLocaleString('ko-KR')+'원';
export function rhythmPhase(r:RhythmRecord){
 if(r.high===null)return '확정 고점 미확인';
 return r.baseline>r.high?'이전 확정 고점 상회':r.baseline===r.high?'이전 확정 고점과 동일':'이전 확정 고점 하회';
}
export function rhythmEvidenceStatus(r:RhythmRecord){
 if(r.band.length)return '과거 '+r.sampleDays.length+'건 · 참고 경로';
 if(r.sampleDays.length)return '과거 '+r.sampleDays.length+'건 · 종합 경로 보류';
 if(r.high===null)return '최근 확정 고점 미확인';
 if(r.priorLow===null)return '이전 확정 저점 미확인';
 if(r.waveCount<5)return '완료 기준 파동 부족 ('+r.waveCount+'/5)';
 return '선정 기준에 맞는 과거 사례 없음';
}
export default function RhythmCaseEvidence({record:r}:{record:RhythmRecord}){
 return <div className="rhythm-evidence">
 <p><b>{rhythmPhase(r)}</b>{r.high!==null&&<> · 고점 대비 {pct(100*(r.baseline/r.high-1))}</>}</p>
 <p>최근 확정 고점 {r.highDay??'미확인'} · {r.elapsed??'—'}봉 경과<br/>이전 저점 {r.priorLowDay??'날짜 미기록'} {r.priorLow===null?'':cash(r.priorLow)}</p>
 <p>확보 {r.bars}봉 · 완료 기준 파동 {r.waveCount}회 · {rhythmEvidenceStatus(r)}</p>
 {r.sampleDetails?.length?<>{r.sampleDetails.map(s=>{
 const lo=Math.min(0,...s.path),hi=Math.max(0,...s.path),span=Math.max(hi-lo,1);
 const y=(n:number)=>43-36*(n-lo)/span;
 return <div key={s.day} className="rhythm-case-row">
 <b>{s.day} · {cash(s.close)}</b><small>기준 고점 {s.highDay} · {cash(s.high)} · 대비 {pct(s.relativeHigh)}</small>
 <div className="rhythm-case-returns">{[3,5,10].map((h,i)=>{const n=[s.ret3,s.ret5,s.ret10][i];return <span key={h}>{h}봉 <b className={n>0?'r1593-delta-up':n<0?'r1593-delta-down':''}>{pct(n)}</b></span>})}</div>
 <svg viewBox="0 0 130 52" role="img" aria-label={s.day+' 실제 과거 10봉 종가 수익률'}><line x1="5" x2="125" y1={y(0)} y2={y(0)} stroke="#a7b5c5" strokeDasharray="3 3"/><polyline points={s.path.map((n,i)=>(5+i*12)+','+y(n)).join(' ')} stroke="#296ab9" strokeWidth="2" fill="none"/></svg>
 <small>후속 마지막 봉 {s.endDay} · 실제 과거 종가 기준</small>
 </div>;})}</>:r.sampleDays.length?<p>과거 사례 날짜: {r.sampleDays.join(' · ')}. 개별 성과는 최초 저장 당시 기록되지 않았습니다.</p>:<p>현재 선정 기준의 완료 비교 사례가 없습니다. 위 고점·저점은 현재 관찰 가능한 구조입니다.</p>}
 <small>같은 종목·동일 고점 경과 봉수·동일 방향의 완료 사례입니다. 유사도 점수나 같은 검색 신호를 의미하지 않습니다. 저장봉 기준이며 거래일 연속성·기업행위 미검증.</small>
 </div>;
}
