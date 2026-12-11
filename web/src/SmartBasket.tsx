import BasketRhythmPanel, {loadRhythmChart} from './RhythmObservationPanel';
import {makeRhythmRecord,validRhythmRecord,type RhythmRecord,type RhythmCapture} from './rhythm-observation.mjs';
/** BLUE R1.5.0 — local-first AI observation basket.
 * No brokerage orders, no synthetic entries or invented real-time prices.
 * Stored in this browser only until user exports/imports a backup.
 */
import {useEffect,useRef,useState} from 'react';
import {basketReadDue} from './basket-polling';
import {Bot,Download,Upload,Trash2,RefreshCw,AlertCircle,ShoppingBasket,Bookmark,BookmarkCheck,Lock,LockOpen,ChevronDown} from 'lucide-react';
import {groupBasketRecords} from './basket-grouping';
import './r1595-group-price.css';
import './smart-basket.css';
import './r15116-basket-priority.css';
import './r158-long-watch.css';
import './r15117-basket-discovery-layout.css';
import {comparisonKey,fetchComparedTursoFirst,fetchComparedTursoOnly,refreshKisQuoteToTurso,sourceName,type PriceCompare} from './price-compare';
import StopLossRow from './StopLossRow';
import type {StopMethod} from './stop-loss';
import BasketSupplyRecordRow from './BasketSupplyRecordRow';
import {supplyFromChart,supplyFromSearchExtras,validSupplyRecord,type BasketSupplyRecord} from './basket-supply-record';
import {fetchResearchEvidenceTursoFirst} from './turso-research-reader';
import {discoveryTechnicalBadges,validDiscoveryTechnicalBadges,type DiscoveryTechBadge} from './discovery-technical';
import {pendingBasketQuickAdds} from './basket-quick-queue';
import {validIndependentDiscovery,independentDiscoveryLabel,preserveIndependentDuplicate,type IndependentDiscovery} from './independent-discovery';
import BasketTrackingRegistry from './BasketTrackingRegistry';
import PaperTrackingPanel from './PaperTrackingPanel';
import {MAX_BASKET_CODES,INITIAL_PRECISE_CODES,uniqueCodes,preciseCodes,canAddCode,dedupeRecords,appendTracked,togglePrecise,withinTrackingLimits} from './basket-tracking-limits';
import {highestObservedPrice,lowestObservedPrice,basketReturn,rankBasketRecords,chooseBasketObservation,confirmedTrailingHigh,
 type BasketRank,type GainBasis} from './basket-rank';

// R153_PERFORMANCE_MONITOR: KIS results are server-verified; never fabricate missing candles.
type Performance={code:string;day:string;status:string;baseline?:number;
 registered_at?:string;checked_at?:string;last_covered_day?:string;
 highest_price?:number|null;highest_day?:string|null;
 recent_close?:number|null;recent_day?:string|null;
 quote_price?:number|null;quote_high?:number|null;quote_day?:string|null;
 quote_at?:string|null;quote_market?:string|null;last_error?:string|null;signal_names?:string|null};
const perfId=(x:{code:string;day:string})=>`${x.code}:${x.day}`;
const pctChange=basketReturn;
const pctText=(p:number|null)=>p===null?'—':`${p>0?'+':''}${p.toFixed(2)}%`;
const observedTimeKst=(utc:string|null|undefined):string=>{
 if(!utc||!Number.isFinite(Date.parse(utc)))return '';
 return new Date(utc).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false});
};
// R154_CLARITY: distinguish original scan signals from later AI commentary.
const discoveredSignals=(stored:string[]|undefined,verified:string|null|undefined):string[]=>{
 const source=stored?.length?stored:(verified||'').split(',');
 return [...new Set(source.flatMap(s=>String(s).split(',')).map(s=>s.trim())
   .filter(s=>/^[A-Za-z0-9_\-]{2,48}$/.test(s)).map(s=>s.replace(/^(?:BLUE|BB)(?=\d)/i,'B')))];
};
const statusText=(s:string)=>({QUEUED:'등록 완료 · 수집 대기',NOT_REGISTERED:'수집 요청 전',
  HISTORY_PARTIAL:'과거 가격 확인 중',WAITING_TOKEN:'KIS 토큰 확인 필요',
  PROVIDER_RETRY:'시세 조회 재시도 예정',WAITING_NEXT_SESSION:'다음 거래일 대기',
  READY:'가격 확인 완료',UNVERIFIED_EOD:'검증된 종가 정보 없음',
  CAPACITY_LIMIT:'수집 대기열 한도 도달'} as Record<string,string>)[s]||'수집 상태 확인 중';
const API=(import.meta.env.VITE_API_BASE||'https://blue-signal-lab-api-v2.ehdud6728.workers.dev').replace(/\/+$/,'');
// R158_LONGTERM: separate storage quotas; this is cleanup protection, not cloud backup.
const STORE='blue_r15_basket_v1';
const MAX_REGULAR=100, MAX_PROTECTED=20;
export type BasketSelectionOrigin='SEARCH'|'ANALYSIS';
type ProvisionalDiscovery={kind:'KIS_PROVISIONAL';observedAt:string;snapshotId:string;aiMatch:boolean};
export type BasketQuickItem={independentDiscovery?:IndependentDiscovery;discovery?:ProvisionalDiscovery;code:string;name:string|null;day:string;close_price:number|null;signals:string[];extras?:Record<string,unknown>;technicalBadges?:DiscoveryTechBadge[]};
export type BasketQuickAddRequest={serial:number;item:BasketQuickItem;selectionOrigin?:BasketSelectionOrigin;analysisMatched?:boolean};
type SearchRow=BasketQuickItem;
type AiPick={code:string;name:string;day:string;close_price:number;signals:string[];reason:string;risk:string;watch:string;source:'AI'};
type AiResult={status:string;asof?:string;items?:AiPick[];generated_at?:string;model?:string;cached?:boolean;message?:string;error?:string};
type BasketItem={independentDiscovery?:IndependentDiscovery;discovery?:ProvisionalDiscovery;id:string;source:'MANUAL'|'AI';code:string;name:string;day:string;baseline:number;
  added_at:string;signals:string[];memo:string;reason?:string;risk?:string;watch?:string;
  technicalBadges?:DiscoveryTechBadge[];
  selectionOrigin?:BasketSelectionOrigin;analysisMatched?:boolean;
  protected?:boolean;protected_at?:string;precise?:boolean;
  patternUp10d?:number;patternN10d?:number;patternLabel10d?:string;patternDays10d?:string[];
  stopMethod?:StopMethod; supplyRecord?:BasketSupplyRecord; supplyMemo?:string; rhythmRecord?:RhythmRecord; correctedRhythmRecord?:RhythmRecord};
