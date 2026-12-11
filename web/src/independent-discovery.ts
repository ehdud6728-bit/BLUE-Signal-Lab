import {WATERMELON_COLORS,WATERMELON_STATES,WATERMELON_LABELS,WATERMELON_STATE_LABELS,watermelonObservation,type WatermelonColor,type WatermelonState,type WatermelonPoint} from './watermelon-state.ts';
type Base={version:1;day:string;code:string;close:number;ema:number;amount:number;minAmountEok:number};
export type IndependentDiscovery=Base&({kind:'EMA112';range:'5'|'10'|'15'|'20'|'10-20'|'30';risingOnly:boolean;rising:boolean;approaching:boolean;priceChange5:number;gap:number}|{kind:'WATERMELON';color:WatermelonColor;state:WatermelonState;points:WatermelonPoint[]});
export type IndependentBasketCandidate={code:string;name:string;day:string;close_price:number;signals:string[];independentDiscovery:IndependentDiscovery};
export type IndependentBasketProps={basketStatus?:(code:string,day:string)=>'saved'|'limit'|'ready'|'unsupported';onAdd?:(item:IndependentBasketCandidate)=>void};
export function validIndependentDiscovery(raw:unknown,code:string,day:string,baseline:number):raw is IndependentDiscovery{
 if(!raw||typeof raw!=='object')return false;
 const x=raw as IndependentDiscovery;
 if(x.version!==1||x.code!==code||!/^\d{6}$/.test(code)||x.day!==day||!/^20\d{2}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||x.close!==baseline||
 ![x.close,x.ema].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0)||!Number.isSafeInteger(x.amount)||x.amount<0||!Number.isInteger(x.minAmountEok)||x.minAmountEok<0||x.minAmountEok>50000||x.amount<x.minAmountEok*100000000)return false;
 if(x.kind==='EMA112'){
  const max=x.range==='10-20'?20:Number(x.range);
  return ['5','10','15','20','10-20','30'].includes(x.range)&&typeof x.risingOnly==='boolean'&&typeof x.rising==='boolean'&&typeof x.approaching==='boolean'&&(!x.risingOnly||x.rising)&&
   Number.isFinite(x.priceChange5)&&x.priceChange5>-100&&(!x.rising||(x.approaching&&x.priceChange5>0))&&Number.isFinite(x.gap)&&Math.abs(x.gap-100*(x.close/x.ema-1))<1e-8&&x.gap<0&&x.gap>=-max-1e-9&&(x.range!=='10-20'||x.gap< -10-1e-9);
 }
 if(x.kind==='WATERMELON'){
  if(!WATERMELON_COLORS.includes(x.color)||!WATERMELON_STATES.includes(x.state)||!Array.isArray(x.points))return false;
  try{return watermelonObservation(x.points,x.color)[x.state]&&x.points[10][0]===x.close&&x.points[10][2]===x.ema}catch{return false}
 }
 return false;
}
export function independentDiscoveryLabel(x:IndependentDiscovery){
 return x.kind==='EMA112'?'EMA112 아래 '+(x.range==='10-20'?'10% 초과~20%':'0~'+x.range+'%')+(x.risingOnly?' · 상승 접근만':'')+' · 이격 '+x.gap.toFixed(2)+'%':'수박 '+WATERMELON_LABELS[x.color]+' · '+WATERMELON_STATE_LABELS[x.state];
}
export function independentBasketLabel(status:ReturnType<NonNullable<IndependentBasketProps['basketStatus']>>){return status==='saved'?'담김':status==='limit'?'한도 초과':status==='unsupported'?'코드 제한':'담기'}
// Existing code+day records are never replaced by a different discovery source.
export function preserveIndependentDuplicate<T extends {independentDiscovery?:IndependentDiscovery}>(original:T|undefined,incoming:T):T|undefined{
 return original&&(original.independentDiscovery||incoming.independentDiscovery)?original:undefined;
}
