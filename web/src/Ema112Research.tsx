import {useEffect,useState} from 'react';
import {independentBasketLabel,validIndependentDiscovery,type IndependentDiscovery,type IndependentBasketProps} from './independent-discovery';
type Item={code:string;name:string;market:string;close:number;ema:number;amount:number;gap:number;rising:boolean;approaching:boolean;priceChange5:number};
type Query={day:string;range:string;rising:boolean;page:number;min_amount_eok:number};
type Result=Query&{status:'READY';basis:'G80_OVERLAY_V1';storage:'TURSO';limit:number;observed:number;eligible:number;total:number;items:Item[]};
const fmt=(x:number)=>x.toLocaleString('ko-KR',{maximumFractionDigits:0});
const pct=(x:number)=>(x>0?'+':'')+x.toFixed(2)+'%';
const options=[['5','0~5%'],['10','0~10%'],['15','0~15%'],['20','0~20%'],['10-20','10% 초과~20%'],['30','0~30%']];
function matchesResponse(v:Result,q:Query){
 return v?.status==='READY'&&v.storage==='TURSO'&&v.basis==='G80_OVERLAY_V1'&&v.day===q.day&&v.range===q.range&&v.rising===q.rising&&v.page===q.page&&v.min_amount_eok===q.min_amount_eok&&v.limit===20&&
 [v.observed,v.eligible,v.total].every(x=>Number.isInteger(x)&&x>=0)&&v.total<=v.eligible&&v.eligible<=v.observed&&Array.isArray(v.items)&&v.items.length===Math.min(20,Math.max(0,v.total-(q.page-1)*20))&&
 new Set(v.items.map(x=>x.code)).size===v.items.length&&v.items.every(x=>/^[0-9A-Z]{6}$/.test(x.code)&&typeof x.name==='string'&&['KOSPI','KOSDAQ'].includes(x.market)&&[x.close,x.ema,x.amount,x.gap,x.priceChange5].every(Number.isFinite)&&x.close>0&&x.ema>x.close&&x.amount>=q.min_amount_eok*100000000&&Math.abs(x.gap-100*(x.close/x.ema-1))<1e-8&&x.gap>=-(q.range==='10-20'?20:Number(q.range))-1e-9&&(q.range!=='10-20'||x.gap< -10-1e-9)&&typeof x.rising==='boolean'&&typeof x.approaching==='boolean'&&(!q.rising||x.rising));
}
export default function Ema112Research({api,day:initialDay,basketStatus,onAdd}:{api:string;day:string}&IndependentBasketProps){
 const [open,setOpen]=useState(false),[day,setDay]=useState(initialDay),[range,setRange]=useState('20'),[rising,setRising]=useState(false),[amount,setAmount]=useState('0'),[query,setQuery]=useState<Query|null>(null),[result,setResult]=useState<Result|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const clear=()=>{setQuery(null);setResult(null);setError('');setBusy(false)};
 const run=(page=1)=>{
  if(!/^20\d{2}-\d{2}-\d{2}$/.test(day)||!/^\d{1,5}$/.test(amount)||Number(amount)>50000){setError('기준일 및 거래대금(0~50,000억원)을 확인해 주세요.');return}
  setResult(null);setError('');setBusy(true);setQuery({day,range,rising,page,min_amount_eok:Number(amount)});
 };
 useEffect(()=>{
  if(!open||!query)return;
  const ctrl=new AbortController(),q=query;
  const timer=window.setTimeout(()=>{ctrl.abort();setError('조회 시간이 초과되었습니다. 다시 검색해 주세요.');setBusy(false)},30000);
  const params=new URLSearchParams({day:q.day,range:q.range,rising:q.rising?'1':'0',page:String(q.page),min_amount_eok:String(q.min_amount_eok)});
  void(async()=>{try{
   const r=await fetch(api+'/api/research/ema112?'+params,{credentials:'include',cache:'no-store',signal:ctrl.signal});
   if(r.status===409)throw Error('해당 기준일의 G80 연구 자료 미수집 또는 검증 불완전입니다. 후보 0건과 다릅니다.');
   if(r.status===401||r.status===403)throw Error('로그인 또는 API 배포 상태를 확인해 주세요.');
   if(!r.ok)throw Error('EMA112 연구 조회 실패 ('+r.status+')');
   const v=await r.json() as Result;
   if(!matchesResponse(v,q))throw Error('검색 범위 또는 응답 검증 실패');
   if(!ctrl.signal.aborted)setResult(v);
  }catch(e){if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:'조회 실패')}
  finally{window.clearTimeout(timer);if(!ctrl.signal.aborted)setBusy(false)}})();
  return ()=>{window.clearTimeout(timer);ctrl.abort()};
 },[api,open,query]);
 return <section className="panel" aria-label="EMA112 독립 근접 검색">
  <button type="button" className="filter-toggle" aria-expanded={open} onClick={()=>{clear();setOpen(!open)}}>EMA112 근접 독립 검색 {open?'접기':'보기'}</button>
  {open&&<><p className="r15116-tech-note">기존 기술 신호와 교집합이 아닌 별도 확정 일봉 관찰 · G80 저장 이력 225봉 이상 · 추천·매수 신호 아님</p>
   <div className="gc-filter-options">
    <label className="gc-filter-chip"><span>기준일</span><input aria-label="EMA112 검색 기준일" type="date" value={day} onChange={e=>{clear();setDay(e.target.value)}}/></label>
    <label className="gc-filter-chip"><span>EMA112 아래</span><select value={range} onChange={e=>{clear();setRange(e.target.value)}}>{options.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="gc-filter-chip"><span>거래대금(억원)</span><input aria-label="EMA112 최소 거래대금" type="number" min="0" max="50000" step="1" value={amount} onChange={e=>{clear();setAmount(e.target.value)}}/></label>
    <label className="gc-filter-chip"><input type="checkbox" checked={rising} onChange={e=>{clear();setRising(e.target.checked)}}/>5봉 주가 상승 접근만</label>
   </div>
   <button type="button" className="compact-run" disabled={busy} onClick={()=>run()}>{busy?'검색 중':'독립 검색'}</button>
   {error&&<p role="alert">{error}</p>}
   {result&&<><p><strong>{result.total.toLocaleString()}종목</strong> · 기준일 {result.day} · 전체 확정 일봉 {result.observed.toLocaleString()} / G80 이력 충족 {result.eligible.toLocaleString()}종목</p>
   <small>이력 제외 {result.observed-result.eligible}종목은 미판정 · 이격률 가까운 순 (추천 순위 아님)</small>
   {result.items.length===0&&<p>{result.total===0?'조건 충족 종목 없음':'해당 페이지 없음'}</p>}
   {result.items.map(x=>{const evidence:IndependentDiscovery={version:1,kind:'EMA112',day:result.day,code:x.code,close:x.close,ema:x.ema,amount:x.amount,minAmountEok:result.min_amount_eok,range:result.range as Extract<IndependentDiscovery,{kind:'EMA112'}>['range'],risingOnly:result.rising,rising:x.rising,approaching:x.approaching,priceChange5:x.priceChange5,gap:x.gap};const status=basketStatus?.(x.code,result.day)??'unsupported';const verified=validIndependentDiscovery(evidence,x.code,result.day,x.close);return <div key={x.code} className="notice" style={{display:'block',marginTop:6}}>
    <div><strong>{x.name||x.code}</strong> <small>{x.code} · {x.market}</small></div>
    <div>종가 {fmt(x.close)}원 · EMA112 {fmt(x.ema)}원 · <strong>{pct(x.gap)}</strong></div>
    <small>{x.gap>=-10-1e-9?'0~10% 근접':x.gap>=-20-1e-9?'10~20% 근접':'20~30% 근접'} · {x.rising?'주가 상승 접근':x.approaching?'주가 상승 없는 접근':'이격 축소 없음'} · 5봉 {pct(x.priceChange5)} · 거래대금 {fmt(x.amount/100000000)}억원</small>
    {onAdd&&<button type="button" className="filter-toggle" disabled={status!=='ready'||!verified} aria-label={x.name+' '+independentBasketLabel(status)} onClick={()=>{if(status==='ready'&&verified)onAdd({code:x.code,name:x.name||x.code,day:result.day,close_price:x.close,signals:[],independentDiscovery:evidence})}}>{independentBasketLabel(status)}</button>}
   </div>})}
   <div className="gc-filter-options"><button type="button" disabled={busy||result.page<=1} onClick={()=>run(result.page-1)}>이전</button><span>{result.page} / {Math.max(1,Math.ceil(result.total/20))}</span><button type="button" disabled={busy||result.page*20>=result.total} onClick={()=>run(result.page+1)}>다음</button></div></>}
   <small>저장 이력 기준 EMA112 · 수정주가 및 실제 거래일 독립 검증 전 · 장중 잠정 미지원 · 장바구니에 직접 담을 수 있으며 자동 등록하지 않습니다.</small>
  </>}
 </section>;
}