type Quote={code:string;market:string;trade_date_kst:string;price:number;received_at_utc:string;exchange_tick_time_verified?:boolean};
type Quotes={status:string;items:Quote[];age_minutes?:number|null;latest_received_at_utc?:string|null};
const cash=(v:number|null|undefined)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('ko-KR'):'—';
const validDay=(s:unknown)=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T00:00:00Z'));
const validCode=(s:unknown)=>typeof s==='string'&&/^\d{6}$/.test(s);
function readItems():BasketItem[]{
 try {const json=localStorage.getItem(STORE);if(!json)return [];const arr=JSON.parse(json);
  return Array.isArray(arr)?dedupeRecords(arr.filter(validItem)):[];
 } catch{return [];}
}
function validDiscovery(x:any,day:string):x is ProvisionalDiscovery{
 return !!x&&x.kind==='KIS_PROVISIONAL'&&typeof x.snapshotId==='string'&&/^[a-f0-9]{64}$/.test(x.snapshotId)&&typeof x.aiMatch==='boolean'&&
 typeof x.observedAt==='string'&&Number.isFinite(Date.parse(x.observedAt))&&
 new Date(Date.parse(x.observedAt)+9*3600000).toISOString().slice(0,10)===day;
}
function validItem(x:any):x is BasketItem{
 return x&&typeof x==='object'&&validCode(x.code)&&validDay(x.day)&&
  (x.source==='MANUAL'||x.source==='AI')&&(x.discovery===undefined||(x.source==='MANUAL'&&validDiscovery(x.discovery,x.day)))&&Number.isFinite(x.baseline)&&x.baseline>0&&
  typeof x.id==='string'&&x.id===`${x.source}:${x.code}:${x.day}`&&
  (x.independentDiscovery===undefined||(x.source==='MANUAL'&&!x.discovery&&x.selectionOrigin==='SEARCH'&&Array.isArray(x.signals)&&x.signals.length===0&&validIndependentDiscovery(x.independentDiscovery,x.code,x.day,x.baseline)))&&
  (x.selectionOrigin===undefined||(x.source==='MANUAL'&&['SEARCH','ANALYSIS'].includes(x.selectionOrigin)))&&
  (x.analysisMatched===undefined||(x.selectionOrigin==='ANALYSIS'&&typeof x.analysisMatched==='boolean'))&&
  (x.protected===undefined||typeof x.protected==='boolean')&&
  (x.precise===undefined||typeof x.precise==='boolean')&&
  (x.protected_at===undefined||typeof x.protected_at==='string')&&
   (x.stopMethod===undefined||(['SUPPORT','ATR','MA20','TRAILING'] as string[]).includes(x.stopMethod))&&
   (x.patternUp10d===undefined||(typeof x.patternUp10d==='number'&&Number.isFinite(x.patternUp10d)&&x.patternUp10d>=0&&x.patternUp10d<=100))&&
   (x.patternN10d===undefined||(Number.isInteger(x.patternN10d)&&x.patternN10d>=1&&x.patternN10d<=100000))&&
   (x.patternLabel10d===undefined||(typeof x.patternLabel10d==='string'&&x.patternLabel10d.length<=150))&&
   (x.patternDays10d===undefined||(Array.isArray(x.patternDays10d)&&x.patternDays10d.length<=12&&
    x.patternDays10d.every((d:unknown)=>typeof d==='string'&&validDay(d)&&d<=x.day)))&&
   (x.technicalBadges===undefined||validDiscoveryTechnicalBadges(x.technicalBadges))&&
   (x.supplyRecord===undefined||(validSupplyRecord(x.supplyRecord)&&x.supplyRecord.asof===x.day))&&
   (x.supplyMemo===undefined||(typeof x.supplyMemo==='string'&&x.supplyMemo.length<=400));
}
// R1591: freeze only provenance-backed research evidence from an actual search/D1 row.
function patternEvidence(data:Pick<SearchRow,'day'|'extras'>|AiPick):Pick<BasketItem,'patternUp10d'|'patternN10d'|'patternLabel10d'|'patternDays10d'>|Record<string,never>{
 const x='extras' in data?data.extras:undefined;
 const n=Number(x?.r159_pattern_n_10d),p=Number(x?.r159_pattern_up_10d);
 if(!Number.isInteger(n)||n<1||n>100000||!Number.isFinite(p)||p<0||p>100)return {};
 const rawLabel=x?.r159_pattern_label_10d;const label=typeof rawLabel==='string'?rawLabel.slice(0,150):'';
 let days:string[]|undefined;
 try{const raw=x?.r159_pattern_signal_days_10d_json;
  const parsed=typeof raw==='string'?JSON.parse(raw):raw;
  if(Array.isArray(parsed))days=parsed.filter((d):d is string=>validDay(d)&&d<=data.day).slice(-12);
 }catch{/* Old research snapshots did not contain occurrence dates. */}
 return {patternUp10d:p,patternN10d:n,patternLabel10d:label,...(days?{patternDays10d:days}:{})};
}
const hotPattern=(x:BasketItem,threshold:number|null,minSamples:number)=>!x.independentDiscovery&&threshold!==null&&
 typeof x.patternUp10d==='number'&&x.patternUp10d>=threshold&&
 typeof x.patternN10d==='number'&&x.patternN10d>=minSamples;
