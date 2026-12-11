import {useEffect,useRef,useState} from 'react';
import {WATERMELON_COLORS,WATERMELON_STATES,WATERMELON_LABELS,WATERMELON_STATE_LABELS,watermelonObservation,watermelonFlags,type WatermelonColor,type WatermelonState,type WatermelonPoint} from './watermelon-state';
type Item={code:string;name:string;market:string;close:number;blue:number;ema:number;amount:number;points:WatermelonPoint[];flags:ReturnType<typeof watermelonFlags>;observation:ReturnType<typeof watermelonObservation>};
type Query={day:string;color:WatermelonColor;state:WatermelonState;page:number;min_amount_eok:number};
type Result=Query&{status:'READY';basis:'G111_CANDIDATE_G80_V1';storage:'TURSO';limit:number;observed:number;eligible:number;total:number;items:Item[]};
const fmt=(x:number)=>x.toLocaleString('ko-KR',{maximumFractionDigits:2});
function valid(v:Result,q:Query){
 if(v?.status!=='READY'||v.storage!=='TURSO'||v.basis!=='G111_CANDIDATE_G80_V1'||v.day!==q.day||v.color!==q.color||v.state!==q.state||v.page!==q.page||v.min_amount_eok!==q.min_amount_eok||v.limit!==20||
 ![v.observed,v.eligible,v.total].every(x=>Number.isInteger(x)&&x>=0)||v.total>v.eligible||v.eligible>v.observed||!Array.isArray(v.items)||v.items.length!==Math.min(20,Math.max(0,v.total-(q.page-1)*20))||new Set(v.items.map(x=>x.code)).size!==v.items.length)return false;
 return v.items.every(x=>{
  if(!/^[0-9A-Z]{6}$/.test(x.code)||typeof x.name!=='string'||!['KOSPI','KOSDAQ'].includes(x.market)||!Number.isSafeInteger(x.amount)||x.amount<q.min_amount_eok*100000000)return false;
  const o=watermelonObservation(x.points,q.color),f=watermelonFlags(x.points[10]),[c,b,g]=x.points[10];
  return c===x.close&&b===x.blue&&g===x.ema&&o[q.state]&&WATERMELON_STATES.every(k=>o[k]===x.observation?.[k])&&WATERMELON_COLORS.every(k=>f[k]===x.flags?.[k]);
 });
}
export default function WatermelonStateResearch({api,day:initialDay,sharedAmount,searchTrigger,blueOnly=false}:{api:string;day:string;sharedAmount?:string;searchTrigger?:number;blueOnly?:boolean}){
 const [open,setOpen]=useState(sharedAmount!==undefined),[day,setDay]=useState(initialDay),[color,setColor]=useState<WatermelonColor>(blueOnly?'lower_red':'upper_green'),[state,setState]=useState<WatermelonState>('on'),[amount,setAmount]=useState(sharedAmount??'0'),[query,setQuery]=useState<Query|null>(null),[result,setResult]=useState<Result|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const integrated=sharedAmount!==undefined;
 const lastTrigger=useRef(searchTrigger);
 const clear=()=>{setQuery(null);setResult(null);setError('');setBusy(false)};
 const run=(page=1)=>{
  if(!/^20\d{2}-\d{2}-\d{2}$/.test(day)||!/^\d{1,5}$/.test(amount)||Number(amount)>50000){setError('기준일 및 거래대금(0~50,000억원)을 확인해 주세요.');return}
  setResult(null);setError('');setBusy(true);setQuery({day,color,state,page,min_amount_eok:Number(amount)});
 };
 useEffect(()=>{if(searchTrigger!==undefined&&lastTrigger.current!==searchTrigger){lastTrigger.current=searchTrigger;run()}},[searchTrigger]);
 useEffect(()=>{
  if(!open||!query)return;
  const ctrl=new AbortController(),q=query;
  const timer=window.setTimeout(()=>{ctrl.abort();setError('조회 시간 초과. 다시 검색해 주세요.');setBusy(false)},30000);
  const params=new URLSearchParams({day:q.day,color:q.color,state:q.state,page:String(q.page),min_amount_eok:String(q.min_amount_eok)});
  void(async()=>{try{
   const r=await fetch(api+'/api/research/watermelon-state?'+params,{credentials:'include',cache:'no-store',signal:ctrl.signal});
   if(r.status===409)throw Error('해당 기준일 G80 미수집 또는 검증 불완전입니다. 후보 0건과 다릅니다.');
   if(r.status===401||r.status===403)throw Error('로그인 또는 API 배포 상태를 확인해 주세요.');
   if(!r.ok)throw Error('수박 연구 조회 실패 ('+r.status+')');
   const v=await r.json() as Result;
   if(!valid(v,q))throw Error('검색 응답 검증 실패');
   if(!ctrl.signal.aborted)setResult(v);
  }catch(e){if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:'조회 실패')}
  finally{window.clearTimeout(timer);if(!ctrl.signal.aborted)setBusy(false)}})();
  return ()=>{window.clearTimeout(timer);ctrl.abort()};
 },[api,open,query]);
 return <section className={integrated?'g139-independent-result':'panel'} aria-label={blueOnly?"파란점선 검색":"수박지표 독립 관찰 검색"}>
  {!integrated&&<button type="button" className="filter-toggle" aria-expanded={open} onClick={()=>{clear();setOpen(!open)}}>수박지표 독립 검색 {open?'접기':'보기'}</button>}
  {open&&<><details className="ai-search-help"><summary>연구 기준 ⓘ</summary><p className="r15116-tech-note">G111 연구 후보 · 기존 검색 신호와 교집합 아님 · 확정 G80 이력 225봉 이상 · 단테 공식 미확정</p></details>
   <div className="gc-filter-options">
    {!integrated&&<label className="gc-filter-chip"><span>기준일</span><input aria-label="수박 검색 기준일" type="date" value={day} onChange={e=>{clear();setDay(e.target.value)}}/></label>}
    {!blueOnly&&<label className="gc-filter-chip"><span>색상</span><select value={color} onChange={e=>{clear();setColor(e.target.value as WatermelonColor)}}>{WATERMELON_COLORS.map(v=><option key={v} value={v}>{WATERMELON_LABELS[v]}</option>)}</select></label>}
    <label className="gc-filter-chip"><span>상태</span><select value={state} onChange={e=>{clear();setState(e.target.value as WatermelonState)}}>{WATERMELON_STATES.map(v=><option key={v} value={v}>{blueOnly?({on:"당일 상향 돌파",maintain:"점선 위 유지",off:"당일 하향 이탈",reappear:"최근 10봉 재돌파",active:"현재 점선 위"} as const)[v]:WATERMELON_STATE_LABELS[v]}</option>)}</select></label>
    {!integrated&&<label className="gc-filter-chip"><span>거래대금(억원)</span><input aria-label="수박 최소 거래대금" type="number" min="0" max="50000" step="1" value={amount} onChange={e=>{clear();setAmount(e.target.value)}}/></label>}
   </div>
   <button type="button" className="compact-run" disabled={busy} onClick={()=>run()}>{busy?'검색 중':'독립 검색'}</button>
   <details className="ai-search-help"><summary>상태 정의 ⓘ</summary><small>하단 빨간색 신규 발생은 파란점선 상향 돌파와 동일 · 하단 녹색 미확인 · 재발생은 최근 10봉 내에서만 판정. 하향 이탈은 전일 종가 점선 초과→당일 이하(G111 정의)입니다.</small></details>
   {error&&<p role="alert">{error}</p>}
   {result&&<><p><strong>{result.total.toLocaleString()}종목</strong> · {result.day} · 확정 전체 {result.observed.toLocaleString()} / 이력 충족 {result.eligible.toLocaleString()}종목</p>
   <small>미판정 {result.observed-result.eligible}종목 · 거래대금 내림차순 (추천 순위 아님)</small>
   {result.items.length===0&&<p>{result.total===0?'조건 충족 종목 없음':'해당 페이지 없음'}</p>}
   {result.items.map(x=><div key={x.code} className="notice" style={{display:'block',marginTop:6}}>
    <div><strong>{x.name||x.code}</strong> <small>{x.code} · {x.market}</small></div>
    <div>종가 {fmt(x.close)}원 · 파란점선 {fmt(x.blue)} · EMA112 {fmt(x.ema)}</div>
    <small>{blueOnly?({on:"당일 상향 돌파",maintain:"점선 위 유지",off:"당일 하향 이탈",reappear:"최근 10봉 재돌파",active:"현재 점선 위"} as const)[result.state]:WATERMELON_STATE_LABELS[result.state]} · 거래대금 {fmt(x.amount/100000000)}억원</small>
    <div style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}}>{WATERMELON_COLORS.map(k=><span key={k} style={{color:x.flags[k]?(k==='upper_green'?'#26864b':'#dc4545'):undefined,opacity:x.flags[k]?1:.65}}>{WATERMELON_LABELS[k]} {x.flags[k]?'●':'—'}</span>)}</div>
    <div aria-label="최근 11봉 수박 상태" style={{display:'grid',gridTemplateColumns:'repeat(11,minmax(0,1fr))',gap:2,maxWidth:240,marginTop:4}}>{WATERMELON_COLORS.flatMap(k=>x.points.map((p,i)=><span key={k+i} title={WATERMELON_LABELS[k]+' · '+(10-i)+'봉 전'} style={{height:6,background:watermelonFlags(p)[k]?(k==='upper_green'?'#26864b':'#dc4545'):'#cbd5e1'}}/>))}</div>
   </div>)}
   <div className="gc-filter-options"><button type="button" disabled={busy||result.page<=1} onClick={()=>run(result.page-1)}>이전</button><span>{result.page} / {Math.max(1,Math.ceil(result.total/20))}</span><button type="button" disabled={busy||result.page*20>=result.total} onClick={()=>run(result.page+1)}>다음</button></div></>}
   <small>연구용 상태 관찰 · 수정주가/독립 시세 미검증 · 장중 잠정/자동 장바구니 등록 없음</small>
  </>}
 </section>;
}
