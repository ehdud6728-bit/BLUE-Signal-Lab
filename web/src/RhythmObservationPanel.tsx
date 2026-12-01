import RhythmCaseEvidence, {rhythmEvidenceStatus} from './RhythmCaseEvidence';
import {useMemo,useState} from 'react';
import type {AuditedRhythmPath} from './price-compare';
import {makeRhythmRecord,compareRhythm,validRhythmRecord,type RhythmRecord,type RhythmComparison} from './rhythm-observation.mjs';
import {fetchResearchChartTursoFirst,type ResearchChart} from './turso-research-reader';
import './rhythm-observation.css';

// Small per-tab cache: only successful exact-date charts, no polling or bulk fetch.
const cache=new Map<string,{at:number;chart:ResearchChart}>();
const pending=new Map<string,Promise<ResearchChart|null>>();
export function rememberRhythmChart(code:string,day:string,chart:ResearchChart){
 if(chart.status!=='READY'||chart.chart.asof!==day||chart.chart.bars.at(-1)?.t!==day)return;
 const k=code+':'+day;
 cache.delete(k);cache.set(k,{at:Date.now(),chart});
 while(cache.size>32){const first=cache.keys().next().value;if(first===undefined)break;cache.delete(first);}
}
export async function loadRhythmChart(code:string,day:string):Promise<ResearchChart|null>{
 const k=code+':'+day,old=cache.get(k);
 if(old&&Date.now()-old.at<300000)return old.chart;
 const existing=pending.get(k);if(existing)return existing;
 const p=fetchResearchChartTursoFirst(code,day).then(x=>{if(x)rememberRhythmChart(code,day,x);return x;})
 .catch(()=>null).finally(()=>pending.delete(k));
 pending.set(k,p);return p;
}
const fmt=(n:number|null)=>n===null?'미확인':n.toFixed(2)+'배';
const money=(n:number)=>Math.round(n).toLocaleString('ko-KR')+'원';
const pct=(n:number)=>((n>0?'+':'')+n.toFixed(2)+'%');
function RhythmPlot({record,comparison}:{record:RhythmRecord;comparison?:RhythmComparison|null}){
 if(!record.band.length)return <p className="rhythm-muted">{rhythmEvidenceStatus(record)} · 종합 참고 경로 미표시</p>;
 const a=comparison?.actual??[{step:0,day:record.asof,ret:0}];
 const values=[0,...record.band.flatMap(p=>[p.low,p.high]),...a.map(x=>x.ret)];
 const lo=Math.min(...values),hi=Math.max(...values),span=Math.max(hi-lo,1);
 const x=(i:number)=>48+i*27;
 const y=(v:number)=>156-(v-lo)/span*126;
 const pts=(p:{step:number;v:number}[])=>p.map(z=>x(z.step)+','+y(z.v)).join(' ');
 const envelope=[...record.band.map(z=>({step:z.step,v:z.high})),...[...record.band].reverse().map(z=>({step:z.step,v:z.low}))];
 return <figure className="rhythm-figure"><svg viewBox="0 0 334 190" role="img" aria-label="과거 유사 구간 참고 범위와 실제 저장 일봉 수익률">
  {[lo,(lo+hi)/2,hi].map((v,i)=><g key={i}><line x1="48" x2="318" y1={y(v)} y2={y(v)} stroke="#cbd5e1" strokeDasharray="3 3"/><text x="44" y={y(v)+4} textAnchor="end">{pct(v)}</text></g>)}
  <polygon points={pts(envelope)} fill="#e65a4930"/>
  <polyline points={pts(record.band.map(z=>({step:z.step,v:z.mid})))} fill="none" stroke="#c84637" strokeWidth="2" strokeDasharray="5 4"/>
  <polyline points={pts(a.map(z=>({step:z.step,v:z.ret})))} fill="none" stroke="#2467c6" strokeWidth="2.5"/>
  {a.map(z=><circle key={z.step} cx={x(z.step)} cy={y(z.ret)} r="2.6" fill="#2467c6"/>)}
  {[0,5,10].map(i=><text key={i} x={x(i)} y="180" textAnchor="middle">봉+{i}</text>)}
 </svg><figcaption><span>빨간 점선: 과거 중앙 경로 · 음영: 실제 과거 최소~최대</span><span>파란 실선: 확인된 실제 저장 일봉</span></figcaption></figure>;
}
function RecordBody({record,comparison}:{record:RhythmRecord;comparison?:RhythmComparison|null}){
 const band=record.band.at(-1);
 return <><div className="rhythm-grid"><div><small>평소 대비 상승 속도</small><b>{fmt(record.up)}</b></div><div><small>평소 대비 하락 속도</small><b>{record.down!==null&&record.down<0?'고점 상회':fmt(record.down)}</b></div></div>
 <p className="rhythm-muted">확정 고점 {record.highDay??'미확인'} {record.high===null?'':money(record.high)} · 이전 저점 {record.priorLow===null?'미확인':money(record.priorLow)} · 고점 이후 {record.elapsed??'—'}봉</p>
 <p className="rhythm-muted">저장 {record.bars}봉 · 완료 파동 {record.waveCount}회 · 과거 유사 구간 {record.sampleDays.length}개</p>
 <RhythmPlot record={record} comparison={comparison}/>
 <details open={record.sampleDays.length>0&&record.sampleDays.length<3?true:undefined}><summary>과거 사례 실제 움직임 ({record.sampleDays.length}건)</summary><RhythmCaseEvidence record={record}/></details>
 {band&&<p>10번째 저장봉 참고 범위 {money(record.baseline*(1+band.low/100))} ~ {money(record.baseline*(1+band.high/100))} (중앙 {pct(band.mid)})</p>}
 <details><summary>산출 기준·한계</summary><p>동일 종목의 각 비교일 당시 가장 최근 확정 고점 이후 같은 경과 봉수와 고점 대비 방향이 같은 구간 중, 기준일 전에 후속 10봉이 끝난 비중첩 최근 최대 5개를 사용합니다. 종합 경로는 최소 3개일 때만 표시하고 개별 과거 사례는 1개부터 표시합니다. 구간 선택에는 이후 수익률을 쓰지 않습니다. 정량 유사도 점수는 없으며 파동 모양·거래량·시장·검색 신호의 유사성은 이 선택 기준에 포함되지 않습니다.</p><p>표본 날짜: {record.sampleDays.join(' · ')||'없음'}. 원주가 저장봉 기준으로 거래일 누락·기업행위 독립 확인 전입니다. R10의 250개 연속 거래일 기준과 동일한 검증이 아니며 시장 리듬·검색패턴별 예측력 미검증입니다. 참고 범위는 확률·목표가·손절가가 아닙니다.</p></details></>;
}
export function SearchRhythmPanel({code,day,bars,asof}:{code:string;day:string;bars:unknown;asof:string}){
 const rec=useMemo(()=>{
  if(asof!==day||!Array.isArray(bars))return null;
  return makeRhythmRecord(bars,day,bars.at(-1)?.c,new Date().toISOString(),'DISPLAY');
 },[bars,day,asof]);
 return <section className="rhythm-panel"><h4>리듬 분석 · 연구 관찰</h4>
 <div className="rhythm-entry-status"><strong>진입 판단 보류</strong><small>예측력 미검증 · 과거 사례 참고</small></div>
 {rec?<RecordBody record={rec}/>:<p>발견일과 정확히 일치하는 확정 일봉이 없습니다.</p>}</section>;
}
export default function BasketRhythmPanel({day,baseline,record,correctedRecord,provisional,busy,latestDay,latestPrice,path,onCapture}:{code:string;day:string;baseline:number;record?:RhythmRecord;correctedRecord?:RhythmRecord;provisional:boolean;busy:boolean;latestDay:string|null;latestPrice:number|null;path?:AuditedRhythmPath|null;onCapture:()=>void;active:boolean}){
 const original=validRhythmRecord(record,day,baseline)?record:null;
 const legacy=original?.version===1?original:null;
 const corrected=legacy&&validRhythmRecord(correctedRecord,day,baseline)&&correctedRecord.version===2?correctedRecord:null;
 const saved=original?.version===2?original:corrected;
 const [open,setOpen]=useState(false);
 const comp=useMemo(()=>{
  if(!saved||!saved.band.length||!path||path.basis!=='AUDITED_STORED_BARS_NOT_EXCHANGE_CALENDAR'||typeof path.truncated!=='boolean'||!Array.isArray(path.bars)||path.bars.length<1||path.bars.length>11||path.bars[0]?.t!==day||path.bars.at(-1)?.t!==path.asof||(path.truncated&&path.bars.length!==11))return null;
  const q=compareRhythm(saved,path.bars,path.asof);
  return q&&path.truncated?{...q,state:'UNAVAILABLE' as const}:q;
 },[saved,path,day]);
 const status=!saved?(legacy?'기준 고점 정정 필요':'최초 기록 없음'):!saved.band.length?rhythmEvidenceStatus(saved):!comp?'후속 확정봉 비교 대기':({UNAVAILABLE:'비교기간 종료 또는 자료 부족',START:'기준일',BELOW:'과거 참고 하단 하회 · 재검토',ABOVE:'과거 참고 상단 상회',WITHIN:'과거 참고 범위 내'} as const)[comp.state];
 return <details className="rhythm-panel" open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary>리듬 추적 · {status}{comp&&<small> · {comp.actual.at(-1)?.day.slice(5)} 확정봉</small>}</summary>
 {open&&legacy&&<><p className="rhythm-muted">최초 V1 기록 보존 · 비교일 기준 고점 불일치 가능성으로 기존 범위 판정 중단.</p><details><summary>최초 기록 (정정 전 · 연구 기록)</summary><p>기록 시각 {legacy.capturedAt} · 사례 {legacy.sampleDays.join(' · ')||'없음'} · 10봉 중앙 {legacy.band.length?pct(legacy.band.at(-1)!.mid):'미확인'}. 진입·탈출 판단에 사용하지 않습니다.</p></details></>}
 {open&&(provisional?<p>잠정 발견 기록은 확정 일봉으로 소급 대체하지 않습니다. 최초 리듬 미기록.</p>:!saved?<><p>{legacy?'발견일의 원본 자료로 고점 기준을 정정합니다. 최초 기록을 덮어쓰지 않습니다.':'기존 장바구니는 최초 리듬 기록이 없습니다. 발견일 자료만 복원할 수 있습니다. 복원 시각을 별도 기록합니다.'}</p><button type="button" disabled={busy} onClick={onCapture}>{busy?'조회 중':legacy?'발견일 리듬 정정 계산':'발견일 참고 리듬 복원'}</button></>:<>
 <p className="rhythm-muted">{corrected?'기준 고점 정정 · 사후 재계산':saved.capture==='AT_ADD'?'장바구니 추가 시 계산':'발견일 자료 사후 복원'} · 기준일 {saved.asof} · 기록 시각 {new Date(saved.capturedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}</p>
 <strong className="rhythm-decision">{status}</strong>
 <RecordBody record={saved} comparison={comp}/>
 {comp&&<p className="rhythm-muted">후속 확정봉 최종 확인 {comp.actual.at(-1)?.day} · 감사 저장봉 기준, 거래일 연속성 미인증</p>}
 {latestPrice!==null&&latestDay&&<p>최근 관측가 {money(latestPrice)} · {latestDay} · {pct(100*(latestPrice/baseline-1))} (장중 포함, 봉 경로 판단과 분리)</p>}
 {saved.band.length>0&&!comp&&<p>기준일과 연결되는 감사 일봉 미확인 · 기존 시세 갱신과 함께 비교합니다.</p>}
 <p className="rhythm-muted">현재 대응: 참고 경로 관찰 및 진입 근거 재검토. 자동 탈출·매매 판단은 아직 검증되지 않았습니다.</p></>)}
 </details>;
}