function selectedObservation(item:BasketItem,comp:PriceCompare|undefined,pr:Performance|undefined,
 q:Quote|undefined):{price:number;day:string;source:string;at:string|null}|null{
 return chooseBasketObservation(item.day,item.discovery?.observedAt,[
  {price:comp?.latest_price,day:comp?.latest_day,source:sourceName(comp?.latest_source),at:comp?.latest_at,priority:4,confirmed:comp?.latest_source==='KRX_VERIFIED_EOD_CLOSE'},
  {price:pr?.quote_price,day:pr?.quote_day,source:'기존 KIS 수집기',at:pr?.quote_at,priority:3},
  {price:pr?.recent_close,day:pr?.recent_day,source:'기존 KIS 일봉',priority:2},
  ...(!item.discovery&&!item.independentDiscovery?[{price:q?.price,day:q?.trade_date_kst,source:'KIS 저장 시세',at:q?.received_at_utc,priority:1}]:[])
 ]);
}
// R151_QUICK_ADD: controlled one-tap requests from the search results list.
export default function SmartBasket({quickAddRequests,onItemsChange,onAddFeedback,onQuickAddsHandled,active=true,refreshKey=0,patternHighlightMin=70,patternSampleMin=8}: {
 quickAddRequests?:BasketQuickAddRequest[];
 onItemsChange?:(ids:string[],regularCount:number)=>void;
 onAddFeedback?:(message:string)=>void;
 onQuickAddsHandled?:(serial:number)=>void;
 active?:boolean;
 refreshKey?:number;
 patternHighlightMin?:number|null;
 patternSampleMin?:number;
}){
 const [items,commitItems]=useState<BasketItem[]>(readItems);
 // Synchronous latest-state guard for rapid taps and async AI/import replies.
 const itemsRef=useRef(items);
 function setItems(update:BasketItem[]|((old:BasketItem[])=>BasketItem[])){
  const next=typeof update==='function'?update(itemsRef.current):update;
  itemsRef.current=next;commitItems(next);
 }
 const [supplyBusy,setSupplyBusy]=useState<string[]>([]);
 const supplyLoading=useRef<Set<string>>(new Set());
 const handledQuickAdd=useRef(0);
 const isHot=(x:BasketItem)=>hotPattern(x,patternHighlightMin,patternSampleMin);
 const evidenceAttempted=useRef<Set<string>>(new Set());
 const [filter,setFilter]=useState<'ALL'|'MANUAL'|'AI'|'PROTECTED'|'PRECISE'>('ALL');
 const [cleanupDays,setCleanupDays]=useState(60);
 const [lastRemoved,setLastRemoved]=useState<BasketItem[]>([]);
 // R157_BASKET_FILTERS: local display filters; persisted basket order/data never changed.
 const [rank,setRank]=useState<BasketRank>('RECENT');
 const [gainBasis,setGainBasis]=useState<GainBasis>('CURRENT');
 const [groupSimilar,setGroupSimilar]=useState(true);
 const [expandedCodes,setExpandedCodes]=useState<string[]>([]);
 const [dayFilter,setDayFilter]=useState('ALL');
 const [query,setQuery]=useState('');
 const [ai,setAi]=useState<AiResult|null>(null);
  const [aiBusy,setAiBusy]=useState(false);
  // R152_COMPACT_BASKET: AI results stay collapsed until requested.
  const [showAi,setShowAi]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [quotes,setQuotes]=useState<Quotes|null>(null);
 const [performance,setPerformance]=useState<Record<string,Performance>>({});
 const [performanceError,setPerformanceError]=useState('');
 const [provisionalRefreshing,setProvisionalRefreshing]=useState<string|null>(null);
 async function refreshDiscovery(it:BasketItem){
  if((!it.discovery&&!it.independentDiscovery)||provisionalRefreshing)return;
  setProvisionalRefreshing(it.id);
  try{const result=await refreshKisQuoteToTurso(it.code);const compared=await fetchComparedTursoOnly([it]);setR1593Prices(old=>({...old,...compared}));setMessage(result.message);}
  catch(e){setError(e instanceof Error?e.message:'KIS 조회 실패');}finally{setProvisionalRefreshing(null);}
 }
 const [performanceChecked,setPerformanceChecked]=useState('');
 const idsKey=items.map(x=>perfId(x)).join(',');
 const confirmedKey=items.filter(x=>!x.discovery&&!x.independentDiscovery).map(x=>perfId(x)).join(',');
 // Turso audited EOD first; the existing D1 comparison remains a failure fallback.
 const [r1593Prices,setR1593Prices]=useState<Record<string,PriceCompare>>({});
 const [r1593Error,setR1593Error]=useState('');
 const [compareChecked,setCompareChecked]=useState('');
 useEffect(()=>{
  if(!active||!idsKey)return;const ctrl=new AbortController();let loading=false,lastStarted:number|null=null;
  const load=async()=>{if(loading||ctrl.signal.aborted||document.visibilityState==='hidden'||!basketReadDue('COMPARE',lastStarted))return;loading=true;lastStarted=Date.now();
   try{const apply=(partial:Record<string,PriceCompare>)=>{if(!ctrl.signal.aborted)setR1593Prices(prev=>({...prev,...partial}));};const reads=await Promise.allSettled([fetchComparedTursoOnly(items.filter(x=>x.discovery||x.independentDiscovery),ctrl.signal,apply),fetchComparedTursoFirst(items.filter(x=>!x.discovery&&!x.independentDiscovery),ctrl.signal,apply,true)]);if(!ctrl.signal.aborted){for(const r of reads)if(r.status==='fulfilled')apply(r.value);if(reads.some(r=>r.status==='fulfilled'))setCompareChecked(new Date().toISOString());setR1593Error(reads.some(r=>r.status==='rejected')?'일부 종목의 최근 시세를 확인하지 못했습니다.':'');}}
   catch(e){if(!ctrl.signal.aborted)setR1593Error(e instanceof Error?e.message:'최근 시세 확인 실패');}
   finally{loading=false;}
  };
  void load();const timer=window.setInterval(()=>{void load();},30000);
  const wake=()=>{if(document.visibilityState==='visible')void load();};
  document.addEventListener('visibilitychange',wake);
  return ()=>{ctrl.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',wake);};
 },[active,idsKey,refreshKey]);
 // Do not register an unchanged watch list to D1 while its tab is hidden.
 useEffect(()=>{
   if(!active||!confirmedKey)return;
   let disposed=false;
   const register=async()=>{
    const entries=confirmedKey.split(',').map(x=>{const pos=x.indexOf(':');return {code:x.slice(0,pos),day:x.slice(pos+1)};});
    for(let i=0;i<entries.length;i+=20){
     if(disposed)break;
     try{const r=await fetch(API+'/api/basket/watch',{method:'POST',credentials:'include',
       headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({items:entries.slice(i,i+20)}),cache:'no-store'});
       if(!r.ok)throw Error(r.status===404?'수집 API 배포 전':`등록 API 오류 ${r.status}`);
       if(!disposed)setPerformanceError('');
     }catch(e){if(!disposed)setPerformanceError(e instanceof Error?e.message:'수집 등록 실패');break;}
    }
   };
   void register();return()=>{disposed=true;};
 },[active,confirmedKey]);
 // The UI checks frequently; server collection itself occurs via separate Cron.
 useEffect(()=>{
   if(!active||!confirmedKey)return;
   let disposed=false,inFlight=false,lastStarted:number|null=null;
   const ctrl=new AbortController();
   const load=async()=>{
    if(disposed||inFlight||document.visibilityState==='hidden'||!basketReadDue('LEGACY_WATCH',lastStarted))return;
    inFlight=true;lastStarted=Date.now();
    try{
     const entries=confirmedKey.split(',');const found:Performance[]=[];
     // The server intentionally caps each watch GET at 100 entries; the UI can
     // hold 100 ordinary + 20 protected discovery records.
     for(let i=0;i<entries.length;i+=70){
      if(disposed)break;
      const url=new URL(API+'/api/basket/watch');url.searchParams.set('items',entries.slice(i,i+70).join(','));
      const r=await fetch(url.toString(),{credentials:'include',cache:'no-store',signal:ctrl.signal});
      if(!r.ok)throw Error(r.status===404?'수집 API 배포 전':`조회 API 오류 ${r.status}`);
      const data=await r.json() as {items:Performance[]};
      found.push(...(data.items||[]));
     }
     if(!disposed){setPerformance(Object.fromEntries(found.map(x=>[perfId(x),x])));
       setPerformanceChecked(new Date().toISOString());setPerformanceError('');}
    }catch(e){if(!disposed)setPerformanceError(e instanceof Error?e.message:'가격 확인 실패');}
    finally{inFlight=false;}
   };
   void load();const timer=window.setInterval(()=>{void load();},30000);
   const wake=()=>{if(document.visibilityState==='visible')void load();};
   document.addEventListener('visibilitychange',wake);
   return()=>{disposed=true;ctrl.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',wake);};
 },[active,confirmedKey,refreshKey]);
 // R1.5.10.4: sample-floor changes must refresh verified basket evidence.
 // The API only reads D1 chart evidence, never performs a market/KIS request.
 useEffect(()=>{evidenceAttempted.current.clear();},[patternSampleMin]);
 useEffect(()=>{
  if(!active)return;let disposed=false;let cursor=0;
  const pending=[...new Map(items.map((x):[string,BasketItem]=>[perfId(x),x])).values()]
    .filter(x=>!x.discovery&&!x.independentDiscovery&&!evidenceAttempted.current.has(perfId(x)));
  if(!pending.length)return;
  const worker=async()=>{while(!disposed){
   const it=pending[cursor++];if(!it)return;const key=perfId(it);evidenceAttempted.current.add(key);
   try{
    const found=await fetchResearchEvidenceTursoFirst(it.code,it.day,patternSampleMin);
    if(!found||disposed)continue;
    const snapshot=patternEvidence(found);
    // Restore older basket entries from the exact saved research day only.
    // An absent or unaudited source must not create technical badges.
    const badges=discoveryTechnicalBadges(found.extras);
    if(!('patternN10d' in snapshot)&&!badges.length)continue;
    setItems(old=>old.map(x=>!x.discovery&&!x.independentDiscovery&&perfId(x)===key?{
      ...x,...snapshot,...(x.technicalBadges===undefined&&badges.length?{technicalBadges:badges}:{})
    }:x));
   }catch{/* Historical evidence is optional. Never invent it on network errors. */}
  }};
  void Promise.all([worker(),worker(),worker()]);
  return()=>{disposed=true};
 },[active,idsKey,patternSampleMin]);
 useEffect(()=>{onItemsChange?.(items.map(x=>x.id),items.filter(x=>!x.protected).length);},[items,onItemsChange]);
 useEffect(()=>{
  // Process every tap once, even if several searches were added before a tab
  // switch. The parent keeps an ordered queue rather than replacing one slot.
  const pending=pendingBasketQuickAdds(quickAddRequests||[],handledQuickAdd.current);
  for(const request of pending){
   handledQuickAdd.current=request.serial;
   add(request.item,'MANUAL',request.selectionOrigin||'SEARCH',request.analysisMatched);
  }
  if(pending.length)onQuickAddsHandled?.(handledQuickAdd.current);
 },[quickAddRequests]);
 useEffect(()=>{try{localStorage.setItem(STORE,JSON.stringify(items));}catch{
  const msg='이 기기 저장 공간이 부족합니다. JSON 백업을 내려받아 주세요.';
  setError(msg);onAddFeedback?.(msg);
 }},[items]);
 useEffect(()=>{
  if(!active)return;
  let mounted=true;
  const fetchAi=async()=>{try{
   const r=await fetch(API+'/api/basket/ai',{credentials:'include',cache:'no-store'});
   if(!r.ok)return;
   const data=await r.json() as AiResult;if(mounted)setAi(data);
  }catch{/* optional candidate cache */}};
  void fetchAi();return()=>{mounted=false;};
 },[active]);
 useEffect(()=>{
  if(!active||!confirmedKey)return;
  let mounted=true,inFlight=false,lastStarted:number|null=null;
  const ctrl=new AbortController();
  const load=async()=>{if(!mounted||inFlight||document.visibilityState==='hidden'||!basketReadDue('LEGACY_LIVE',lastStarted))return;
   inFlight=true;lastStarted=Date.now();
   try{const r=await fetch(API+'/api/live/quotes',{credentials:'include',cache:'no-store',signal:ctrl.signal});
    if(!r.ok)return;const data=await r.json() as Quotes;if(mounted)setQuotes(data);
   }catch{/* show previous retrieved snapshots with label */}
   finally{inFlight=false;}
  };
  void load();const id=window.setInterval(()=>void load(),30000);
  const wake=()=>{if(document.visibilityState==='visible')void load();};
  document.addEventListener('visibilitychange',wake);
  return()=>{mounted=false;ctrl.abort();window.clearInterval(id);document.removeEventListener('visibilitychange',wake);};
 },[active,confirmedKey,refreshKey]);
 // As-of snapshot is captured once on adding. A successful record is never silently replaced.
 async function captureSupply(id:string,code:string,day:string,baseline:number,capture:RhythmCapture='RESTORED'){
   const target=itemsRef.current.find(it=>it.id===id);
   if(!target||target.discovery||supplyLoading.current.has(id))return;
   supplyLoading.current.add(id);setSupplyBusy(list=>list.includes(id)?list:[...list,id]);
   try{
    const chart=await loadRhythmChart(code,day);
    const snapshot=supplyFromChart(chart,day,baseline);
    const rhythm=chart?.chart.asof===day?makeRhythmRecord(chart.chart.bars,day,baseline,new Date().toISOString(),capture,chart.chart.price_adjusted!==true&&chart.chart.corporate_action_status!=='CORPORATE_ACTION_REVIEW_REQUIRED'):null;
    if(snapshot||rhythm)setItems(old=>old.map(it=>{
     if(it.id!==id||it.added_at!==target.added_at||it.baseline!==baseline||it.discovery)return it;
     return {...it,...(snapshot&&it.supplyRecord?.status!=='READY'?{supplyRecord:snapshot}:{}),
      ...(rhythm&&!validRhythmRecord(it.rhythmRecord,it.day,it.baseline)?{rhythmRecord:rhythm}:{}),
      ...(rhythm?.version===2&&validRhythmRecord(it.rhythmRecord,it.day,it.baseline)&&it.rhythmRecord.version===1&&!(validRhythmRecord(it.correctedRhythmRecord,it.day,it.baseline)&&it.correctedRhythmRecord.version===2)?{correctedRhythmRecord:{...rhythm,capture:'RESTORED' as const}}:{})};
    }));
    if(capture==='RESTORED'&&!rhythm)setMessage('발견일 확정 일봉 또는 가격 일치 자료를 확인하지 못했습니다.');
   }catch{/* Preserve initial evidence on failed reads. */}
   finally{supplyLoading.current.delete(id);setSupplyBusy(list=>list.filter(x=>x!==id));}
  }
 function add(data:SearchRow|AiPick,source:'MANUAL'|'AI',selectionOrigin:BasketSelectionOrigin='SEARCH',analysisMatched?:boolean){
  const discovery=source==='MANUAL'?(data as SearchRow).discovery:undefined;
  const independentDiscovery=(data as SearchRow).independentDiscovery;
  if(independentDiscovery!==undefined&&(source!=='MANUAL'||selectionOrigin!=='SEARCH'||discovery||!validIndependentDiscovery(independentDiscovery,data.code,data.day,data.close_price as number))){const msg='독립 검색의 발견 조건 또는 확정 종가가 일치하지 않습니다.';setError(msg);onAddFeedback?.(msg);return;}
  if(!validCode(data.code)||!validDay(data.day)||!Number.isFinite(data.close_price)||!data.close_price||data.close_price<=0||(discovery!==undefined&&!validDiscovery(discovery,data.day))){
   const msg='유효한 발견 가격과 거래일·시각이 필요합니다.';
   setError(msg);onAddFeedback?.(msg);return;
  }
  const id=`${source}:${data.code}:${data.day}`;
  if(itemsRef.current.some(it=>it.id===id)){setMessage('이미 담긴 종목입니다.');onAddFeedback?.(`${data.name||data.code} · 이미 담긴 종목입니다.`);return;}
  if(!canAddCode(itemsRef.current,data.code)||itemsRef.current.filter(x=>!x.protected).length>=MAX_REGULAR){const msg='전체 50종목 또는 일반 발견 기록 100건 한도입니다. 기존 종목을 정리하세요.';setError(msg);onAddFeedback?.(msg);return;}
  const p=source==='AI'?data as AiPick:null;
  const initialSupply=source==='MANUAL'?supplyFromSearchExtras((data as SearchRow).extras,data.day):undefined;
  const preview=source==='MANUAL'&&!discovery?(data as SearchRow).extras?.rhythm_observation_v1:undefined;
  const initialRhythm=validRhythmRecord(preview,data.day,data.close_price)&&preview.version===2&&preview.capture==='DISPLAY'?{...preview,capture:'AT_ADD' as const,capturedAt:new Date().toISOString()}:undefined;
  const technicalBadges=source==='MANUAL'?
    (validDiscoveryTechnicalBadges((data as SearchRow).technicalBadges)?(data as SearchRow).technicalBadges!:
      discoveryTechnicalBadges((data as SearchRow).extras)):[];
  setItems(prev=>appendTracked(prev,{id,source,code:data.code,name:data.name||data.code,day:data.day,
    baseline:data.close_price as number,added_at:new Date().toISOString(),signals:independentDiscovery?[]:data.signals||[],memo:'',
    ...(independentDiscovery?{independentDiscovery}:{}),
    technicalBadges,...(initialRhythm?{rhythmRecord:initialRhythm}:{}),...(discovery?{discovery}:{}),
    ...(source==='MANUAL'?{selectionOrigin,...(selectionOrigin==='ANALYSIS'&&typeof analysisMatched==='boolean'?{analysisMatched}:{})}:{}),
    reason:p?.reason,risk:p?.risk,watch:p?.watch,...(independentDiscovery?{}:patternEvidence(data)),
    ...(initialSupply?{supplyRecord:initialSupply}:{}),supplyMemo:''},MAX_REGULAR));
  if(!discovery)void captureSupply(id,data.code,data.day,data.close_price as number,'AT_ADD');
  setError('');setMessage(`${data.name||data.code} 관찰함에 추가했습니다.`);
  onAddFeedback?.(`${data.name||data.code} · 장바구니에 저장했습니다.`);
 }
 async function generateAi(){if(aiBusy)return;setAiBusy(true);setError('');setMessage('');
  try{const r=await fetch(API+'/api/basket/ai',{method:'POST',credentials:'include',
   headers:{'Content-Type':'text/plain;charset=UTF-8'},body:'{}',cache:'no-store'});
   const d=await r.json() as AiResult;
   if(!r.ok){
    const detail=d as AiResult&{provider_status?:string;provider_http_status?:number;request_profile?:string};
    throw Error(`${d.message||'AI 후보 생성 실패'}${d.error?' ('+d.error+')':''}`+
      `${detail.provider_http_status?` · Gemini ${detail.provider_http_status}/${detail.provider_status||'UNKNOWN'}`:''}`+
      `${detail.request_profile?` · ${detail.request_profile}`:''} · 앱 API ${r.status}`);
   }
    setAi(d);
    if(d.status==='READY'){
     // R157_AI_AUTO_ADD: only server-verified picks, never invent a basket item.
     const picked=(Array.isArray(d.items)?d.items:[]).filter(p=>validCode(p.code)&&validDay(p.day)&&
       Number.isFinite(p.close_price)&&p.close_price>0).slice(0,6);
     let next=itemsRef.current;const added:AiPick[]=[];
     for(const p of picked){
      const candidate:BasketItem={id:`AI:${p.code}:${p.day}`,source:'AI',code:p.code,name:p.name||p.code,
       day:p.day,baseline:p.close_price,added_at:new Date().toISOString(),signals:p.signals||[],
       memo:'',reason:p.reason,risk:p.risk,watch:p.watch,supplyMemo:''};
      const updated=appendTracked(next,candidate,MAX_REGULAR);
      if(updated!==next){added.push(p);next=updated;}
     }
     setItems(next);
     for(const p of added){void captureSupply(`AI:${p.code}:${p.day}`,p.code,p.day,p.close_price);}
     setShowAi(false);setFilter('AI');setDayFilter('ALL');setRank('RECENT');setQuery('');
     setMessage(picked.length?`AI 후보 ${picked.length}종목 확인 · 신규 ${added.length}건 등록 · 중복 및 한도 제외`:
       'AI가 이번 기준일의 관찰 후보를 보류했습니다.');
    }
    if(d.status==='PENDING')setMessage('다른 요청에서 분석 중입니다. 잠시 뒤 화면을 다시 열어 주세요.');
   else if(d.status!=='READY')setMessage(d.message||'검증된 최근 종가 후보를 찾지 못했습니다.');
  }catch(e){setError(e instanceof Error?e.message:'AI 후보 생성 실패');}
  finally{setAiBusy(false);}
 }
 function saveBackup(){
  const blob=new Blob([JSON.stringify({version:1,exported_at:new Date().toISOString(),items},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;
  a.download='BLUE_R15_관찰함_'+new Date().toISOString().slice(0,10)+'.json';a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),3000);
 }
 async function importBackup(file:File|undefined){if(!file)return;if(file.size>900000){setError('백업 파일은 900KB 이하만 가능합니다.');return;}
  try{const obj=JSON.parse(await file.text());if(obj.version!==1||!Array.isArray(obj.items))throw Error('지원하지 않는 파일입니다.');
   if(obj.items.length>1000||obj.items.some((x:unknown)=>!validItem(x)))throw Error('관찰함 데이터 형식이 맞지 않습니다.');
   const current=itemsRef.current;
   const all=new Map(current.map(x=>[x.id,x]));
   for(const x of obj.items as BasketItem[]){
     const original=all.get(x.id);
     const preserve=preserveIndependentDuplicate(original,x);
     if(preserve){all.set(x.id,preserve);continue;}
     // Never clear an existing long-term protection through an older backup.
     const imported=original?.protected&&!x.protected?{...x,protected:true,protected_at:original.protected_at}:x;
     if(original&&validRhythmRecord(original.rhythmRecord,original.day,original.baseline)){
      all.set(x.id,original.baseline!==x.baseline?original:{...imported,rhythmRecord:original.rhythmRecord,...(validRhythmRecord(original.correctedRhythmRecord,original.day,original.baseline)&&original.correctedRhythmRecord.version===2?{correctedRhythmRecord:original.correctedRhythmRecord}:{})});
     }else all.set(x.id,imported);
   }
   const merged=dedupeRecords([...all.values()].map(x=>preciseCodes(current).has(x.code)?{...x,precise:true}:x));
   if(!withinTrackingLimits(current,merged)||merged.filter(x=>x.protected).length>Math.max(MAX_PROTECTED,current.filter(x=>x.protected).length)||merged.filter(x=>!x.protected).length>Math.max(MAX_REGULAR,current.filter(x=>!x.protected).length))
     throw Error('백업 병합 후 전체 50종목·정밀 10종목 또는 기존 발견 기록 한도를 초과합니다. 기존 자료는 그대로 유지합니다.');
   setItems(merged);setLastRemoved([]);setError('');setMessage('백업을 가져왔습니다. 기존 장기 관찰 보호 설정은 유지했습니다.');
  }catch(e){setError(e instanceof Error?e.message:'백업 파일 오류');}
 }
 const codeCount=uniqueCodes(items).size,pinnedCodes=preciseCodes(items);
 function changePrecise(code:string){
  const old=itemsRef.current,next=togglePrecise(old,code);
  if(next===old){setError('정밀 추적 지정은 초기 10종목 한도이며 전체 50종목 초과 상태에서는 신규 지정할 수 없습니다.');return;}
  setItems(next);setError('');setMessage(preciseCodes(next).has(code)?'정밀 추적 지정 · 자동 분석 연결 전':'정밀 추적 해제 · 기본 추적 대상');
 }
 const normalCount=items.filter(x=>!x.protected).length;
 const lockedCount=items.length-normalCount;
 // Expiration is based on the verified discovery day, never the last quote timestamp.
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const ageDays=(day:string)=>Math.floor((Date.parse(today+'T00:00:00Z')-Date.parse(day+'T00:00:00Z'))/86400000);
 const expired=items.filter(x=>!x.protected&&ageDays(x.day)>=cleanupDays);
 function toggleProtection(id:string){
  const target=items.find(x=>x.id===id);if(!target)return;
  if(!target.protected&&lockedCount>=MAX_PROTECTED){setError('장기 관찰은 최대 20건입니다. 다른 종목의 보호를 먼저 해제하세요.');return;}
  if(target.protected&&normalCount>=MAX_REGULAR){setError('일반 관찰함 100건이 가득 찼습니다. 보호 해제 전에 일반 종목을 정리하세요.');return;}
  setItems(old=>old.map(x=>x.id===id?{...x,protected:!target.protected,
    protected_at:target.protected?undefined:new Date().toISOString()}:x));
  setError('');setMessage(target.protected?`${target.name} 장기 관찰 보호 해제`:`${target.name} 장기 관찰 보호 · 오래된 종목 정리에서 제외`);
 }
 function cleanupOld(){
  if(!expired.length)return;
  if(!window.confirm(`발견일 기준 ${cleanupDays}일 이상 지난 일반 종목 ${expired.length}건을 삭제합니다.\n장기 관찰 ${lockedCount}건은 삭제되지 않습니다.\n삭제 전 JSON 백업을 내려받고, 이 화면에서 되돌리기도 가능합니다. 계속할까요?`))return;
  saveBackup();
  const ids=new Set(expired.map(x=>x.id));
  setLastRemoved(expired);setItems(old=>old.filter(x=>x.protected||!ids.has(x.id)));
  setMessage(`일반 관찰 ${expired.length}건 정리 완료 · 장기 관찰 ${lockedCount}건 유지 · 백업 파일 저장`);setError('');
 }
 function undoCleanup(){
  const current=itemsRef.current,existing=new Set(current.map(x=>x.id));
  const restore=lastRemoved.filter(x=>!existing.has(x.id));
  const restored=dedupeRecords([...restore,...current]);
  if(!withinTrackingLimits(current,restored)||current.filter(x=>!x.protected).length+restore.length>Math.max(MAX_REGULAR,current.filter(x=>!x.protected).length)){setError('현재 추적 또는 발견 기록 한도 때문에 되돌릴 수 없습니다. 백업은 유지됩니다.');return;}
  setItems(restored);setLastRemoved([]);setError('');setMessage(`${restore.length}건 되돌렸습니다.`);
 }
 const latestQuote=new Map<string,Quote>();
 for(const q of quotes?.items||[]){
  if(q.market!=='J'||!validCode(q.code)||!Number.isFinite(q.price)||q.price<=0||!validDay(q.trade_date_kst)||!Number.isFinite(Date.parse(q.received_at_utc)))continue;
  const old=latestQuote.get(q.code);
  if(!old||q.trade_date_kst>old.trade_date_kst||q.trade_date_kst===old.trade_date_kst&&Date.parse(q.received_at_utc)>Date.parse(old.received_at_utc))latestQuote.set(q.code,q);
 }
 // R157_FILTER_SOURCE: keep source/date/name filtering independent of saved records.
 const availableDays=[...new Set(items.map(x=>x.day))].sort((a,b)=>b.localeCompare(a));
 const normalizedQuery=query.trim().toLocaleLowerCase('ko-KR');
 const scoped=items.filter(x=>(filter==='ALL'||(filter==='PROTECTED'?x.protected===true:filter==='PRECISE'?pinnedCodes.has(x.code):x.source===filter))&&
   (dayFilter==='ALL'||x.day===dayFilter)&&
   (!normalizedQuery||x.code.includes(normalizedQuery)||x.name.toLocaleLowerCase('ko-KR').includes(normalizedQuery)));
 const metricPrice=(x:BasketItem,basis:GainBasis):number|null=>{
  const comp=r1593Prices[comparisonKey(x)],pr=x.discovery||x.independentDiscovery?undefined:performance[perfId(x)];
  const recent=selectedObservation(x,comp,pr,latestQuote.get(x.code));
  if(basis==='CURRENT')return recent?.price??null;
  if(basis==='HIGH')return highestObservedPrice({discoveryDay:x.day,performance:pr,
   compared:comp,recent})?.price??null;
  return lowestObservedPrice(x.day,comp)?.price??null;
 };
 const pct=(x:BasketItem)=>pctChange(metricPrice(x,'CURRENT'),x.baseline);
 const visible=rankBasketRecords(scoped,rank,gainBasis,(x,basis)=>
  pctChange(metricPrice(x,basis),x.baseline));
  const summary=(kind:'MANUAL'|'AI')=>{
  const list=items.filter(x=>x.source===kind&&pct(x)!==null);
  const days=new Set(list.map(x=>x.day));
  return {n:list.length,avg:list.length&&days.size===1?list.reduce((s,x)=>s+(pct(x)??0),0)/list.length:null,
   comparable:days.size<=1};
 };
 const displayGroups=groupBasketRecords(visible,groupSimilar);
 const manual=summary('MANUAL'),machine=summary('AI');
 const comparable=manual.n>0&&machine.n>0&&manual.comparable&&machine.comparable&&
   new Set(items.filter(x=>pct(x)!==null).map(x=>x.day)).size===1;
  return <section className="panel blue-basket r152-basket-compact" id="blue-basket" aria-labelledby="blue-basket-h">
   <header className="r152-basket-head">
     <div><h2 id="blue-basket-h"><ShoppingBasket size={18}/> AI 스마트 장바구니 <small>R1.5.9.1</small></h2>
       <p>검색 결과의 장바구니 아이콘으로 직접 담고, 이곳에서 AI 후보와 비교합니다.</p></div>
     <button type="button" className="r152-ai-generate" disabled={aiBusy} onClick={()=>void generateAi()}>
       {aiBusy?<RefreshCw size={17}/>:<Bot size={17}/>}{aiBusy?'AI 분석 중…':'AI 후보 만들기'}
     </button>
   </header>
   <div className="r152-basket-kpis" aria-label="장바구니 현황">
     <div><span>내 선택</span><strong>{items.filter(x=>x.source==='MANUAL').length}</strong></div>
     <div><span>AI 선택</span><strong>{items.filter(x=>x.source==='AI').length}</strong></div>
     <div><span>성과 차이</span><strong>{comparable?((machine.avg??0)-(manual.avg??0)>0?'+':'')+((machine.avg??0)-(manual.avg??0)).toFixed(2)+'%p':'—'}</strong></div>
   </div>
   <div className="r158-capacity" role="status"><span>전체 <strong>{codeCount}/{MAX_BASKET_CODES}종목</strong></span><span>정밀 <strong>{pinnedCodes.size}/{INITIAL_PRECISE_CODES}종목</strong></span><span>기본 <strong>{codeCount-pinnedCodes.size}종목</strong></span><small>장기 관찰 {lockedCount}건 · 기존 기록 보호 유지 · 서버 등록 · 30/120분 가상 연구 별도 활성화</small>{codeCount>MAX_BASKET_CODES&&<small role="alert">기존 {codeCount}종목 보존 중 · 신규 종목 추가 전 정리 필요</small>}</div>
   {ai?.status==='READY'&&<details className="r152-ai-candidates" open={showAi} onToggle={e=>setShowAi(e.currentTarget.open)}>
     <summary><span>AI 관찰 후보 <strong>{(ai.items||[]).length}종목</strong></span><small>{ai.asof} · {ai.cached?'저장된 분석':'새 분석'}</small></summary>
     <div className="basket-ai-results"><small>Gemini 검토 결과 · {ai.model}</small>
       {!(ai.items||[]).length&&<p className="basket-muted">AI가 이번 거래일의 후보를 보류했습니다.</p>}
       {(ai.items||[]).map(p=><article key={p.code}><div><b>{p.name} ({p.code})</b>
         <span>기준 종가 {cash(p.close_price)}원</span></div><p>{p.reason||'관찰 근거 추가 확인 필요'}</p>
         <small>반대 시나리오: {p.risk||'미기재'}</small><small>다음 확인: {p.watch||'미기재'}</small>
          <small className="r157-auto-picked">{items.some(x=>x.id===`AI:${p.code}:${p.day}`)?'자동 등록됨':'AI 후보 생성 버튼으로 자동 등록'}</small>
       </article>)}
     </div>
   </details>}
   {ai&&ai.status!=='READY'&&ai.status!=='NOT_CACHED'&&ai.status!=='PENDING'&&<p className="basket-muted">{ai.message||'최근 확정 일봉 데이터가 없습니다.'}</p>}
  {error&&<p className="basket-alert" role="alert"><AlertCircle size={15}/>{error}</p>}
  {message&&<p className="basket-feedback" role="status">{message}</p>}
   {performanceError&&<p className="basket-alert" role="status">시세 수집 연결: {performanceError}</p>}
   {r1593Error&&<p className="r1593-comparison-status" role="status">저장 시세 비교: {r1593Error}</p>}
   {items.length>0&&<p className="r1593-comparison-status" role="note">최근 확인가는 Turso의 검증된 KRX 확정 종가 우선 · 장애 시 기존 D1 저장 시세 사용. 일봉 최고·최저가는 수집된 날짜만의 부분 관측이며 실시간 현재가가 아닙니다.</p>}
   {items.length>0&&<p className="r153-performance-status" role="status">
    <RefreshCw size={12}/> 저장 시세 확인: 평일 08:00~22:45 약 30초 / 그 외 약 3분 · 보조 조회 2~5분
    {compareChecked&&<span> · 시세 비교 조회 완료 {new Date(compareChecked).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'})} KST</span>}
    {confirmedKey&&performanceChecked&&<span> · 기존 추적 조회 완료 {new Date(performanceChecked).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'})} KST</span>}
   </p>}
  <div className="basket-tabs r252-basket-tabs" role="group" aria-label="장바구니 분류">{([['ALL','전체'],['MANUAL','내 선택'],['AI','AI 선택'],['PRECISE','정밀'],['PROTECTED','장기']] as const).map(([key,title])=><button
    key={key} type="button" aria-pressed={filter===key} className={filter===key?'active':''} onClick={()=>setFilter(key)}>{title}</button>)}</div>
   <div className="r157-basket-filters" aria-label="장바구니 정렬과 검색">
     <div className="r157-rank-pills" role="group" aria-label="수익률 필터">
      {([['RECENT','최신 등록'],['GAIN_TOP','상승 TOP 10'],['LOSS_TOP','하락 TOP 10']] as const).map(([key,label])=><button
       key={key} type="button" className={rank===key?'active':''} aria-pressed={rank===key} onClick={()=>setRank(key)}>{label}</button>)}
     </div>
     {rank==='GAIN_TOP'&&<div className="r157-gain-basis" role="group" aria-label="상승 TOP 10 가격 기준">
      <span>상승 TOP 10 기준</span>
      {([['CURRENT','현재수익률'],['HIGH','관측 최고가'],['LOW','관측 최저가']] as const).map(([key,label])=><button
       key={key} type="button" className={gainBasis===key?'active':''} aria-pressed={gainBasis===key}
       onClick={()=>setGainBasis(key)}>{label}</button>)}
     </div>}
     <div className="r157-filter-controls">
      <label>발견일 <select aria-label="발견 날짜" value={dayFilter} onChange={e=>setDayFilter(e.target.value)}>
       <option value="ALL">전체 날짜</option>{availableDays.map(day=><option key={day} value={day}>{day}</option>)}
      </select></label>
      <input type="search" aria-label="종목명 또는 종목코드 검색" value={query} onChange={e=>setQuery(e.target.value)} placeholder="종목명 · 코드 검색"/>
     </div>
     <p className="r157-filter-count">{visible.length}개 발견 기록 · {new Set(visible.map(x=>x.code)).size}종목{rank==='GAIN_TOP'?` · ${gainBasis==='CURRENT'?'현재수익률':gainBasis==='HIGH'?'관측 최고가':'관측 최저가'} 기준 (자료 없음 제외)`:rank==='LOSS_TOP'?' · 현재수익률 기준':''} · 일반 {normalCount} · 장기 {lockedCount}건</p>
     <div className="r1595-display-controls"><span>같은 종목의 날짜별 발견가·수익률은 별도 보존</span>
       <div className="r1595-view-modes" role="group" aria-label="장바구니 동일 종목 묶음 방식">
         <button type="button" aria-pressed={groupSimilar} onClick={()=>setGroupSimilar(true)}>종목별 묶기</button>
         <button type="button" aria-pressed={!groupSimilar} onClick={()=>setGroupSimilar(false)}>개별 기록</button>
       </div>
     </div>
     <details className="r158-cleanup">
      <summary>오래된 일반 종목 정리 <span>{expired.length}건 대상</span></summary>
      <div className="r158-cleanup-controls"><label>발견일 기준
        <select aria-label="오래된 종목 기준일" value={cleanupDays} onChange={e=>setCleanupDays(Number(e.target.value))}>
         {[30,60,90,180].map(n=><option key={n} value={n}>{n}일 이상</option>)}
        </select></label>
       <button type="button" disabled={!expired.length} onClick={cleanupOld}>{expired.length}건 정리하기</button>
       {!!lastRemoved.length&&<button type="button" className="r158-undo" onClick={undoCleanup}>{lastRemoved.length}건 되돌리기</button>}
      </div>
      <small>장기 관찰은 제외됩니다. 삭제 전 JSON 백업을 저장하고 확인 후 정리합니다. 이 브라우저에서만 보호됩니다. 서버 가격 수집 기록은 정리 즉시 삭제되지 않으며, 마지막 등록 이후 최대 7일간 활성으로 남을 수 있습니다.</small>
     </details>
   </div>
   {!visible.length?<div className="basket-empty">{items.length?'선택한 조건에 해당하는 종목이 없습니다. 필터를 바꿔 주세요.':'아직 담긴 종목이 없습니다. 검색 결과에서 담거나 AI 후보 만들기를 눌러 주세요.'}</div>:
   <div className="basket-list">{displayGroups.map(group=><section key={group.key}
     className={'r1595-symbol-group'+(group.records.length>1&&groupSimilar?' is-multiple':'')}>
     {groupSimilar&&group.records.length>1&&<button type="button"
       className={'r1595-group-header'+(group.records.some(isHot)?' hot':'')}
       aria-expanded={expandedCodes.includes(group.code)}
       onClick={()=>setExpandedCodes(prev=>prev.includes(group.code)?prev.filter(c=>c!==group.code):[...prev,group.code])}>
       <span><strong>{group.name} ({group.code}) · {group.records.length}개 발견 기록</strong>
         <small>{pinnedCodes.has(group.code)?'정밀 추적 · ':''}{group.records.map(it=>it.day).join(' · ')} · 펼쳐서 개별 수익률 확인</small></span>
       <ChevronDown size={17}/></button>}
     {(!groupSimilar||group.records.length===1||expandedCodes.includes(group.code))&&
       <div className="r1595-group-records">{group.records.map(it=>{const q=latestQuote.get(it.code);
     const pr=it.discovery||it.independentDiscovery?undefined:performance[perfId(it)];
     const signalChips=it.independentDiscovery?[]:discoveredSignals(it.signals,pr?.signal_names);
     const comp=r1593Prices[comparisonKey(it)];
     const selected=selectedObservation(it,comp,pr,q);
     const shownRecent=selected?.price??null,shownRecentDay=selected?.day??null;
     const shownSource=selected?.source||'저장 시세';
     const observedAt=observedTimeKst(selected?.at);
     // Use the exact price displayed on screen for every current-return calculation.
     const growth=pctChange(shownRecent,it.baseline);
     const highest=highestObservedPrice({discoveryDay:it.day,performance:pr,compared:comp,
      recent:shownRecent&&shownRecentDay?{price:shownRecent,day:shownRecentDay}:null});
     const maxHigh=highest?.price??null,maxHighDay=highest?.day||null;
     const trailingHigh=confirmedTrailingHigh(highest);
     const lowest=lowestObservedPrice(it.day,comp);
     const minLow=lowest?.price??null,minLowDay=lowest?.day??null;
     const pending=!pr||['QUEUED','NOT_REGISTERED','HISTORY_PARTIAL'].includes(pr.status);
     const state=it.discovery||it.independentDiscovery?'Turso 관찰 · 최초 발견가 보존':pr?statusText(pr.status):'등록 확인 중';
    return <article className={"basket-record"+(isHot(it)?" r1591-basket-tomato":"")+(it.discovery?.aiMatch?" r-research-gold":"")} key={it.id}>
     <div className="basket-record-head"><div><span className={`basket-src ${it.source==='AI'?'ai':''}`}>{it.source==='AI'?'AI 선택':it.independentDiscovery?'사용자 선택 · 독립 검색':it.selectionOrigin==='ANALYSIS'?'사용자 선택 · 정밀분석':'사용자 선택 · 검색'}</span>
       <strong>{it.name}</strong> <small>{it.code}</small></div>
       <div className="r158-record-actions">
        <button type="button" className="r250-precise r252-icon-action" aria-pressed={pinnedCodes.has(it.code)} title={pinnedCodes.has(it.code)?'정밀 추적 해제':'정밀 추적 지정'} aria-label={`${it.name} ${pinnedCodes.has(it.code)?'정밀 추적 해제':'정밀 추적 지정'}`} onClick={()=>changePrecise(it.code)}>{pinnedCodes.has(it.code)?<BookmarkCheck size={17}/>:<Bookmark size={17}/>}</button>
        <button type="button" className={'r158-protect r252-icon-action '+(it.protected?'active':'')} aria-pressed={it.protected===true}
          title={it.protected?'장기 관찰 보호 해제':'장기 관찰로 보호'} aria-label={`${it.name} ${it.protected?'보호 해제':'장기 관찰 등록'}`}
          onClick={()=>toggleProtection(it.id)}>{it.protected?<Lock size={17}/>:<LockOpen size={17}/>}</button>
        <button type="button" className="basket-delete r252-icon-action" title={it.protected?'장기 관찰 보호 해제 후 삭제 가능':'장바구니에서 제거'}
          disabled={it.protected===true} aria-label={`${it.name} 제거`}
          onClick={()=>setItems(old=>old.filter(x=>x.protected||x.id!==it.id))}><Trash2 size={16}/></button>
       </div></div>
     <div className="basket-discovery-primary" aria-label="종목 선택 기준가격">
       <div className="basket-discovery-value"><span>{it.selectionOrigin==='ANALYSIS'?'분석 기준가':'발견가'}</span><strong>{cash(it.baseline)}원</strong></div>
       <small>{it.day} · {it.discovery?'KIS 최초 관측 '+observedTimeKst(it.discovery.observedAt)+' · 미확정':(it.selectionOrigin==='ANALYSIS'?'분석 기준일':'발견일')+' 확정 종가'}</small>
     </div>
      {it.independentDiscovery&&<p className="basket-selection-note">{independentDiscoveryLabel(it.independentDiscovery)} · 최소 거래대금 {it.independentDiscovery.minAmountEok}억원 · 연구용 관찰</p>}
      {it.discovery?.aiMatch&&<p className="basket-selection-note">★ 발견 당시 AI 연구 조건 잠정 일치 · 독립 검증 전</p>}
      {(it.discovery||it.independentDiscovery)&&<button type="button" disabled={provisionalRefreshing!==null} onClick={()=>void refreshDiscovery(it)}>{provisionalRefreshing===it.id?'조회 중':'KIS 최신가 확인'}</button>}
      {it.selectionOrigin==='ANALYSIS'&&<p className="basket-selection-note">정밀분석 후 사용자가 직접 담았습니다.{it.analysisMatched===false?' 해당 기준일 검색 신호는 미충족입니다.':''}</p>}
      {isHot(it)&&<div className="r1591-basket-evidence" title={it.patternLabel10d||'실제 과거 일봉 패턴 검증'}>
       과거 10일 상승 {it.patternUp10d!.toFixed(1)}% · 표본 {it.patternN10d}건 · 탐색적 결과
      </div>}
      {isHot(it)&&it.patternLabel10d?.trim()&&<div className="r15106-basket-pattern" title={it.patternLabel10d}>
        일치 기술 패턴: {it.patternLabel10d}
      </div>}
      {isHot(it)&&typeof it.patternN10d==='number'&&it.patternN10d<8&&
        <div className="r15106-small-sample">소표본 · 신뢰도 낮음 (미래 상승 확률 아님)</div>}
      {Array.isArray(it.patternDays10d)&&it.patternDays10d.length>0&&
       <div className="r1599-pattern-dates" title={it.patternDays10d.join(' · ')}>
         과거 신호일 {it.patternDays10d.slice(-3).join(' · ')}{it.patternDays10d.length>3?' 외':''}
       </div>}
     <div className="basket-record-stats r153-price-grid basket-price-focus" aria-label="장바구니 주요 가격 지표">
       <div className="basket-price-high"><span>{it.discovery?'다음 거래일부터 관측 최고가':'검색 이후 관측 최고가'}</span><b>{maxHigh?`${cash(maxHigh)}원`:'—'}</b>
         <small>{maxHigh?<>최고 수익률 <strong className="basket-extreme-up">{pctText(pctChange(maxHigh,it.baseline))}</strong>
          {' · '}{maxHighDay||''} · 부분</>:pending?'수집 중':'기간 고가 미확인'}</small></div>
       <div className="basket-price-low"><span>{it.discovery?'다음 거래일부터 관측 최저가':'검색 이후 관측 최저가'}</span><b>{minLow?`${cash(minLow)}원`:'—'}</b>
         <small>{minLow?<>최저 수익률 <strong className="basket-extreme-down">{pctText(pctChange(minLow,it.baseline))}</strong>
          {' · '}{minLowDay||''} · {comp?.low_complete?'확인 구간':'부분'}</>:pending?'수집 중':'기간 저가 미확인'}</small></div>
       <div className="basket-price-recent"><span>최근시세</span><b>{shownRecent?`${cash(shownRecent)}원`:'—'}</b>
         <small>{shownRecentDay?`${shownRecentDay}${observedAt?' '+observedAt:''}`:'후속 시세 미수집'} · 실시간 체결가 아님</small></div>
       <div className="basket-price-return"><span>현재수익률 <small>발견가 기준</small></span><b className={growth==null?'':growth>=0?'basket-rise':'basket-fall'}>{pctText(growth)}</b>
         <small>{maxHigh&&shownRecent?`최고가 대비 ${pctText(pctChange(shownRecent,maxHigh))}`:state}</small></div>
     </div>
     <details className="price-summary-source" onClick={e=>e.stopPropagation()}><summary>시세 출처 · 확인 범위</summary>
       <small>최근가: {shownSource} · 실시간 체결가 아님</small>
       <small>최고가: {highest?.source?sourceName(highest.source):'미확인'} · 부분 관측</small>
       <small>최저가: {sourceName(comp?.period_low_source)} · {comp?.low_complete?'확인 구간':'부분 관측'}</small>
     </details>
     <div className="basket-discovery-signals" aria-label="선택 기준일 기술 신호">
       <span className="basket-discovery-signals-title">{it.selectionOrigin==='ANALYSIS'?'분석 기준일 기술 신호':'발견 당시 기술 신호'}</span>
       <div className="basket-discovery-signals-list">{(signalChips.length||it.technicalBadges?.length)?<>
         {signalChips.map(t=><span className="basket-discovery-signal-chip" key={t}>{t}</span>)}
         {it.technicalBadges?.map(t=><span className="r1591-search-tech" key={t}>{t}</span>)}
       </>:
         <small className="r154-no-signal">{it.independentDiscovery?'독립 검색 조건 별도 기록 · 기존 기술 신호와 구분':it.selectionOrigin==='ANALYSIS'&&it.analysisMatched===false?'검색 신호 미충족 · 사용자 직접 선택':'원본 신호 확인 불가'}</small>}</div>
     </div>
     {!it.discovery&&<StopLossRow active={active} code={it.code} day={it.day} baseline={it.baseline}
       signals={signalChips} highestObserved={trailingHigh?.price??null} highestDay={trailingHigh?.day??null}
       selectedMethod={it.stopMethod} refreshKey={refreshKey}
       onSelectMethod={(method:StopMethod)=>setItems(old=>old.map(x=>x.id===it.id?{...x,stopMethod:method}:x))}/>}
     {it.discovery&&!it.supplyRecord?<p className="basket-selection-note">발견 당시 매물대 자료가 없으며 다른 날짜 자료로 대체하지 않습니다.</p>:<BasketSupplyRecordRow record={it.supplyRecord} day={it.day} baseline={it.baseline}
       note={it.supplyMemo||''} loading={supplyBusy.includes(it.id)}
       onFetch={()=>{if(!it.discovery)void captureSupply(it.id,it.code,it.day,it.baseline);else setMessage('잠정 발견 시점의 매물대 기록을 보존합니다.');}}
       onNoteChange={value=>setItems(old=>old.map(x=>x.id===it.id?{...x,supplyMemo:value}:x))}/>}
     <BasketRhythmPanel key={'rhythm:'+it.id} code={it.code} day={it.day} baseline={it.baseline}
        record={it.rhythmRecord} correctedRecord={it.correctedRhythmRecord} provisional={!!it.discovery} busy={supplyBusy.includes(it.id)} active={active}
        latestDay={shownRecentDay} latestPrice={shownRecent}
        path={comp?.rhythm_path}
        onCapture={()=>{if(!it.discovery)void captureSupply(it.id,it.code,it.day,it.baseline,'RESTORED');}}/>
     <div className="r153-row-state" title={pr?.checked_at||''}>{state}{pr?.checked_at&&` · 최종 확인 ${new Date(pr.checked_at).toLocaleString('ko-KR')}`}</div>
     <details className="r152-record-more"><summary>메모 · 관찰 근거</summary>
       {it.source==='AI'&&<p className="basket-insight">AI 관찰 근거: {it.reason||'미기재'} · 위험: {it.risk||'미기재'}</p>}
       <label className="basket-memo">관찰 메모<input value={it.memo} maxLength={240} placeholder="추세선·거래량·다음 확인 항목" onChange={e=>setItems(old=>old.map(x=>x.id===it.id?{...x,memo:e.target.value}:x))}/></label>
     </details>
    </article>})}</div>}</section>)}</div>}
  <p className="basket-foot">장기 관찰 보호는 이 브라우저에서의 목록 정리·삭제 방지 기능입니다. 캐시 삭제·기기 변경까지 보장하지 않으므로 JSON 백업을 보관하세요. R1.5.3 검색일 다음 거래일부터의 KIS 원주가 일봉 고가를 사용합니다. 액면분할·합병에 따른 가격 보정은 하지 않아 수익률 왜곡 가능성이 있습니다. 수집 토큰 상태·장외시간에 따라 2분 안에 값이 표시되지 않을 수 있습니다. 장중 확인가는 확정 종가와 다릅니다. 연구 전용 · 등록 기준은 실제 체결가가 아닌 과거 확정 종가 또는 최초 KIS 관측가입니다. 성과는 후속 KRX 수집 스냅샷이 있을 때만 참고 비교하며, 최신 체결 확인·수수료·세금·배당·수정주가를 반영하지 않습니다. AI 후보는 검증된 투자 우위가 아닙니다. 빨간 책갈피는 정밀 추적, 회색은 기본 추적입니다. 노란 자물쇠는 장기 관찰 보호입니다. 브라우저의 목록과 서버 등록 목록은 별도이며, 가상 연구는 별도 활성화 상태에 따르며 30/120분 분석 및 시세 5분 간격은 보장하지 않습니다.</p>
   <PaperTrackingPanel/>
   <BasketTrackingRegistry items={[...uniqueCodes(items)].sort().map(code=>({code,precise:pinnedCodes.has(code)}))}/>
   <details className="r152-data-management"><summary>데이터 관리 · 기기 변경 시 백업</summary>
     <div className="basket-actions"><button type="button" onClick={saveBackup}><Download size={15}/> 백업 저장</button>
       <label className="basket-import"><Upload size={15}/> 백업 가져오기<input type="file" accept=".json,application/json" onChange={e=>{void importBackup(e.target.files?.[0]);e.target.value='';}}/></label>
     </div>
   </details>
 </section>;
}
