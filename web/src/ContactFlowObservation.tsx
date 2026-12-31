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
export default function ContactFlowObservation({code,market,day,date,close,confirmed,compact=false}:{code:string;market:string|null;day:string;date:string;close:number;confirmed:boolean;compact?:boolean}){
 const [state,setState]=useState<{key:string;value:FlowEvidence|null;loading:boolean}|null>(null);
 const key=[code,market,day,date,close,confirmed].join('|');
 useEffect(()=>{
  const target={code,market,asof:day,date,close,confirmed};if(!validTarget(target))return;
  let active=true;setState({key,value:null,loading:true});
  void (async()=>{
   let value:FlowEvidence|null=null;const {raw:m,calendar}=await manifest();
   if(calendar?.includes(date)){
    const k=calendar.indexOf(date),ds=calendar.slice(k,k+6).filter(d=>d<=day&&(m as {days:string[]}).days.includes(d));
    const data=new Map(await Promise.all(ds.map(async d=>[d,await getDay(d)] as const)));
    value=recentEvidence(target,calendar,data);
   }
   if(!value)value=historyEvidence(target,await getHistory());
   if(active)setState({key,value,loading:false});
  })().catch(()=>{if(active)setState({key,value:null,loading:false});});
  return ()=>{active=false};
 },[key,code,market,day,date,close,confirmed]);
 const value=state?.key===key?state.value:null;
 if(!confirmed)return null;
 if(!value)return <small className="slc-flow-unknown">접촉일 수급 {state?.key===key&&state.loading?'확인 중':'자료 없음'}</small>;
 const f=(n:number)=>(n>0?'+':'')+(n/1e8).toLocaleString('ko-KR',{maximumFractionDigits:1})+'억';
 const amounts=(a:number[])=><span className="slc-flow-values">{['개인','기관','외인'].map((t,i)=><span key={t} className={a[i]>0?'slc-flow-pos':a[i]<0?'slc-flow-neg':''}>{t} {f(a[i])}</span>)}</span>;
 return <div className="slc-flow" aria-label="매물 접촉일 수급">
  <div className="slc-flow-heading"><b>{date.slice(5)} 접촉일 수급</b><span>{flowLabel(value.event)}</span></div>
  {amounts(value.event)}
  {value.post?<div className="slc-flow-post"><small>접촉 후 5거래일 · {value.postDay?.slice(5)}</small>{amounts(value.post)}</div>:<small>접촉 후 5일 수급 미확인</small>}
  {!compact&&<small>개인 순매도/당일 거래대금 {(-100*value.event[0]/value.amount).toFixed(2)}% · {value.source==='V68'?'V68 과거 검증 자료':'KRX 날짜별 참고'} · 실제 잔존 매도량·매수 근거 아님</small>}
 </div>;
}
