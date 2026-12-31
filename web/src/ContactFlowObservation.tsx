import {useEffect,useState} from 'react';
import {parseManifest,parseDay,parseHistory,historyEvidence,recentEvidence,flowLabel,validTarget,type FlowEvidence} from './contact-flow-observation';
const base=import.meta.env.BASE_URL+'contact-flow/';
const cache=new Map<string,Promise<unknown>>();
function read(name:string){
 if(!cache.has(name))cache.set(name,fetch(base+name).then(r=>r.ok?r.json():null).catch(()=>null));
 return cache.get(name)!;
}
const manifest=()=>read('manifest.json').then(m=>({raw:m,calendar:parseManifest(m)}));
let history:ReturnType<typeof parseHistory>|undefined;let historyLoad:Promise<ReturnType<typeof parseHistory>>|undefined;
const getHistory=()=>history!==undefined?Promise.resolve(history):(historyLoad??=read('v68-history.json').then(v=>history=parseHistory(v)));
const parsedDays=new Map<string,Promise<ReturnType<typeof parseDay>>>();
function getDay(d:string){if(!parsedDays.has(d))parsedDays.set(d,read(d+'.json').then(v=>parseDay(v,d)));return parsedDays.get(d)!;}
type Target=Parameters<typeof validTarget>[0];
async function getEvidence(target:Target){
 if(!validTarget(target))return null;
 const {raw:m,calendar}=await manifest();const {date,asof}=target;
 if(calendar?.includes(date)){
  const k=calendar.indexOf(date),ds=calendar.slice(k,k+6).filter(d=>d<=asof&&(m as {days:string[]}).days.includes(d));
  const data=new Map(await Promise.all(ds.map(async d=>[d,await getDay(d)] as const)));
  const value=recentEvidence(target,calendar,data);if(value)return value;
 }
 return date>='2025-01-03'&&date<='2026-10-12'?historyEvidence(target,await getHistory()):null;
}
export default function ContactFlowObservation({code,market,day,date,close,discoveryClose,confirmed,compact=false}:{code:string;market:string|null;day:string;date:string|null;close:number|null;discoveryClose:number|null;confirmed:boolean;compact?:boolean}){
 const [state,setState]=useState<{key:string;value:FlowEvidence|null;loading:boolean;basis:'CONTACT'|'DISCOVERY'}|null>(null);
 const key=[code,market,day,date,close,discoveryClose,confirmed].join('|');
 useEffect(()=>{
  if(!confirmed)return;
  let active=true;setState({key,value:null,loading:true,basis:date?'CONTACT':'DISCOVERY'});
  void (async()=>{
   let value=date&&close!==null?await getEvidence({code,market,asof:day,date,close,confirmed}):null;
   let basis:'CONTACT'|'DISCOVERY'='CONTACT';
   // Separate reference, never substitute discovery-day flow for a past contact.
   if(!value){basis='DISCOVERY';if(discoveryClose!==null)value=await getEvidence({code,market,asof:day,date:day,close:discoveryClose,confirmed});}
   if(active)setState({key,value,loading:false,basis});
  })().catch(()=>{if(active)setState({key,value:null,loading:false,basis:date?'CONTACT':'DISCOVERY'});});
  return ()=>{active=false};
 },[key,code,market,day,date,close,discoveryClose,confirmed]);
 const value=state?.key===key?state.value:null;const basis=state?.key===key?state.basis:null;
 if(!confirmed)return null;
 if(!value)return date?<small className="slc-flow-unknown">접촉일 수급 {state?.key===key&&state.loading?'확인 중':'자료 없음'}</small>:null;
 const f=(n:number)=>(n>0?'+':'')+(n/1e8).toLocaleString('ko-KR',{maximumFractionDigits:1})+'억';
 const amounts=(a:number[])=><span className="slc-flow-values">{['개인','기관','외인'].map((t,i)=><span key={t} className={a[i]>0?'slc-flow-pos':a[i]<0?'slc-flow-neg':''}>{t} {f(a[i])}</span>)}</span>;
 return <div className="slc-flow" aria-label={basis==='CONTACT'?'매물 접촉일 수급':'발견일 수급'}>
  <div className="slc-flow-heading"><b>{value.date.slice(5)} {basis==='CONTACT'?'접촉일':'발견일'} 수급</b><span>{flowLabel(value.event)}</span></div>
  {amounts(value.event)}
  {basis==='CONTACT'?(value.post?<div className="slc-flow-post"><small>접촉 후 5거래일 · {value.postDay?.slice(5)}</small>{amounts(value.post)}</div>:<small>접촉 후 5일 수급 미확인</small>):date&&<small>접촉일 수급 미확인 · 발견일 별도 참고</small>}
  {!compact&&<small>개인 순매수/당일 거래대금 {(100*value.event[0]/value.amount).toFixed(2)}% · {value.source==='V68'?'V68 과거 검증 자료':'KRX 날짜별 참고'} · 실제 잔존 매도량·매수 근거 아님</small>}
 </div>;
}
