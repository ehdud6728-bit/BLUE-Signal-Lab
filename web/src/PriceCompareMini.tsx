import type {PriceCompare} from './price-compare';
import {sourceName} from './price-compare';
import {orderedObservedExtremes} from './observed-extremes';
import ObservedPriceMiniChart from './ObservedPriceMiniChart';
import './r1593-price-compare.css';

const cash=(n:number|null|undefined)=>typeof n==='number'&&Number.isFinite(n)&&n>0?n.toLocaleString('ko-KR')+'원':'—';
const difference=(n:number|null|undefined,base:number|null|undefined)=>{
 if(typeof n!=='number'||typeof base!=='number'||!Number.isFinite(n)||!Number.isFinite(base)||n<=0||base<=0)return null;
 const pct=(n/base-1)*100;
 const tone=pct>0?'r1593-delta-up':pct<0?'r1593-delta-down':'r1593-delta-flat';
 return <span className={'r1593-delta '+tone}>{pct>0?'+':''}{pct.toFixed(2)}%</span>;
};
const received=(s:string|null|undefined)=>{if(!s)return '';const d=new Date(s);return Number.isFinite(d.valueOf())?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(d):'';};
const issueLabel:Record<string,string>={
 KIS_CONFIG_MISSING:'KIS 설정 누락',
 TOKEN_VAULT_MISSING:'KIS 토큰 저장본 없음 (키·범위 확인)',
 TOKEN_EXPIRED:'KIS 토큰 만료',
 TOKEN_VAULT_INVALID_METADATA:'KIS 토큰 저장 정보 오류',
 TOKEN_DECRYPT_FAILED:'KIS 토큰 복호화 실패 (설정 확인)',
 TOKEN_VAULT_DB_UNAVAILABLE:'토큰 DB 조회 실패',
 KIS_AUTH_REJECTED:'KIS 시세 API 인증 거부',
 KIS_PRICE_RESPONSE_UNAVAILABLE:'KIS 시세 응답 확인 필요',
};
export const quoteWarning=(status:string|null|undefined,reason:string|null|undefined)=>{
 if(status==='WAITING_TOKEN')return issueLabel[reason||'']||'KIS 토큰/인증 확인 필요';
 if(status==='RETRY')return issueLabel[reason||'']||'시세 수집 재시도 예정';
 return null;
};
export function SearchPriceHeader({data,baseline,day,provisional=false,loading=false}:{data?:PriceCompare;baseline:number|null;day:string;provisional?:boolean;loading?:boolean}){
 const latest=!provisional&&data?.day===day&&typeof data.latest_price==='number'&&Number.isFinite(data.latest_price)&&data.latest_price>0&&!!data.latest_day;
 return <div className="search-price-header" aria-label="발견가와 최근 확인가">
  <div><small>{provisional?'KIS 잠정 관측가':latest&&data!.latest_day===day?'발견일 관측가':'최근 확인가'}</small><div className="search-price-value"><strong>{provisional?cash(baseline):latest?cash(data!.latest_price):'—'}</strong>{!provisional&&latest&&data!.latest_day!==day?difference(data!.latest_price,baseline):null}</div>{!provisional&&<small>{latest?data!.latest_day:loading?'조회 중':'미수집'}</small>}</div>
  <div><small>{provisional?'기준일':'발견가'}</small><strong>{provisional?day:cash(baseline)}</strong>{!provisional&&<small>{day}</small>}</div>
 </div>;
}
export default function PriceCompareMini({data,baseline,day,prior,lineSeed,cloudSeed,emaSeed,g80,g80Status,loading=false,compact=false,onRequest,requesting=false,requestDisabled=false,requestLabel='↻ 시세 갱신',provisional=false,provisionalContext,observedAt,hideLatest=false}: {data?:PriceCompare;baseline?:number|null;day:string;prior?:unknown;lineSeed?:unknown;cloudSeed?:unknown;emaSeed?:unknown;g80?:unknown;g80Status?:unknown;loading?:boolean;compact?:boolean;onRequest?:()=>void;requesting?:boolean;requestDisabled?:boolean;requestLabel?:string;provisional?:boolean;provisionalContext?:unknown;observedAt?:string|null;hideLatest?:boolean}){
 const hasLatest=typeof data?.latest_price==='number'&&data.latest_price>0&&!!data.latest_day;
 const sameDayLatest=hasLatest&&data!.latest_day===data!.day;
 const kstParts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23',weekday:'short'}).formatToParts(new Date());
 const kst=Object.fromEntries(kstParts.map(x=>[x.type,x.value]));
 const today=`${kst.year}-${kst.month}-${kst.day}`;
 const {rows:extremes,high,sameDay}=orderedObservedExtremes(data,today);
 // A saved quote from a prior date is not advertised as today's price.
 // Weekend or pre-open snapshots remain clearly dated without false stale alarms.
 const oldQuote=hasLatest&&['Mon','Tue','Wed','Thu','Fri'].includes(kst.weekday)&&Number(kst.hour)>=10&&String(data!.latest_day)<today;
 const showRequest=!!onRequest;
 const queueWarning=quoteWarning(data?.quote_status,data?.quote_error);
 const recentReturn=hasLatest&&!sameDayLatest?difference(data!.latest_price,baseline):null;
 const drawdown=hasLatest&&high.price!==null&&high.price>=data!.latest_price!&&!sameDayLatest?difference(data!.latest_price,high.price):null;
 if(provisional)return <div className={'r1593-compare price-summary-v11'+(compact?' r1593-compare-compact':'')}><small className="price-summary-basis">{received(observedAt)||'수신시각 미확인'} · KIS 잠정 · 확정 수익률 미산정</small><ObservedPriceMiniChart baseline={baseline} today={today} day={day} provisional provisionalContext={provisionalContext}/></div>;
 return <div className={'r1593-compare price-summary-v11'+(compact?' r1593-compare-compact':'')}>
  {!hideLatest&&<><small className="price-summary-basis">발견가 대비 수익률 · 저장 시세</small>
  <div className="price-summary-grid">
   <div className="price-summary-latest"><span>최근 확인가</span><strong>{hasLatest?cash(data!.latest_price):'—'}</strong><b>{recentReturn??'—'}</b>
    <small>{hasLatest?data!.latest_day:loading?'조회 중':'미수집'}</small>
    {sameDayLatest&&<small>발견일 관측</small>}</div>
  </div></>}
  <ObservedPriceMiniChart data={data} baseline={baseline} today={today} day={day} prior={prior} lineSeed={lineSeed} cloudSeed={cloudSeed} emaSeed={emaSeed} g80={g80} g80Status={g80Status}/>
  <div className="price-summary-extremes" aria-label="기간 내 관측 최고·최저가, 날짜순">
    {extremes.map(x=><div className="price-summary-extreme" key={x.kind}>
     <span><i className={x.kind==='high'?'observed-high-dot':'observed-low-dot'}/>관측 {x.kind==='high'?'최고가':'최저가'}</span>
     <strong>{cash(x.price)}</strong><b>{difference(x.price,baseline)??'—'}</b>
     <small>{x.day??(loading?'조회 중':'미확인')}{x.day&&!x.complete?' · 부분':''}</small>
    </div>)}
    {sameDay&&<small className="price-summary-same-day">동일일 · 장중 선후 미확인</small>}
  </div>
  <div className="price-summary-actions"><small>{drawdown?<>최고가 대비 {drawdown}</>:<>발견가 기준 수익률</>}</small>
   {showRequest&&<button type="button" className="r1596-inline-request" disabled={requestDisabled||requesting} onClick={e=>{e.stopPropagation();onRequest?.();}} onKeyDown={e=>e.stopPropagation()}>{requesting?'확인 중…':requestLabel}</button>}
  </div>
  {oldQuote&&<small className="r1596-stale">{today} 최신 시세 미확인</small>}
  {queueWarning&&<small className="r1596-stale">{queueWarning}</small>}
  <details className="price-summary-source" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}><summary>시세 출처 · 확인 범위</summary>
   <small>{hasLatest?<>{data!.latest_day} · {sourceName(data!.latest_source)}{data!.latest_market?' · '+(data!.latest_market==='J'?'KRX':data!.latest_market==='NX'?'NXT':data!.latest_market):''}{data!.latest_at?' · 수집 '+received(data!.latest_at):''}{sameDayLatest?' · 검색일 당일 관측 (이후 수익률 아님)':''}</>:loading?'저장 시세 조회 중':data?.status==='NO_LATER_PRICE'?'검색일 이후 검증된 시세 없음':'후속 시세 미수집'}</small>
   {extremes.map(x=><small key={x.kind}>{x.kind==='high'?'최고가':'최저가'}: {x.day?<>{x.day} · {sourceName(x.source)} · {x.complete?'저장된 전 기간 확인':'확인된 구간만'}{x.from||x.to?' ('+(x.from??'시작 미확인')+'~'+(x.to??'종료 미확인')+')':''}</>:loading?'조회 중':'미확인'}</small>)}
   {sameDay&&<small>최고·최저가 관측일이 같아 장중 발생 순서는 확인되지 않습니다.</small>}
   <small>저장 시세 · 실시간 체결가 아님</small>
  </details>
 </div>;
}

