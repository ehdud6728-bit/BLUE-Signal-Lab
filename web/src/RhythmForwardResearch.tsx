import {useEffect,useState} from 'react';
import {validRhythmReport,type RhythmForwardReport,type Capture,type Anchor} from './rhythm-forward-report.mjs';
import './forward-research.css';
const API=(import.meta.env.VITE_API_BASE||'https://blue-signal-lab-api-v2.ehdud6728.workers.dev').replace(/\/+$/,'');
const label={BOTH:'기준선·구름 동시',BASE_ONLY:'기준선 단독',CLOUD_ONLY:'구름 단독',NEITHER:'둘 다 없음'};
const pct=(x:number|null)=>x===null?'미확인':x.toFixed(2)+'%';
export default function RhythmForwardResearch(){
 const [open,setOpen]=useState(false),[rev,setRev]=useState(0),[report,setReport]=useState<RhythmForwardReport|null>(null),[status,setStatus]=useState(''),[capture,setCapture]=useState<Capture>('SAME_DAY_EOD'),[anchor,setAnchor]=useState<Anchor>('H');
 useEffect(()=>{if(!open)return;const ctrl=new AbortController();setReport(null);setStatus('조회 중');
 fetch(API+'/api/research/forward-view?scope=rhythm',{credentials:'include',cache:'no-store',signal:ctrl.signal}).then(async r=>{if(!r.ok)throw Error('HTTP_'+r.status);return r.json()}).then(x=>{
  if(ctrl.signal.aborted)return;
  if(x.status==='NOT_AVAILABLE'){setStatus('감사된 신규 리듬 집계 미게시');return;}
  if(x.status!=='OK'||!validRhythmReport(x.report))throw Error('INVALID_REPORT');
  setReport(x.report);setStatus('');
 }).catch(()=>{if(!ctrl.signal.aborted)setStatus('신규 리듬 보고서 조회 실패 · 재시도 가능')});return()=>ctrl.abort();
 },[open,rev]);
 const rows=report?.groups.filter(r=>r.capture===capture&&r.anchor===anchor)??[],cover=report?.coverage.filter(r=>r.capture===capture)??[],matched=report?.matched.filter(r=>r.capture===capture&&r.anchor===anchor)??[];
 const total=rows.reduce((s,r)=>s+r.n,0),mature=rows.reduce((s,r)=>s+r.mature,0);
 return <details className="fwd-panel" onToggle={e=>setOpen(e.currentTarget.open)}><summary>기준선 리듬 · 신규 시장 검증</summary>{open&&<>
 <button type="button" onClick={()=>setRev(v=>v+1)}>집계 새로고침</button>{status&&<p role="status">{status}</p>}
 {report&&<><small>감사 기준일 {report.asof} · 최초 관찰 시작 2026-12-03 · 고정 550종목 · 장중 시세 아님</small>
 <div className="rc-toggle"><button type="button" aria-pressed={capture==='SAME_DAY_EOD'} onClick={()=>setCapture('SAME_DAY_EOD')}>당일 최초 기록</button><button type="button" aria-pressed={capture==='REPLAY'} onClick={()=>setCapture('REPLAY')}>사후 재현 (별도)</button></div>
 <div className="rc-toggle"><button type="button" aria-pressed={anchor==='H'} onClick={()=>setAnchor('H')}>저점 관찰</button><button type="button" aria-pressed={anchor==='L'} onClick={()=>setAnchor('L')}>고점 관찰</button></div>
 <p>관찰 {total.toLocaleString()}건 · 다음 봉 판정 확정 {mature.toLocaleString()}건 · 관찰일 {cover.length}일</p>
 {!total?<p>선택한 범위에 적격 관찰이 없습니다.</p>:!mature?<p>아직 후속 4봉이 확보되지 않아 다음 봉 변곡점 성과는 미확정입니다.</p>:null}
 <div className="fwd-scroll"><table><thead><tr><th>반응 유형</th><th>전체 / 확정</th><th>실제 변곡점</th><th>발생률</th><th>첫 변곡까지 중앙</th></tr></thead><tbody>{rows.map(r=><tr key={r.group}><td>{label[r.group]}</td><td>{r.n} / {r.mature}</td><td>{r.mature?r.next_pivot:'—'}</td><td>{pct(r.rate)}</td><td>{r.median_wait===null?'미확정':r.median_wait+'봉'}</td></tr>)}</tbody></table></div>
 <p>동일 시장·날짜·파동 경과·가격 변동 구간 비교 (동시 반응 대비)</p>{matched.map(r=><p key={r.other}>{label[r.other]} · {r.cells}개 비교 셀 · {r.diff_pp===null?'비교 불가':(r.diff_pp>0?'+':'')+r.diff_pp.toFixed(2)+'%p'}</p>)}
 <details><summary>관측 범위 및 미확정</summary>{rows.map(r=><p key={r.group}>{label[r.group]} · {r.stocks}종목 / {r.dates}일 · 대기 {r.pending} · 검열 {r.censored}</p>)}{cover.slice(-10).reverse().map(r=><p key={r.day}>{r.day} · 적격 {r.ELIGIBLE} · 누락 {r.MISSING} · 이력 부족 {r.WARMUP} · 대금 미충족 {r.LOW_LIQUIDITY} · 고저점 미확인 {r.ANCHOR_UNKNOWN}</p>)}</details>
 <p><a href={'https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/'+report.research_run} target="_blank" rel="noreferrer">원본 연구 실행 기록</a> · {report.issued_at}</p>
 <small>당일 최초 기록과 사후 재현은 합치지 않습니다. 다음 실제 국소 변곡점은 발생 뒤 3봉이 추가되어야 확정됩니다. 유지기간은 첫 실제 반대 피벗까지의 관측 기간이며 지지선 이탈기간·수익률과 다릅니다. 독립 가격원·수정주가·실제 예측력 미검증. 매매 신호 아님.</small></>}
 </>}</details>;
}
