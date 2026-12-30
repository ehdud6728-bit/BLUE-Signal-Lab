export type Actor='institution'|'foreign_total';
export type SectorActor={known:number;net:number|null;buy:number;sell:number;zero:number;topShare:number|null;marketShare:number|null;top:{code:string;name:string;net:number}|null;paired:{known:number;d0:number|null;prior4:number|null}|null};
export type SectorGroup={industry:string|null;eligible:number;bothKnown:number;bothBuy:number;institution:SectorActor;foreign_total:SectorActor};
type Window={horizon:number;eligible:number;groups:SectorGroup[]};
type Market={market:'KOSPI'|'KOSDAQ';members:number;classified:number;windows:Window[]};
type Reference={schema:'BLUE_SECTOR_FLOW_WEB_V1';sourceRun:number;day:string;days:string[];observedAt:string;sourceSha256:string;rangeSha256:string;markets:Market[]};
const number=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x);
const nonneg=(x:unknown):x is number=>number(x)&&x>=0;
const ratio=(x:unknown)=>x===null||typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1;
const day=(x:unknown):x is string=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const clean=(x:unknown):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=100;
export function parseSectorFlow(input:unknown):Reference|null{
 const r=input as Reference;
 if(!r||r.schema!=='BLUE_SECTOR_FLOW_WEB_V1'||!nonneg(r.sourceRun)||r.sourceRun===0||!day(r.day)||!Array.isArray(r.days)||r.days.length!==5||!r.days.every(day)||r.days.at(-1)!==r.day||r.days.some((d,i)=>i>0&&d<=r.days[i-1])||!Number.isFinite(Date.parse(r.observedAt))||Date.parse(r.observedAt)<Date.parse(r.day+'T18:00:00+09:00')||!/^[a-f0-9]{64}$/.test(r.sourceSha256)||!/^[a-f0-9]{64}$/.test(r.rangeSha256)||!Array.isArray(r.markets)||r.markets.length!==2||new Set(r.markets.map(m=>m?.market)).size!==2)return null;
 for(const m of r.markets){
  if(!m||!['KOSPI','KOSDAQ'].includes(m.market)||!nonneg(m.members)||m.members<400||!nonneg(m.classified)||m.classified>m.members||!Array.isArray(m.windows)||m.windows.length!==3||new Set(m.windows.map(w=>w?.horizon)).size!==3)return null;
  for(const w of m.windows){
   if(!w||![1,3,5].includes(w.horizon)||!nonneg(w.eligible)||w.eligible<1||w.eligible>m.members||!Array.isArray(w.groups)||!w.groups.length||w.groups.length>200||new Set(w.groups.map(g=>g?.industry)).size!==w.groups.length)return null;
   let total=0;
   for(const g of w.groups){
    if(!g||!(g.industry===null||clean(g.industry))||!nonneg(g.eligible)||g.eligible===0||!nonneg(g.bothKnown)||!nonneg(g.bothBuy)||g.bothKnown>g.eligible||g.bothBuy>g.bothKnown)return null;
    total+=g.eligible;
    for(const actor of ['institution','foreign_total'] as const){
     const a=g[actor];
     if(!a||![a.known,a.buy,a.sell,a.zero].every(nonneg)||a.known>g.eligible||a.buy+a.sell+a.zero!==a.known||g.bothKnown>a.known||g.bothBuy>a.buy||(a.known===0?a.net!==null:!number(a.net))||!ratio(a.topShare)||!ratio(a.marketShare))return null;
     if(a.buy===0?(a.top!==null||a.topShare!==null):(!a.top||!clean(a.top.name)||!(/^[0-9A-Z]{6}$/).test(a.top.code)||!number(a.top.net)||a.top.net<=0||a.topShare===null))return null;
     if(w.horizon===5){const p=a.paired;if(!p||!nonneg(p.known)||p.known>a.known||(p.known===0?(p.d0!==null||p.prior4!==null):(!number(p.d0)||!number(p.prior4))))return null;}
     else if(a.paired!==null)return null;
    }
   }
   if(total!==w.eligible)return null;
  }
 }
 return r;
}
export function sectorFlowGroups(ref:Reference|null,market:string,horizon:number,actor:Actor,sort:'net'|'breadth'){
 const w=ref?.markets.find(m=>m.market===market)?.windows.find(w=>w.horizon===horizon);
 const groups=(w?.groups??[]).filter(g=>g.industry!==null);
 const metric=(g:SectorGroup)=>sort==='breadth'?(g[actor].known?g[actor].buy/g[actor].known:-Infinity):g[actor].net??-Infinity;
 return {groups:groups.slice().sort((a,b)=>metric(b)-metric(a)||String(a.industry).localeCompare(String(b.industry),'ko')),unclassified:w?.groups.find(g=>g.industry===null)??null};
}
