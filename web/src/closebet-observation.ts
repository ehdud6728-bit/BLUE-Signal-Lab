// RESEARCH_ONLY. An observation of a stored KIS snapshot, not a closing-price signal.
export const CLOSEBET_VERSION='closebet-observation-v1';
export const CLOSEBET_RAW_VERSION='closebet-observation-v5';
export const kstDay=(d:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
type Obj=Record<string,unknown>;
const obj=(x:unknown):Obj|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Obj:null;
const positive=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const integer=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const stamp=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const dayFormat=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const pct=(v:number,base:number)=>100*(v/base-1);
export const CLOSEBET_STRUCTURES={ALL:'전체 구조',ABOVE_PREV_HIGH:'전일 고가 상회 유지',REJECTED_PREV_HIGH:'전일 고가 돌파 후 밀림',NOT_ABOVE_PREV_HIGH:'전일 고가 미돌파',GAP_UP:'당일 갭상승',BULLISH:'당일 양봉',LONG_UPPER_WICK:'몸통보다 긴 윗꼬리'} as const;
export type ClosebetStructure=keyof typeof CLOSEBET_STRUCTURES;
export function candleFacts(price:number,open:number,high:number,low:number,prevClose:number,priorHigh:number|null,prevHigh:number|null=null){
 const body=Math.abs(price-open),upper=high-Math.max(open,price),lower=Math.min(open,price)-low,range=high-low;
 const state=(level:number|null):'UNKNOWN'|'ABOVE'|'REJECTED'|'NOT_ABOVE'=>level===null?'UNKNOWN':price>level?'ABOVE':high>level?'REJECTED':'NOT_ABOVE';
 return {gapPct:pct(open,prevClose),bodyPct:pct(price,open),upperWickShare:range>0?100*upper/range:null,lowerWickShare:range>0?100*lower/range:null,upperLongerThanBody:upper>body,priorHighState:state(priorHigh),previousHighState:state(prevHigh)};
}
type CandleFacts=ReturnType<typeof candleFacts>;
type Bar={t:string;o:number;h:number;l:number;c:number};
export type Observation={
 code:string;name:string;price:number;observedAt:string;ageMinutes:number;stale:boolean;
 turnoverEok:number|null;amountRatio20:number|null;historyBars:number;kind:'BREAKOUT_WATCH'|'REBOUND_WATCH'|'INSUFFICIENT_HISTORY';
 prevHigh:number|null;prior20High:number|null;prior20Low:number|null;ma20:number|null;changePct:number|null;
 prevHighDistancePct:number|null;prior20HighDistancePct:number|null;highPullbackPct:number|null;closePositionPct:number|null;
 candidateKind?:'BREAKOUT20'|'RECOVER_MA20';candle?:CandleFacts;inverse:boolean|null;signals:string[];flow:null;marketContext:null;actualSupply:null;
};
// Descriptive evidence only: never a score, eligibility rule, or trade recommendation.
export function closebetReview(r:Observation,day:string){
 const states={ABOVE:'상회 유지',REJECTED:'돌파 후 밀림',NOT_ABOVE:'미돌파',UNKNOWN:'미확인'};
 const cmp=(v:number|null)=>v===null?'미확인':r.price>v?'상회':r.price===v?'같음':'아래';
 const isPostClose=Date.parse(r.observedAt)>=Date.parse(day+'T15:30:00+09:00');
 return {
  isPostClose,
  priceStructure:'전일 고가 '+states[r.candle?.previousHighState??'UNKNOWN']+' · 20봉 고가 '+states[r.candle?.priorHighState??'UNKNOWN']+' · 20일선 '+cmp(r.ma20),
  liquidity:r.amountRatio20===null?'직전 20봉 거래대금 비교 미확인':'직전 20봉 일평균 거래대금의 '+r.amountRatio20.toFixed(2)+'배'+(isPostClose?'':' (장중 누적/과거 하루 전체)'),
  candle:r.candle?'윗꼬리 '+(r.candle.upperLongerThanBody?'몸통보다 김':'몸통 이내')+' · 당일 가격 위치 '+(r.closePositionPct===null?'미확인':r.closePositionPct.toFixed(1)+'%'):'봉 구조 미확인',
  nextCheck:[r.prevHigh===null?'전일 고가 미확인':`전일 고가 ${r.prevHigh.toLocaleString('ko-KR')}원 ${r.price>r.prevHigh?'유지':'회복'} 여부`,r.ma20===null?'20일선 이력 확보':`20일선 ${r.ma20.toLocaleString('ko-KR',{maximumFractionDigits:2})}원 ${r.price>r.ma20?'유지':'회복'} 여부`].join(' · '),
  missing:'수급·시황/재료·실제 매물대·장기 파동 미확인 — 종가베팅 적합성 판단 보류',
 };
}
export type ObservationPage={status:'NOT_PUBLISHED'|'VERIFIED_EOD_AVAILABLE'|'KIS_PROVISIONAL_PATTERNS'|'KIS_CLOSEBET_OBSERVATION';day:string;page:number;total:number;observedCount:number|null;matchedCount:number|null;snapshotId:string|null;scanAt:string|null;referenceDay:string|null;rows:Observation[];referenceCount?:number|null;rawCount?:number;turnoverCount?:number;quotePolicy?:string;oldestAt?:string|null;latestAt?:string|null;candidateStatus?:'OK'|'LIMIT_EXCEEDED';screenedCount?:number;priceGateCount?:number;historyMissingCount?:number;candidateLimit?:number};
function barsFor(raw:unknown,day:string,reference:string,price:number):Bar[]{
 const c=obj(raw);if(c?.basis!=='PROVISIONAL_STORED_V1'||c.day!==day||c.reference_day!==reference||!Array.isArray(c.bars)||c.bars.length<2||c.bars.length>121)return [];
 const bars:Bar[]=[];
 for(const rawBar of c.bars){
  const b=obj(rawBar);if(!b||!dayFormat(b.t)||!positive(b.o)||!positive(b.h)||!positive(b.l)||!positive(b.c)||b.l>Math.min(b.o,b.c)||b.h<Math.max(b.o,b.c)||b.t>day||(bars.length&&bars[bars.length-1].t>=b.t))return [];
  bars.push({t:b.t,o:b.o,h:b.h,l:b.l,c:b.c});
 }
 return bars.at(-1)?.t===day&&bars.at(-1)?.c===price&&bars.at(-2)?.t===reference?bars:[];
}
export function makeClosebetQuery(api:string,day:string,q:string,minEok:number,page:number):URL{
 // No broad unrestricted requests; each manually requested page reuses the existing API.
 if(!dayFormat(day)||!Number.isSafeInteger(minEok)||minEok<100||minEok>50000||!Number.isSafeInteger(page)||page<1||page>1000||q.length>50||/[\u0000-\u001f]/.test(q))throw Error('검색 조건을 확인하세요.');
 const u=new URL(api+'/api/research/provisional-patterns');
 for(const [k,v] of Object.entries({date:day,q:q.trim(),min_amount_eok:String(minEok),page:String(page),sort:'recent',highlight_up:'off'}))u.searchParams.set(k,v);
 return u;
}
export function readClosebetPage(raw:unknown,day:string,page:number,now:Date,minEok:number):ObservationPage{
 const p=obj(raw);
 if(!p||p.day!==day||p.page!==page||p.storage!=='TURSO'||p.pattern_confirmed!==false||p.complete_market!==false||!integer(p.total)||!Array.isArray(p.items)||p.limit!==10||p.items.length>10)throw Error('게시 데이터 형식 또는 기준일 불일치');
 const result:ObservationPage={status:'NOT_PUBLISHED',day,page,total:p.total,observedCount:null,matchedCount:null,snapshotId:null,scanAt:null,referenceDay:null,rows:[]};
 if(p.data_status==='NOT_PUBLISHED'||p.data_status==='VERIFIED_EOD_AVAILABLE'){
  if(p.items.length||p.total!==0)throw Error('게시 상태 불일치');
  return {...result,status:p.data_status};
 }
 if(p.data_status!=='KIS_PROVISIONAL_PATTERNS'||typeof p.snapshot_id!=='string'||!/^[a-f0-9]{64}$/.test(p.snapshot_id)||!stamp(p.scan_asof_utc)||kstDay(new Date(p.scan_asof_utc))!==day||Date.parse(p.scan_asof_utc)>now.getTime()||!dayFormat(p.reference_day)||p.reference_day>=day||!integer(p.observed_count)||!integer(p.matched_count)||p.matched_count>p.observed_count||p.total>p.matched_count||p.items.length!==Math.max(0,Math.min(10,p.total-(page-1)*10)))throw Error('스냅샷 검증 실패');
 const seen=new Set<string>();
 for(const item of p.items){
  const r=obj(item),e=obj(r?.extras);
  if(!r||!e||typeof r.code!=='string'||!/^[0-9A-Z]{6}$/.test(r.code)||seen.has(r.code)||typeof r.name!=='string'||!positive(r.price)||r.provisional!==true||r.pattern_confirmed!==false||!stamp(r.observed_at_utc)||kstDay(new Date(r.observed_at_utc))!==day||Date.parse(r.observed_at_utc)>Date.parse(p.scan_asof_utc)||e.provisional_snapshot_id!==p.snapshot_id||!Array.isArray(r.signals)||!r.signals.every(x=>typeof x==='string')||r.turnover_available!==true||!positive(r.traded_amount_krw)||r.traded_amount_krw<minEok*1e8)throw Error('후보 데이터 검증 실패');
  seen.add(r.code);
  const price=r.price,bars=barsFor(e.provisional_mini_context_v1,day,p.reference_day,price),prior=bars.slice(0,-1),last=bars.at(-1),prev=prior.at(-1);
  // v36 label: observed price > previous high AND stored MA20; 20 prior bars minimum.
  // Never describe local high/low proxies as volume-by-price supply or a stop order.
  const ma20=positive(e.ma20)?e.ma20:null,prior20=prior.length>=20?prior.slice(-20):[];
  const prior20High=prior20.length?Math.max(...prior20.map(b=>b.h)):null,prior20Low=prior20.length?Math.min(...prior20.map(b=>b.l)):null;
  const ageMinutes=(now.getTime()-Date.parse(r.observed_at_utc))/60000;
  const kind=prior.length<20||ma20===null||!prev?'INSUFFICIENT_HISTORY':price>prev.h&&price>ma20?'BREAKOUT_WATCH':'REBOUND_WATCH';
  result.rows.push({code:r.code,name:r.name,price,observedAt:r.observed_at_utc,ageMinutes,stale:ageMinutes>15,
   turnoverEok:r.traded_amount_krw/1e8,amountRatio20:positive(e.amount_ratio20)?e.amount_ratio20:null,historyBars:bars.length,kind,
   prevHigh:prev?.h??null,prior20High,prior20Low,ma20,changePct:prev?pct(price,prev.c):null,
   prevHighDistancePct:prev?pct(prev.h,price):null,prior20HighDistancePct:prior20High===null?null:pct(prior20High,price),
   highPullbackPct:last?pct(price,last.h):null,closePositionPct:last&&last.h>last.l?100*(price-last.l)/(last.h-last.l):null,
   candle:last&&prev?candleFacts(price,last.o,last.h,last.l,prev.c,prior20High,prev.h):undefined,
   inverse:ma20!==null&&positive(e.ma40)&&positive(e.ma60)?ma20<e.ma40&&e.ma40<e.ma60:null,
   signals:r.signals,flow:null,marketContext:null,actualSupply:null});
 }
 return {...result,status:'KIS_PROVISIONAL_PATTERNS',snapshotId:p.snapshot_id,scanAt:p.scan_asof_utc,referenceDay:p.reference_day,observedCount:p.observed_count,matchedCount:p.matched_count};
}


export function makeClosebetRawQuery(api:string,day:string,q:string,minEok:number,page:number,structure:ClosebetStructure='ALL',selection:'ALL'|'RESEARCH'='ALL'):URL{
 if(!Object.hasOwn(CLOSEBET_STRUCTURES,structure))throw Error('가격 구조 조건을 확인하세요.');
 const checked=makeClosebetQuery(api,day,q,minEok,page);
 const u=new URL(api+'/api/research/provisional');
 for(const k of ['date','q','min_amount_eok','page'])u.searchParams.set(k,checked.searchParams.get(k)!);
 u.searchParams.set('view','closebet');u.searchParams.set('structure',structure);u.searchParams.set('selection',selection);return u;
}
export function readClosebetRawPage(raw:unknown,day:string,page:number,now:Date,minEok:number,structure:ClosebetStructure='ALL',selection:'ALL'|'RESEARCH'='ALL'):ObservationPage{
 const p=obj(raw);
 if(!p||p.day!==day||p.page!==page||p.limit!==10||p.storage!=='TURSO'||p.complete_market!==false||p.pattern_confirmed!==false||!integer(p.total)||!Array.isArray(p.items)||p.items.length>10||!stamp(p.read_at_utc)||kstDay(new Date(p.read_at_utc))!==day||Date.parse(p.read_at_utc)>now.getTime())throw Error('관측 자료 형식 불일치');
 const result:ObservationPage={status:'KIS_CLOSEBET_OBSERVATION',day,page,total:p.total,observedCount:null,matchedCount:null,snapshotId:null,scanAt:p.read_at_utc,referenceDay:null,rows:[]};
 if(p.data_status==='VERIFIED_EOD_AVAILABLE'){
  if(p.total||p.items.length)throw Error('확정 상태 불일치');return {...result,status:'VERIFIED_EOD_AVAILABLE'};
 }
 if(p.data_status!=='KIS_CLOSEBET_OBSERVATION'||p.structure!==structure||!integer(p.raw_count)||!integer(p.observed_count)||!integer(p.turnover_available_count)||p.observed_count>p.raw_count||p.turnover_available_count>p.observed_count||p.total>p.turnover_available_count||p.items.length!==Math.max(0,Math.min(10,p.total-(page-1)*10))||
  (p.reference_market_count!==null&&(!integer(p.reference_market_count)||p.reference_market_count<1700||p.reference_market_count>10000||p.raw_count>p.reference_market_count))||
  (p.reference_market_count===null?(p.reference_day!==null||p.raw_count!==0):(!dayFormat(p.reference_day)||p.reference_day>=day))||
  !['POST_CLOSE_DAILY_ONLY','INTRADAY_MAX_90_MIN'].includes(String(p.quote_policy)))throw Error('관측 범위 검증 실패');
 const after=p.quote_policy==='POST_CLOSE_DAILY_ONLY',close=Date.parse(day+'T15:30:00+09:00'),open=Date.parse(day+'T09:00:00+09:00');
 if(after!==(Date.parse(p.read_at_utc)>=close))throw Error('관측 세션 불일치');
 const cutoff=after?close:Math.max(open,Date.parse(p.read_at_utc)-90*60000);
 const timeOk=(v:unknown):v is string=>stamp(v)&&Date.parse(v)>=cutoff&&Date.parse(v)<=Date.parse(p.read_at_utc as string)&&kstDay(new Date(v))===day;
 if(p.observed_count>0?(!timeOk(p.oldest_observed_utc)||!timeOk(p.latest_observed_utc)||Date.parse(p.oldest_observed_utc)>Date.parse(p.latest_observed_utc)):(p.oldest_observed_utc!==null||p.latest_observed_utc!==null))throw Error('관측 시각 범위 불일치');
 const research=selection==='RESEARCH';
 if(research&&(p.selection!==selection||!['OK','LIMIT_EXCEEDED'].includes(String(p.candidate_status))||!integer(p.screened_count)||!integer(p.price_gate_count)||!integer(p.history_missing_count)||p.candidate_limit!==400||p.screened_count>p.turnover_available_count||p.price_gate_count>p.screened_count||p.history_missing_count>p.price_gate_count||p.total>p.price_gate_count-p.history_missing_count||(p.candidate_status==='LIMIT_EXCEEDED'?(p.total!==0||p.price_gate_count<=400):p.price_gate_count>400)))throw Error('후보 선별 집계 검증 실패');
 const seen=new Set<string>();
 for(const item of p.items){
  const r=obj(item);
  if(!r||typeof r.code!=='string'||!/^[0-9A-Z]{6}$/.test(r.code)||seen.has(r.code)||typeof r.name!=='string'||r.provisional!==true||r.pattern_confirmed!==false||!timeOk(r.observed_at_utc)||
   (after?r.source!=='KIS_REST_INQUIRE_DAILY_PRICE_PROVISIONAL':!['KIS_REST_INQUIRE_PRICE_PROVISIONAL','KIS_REST_INQUIRE_DAILY_PRICE_PROVISIONAL'].includes(String(r.source)))||
   !positive(r.price)||!positive(r.open)||!positive(r.high)||!positive(r.low)||r.low>Math.min(r.open,r.price)||r.high<Math.max(r.open,r.price)||!positive(r.previous_close)||!positive(r.previous_high)||!positive(r.traded_amount_krw)||r.traded_amount_krw<minEok*1e8||
   ![0,20].includes(Number(r.prior_bar_count)))throw Error('관측 종목 데이터 검증 실패');
  const matches=structure==='ALL'||(structure==='ABOVE_PREV_HIGH'&&r.price>r.previous_high)||(structure==='REJECTED_PREV_HIGH'&&r.high>r.previous_high&&r.price<=r.previous_high)||(structure==='NOT_ABOVE_PREV_HIGH'&&r.high<=r.previous_high)||(structure==='GAP_UP'&&r.open>r.previous_close)||(structure==='BULLISH'&&r.price>r.open)||(structure==='LONG_UPPER_WICK'&&r.high-Math.max(r.open,r.price)>Math.abs(r.price-r.open));
  if(!matches)throw Error('가격 구조 검색 조건 불일치');
  seen.add(r.code);
  const history=r.prior_bar_count===20;
  if(history?(!positive(r.prior20_high)||!positive(r.prior20_low)||!positive(r.ma20)||!positive(r.amount_ratio20)||r.prior20_low>r.prior20_high):[r.prior20_high,r.prior20_low,r.ma20,r.amount_ratio20].some(v=>v!==null))throw Error('보조 이력 검증 실패');
  const ma20=positive(r.ma20)?r.ma20:null,prior20High=positive(r.prior20_high)?r.prior20_high:null,prior20Low=positive(r.prior20_low)?r.prior20_low:null;
  const ageMinutes=(now.getTime()-Date.parse(r.observed_at_utc))/60000;
  let candidateKind:Observation['candidateKind'];
  if(research){
   if(!history||!positive(r.previous_ma20)||!positive(r.amount_ratio20)||r.amount_ratio20<1||ma20===null||r.price<=ma20||r.price<=r.previous_high||r.price<=r.open||(!after&&Date.parse(p.read_at_utc)-Date.parse(r.observed_at_utc)>15*60000))throw Error('후보 가격 조건 불일치');
   candidateKind=prior20High!==null&&r.price>prior20High?'BREAKOUT20':r.previous_close<=r.previous_ma20?'RECOVER_MA20':undefined;
   if(!candidateKind||r.candidate_kind!==candidateKind)throw Error('후보 유형 불일치');
  }
  result.rows.push({code:r.code,name:r.name,price:r.price,observedAt:r.observed_at_utc,ageMinutes,stale:ageMinutes>15,turnoverEok:r.traded_amount_krw/1e8,amountRatio20:positive(r.amount_ratio20)?r.amount_ratio20:null,historyBars:history?21:0,
   candidateKind,kind:ma20===null?'INSUFFICIENT_HISTORY':r.price>r.previous_high&&r.price>ma20?'BREAKOUT_WATCH':'REBOUND_WATCH',
   prevHigh:r.previous_high,prior20High,prior20Low,ma20,changePct:pct(r.price,r.previous_close),prevHighDistancePct:pct(r.previous_high,r.price),prior20HighDistancePct:prior20High===null?null:pct(prior20High,r.price),highPullbackPct:pct(r.price,r.high),closePositionPct:r.high>r.low?100*(r.price-r.low)/(r.high-r.low):null,candle:candleFacts(r.price,r.open,r.high,r.low,r.previous_close,prior20High,r.previous_high),inverse:null,signals:[],flow:null,marketContext:null,actualSupply:null});
 }
 return {...result,...(research?{candidateStatus:p.candidate_status as 'OK'|'LIMIT_EXCEEDED',screenedCount:p.screened_count as number,priceGateCount:p.price_gate_count as number,historyMissingCount:p.history_missing_count as number,candidateLimit:400}:{}),referenceDay:typeof p.reference_day==='string'?p.reference_day:null,referenceCount:p.reference_market_count as number|null,rawCount:p.raw_count,observedCount:p.observed_count,turnoverCount:p.turnover_available_count,quotePolicy:String(p.quote_policy),oldestAt:typeof p.oldest_observed_utc==='string'?p.oldest_observed_utc:null,latestAt:typeof p.latest_observed_utc==='string'?p.latest_observed_utc:null};
}
