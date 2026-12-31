/** Display-only. Signal-day geometry and separately dated post-close references.
 * No ranking, inferred cash flow, price target, or assessment of actual sell orders. */
import {miniCloudPoints} from './mini-ichimoku.ts';
import {stockFlowEvidence,type FlowReference} from './stock-flow-reference.ts';
import type {parseSectorFlow} from './sector-flow-reference.ts';
import {sectorPriceGroup,sectorPriceWindow,type parseSectorPrice} from './sector-price-reference.ts';
type Extras=Record<string,unknown>|undefined;
type Classification={market:string|null;industry:string|null;asof:string|null};
const num=(x:unknown):number|null=>typeof x==='number'&&Number.isFinite(x)?x:typeof x==='string'&&x.trim()&&Number.isFinite(Number(x))?Number(x):null;
const positive=(x:unknown):number|null=>{const n=num(x);return n!==null&&n>0?n:null;};
const distance=(p:number,base:number)=>100*(p/base-1);
export function signalGeometry(extras:Extras,day:string,base:number|null,confirmed:boolean){
 const e=extras??{},price=positive(base);
 if(!confirmed||price===null)return {cloud:null,supply:null,supplyState:'UNKNOWN' as const,joint:null};
 // Use the same +25 stored-bucket display as the existing mini chart, not V56's +26 research calculation.
 const prior=e.observed_discovery_candles_v1;
 const visible=Array.isArray(prior)&&prior.length>0&&prior.length<=11&&prior.every(b=>b&&typeof b==='object')?prior.map((b,i)=>({...b,offset:i-prior.length+1})):[];
 const cp=miniCloudPoints(e.observed_cloud_seed_v1,visible,day,price).find(p=>p.offset===0);
 const cloud=cp?{upper:cp.upper,lower:cp.lower,thicknessPct:100*(cp.upper-cp.lower)/((cp.upper+cp.lower)/2),upperDistance:distance(cp.upper,price),position:price>cp.upper?'ABOVE':price<cp.lower?'BELOW':'INSIDE_OR_EDGE'}:null;
 const low=positive(e.supply_zone_low),high=positive(e.supply_zone_high),center=positive(e.supply_reference_price),shares=positive(e.supply_volume_est_shares),relative=num(e.supply_strength_relative_pct),grade=e.supply_strength_grade;
 const method=e.supply_strength_method==='DAILY_HL_UNIFORM_120_V2';
 const supply=method&&e.supply_profile_status==='READY'&&low!==null&&high!==null&&center!==null&&shares!==null&&relative!==null&&relative>=25&&relative<=100&&grade===(relative>=75?'강':relative>=50?'중':'약')&&low<high&&center>=low&&center<=high&&center>price
   ?{low,high,center,shares,relative,grade,centerDistance:distance(center,price),upperDistance:distance(high,price)}:null;
 const supplyState=supply?'READY':method&&e.supply_profile_status==='NO_UPPER_CONCENTRATION'?'NO_UPPER_CONCENTRATION':'UNKNOWN';
 const joint=cloud&&supply?{overlap:Math.min(cloud.upper,supply.high)>Math.max(cloud.lower,supply.low),upper:Math.max(cloud.upper,supply.high),distancePct:distance(Math.max(cloud.upper,supply.high),price)}:null;
 return {cloud,supply,supplyState,joint};
}
export function linkedFlowContext(day:string,code:string,confirmed:boolean,c:Classification,stock:FlowReference|null,sector:ReturnType<typeof parseSectorFlow>,prices:ReturnType<typeof parseSectorPrice>){
 // For historical signals, never substitute a newer classification or latest flows.
 const market=c.market==='KOSPI'||c.market==='KOSDAQ'?c.market:null;
 const individual=confirmed&&market?stockFlowEvidence(stock,day,code,true,market):null;
 const group=confirmed&&market&&c.industry&&c.asof===day&&sector?.day===day
   ?sector.markets.find(m=>m.market===market)?.windows.find(w=>w.horizon===5)?.groups.find(g=>g.industry===c.industry)??null:null;
 const industryPrice=group&&market&&prices?.day===day&&prices.flowRun===sector?.sourceRun&&prices.sectorSha256===sector?.sourceSha256&&prices.rangeSha256===sector?.rangeSha256?sectorPriceGroup(sectorPriceWindow(prices,market,5),c.industry):null;
 return {individual,group,industryPrice};
}

/** V63: qualitative reference alongside an existing signal, not a filter or score.
 * A current zone is not evidence of earlier absorption; no back-projection. */
export function supplementalGeometry(geometry:ReturnType<typeof signalGeometry>,base:number|null,confirmed:boolean){
 const price=positive(base);
 const {cloud,supply,supplyState,joint}=geometry;
 if(!confirmed||price===null)return {cloudText:'확정 자료 대기',supplyText:'확정 자료 대기',next:null,clearance:null,overlap:null,absorption:'확정 자료 대기'};
 const cloudText=!cloud?'구름 미확인':cloud.position==='ABOVE'?'구름 위 · 상단보다 높은 위치':cloud.position==='BELOW'?'구름 아래 · 하단부터 접근 관찰':'구름 내부·경계 · 상단 통과 관찰';
 const supplyText=supply?(price<supply.low?'추정 매물대 앞 · 하단 접근 관찰':'추정 매물대 내부·경계 · 상단 통과 관찰'):supplyState==='NO_UPPER_CONCENTRATION'?'기준 집중구간 없음 · 저항 없음은 아님':'매물대 미확인';
 const edges:{label:string;price:number}[]=[];
 const tops:{label:string;price:number}[]=[];
 if(cloud&&cloud.upper>=price){edges.push({label:price<cloud.lower?'구름 하단':'구름 상단',price:price<cloud.lower?cloud.lower:cloud.upper});tops.push({label:'구름 상단',price:cloud.upper});}
 if(supply){edges.push({label:price<supply.low?'매물 하단':'매물 상단',price:price<supply.low?supply.low:supply.high});tops.push({label:'매물 상단',price:supply.high});}
 const pick=(x:typeof edges,descending=false)=>{if(!x.length)return null;const sorted=x.slice().sort((a,b)=>descending?b.price-a.price:a.price-b.price);const p=sorted[0].price;return {label:sorted.filter(e=>e.price===p).map(e=>e.label).join('·'),price:p,distancePct:distance(p,price)};};
 return {cloudText,supplyText,next:pick(edges),clearance:pick(tops,true),overlap:joint?.overlap??null,absorption:'과거 고정 매물대·접촉 거래량 이력 필요 · 미확인'};
}
