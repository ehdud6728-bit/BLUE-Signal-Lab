/** Display only. Exact predicates, no inferred context or aggregate probability. */
const SHAPES=['FLAT','DOJI','LOWER_WICK','UPPER_WICK','LONG_BULL','LONG_BEAR','BULL','BEAR'];
const BODIES=['BODY_10_30','BODY_30_50','BODY_50_70'];
const POSITIONS=['CLOSE_LOW','CLOSE_MID','CLOSE_HIGH'];
const RETURNS=['NEGATIVE','UP_0_2','UP_2_5','UP_5_10','UP_10_PLUS'];
const MARKETS=['MARKET_BROAD_WEAK','MARKET_BROAD_UP','MARKET_MIXED'];
const AMOUNTS=['AMOUNT_5','AMOUNT_10','AMOUNT_20'];
const BANDS=['LT_0_5','0_5_1','1_1_5','1_5_2','2_3','GE_3'];
export const PROFIT_HORIZONS=[1,2,3,5,10,20] as const;
type Row={pattern:string;group:string;horizon:number;n:number;dates:number;stocks:number};
type Predicate={choices:string[];expected:string;extended?:boolean};
const pred=(choices:string[],expected:string,extended=false):Predicate=>({choices,expected,extended});
function predicates(r:Row):Predicate[]|null{
 const [base,a,b,c,...extra]=r.pattern.split('|');
 if(!base||extra.length)return null;
 const shape=()=>pred(SHAPES,a);
 switch(r.group){
 case 'rankings':return a===undefined?[]:null;
 case 'candle_rankings':return SHAPES.includes(a)&&b===undefined?[shape()]:null;
 case 'detail_rankings':
  if(!SHAPES.includes(a)||c!==undefined)return null;
  if(a==='BULL'&&BODIES.includes(b))return [shape(),pred(BODIES,b)];
  if(a==='BULL'&&POSITIONS.includes(b))return [shape(),pred(POSITIONS,b)];
  if(RETURNS.includes(b))return [shape(),pred(RETURNS,b,true)];
  if(a==='BULL'&&MARKETS.includes(b))return [shape(),pred(MARKETS,b,true)];
  return null;
 case 'market_rankings':return b===undefined&&MARKETS.includes('MARKET_'+a)?[pred(MARKETS,'MARKET_'+a,true)]:null;
 case 'turnover_rankings':{
  const hasShape=SHAPES.includes(a);
  const amount=hasShape?b:a,band=hasShape?c:b;
  if(!AMOUNTS.includes(amount)||!BANDS.includes(band)||(!hasShape&&c!==undefined))return null;
  return [...(hasShape?[shape()]:[]),pred(BANDS.map(x=>amount+'|'+x),amount+'|'+band,true)];
 }
 default:return null;
 }
}
export function matchProfitability(r:Row,features:unknown,provisional=false):'MATCH'|'MISMATCH'|'UNKNOWN'|'UNSUPPORTED'{
 const rules=predicates(r);
 if(!rules)return 'UNSUPPORTED';
 const tags=Array.isArray(features)&&features.every(x=>typeof x==='string')?new Set<string>(features):new Set<string>();
 // Exact source markers shared with recent-match.ts. Intraday cumulative amount
 // is not a full-day observation; never compare it to final historical bins.
 const audited=!provisional&&tags.has('AUDITED_AI_CONTEXT_V1')&&!tags.has('PROVISIONAL_AI_CONTEXT_V1');
 let unknown=false;
 for(const p of rules){
  if(p.extended&&!audited){unknown=true;continue;}
  const found=p.choices.filter(x=>tags.has(x));
  if(found.length!==1){unknown=true;continue;}
  if(found[0]!==p.expected)return 'MISMATCH';
 }
 return unknown?'UNKNOWN':'MATCH';
}
// Group related rules for display, not as equivalent signals or independent tests.
export function profitabilityFamily(pattern:string){
 return pattern.split('|')[0].replace(/^(BB(?:20|30|40)(?:_LOWER)?)(?:_ALT|_RECLAIM)$/,'$1');
}
const validDay=(s:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const eligible=(r:Row)=>PROFIT_HORIZONS.some(h=>h===r.horizon)&&[r.n,r.dates,r.stocks].every(Number.isSafeInteger)&&r.n>=30&&r.dates>=5&&r.stocks>=10&&r.dates<=r.n&&r.stocks<=r.n;
export function buildProfitabilityIndex<R extends Row>(data:{asof:string;rows:R[]}|null){
 const byBase=new Map<string,R[]>();
 for(const r of data?.rows??[]){if(!eligible(r))continue;const base=r.pattern.split('|')[0];const rows=byBase.get(base)??[];rows.push(r);byBase.set(base,rows);}
 return {asof:data?.asof,byBase};
}
export function selectProfitabilityEvidence<R extends Row>(index:ReturnType<typeof buildProfitabilityIndex<R>>,input:{day:string;asof:string;signals:readonly string[];features:unknown;provisional?:boolean}){
 const groups=new Map<string,{family:string;horizon:number;rows:R[];representative:R}>();
 const counts=new Map<number,{matched:number;unknown:number;mismatch:number;unsupported:number}>();
 const result={groups:[] as {family:string;horizon:number;rows:R[];representative:R}[],counts};
 if(!validDay(input.day)||!validDay(input.asof)||index.asof!==input.asof||input.provisional&&input.day<=input.asof)return result;
 const seen=new Set<string>();
 for(const base of new Set(input.signals)){
  for(const r of index.byBase.get(base)??[]){
   const key=r.horizon+'|'+r.group+'|'+r.pattern;
   if(seen.has(key))continue;seen.add(key);
   const count=counts.get(r.horizon)??{matched:0,unknown:0,mismatch:0,unsupported:0};
   counts.set(r.horizon,count);
   const match=matchProfitability(r,input.features,input.provisional);
   if(match==='UNKNOWN'){count.unknown++;continue;}
   if(match==='MISMATCH'){count.mismatch++;continue;}
   if(match==='UNSUPPORTED'){count.unsupported++;continue;}
   count.matched++;
   const family=profitabilityFamily(r.pattern),gkey=r.horizon+'|'+family;
   const g=groups.get(gkey)??{family,horizon:r.horizon,rows:[],representative:r};
   g.rows.push(r);groups.set(gkey,g);
  }
 }
 const order=(a:R,b:R)=>(predicates(b)?.length??0)-(predicates(a)?.length??0)||b.n-a.n||b.dates-a.dates||b.stocks-a.stocks||a.pattern.localeCompare(b.pattern)||a.group.localeCompare(b.group);
 result.groups=[...groups.values()].map(g=>{g.rows.sort(order);g.representative=g.rows[0];return g;}).sort((a,b)=>a.horizon-b.horizon||order(a.representative,b.representative));
 return result;
}
