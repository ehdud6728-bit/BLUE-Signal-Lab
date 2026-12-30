/** Published post-close flow reference. No scoring, filtering, or date fallback. */
export const FLOW_HORIZONS=[1,3,5] as const;
export type FlowActor='institution'|'foreign_total';
export type FlowRow={code:string;netKrw:number;rank:number;checked:boolean};
export type FlowGroup={horizon:number;actor:FlowActor;eligible:number;known:number;boundaryTie:boolean;rows:FlowRow[];poolKnown:number;poolBoundaryTie:boolean;poolRows:FlowRow[]};
export type FlowMarket={market:'KOSPI'|'KOSDAQ';samples:number;overlapChecks:number;groups:FlowGroup[]};
export type FlowReference={schema:'BLUE_FLOW_WEB_REFERENCE_V1';day:string;days:string[];observedAt:string;source:string;sourceRun:number;sourceSha256:string;markets:FlowMarket[]};
const validDay=(s:unknown):s is string=>typeof s==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const validRow=(r:FlowRow)=>!!r&&/^[0-9A-Z]{6}$/.test(r.code)&&Number.isSafeInteger(r.netKrw)&&r.netKrw>0&&Number.isSafeInteger(r.rank)&&r.rank>0&&typeof r.checked==='boolean';
export function parseFlowReference(input:unknown):FlowReference|null{
 const v=input as FlowReference;
 if(!v||v.schema!=='BLUE_FLOW_WEB_REFERENCE_V1'||v.source!=='KRX_VIA_PYKRX_1_2_9'||!validDay(v.day)||!Array.isArray(v.days)||v.days.length!==5||!v.days.every(validDay)||v.days.at(-1)!==v.day||v.days.some((d,i)=>i>0&&d<=v.days[i-1])||!Number.isFinite(Date.parse(v.observedAt))||Date.parse(v.observedAt)<Date.parse(v.day+'T18:00:00+09:00')||!Number.isSafeInteger(v.sourceRun)||v.sourceRun<=0||!/^[a-f0-9]{64}$/.test(v.sourceSha256)||!Array.isArray(v.markets)||v.markets.length!==2||new Set(v.markets.map(m=>m?.market)).size!==2)return null;
 for(const m of v.markets){
  if(!m||!['KOSPI','KOSDAQ'].includes(m.market)||!Number.isSafeInteger(m.samples)||m.samples<1||m.samples>19||!Number.isSafeInteger(m.overlapChecks)||m.overlapChecks<1||!Array.isArray(m.groups)||m.groups.length!==6||new Set(m.groups.map(g=>g?.horizon+':'+g?.actor)).size!==6)return null;
  for(const g of m.groups){
   if(!g||!FLOW_HORIZONS.some(h=>h===g.horizon)||!['institution','foreign_total'].includes(g.actor)||![g.eligible,g.known,g.poolKnown].every(Number.isSafeInteger)||g.eligible<g.known||g.known<1||g.poolKnown<1||g.poolKnown>m.samples||g.poolKnown>g.eligible||typeof g.boundaryTie!=='boolean'||typeof g.poolBoundaryTie!=='boolean'||!Array.isArray(g.rows)||!Array.isArray(g.poolRows)||g.rows.length>10||g.poolRows.length>10||g.rows.some(r=>!validRow(r))||g.poolRows.some(r=>!validRow(r)||!r.checked)||new Set(g.rows.map(r=>r.code)).size!==g.rows.length||new Set(g.poolRows.map(r=>r.code)).size!==g.poolRows.length)return null;
   for(const r of g.poolRows){const same=g.rows.find(x=>x.code===r.code);if(same&&(!same.checked||same.netKrw!==r.netKrw))return null;}
  }
 }
 return v;
}
export function stockFlowEvidence(ref:FlowReference|null,day:string,code:string,confirmed:boolean,expectedMarket?:FlowMarket['market']){
 if(!confirmed||!ref||ref.day!==day||!/^[0-9A-Z]{6}$/.test(code))return null;
 const values=FLOW_HORIZONS.map(horizon=>{
  const match=(actor:FlowActor)=>{
   const matches=ref.markets.flatMap(m=>m.groups.filter(g=>g.horizon===horizon&&g.actor===actor).flatMap(g=>{
    const row=g.poolRows.find(r=>r.code===code)??g.rows.find(r=>r.code===code&&r.checked);
    return row?[{market:m.market,netKrw:row.netKrw,observedRank:g.rows.find(r=>r.code===code&&r.checked)?.rank??null}]:[];
   }));
   return matches.length===1&&(!expectedMarket||matches[0].market===expectedMarket)?matches[0]:null;
  };
  const institution=match('institution'),foreign=match('foreign_total');
  return {horizon,institution,foreign,both:!!institution&&!!foreign&&institution.market===foreign.market};
 });
 return {day:ref.day,values,any:values.some(v=>v.institution||v.foreign),both:values.some(v=>v.both)};
}

/** Join existing rotation candidates only, not a sector flow estimate. */
export function rotationFlowContext(ref:FlowReference|null,snapshot:{status:string;day:string;reference_basis?:string},market:string,group:{membership_source?:string;leaders:{code:string}[];followers:{code:string}[]}){
 if(snapshot.status!=='READY'||snapshot.reference_basis!=='EXACT_BENCHMARK_DATES'||!ref||ref.day!==snapshot.day||(market!=='KOSPI'&&market!=='KOSDAQ'))return null;
 const count=(rows:{code:string}[])=>{const codes=[...new Set(rows.map(r=>r.code))];const evidence=codes.map(code=>stockFlowEvidence(ref,snapshot.day,code,true,market));return {total:codes.length,known:evidence.filter(e=>e?.any).length,both:evidence.filter(e=>e?.both).length};};
 return {day:ref.day,market:market as FlowMarket['market'],officialMembership:group.membership_source==='KRX_INDEX_CONSTITUENTS',leaders:count(group.leaders),followers:count(group.followers)};
}
