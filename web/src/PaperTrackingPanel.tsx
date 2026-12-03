import {useEffect,useState} from 'react';
import './paper-tracking.css';
type Quote={at:string;day:string;price:number;reason?:string};
type Decision={action:string;reason:string;issued_at:string;reference_price:number;reference_at:string;kind:string;model:string};
type Row={code:string;status:string;first:Quote|null;last:Quote|null;entry:Quote|null;exit:Quote|null;remaining:number;pending:{action:string;expires_at:string}|null;lastDecision:Decision|null;review:string|null;decisions:number;scores:{gross:number|null;net:number|null;entryHold:number|null;firstHold:number|null;mdd:number|null;postExitHigh:number|null;postExitLow:number|null}};
type Summary={watchMarked:number;watchMean:number|null;watchPositive:number;watchNegative:number;tracked:number;watch:number;open:number;closed:number;review:number;pending:number;winRate:number|null;mean:number|null;median:number|null;payoff:number|null;pf:number|null;meanEntryHold:number|null;meanFirstHold:number|null;meanPairedDelta:number|null};
type Report={status:string;version:string;registered?:number;items:Row[];summary:Summary;history?:{type:string;at:string;price?:number;events?:string[];decision?:Decision}[];cost:number};
const labels:Record<string,string>={WAIT:'관찰',ENTER:'가상 진입',HOLD:'보유',SELL_HALF:'50% 익절/청산',EXIT:'전량 매도',STOP:'손절',WATCH:'진입 전',OPEN:'보유 중',CLOSED:'청산 완료',REVIEW:'가격 검토 필요',ENTRY_PROXY:'진입 관측',PARTIAL_PROXY:'부분 청산 관측',EXIT_PROXY:'청산 관측',STOP_PROXY:'손절 관측',EXPIRED_NO_OBSERVED_FILL:'후속 가격 미확보로 만료',PRICE_DISCONTINUITY_REVIEW:'가격 단절 검토'};
const fmt=(x:number|null)=>x===null||!Number.isFinite(x)?'—':(x>0?'+':'')+x.toFixed(2)+'%';
const ratio=(x:number|null)=>x===null||!Number.isFinite(x)?'—':x.toFixed(2);
const cash=(q:Quote|null)=>q?q.price.toLocaleString('ko-KR')+'원':'—';
const when=(s:string)=>new Date(s).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
function RowDetail({r}:{r:Row}){
 const [open,setOpen]=useState(false),[history,setHistory]=useState<Report['history']>(),[error,setError]=useState('');
 useEffect(()=>{if(!open)return;const c=new AbortController();setHistory(undefined);setError('');
 fetch('/api/basket/paper?code='+encodeURIComponent(r.code),{credentials:'include',cache:'no-store',signal:c.signal}).then(async x=>{if(!x.ok)throw Error();return x.json()}).then(x=>{if(!c.signal.aborted)setHistory(Array.isArray(x.history)?x.history:[])}).catch(()=>{if(!c.signal.aborted)setError('판단 이력 조회 실패')});return()=>c.abort()},[open,r.code]);
 return <details className="paper-row" onToggle={e=>setOpen(e.currentTarget.open)}><summary><b>{r.code} · {labels[r.status]??r.status}</b><strong className={r.scores.net===null?'':r.scores.net>0?'rc-up':'rc-down'}>{fmt(r.scores.net)}</strong></summary>
 <small>최근 관측 {r.last?cash(r.last)+' · '+when(r.last.at):'미확인'}{r.pending?' · '+(labels[r.pending.action]??r.pending.action)+' 후속 가격 대기':''}</small>
 {open&&<><div className="paper-metrics"><div><span>최초 관측</span><b>{cash(r.first)}</b></div><div><span>가상 진입</span><b>{cash(r.entry)}</b></div><div><span>전량 청산</span><b>{cash(r.exit)}</b></div><div><span>잔여 수량</span><b>{r.entry?Math.round(r.remaining*100)+'%':'—'}</b></div><div><span>같은 진입 단순 보유</span><b>{fmt(r.scores.entryHold)}</b></div><div><span>관측 최대 낙폭</span><b>{fmt(r.scores.mdd)}</b></div><div><span>비용 전 수익률</span><b>{fmt(r.scores.gross)}</b></div><div><span>최초 관측 단순 보유</span><b>{fmt(r.scores.firstHold)}</b></div></div>
 {r.lastDecision&&<p><b>{when(r.lastDecision.issued_at)} · {labels[r.lastDecision.action]} 판단</b> · 참고 {r.lastDecision.reference_price.toLocaleString('ko-KR')}원<br/>{r.lastDecision.reason}</p>}
 {r.review&&<p>{r.status==='CLOSED'?'청산 이후 가격 단절 검토 · 확정 가상 청산 성과는 보존':'가격 단절 검토로 신규 판단·체결 및 성과 표시 중단'}</p>}
 {r.exit&&<p>청산 이후 관측 가격: 최고 {fmt(r.scores.postExitHigh)} / 최저 {fmt(r.scores.postExitLow)}</p>}
 <small>최근 원장 24개 기록 내 판단·체결 사건</small>{error||history===undefined?' '+(error||'조회 중'):history.length?history.map((x,i)=><p key={x.at+i}>{when(x.at)} · {x.decision?(labels[x.decision.action]??x.decision.action)+' · '+x.decision.reason:(x.events??[]).map(e=>labels[e]??e).join(' · ')+' · '+(x.price??'—')+'원'}</p>):<p>표시할 판단 없음</p>}
 </>}
 </details>;
}
export default function PaperTrackingPanel(){
 const [open,setOpen]=useState(false),[rev,setRev]=useState(0),[report,setReport]=useState<Report|null>(null),[message,setMessage]=useState('');
 useEffect(()=>{if(!open)return;const c=new AbortController();setReport(null);setMessage('조회 중');
 fetch('/api/basket/paper',{credentials:'include',cache:'no-store',signal:c.signal}).then(async x=>{if(!x.ok)throw Error();return x.json()}).then(x=>{if(c.signal.aborted)return;if(x.version!=='BLUE_AI_PAPER_V1'||!Array.isArray(x.items)||!x.summary)throw Error();setReport(x);setMessage(x.status==='NOT_AVAILABLE'?'가상 매매 원장 미생성 또는 서버 종목 미등록':'')}).catch(()=>{if(!c.signal.aborted)setMessage('가상 매매 조회 실패 · 배포 및 서버 상태 확인 필요')});return()=>c.abort()},[open,rev]);
 const s=report?.summary;
 return <details className="paper-panel" onToggle={e=>setOpen(e.currentTarget.open)}><summary>AI 가상 매매 성적표 <small>연구용 · 실제 주문 없음</small></summary>{open&&<>
 <button type="button" onClick={()=>setRev(v=>v+1)}>성과 다시 확인</button>{message&&<p role="status">{message}</p>}
 {s&&<><small>서버 등록 {report?.registered??0}종목 · 원장 {s.tracked}종목 · 가상 보유 {s.open} · 청산 {s.closed} · 후속 가격 대기 {s.pending} · 검토 {s.review}</small>
 <div className="paper-metrics"><div><span>완료 거래 평균 (비용 가정)</span><b>{fmt(s.mean)}</b></div><div><span>중앙 수익률</span><b>{fmt(s.median)}</b></div><div><span>승률</span><b>{s.winRate===null?'—':s.winRate.toFixed(1)+'%'}</b></div><div><span>손익비</span><b>{ratio(s.payoff)}</b></div><div><span>Profit Factor</span><b>{ratio(s.pf)}</b></div><div><span>동일 진입 단순 보유 대비</span><b>{s.meanPairedDelta===null?'—':s.meanPairedDelta.toFixed(2)+'%p'}</b></div></div>
 <small>완료 동일 사례 단순 보유: 최초 추적 시점 {fmt(s.meanFirstHold)} · AI 진입 시점 {fmt(s.meanEntryHold)}. 계좌 누적 수익률이 아닙니다.</small><p>미진입 관찰 {s.watchMarked}종목 · 상승 {s.watchPositive} / 하락 {s.watchNegative} · 단순 보유 비용 가정 평균 {fmt(s.watchMean)} (각 최근 관측 시점, 청산 집계 제외)</p>
 {report?.items.map(r=><RowDetail key={r.code} r={r}/>)}</>}
 <p className="paper-note">서버 등록 종목에 한해 30/120분 판단 목표. 실행 지연·시세/250 감사봉 미확보·비용 상한·AI 응답 실패 시 미판단. 최초 수신 이후 관찰만 사용하며, AI 판단 후 최대 20분 내 같은 정규장 첫 저장 가격으로 가상 체결. 실제 체결가/거래 가능 여부 및 기업행위 미인증. 비용은 매수·매도 각각 0.15% 가정. 단일 진입만 연구, 재진입 없음. 자동 실행은 명시적으로 활성화해야 합니다.</p>
 </>}</details>;
}
