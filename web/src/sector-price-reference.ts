import type {parseSectorFlow} from './sector-flow-reference';
type FlowRef=NonNullable<ReturnType<typeof parseSectorFlow>>;
type ActorPrice={paired:number;net:number|null;buy:number;sell:number;zero:number;buyMedian:number|null;sellMedian:number|null};
export type PriceGroup={industry:string|null;eligible:number;priceKnown:number;rawMedian:number|null;relativeMedian:number|null;up:number;outperform:number;amountKnown:number;amountMedian:number|null;institution:ActorPrice;foreign_total:ActorPrice};
type PriceWindow={horizon:number;start:string;marketReturn:number;groups:PriceGroup[]};
type PriceReference={schema:'BLUE_SECTOR_PRICE_WEB_V1';day:string;days:string[];observedAt:string;sourceRun:number;sourceSha256:string;flowRun:number;sectorSha256:string;rangeSha256:string;markets:{market:string;windows:PriceWindow[]}[]};
const count=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const nullableMetric=(x:unknown,n:number)=>n===0?x===null:finite(x);
export function parseSectorPrice(input:unknown,flow:FlowRef|null):PriceReference|null{
 const r=input as PriceReference;
 if(!r||!flow||r.schema!=='BLUE_SECTOR_PRICE_WEB_V1'||r.day!==flow.day||r.flowRun!==flow.sourceRun||r.sectorSha256!==flow.sourceSha256||r.rangeSha256!==flow.rangeSha256||!count(r.sourceRun)||r.sourceRun===0||!/^[a-f0-9]{64}$/.test(r.sourceSha256)||!Number.isFinite(Date.parse(r.observedAt))||Date.parse(r.observedAt)<Date.parse(flow.observedAt)||!Array.isArray(r.days)||r.days.length!==6||r.days.slice(1).join('|')!==flow.days.join('|')||!r.days.every(d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d)||r.days[0]>=r.days[1]||!Array.isArray(r.markets)||r.markets.length!==2||new Set(r.markets.map(m=>m?.market)).size!==2)return null;
 for(const m of r.markets){
  const fm=flow.markets.find(x=>x.market===m?.market);
  if(!fm||!Array.isArray(m.windows)||m.windows.length!==3||new Set(m.windows.map(w=>w?.horizon)).size!==3)return null;
  for(const w of m.windows){
   const fw=fm.windows.find(x=>x.horizon===w?.horizon);
   if(!fw||w.start!==r.days[5-w.horizon]||!finite(w.marketReturn)||!Array.isArray(w.groups)||w.groups.length!==fw.groups.length||new Set(w.groups.map(g=>g?.industry)).size!==w.groups.length)return null;
   for(const g of w.groups){
    const fg=fw.groups.find(x=>x.industry===g?.industry);
    if(!g||!fg||g.eligible!==fg.eligible||![g.priceKnown,g.up,g.outperform,g.amountKnown].every(count)||g.priceKnown>g.eligible||g.up>g.priceKnown||g.outperform>g.priceKnown||g.amountKnown>g.priceKnown||!nullableMetric(g.rawMedian,g.priceKnown)||!nullableMetric(g.relativeMedian,g.priceKnown)||!nullableMetric(g.amountMedian,g.amountKnown)||(g.amountMedian!==null&&g.amountMedian<=0)||(g.rawMedian!==null&&g.relativeMedian!==null&&Math.abs(g.rawMedian-w.marketReturn-g.relativeMedian)>1e-8))return null;
    for(const actor of ['institution','foreign_total'] as const){
     const a=g[actor],fa=fg[actor];
     if(!a||![a.paired,a.buy,a.sell,a.zero].every(count)||a.paired>g.priceKnown||a.paired>fa.known||a.buy>fa.buy||a.sell>fa.sell||a.zero>fa.zero||a.buy+a.sell+a.zero!==a.paired||(a.paired===0?a.net!==null:!Number.isSafeInteger(a.net))||!nullableMetric(a.buyMedian,a.buy)||!nullableMetric(a.sellMedian,a.sell))return null;
    }
   }
  }
 }
 return r;
}
export function sectorPriceWindow(ref:PriceReference|null,market:string,horizon:number){
 return ref?.markets.find(m=>m.market===market)?.windows.find(w=>w.horizon===horizon)??null;
}
export function sectorPriceGroup(w:PriceWindow|null,industry:string|null):PriceGroup|null{
 return w?.groups.find(g=>g.industry===industry)??null;
}
