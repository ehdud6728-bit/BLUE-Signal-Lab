// Descriptive only. Same strict prior-range contact rule as rhythm-structure.
export const ROLE_LOOKBACK=60;
export const PRICE_SIGNALS=Object.freeze(Object.fromEntries([
 ...[20,30,40].flatMap(n=>[[`BB${n}`,`BB${n}_HIGH`],[`BB${n}_LOWER`,`BB${n}_LOW`],[`BB${n}_ALT`,`BB${n}_HIGH_ALT`],[`BB${n}_LOWER_ALT`,`BB${n}_LOW_ALT`]]),
 ['BB30_LOWER_RECLAIM','BB30_LOW'],['ENV20','ENV20_MID'],['ENV40','ENV40_MID'],['ENV20_LOWER_TOUCH','ENV20_LOW'],
 ...[50,60,112,224].map(n=>[`MA${n}_CROSS`,`MA${n}`])
]));
export const ROLE_IDS=[...new Set([...Object.values(PRICE_SIGNALS),'MA20','MA40','MA60'])];
export const CONTEXT_FLAGS={rsi_gc:'RSI GC',macd_gc:'MACD GC',slow_14_3_3_gc:'Slow 14·3·3 GC',slow_12_5_5_gc:'Slow 12·5·5 GC',slow_20_12_12_gc:'Slow 20·12·12 GC',ma_down:'역배열',ma_to_up:'정배열 전환'};
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const day=x=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const flag=x=>x===true||x===1||x==='1'||x==='true'||x==='True';
export function activeRoleSignals(signals,extras){
 const e=extras||{},s=Array.isArray(signals)?signals.filter(x=>typeof x==='string'&&Object.hasOwn(PRICE_SIGNALS,x)&&!x.startsWith('MA')):[];
 for(const n of [50,60,112,224])if(flag(e['ma'+n+'_cross']))s.push('MA'+n+'_CROSS');
 return {price:[...new Set(s)],context:Object.keys(CONTEXT_FLAGS).filter(k=>flag(e[k]))};
}
// Already validated latest unbroken stored segment from makeRhythmStructure.
// Limit the observation interval to 60 strictly pre-event bars; warmup may be longer.
export function makeLineRoles(b){
 const i=b.length-1,line=linePriceFunction(b);
 const rows=[];
 for(const id of ROLE_IDS){
  const first=Math.max(1,i-ROLE_LOOKBACK),v=line(id,i),p=line(id,i-1);
  if(!positive(v)||!positive(p))continue;
  let support=0,resistance=0,activeS=false,activeR=false,lastS=null,lastR=null,lastBreakS=null,lastBreakR=null,from=null,observed=0;
  const contact=(j,u,z)=>({s:b[j-1].l>u&&b[j].l<=z&&z<=b[j].h&&b[j].c>=z,r:b[j-1].h<u&&b[j].l<=z&&z<=b[j].h&&b[j].c<=z});
  for(let j=first;j<i;j++){
   const u=line(id,j-1),z=line(id,j);
   if(!positive(u)||!positive(z)){activeS=false;activeR=false;continue;}
   from??=b[j].t;observed++;
   if(activeS&&b[j].c<z){activeS=false;lastBreakS=b[j].t;}
   if(activeR&&b[j].c>z){activeR=false;lastBreakR=b[j].t;}
   const {s,r}=contact(j,u,z);
   if(s){if(!activeS)support++;activeS=true;lastS=b[j].t;}
   if(r){if(!activeR)resistance++;activeR=true;lastR=b[j].t;}
  }
  const x=b[i],body=x.c-x.o,closeCross=b[i-1].c<=p&&x.c>v;
  const bodyCross=closeCross&&x.o<v&&body>0&&(v-x.o)/body>=.2&&(x.c-v)/body>=.2&&100*body/x.o>=.5;
  const touch=b[i-1].l>p&&x.l<=v&&x.h>=v;
  const now=contact(i,p,v);
  rows.push({id,price:v,previous:p,from,observed,support,resistance,lastS,lastR,lastBreakS,lastBreakR,activeS,activeR,closeCross,bodyCross,falling:v<p,touch,supportToday:now.s,resistanceToday:now.r,closeSide:x.c>v?'ABOVE':x.c<v?'BELOW':'AT'});
 }
 return {version:1,asof:b[i].t,baseline:b[i].c,lookback:ROLE_LOOKBACK,rows};
}
export function validLineRoles(q,asof,base){
 if(!q||q.version!==1||q.asof!==asof||!day(asof)||q.baseline!==base||!positive(base)||q.lookback!==ROLE_LOOKBACK||!Array.isArray(q.rows)||q.rows.length>ROLE_IDS.length||new Set(q.rows.map(x=>x?.id)).size!==q.rows.length)return false;
 const count=n=>Number.isInteger(n)&&n>=0&&n<=ROLE_LOOKBACK, prior=d=>d===null||day(d)&&d<asof;
 return q.rows.every(x=>x&&ROLE_IDS.includes(x.id)&&positive(x.price)&&positive(x.previous)&&count(x.observed)&&count(x.support)&&count(x.resistance)&&x.support<=x.observed&&x.resistance<=x.observed&&['from','lastS','lastR','lastBreakS','lastBreakR'].every(k=>prior(x[k]))&&
  (x.observed===0?x.from===null:x.from!==null)&&['lastS','lastR','lastBreakS','lastBreakR'].every(k=>x[k]===null||x.from!==null&&x[k]>=x.from)&&
  (x.support>0)===(x.lastS!==null)&&(x.resistance>0)===(x.lastR!==null)&&
  ['activeS','activeR','closeCross','bodyCross','falling','touch','supportToday','resistanceToday'].every(k=>typeof x[k]==='boolean')&&['ABOVE','BELOW','AT'].includes(x.closeSide)&&x.closeSide===(base>x.price?'ABOVE':base<x.price?'BELOW':'AT'));
}
export function classifyLineSignal(signal,q,asof,base){
 if(!Object.hasOwn(PRICE_SIGNALS,signal)||!validLineRoles(q,asof,base))return null;
 const x=q.rows.find(v=>v.id===PRICE_SIGNALS[signal]);if(!x)return null;
 const matches=signal==='ENV20_LOWER_TOUCH'?x.touch:signal.startsWith('MA')?x.closeCross:signal==='BB30_LOWER_RECLAIM'?x.bodyCross&&!x.falling:signal.startsWith('BB')?x.bodyCross&&x.falling:x.bodyCross;
 if(!matches)return {...x,role:'UNVERIFIED'};
 if(signal==='ENV20_LOWER_TOUCH')return {...x,role:x.supportToday?'SUPPORT_REACTION':x.closeSide==='BELOW'?'TOUCH_BELOW':'TOUCH_ONLY'};
 // History is strictly prior to the discovery date. Latest reaction takes
 // precedence, but both counts are retained; same-day tie remains ambiguous.
 let role='CROSS_ONLY';
 if(!x.observed)role='UNKNOWN';
 else if(x.lastS&&x.lastS===x.lastR)role='MIXED';
 else if(x.lastR&&(!x.lastS||x.lastR>x.lastS))role='RESISTANCE_BREAK';
 else if(x.lastS&&(!x.lastR||x.lastS>x.lastR)&&x.lastBreakS&&x.lastBreakS>=x.lastS)role='SUPPORT_RECLAIM';
 else if(x.lastS)role='PRIOR_SUPPORT_CROSS';
 return {...x,role};
}

// Shared exact moving-line geometry for mini charts; no lookahead.
export function linePriceFunction(b){
 const c=b.map(x=>x.c),sum=[0];
 for(const x of c)sum.push(sum.at(-1)+x);
 const mean=(j,n)=>j>=n-1?(sum[j+1]-sum[j+1-n])/n:null;
 return (id,j)=>{
  if(id.startsWith('MA'))return mean(j,Number(id.slice(2)));
  if(id.startsWith('ENV')){const n=Number(id.slice(3,5)),m=mean(j,n);return m===null?null:id.endsWith('_LOW')?m*.8:m}
  const n=Number(id.slice(2,4)),alt=id.endsWith('_ALT'),end=j-(alt?20:26),m=mean(end,n);
  if(m===null)return null;
  let q=0;for(let k=end-n+1;k<=end;k++)q+=(c[k]-m)**2;
  return m+(id.includes('_LOW')?-1:1)*(alt?1.8:2)*Math.sqrt(q/n);
 };
}
