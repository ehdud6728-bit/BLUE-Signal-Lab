import {useState} from 'react';
import {DOJI_WICK_CENTER_DATA} from './doji-wick-center-data';
import {RECENT_ASOF} from './recent-pattern-data';
type Row=[number,number,number|null,number|null,number|null,number|null,number|null,number,number,number];
type Window={days:number;coverage:Record<string,number>;rows:Record<string,Row>;down:Record<string,Row>;extreme90?:Record<'all'|'prior_down',Partial<Record<'ALL'|'LT50'|'LT70'|'LT90'|'GE90',Row>>>};
type Data={schema:string;asof:string;source_sha256:string;calendar_sha256:string;run_id:string;recent_start:string;forward_start:string;recent:Record<string,Window>;forward:Record<string,Window>|null};
const bins=['LT30','30_50','50_70','70_90','GE90'];
const names:Record<string,string>={ALL:'도지 전체',LT50:'50% 미만 · 보수형',LT90:'90% 미만 · 일반형',LT70:'70% 미만 · 균형형',GE70:'70% 이상',LT30:'30% 미만','30_50':'30~50%','50_70':'50~70%','70_90':'70~90%',GE90:'90% 이상'};
const fmt=(v:number|null,signed=false)=>v==null?'—':(signed&&v>0?'+':'')+v.toFixed(2)+'%';
function validRow(r:unknown):r is Row{
 if(!Array.isArray(r)||r.length!==10)return false;
 const [n,w,u,mean,median,mae,mfe,path,dates,stocks]=r;
 if(![n,w,path,dates,stocks].every(v=>Number.isSafeInteger(v)&&v>=0)||w>n||path>n||dates>n||stocks>n)return false;
 if(n===0)return [u,mean,median,mae,mfe].every(v=>v===null);
 return [u,mean,median].every(v=>typeof v==='number'&&Number.isFinite(v))&&Math.abs(u-100*w/n)<=.000051&&
 (path===0?mae===null&&mfe===null:typeof mae==='number'&&Number.isFinite(mae)&&mae<=0&&typeof mfe==='number'&&Number.isFinite(mfe)&&mfe>=0);
}
function validWindow(w:Window|undefined){
 if(!w||!Number.isSafeInteger(w.days)||w.days<0||!w.coverage||!w.rows||!w.down)return false;
 const keys=['ALL','LT70','GE70',...bins];
 if(!keys.every(k=>validRow(w.rows[k]))||!bins.every(k=>validRow(w.down[k])))return false;
 const sum=(ks:string[],i:0|1|7)=>ks.reduce((a,k)=>a+w.rows[k][i],0);
 return [0,1,7].every(i=>sum(bins,i as 0|1|7)===w.rows.ALL[i as 0|1|7]&&sum(['LT70','GE70'],i as 0|1|7)===w.rows.ALL[i as 0|1|7])&&bins.every(k=>w.down[k][0]<=w.rows[k][0])&&w.coverage.endpoint_available===w.rows.ALL[0];
}
// Old snapshot has disjoint bin counts but no pooled median. Reuse counts only
// until an exact event-level aggregate has been published; never average medians.
function thresholdRows(w:Window,down:boolean){
 const base=down?w.down:w.rows;
 const exact=w.extreme90?.[down?'prior_down':'all'];
 const groups={ALL:bins,LT50:bins.slice(0,2),LT70:bins.slice(0,3),LT90:bins.slice(0,4),GE90:['GE90']} as const;
 return (['ALL','LT50','LT70','LT90','GE90'] as const).map(key=>{
  const group=groups[key];
  const n=group.reduce((a,k)=>a+base[k][0],0),wins=group.reduce((a,k)=>a+base[k][1],0),path=group.reduce((a,k)=>a+base[k][7],0);
  const candidate=exact?.[key]??(key==='GE90'?base.GE90:!down&&(key==='ALL'||key==='LT70')?w.rows[key]:undefined);
  const direct=validRow(candidate)&&candidate[0]===n&&candidate[1]===wins&&candidate[7]===path?candidate:null;
  return {key,n,wins,up:n?100*wins/n:null,median:direct?.[4]??null,mean:direct?.[3]??null,mae:direct?.[5]??null,mfe:direct?.[6]??null,path,dates:direct?.[8]??null,stocks:direct?.[9]??null};
 });
}
export default function DojiWickResearch({horizon}:{horizon:number}){
 const [down,setDown]=useState(false),[forward,setForward]=useState(false);
 const d=DOJI_WICK_CENTER_DATA as unknown as Data;
 const valid=d?.schema==='BLUE_DOJI_WICK_CENTER_V1'&&/^20\d{2}-\d{2}-\d{2}$/.test(d.asof)&&/^\d+$/.test(d.run_id)&&/^[a-f0-9]{64}$/.test(d.source_sha256)&&d.forward_start==='2026-12-17';
 const w=valid?(forward?d.forward:d.recent)?.[String(horizon)]:undefined;
 const ready=validWindow(w);
 return <div className="rc-note" aria-label="엔벨20 도지 아래꼬리 비교">
 <h3>엔벨20 도지 · 50/70/90% 기준 비교</h3>
 <small>당일 전체 고저폭 대비 아래꼬리 비율 · 90% 이상만 카드 주의 표시 · 보수/균형/일반은 검증 중인 관찰 유형.</small>
 <small>{valid?d.asof+' 기준 · '+(d.asof!==RECENT_ASOF?'기존 핵심 조건과 기준일 다름 · ':'')+(forward?'12/17 이후 신규 표본 · 현재 저장 범위':'최근 28개 XKRX 거래일 · '+d.recent_start+'부터'):'검증된 연구 미게시'}</small>
 <div className="rc-toggle"><button type="button" aria-pressed={!forward} onClick={()=>setForward(false)}>최근 28일</button><button type="button" aria-pressed={forward} onClick={()=>setForward(true)}>12/17 이후</button></div>
 <div className="rc-toggle"><button type="button" aria-pressed={!down} onClick={()=>setDown(false)}>전체 도지</button><button type="button" aria-pressed={down} onClick={()=>setDown(true)}>전일 대비 하락</button></div>
 {![1,3,5,10].includes(horizon)?<p>이 연구는 1·3·5·10일만 검증했습니다. 위 기간을 변경해 주세요.</p>:!ready||!w?<p>{forward?'신규 표본 집계 미게시 또는 검증 미완료':'해당 기간 검증 결과 미확인'}</p>:<>
 <small>D+{horizon} · 신호 감사 {w.days}일 · {down?bins.reduce((a,k)=>a+w.down[k][0],0):w.rows.ALL[0]}건 성숙 표본{!down?' · 미성숙 '+(w.coverage.pending??0)+'건 · 종료가 미확인 '+(w.coverage.missing_endpoint??0)+'건':''}</small>
 <div className="rc-table-scroll"><table className="rc-heat"><thead><tr><th scope="col">검색 기준</th><th scope="col">상승률</th><th scope="col">중앙</th><th scope="col">상승/표본</th></tr></thead><tbody>{thresholdRows(w,down).map(r=><tr key={r.key}><th scope="row">{names[r.key]}</th><td>{fmt(r.up)}</td><td>{fmt(r.median,true)}</td><td>{r.wins}/{r.n}{r.n<30||r.dates===null||r.dates<5||r.stocks===null||r.stocks<10?'*':''}</td></tr>)}</tbody></table></div>
 <small>50/70/90% 미만은 서로 포함되는 집단입니다. 상승/표본을 함께 비교하면 제외로 놓친 상승 사례도 확인할 수 있습니다. 합산 중앙값은 원시 사례 재계산 결과가 있을 때만 표시합니다.</small>
 <details><summary>기준별 평균 · 최대 상승/하락폭</summary><div className="rc-table-scroll"><table className="rc-heat"><thead><tr><th>조건</th><th>평균</th><th>중앙 MFE</th><th>중앙 MAE</th></tr></thead><tbody>{thresholdRows(w,down).map(r=><tr key={r.key}><th>{names[r.key]}</th><td>{fmt(r.mean,true)}</td><td>{fmt(r.mfe,true)}</td><td>{fmt(r.mae,true)}</td></tr>)}</tbody></table></div></details>
 <div className="rc-table-scroll"><table className="rc-heat"><thead><tr><th scope="col">아래꼬리</th><th scope="col">상승률</th><th scope="col">중앙</th><th scope="col">표본</th></tr></thead><tbody>{bins.map(k=>{const r=(down?w.down:w.rows)[k];return <tr key={k}><th scope="row">{names[k]}</th><td>{fmt(r[2])}</td><td>{fmt(r[4],true)}</td><td>{r[0]}{r[0]<30||r[8]<5||r[9]<10?'*':''}</td></tr>})}</tbody></table></div>
 <details><summary>평균 수익률 · 최대 상승/하락폭</summary><div className="rc-table-scroll"><table className="rc-heat"><thead><tr><th>아래꼬리</th><th>평균</th><th>중앙 MFE</th><th>중앙 MAE</th><th>경로</th></tr></thead><tbody>{bins.map(k=>{const r=(down?w.down:w.rows)[k];return <tr key={k}><th>{names[k]}</th><td>{fmt(r[3],true)}</td><td>{fmt(r[6],true)}</td><td>{fmt(r[5],true)}</td><td>{r[7]}</td></tr>})}</tbody></table></div></details>
 <small>* 표본 30건·신호일 5일·10종목 미만 또는 세부 분모 미확인. MFE/MAE는 연속 경로 확인 사례만. 최초 D+3 가설 미충족 · D+1/5 탐색 · 자동 제외/추천 아님.</small>
 </>}
 {valid&&<p><a href={'https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/'+d.run_id} target="_blank" rel="noreferrer">원본 연구 실행 기록 ›</a></p>}
 <small>기존 핵심 상승 조건의 수치·순위는 유지합니다. 날짜 범위와 분모가 다를 수 있습니다. 공식 거래소 달력·수정주가·체결 독립 검증 전.</small>
 </div>;
}
