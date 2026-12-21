import {useEffect,useState} from 'react';
import type {WickContext,WaveResult} from './post-peak-wick';
type Result=WaveResult&{code:string;day:string;close:number;authority:string;basis:string;proof?:{history_sha256:string;history_mode?:string;first_observed?:string};tracking?:{horizons:{n:number;complete:boolean;ret:number|null;mfe:number|null;mae:number|null}[]}};
const ratio=(x:number|null)=>x===null?'미확인':x.toFixed(2)+'배';
const percent=(x:number|null)=>x===null?'미완료':x.toFixed(2)+'%';
const reasons:Record<string,string>={NO_G80_OBSERVATION:'검증된 G80 원장 없음',HISTORY_AUDIT_INCOMPLETE:'감사 이력 부족',HISTORY_INCOMPLETE:'연속 이력 부족',HISTORY_INVALID:'일봉 검증 불가',HISTORY_G80_CONFLICT:'원장 불일치',LINE_PARITY_FAILED:'지표 일치 검증 실패',LINE_BOUNDARY:'지표 경계값 확인 필요',NO_FIRST_TOUCH:'첫 파란점선 재접촉 아님',NO_CROSS:'이전 돌파 없음',CROSS_OUTSIDE_VERIFIED_SUFFIX:'검증된 구간에서 이전 돌파 확인 불가',EARLIER_TOUCH_OR_BREAK:'이전 재접촉 또는 이탈',NO_SEPARATE_WAVE:'별도 1차 파동 미확인',PRIOR_UPPER_NOT_HELD:'선행 수박 유지 조건 미충족',POST_PEAK_WINDOW_SHORT:'고점 이후 확정 5봉 미만'};
export default function PostPeakWickObservation({api,code,day,close,compact=false}:{api:string;code:string;day:string;close:number;compact?:boolean}){
 const [request,setRequest]=useState(0),[data,setData]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{setRequest(0);setData(null);setError('');setBusy(false)},[code,day,close]);
 useEffect(()=>{
  if(!request)return;const ctrl=new AbortController();setData(null);setBusy(true);setError('');
  fetch(api+'/api/research/post-peak-wick?'+new URLSearchParams({code,day,close:String(close)}),{credentials:'include',cache:'no-store',signal:ctrl.signal}).then(async r=>{
   if(!r.ok)throw Error(r.status===409?'검증된 G80 일봉 원장 없음':'연구 조회 실패 ('+r.status+')');
   const x=await r.json() as Result;
   if(x.code!==code||x.day!==day||x.close!==close||x.authority!=='SHADOW_ONLY'||x.basis!=='G80_POST_PEAK_WICK_OBSERVATION_V1'||!['UNKNOWN','NOT_MATCH','OBSERVED'].includes(x.status))throw Error('연구 관찰 정보 불일치');
   if(!ctrl.signal.aborted)setData(x);
  }).catch(e=>{if(!ctrl.signal.aborted)setError(String(e.message||e))}).finally(()=>{if(!ctrl.signal.aborted)setBusy(false)});
  return()=>ctrl.abort();
 },[api,code,day,close,request]);
 const m:WickContext|undefined=data?.context;
 const support=m?.support_structure;
 const supportText=support?(support.below_count===0?(support.intraday_only?'장중 하회·종가 유지':'종가 하회 없음'):support.last_below?'종가 하회 유지':'종가 회복'):'지지 상세 미확인';
 const price=(v:number)=>v.toLocaleString('ko-KR')+'원';
 const depth=(v:number)=>v.toFixed(2)+'%';
 if(compact)return <section className="blue-evidence" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
 <div className="blue-evidence-head"><h4>장꼬리·지지 관찰</h4><button type="button" disabled={busy} onClick={()=>setRequest(x=>x+1)}>{busy?'조회 중':data?'다시 확인':'지지 구조 확인'}</button></div>
 {!data&&!error&&<small>확정 일봉 · 조회 전 · 연구용</small>}
 {error&&<p role="status">{error}</p>}
 {data&&!m&&<small>{data.status==='UNKNOWN'?'미확인':'연구 패턴 해당 없음'} · {reasons[data.reason]||data.reason}</small>}
 {data&&m&&<><small>장꼬리 {m.repeat===null?'미확인':m.repeat?'반복 관찰':'반복 기준 미충족'} · {supportText}{support?' · 최대 종가 하회 '+depth(support.depth_pct)+' · 최장 '+support.longest_below+'봉':''}</small>
 {support&&<small>돌파 봉 종가 {price(support.breakout_close)} · 저가 {price(support.breakout_low)} · {support.breakout_low_broken?'돌파 저가 종가 하회':'돌파 저가 종가 하회 없음'}</small>}
 <small>검색일 제외 고점 이후 {m.n}봉{data.post_window_truncated?' (최근 20봉만)':''} · 조건 제외·손절 아님</small></>}
 </section>;

 return <section className="blue-evidence"><div className="blue-evidence-head"><h4>고점 이후 장꼬리 관찰</h4><button type="button" disabled={busy} onClick={()=>setRequest(x=>x+1)}>{busy?'조회 중':data?'다시 조회':'연구 판정 확인'}</button></div>
 <p className="blue-chart-info">확정 일봉 연구용 · 종목 제외·AI 순위·손절에 반영하지 않습니다.</p>
 {error&&<p role="status">{error}</p>}
 {data&&!m&&<p>{data.status==='UNKNOWN'?'판정 미확인':'연구 패턴 해당 없음'} · {reasons[data.reason]||data.reason}</p>}
 {data?.proof?.history_mode==='G80_SAME_SEED_VERIFIED_SUFFIX'&&<small>동일 기점 G80 중첩 원장 검증 · {data.proof.first_observed} 이후 확인 가능 · 전체 장기 이력 재계산은 아님</small>}
 {data&&m&&<><p>첫 돌파 {data.cross_day} · 1차 파동 고점 {data.peak_day} · 최근 고점 이후 {m.n}봉</p>
 <p><strong>{m.repeat===null?'반복 판정 미확인':m.repeat?'위·아래 장꼬리 반복 관찰':'반복 기준 미충족'}</strong>{m.count!==null?' · '+m.count+'봉 (윗꼬리 '+m.up+', 아래꼬리 '+m.down+')':''}</p>
 <p>눌림/상승 구간 거래대금 {ratio(m.amount_ratio)} · 장꼬리/그 외 거래대금 {ratio(m.wick_amount_ratio)}</p>
 <p>몸통 비율 {ratio(m.body_ratio)} · 일중 폭 비율 {ratio(m.range_ratio)} · 돌파 종가 지지 {m.support_fail===null?'미확인':m.support_fail?'종가 하회 관찰':'종가 하회 없음'}</p>
 <p><strong>지지 구조 세부 관찰 · {supportText}</strong></p>
 {support&&<><p>돌파 봉 종가 {price(support.breakout_close)} · 저가 {price(support.breakout_low)} · 고점 종가 {price(support.peak_close)}</p>
 <p>최저 종가 {price(support.min_close)} · 최대 종가 하회 {depth(support.depth_pct)} · 장중 하회 {depth(support.intraday_depth_pct)} · 하회 {support.below_count}봉 / 최장 연속 {support.longest_below}봉</p>
 <p>검색 직전 종가 {price(support.last_close)} · {support.breakout_low_broken?'돌파 봉 저가까지 종가 하회':'돌파 봉 저가 종가 하회 없음'} · 최대 1차 상승폭 반납 {depth(support.giveback_pct)}</p></>}
 <small>검색일 당일 제외, 고점 이후 {m.n}봉{data.post_window_truncated?' (최근 20봉만)':''}. 기준가는 손절선이 아닙니다.</small>
 <p className="blue-chart-info">대금·몸통·변동폭은 각 구간 중앙값 비교. 반납·손절 신호가 아닙니다.</p>
 {data.tracking&&<div className="g79-horizons">{data.tracking.horizons.map(h=><div key={h.n}><b>D+{h.n}</b><span>종가 {percent(h.ret)}</span><span>최고 {percent(h.mfe)} / 최저 {percent(h.mae)}</span><small>{h.complete?'저장봉 충족':'미완료'}</small></div>)}</div>}
 <small>저장된 감사 거래일 기준 관측이며 거래소 달력·수정주가 전체 검증 전입니다. 본 원장 재조회 방식이며 최초 실행 불변 저장은 별도 필요합니다.</small></>}
 </section>
}

