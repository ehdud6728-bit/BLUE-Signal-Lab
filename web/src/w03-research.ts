/** G147: frozen W03 causal observation, not a validated pullback or buy signal.
 * Same R10/G101/G103 definitions; no future-maturity test in discovery. */
export type W03Bar={t:string;o:number;h:number;l:number;c:number;v:number;amount:number};
export type W03Lane='new'|'old';
export type W03Metrics={lanes:W03Lane[];anchorNew:string|null;anchorOld:string|null;gap:number;relativeAmount:number;rise61:number;timeRatio:number|null;priceRatio:number|null;shape:'STRICT'|'NOT_STRICT'|'OLD_ONLY'};
export type W03Preset='base'|'lowrise'|'price'|'symmetry';
export const W03_PRESETS=[
 {id:'base',label:'두 점선 수렴 + 거래대금',n:285,win:47.72,mean:2.0595,median:-4.636},
 {id:'lowrise',label:'수렴 + 대금 + 저점 대비 15~30%',n:130,win:55.38,mean:3.2836,median:9.75},
 {id:'price',label:'수렴 + 대금 + 가격대칭',n:85,win:52.94,mean:3.1484,median:5.73},
 {id:'symmetry',label:'수렴 + 대금 + 시간·가격대칭',n:26,win:61.54,mean:4.3095,median:9.75}
] as const;
const pos=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const validDay=(t:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(t)&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString().slice(0,10)===t;
const mean=(a:number[])=>a.reduce((s,v)=>s+v,0)/a.length;
const sd=(a:number[],ddof:number)=>{const m=mean(a);return Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-ddof))};
const near=(x:number|null)=>x!==null&&x>=.8&&x<=1.2;
export function w03Matches(m:W03Metrics,p:W03Preset):boolean{
 if(!m.lanes.length||m.gap>1||m.relativeAmount<1)return false;
 return p==='base'||p==='lowrise'&&m.rise61>=15&&m.rise61<30||p==='price'&&near(m.priceRatio)||p==='symmetry'&&near(m.priceRatio)&&near(m.timeRatio);
}
export function w03Lines(bars:W03Bar[]){
 if(bars.length<225||bars.length>1000||bars.some((b,i)=>!validDay(b.t)||![b.o,b.h,b.l,b.c,b.v,b.amount].every(pos)||b.h<Math.max(b.o,b.l,b.c)||b.l>Math.min(b.o,b.h,b.c)||i>0&&(b.t<=bars[i-1].t||Math.abs(b.o/bars[i-1].c-1)>=.4)))return null;
 const c=bars.map(b=>b.c),p=bars.map(b=>(b.h+b.l+b.c)/3),ema=(v:number[],span:number)=>{const a=2/(span+1),out=[v[0]];for(let i=1;i<v.length;i++)out.push((1-a)*out[i-1]+a*v[i]);return out};
 const e=ema(p,26),green=ema(c,112),blue=c.map((_,i)=>i<50?NaN:e[i-25]+2.45*sd(p.slice(i-50,i-24),1)),old=c.map((_,i)=>i<55?NaN:mean(c.slice(i-55,i-25))+2*sd(c.slice(i-55,i-25),0));
 return {blue,old,green};
}
export function w03Evaluate(bars:W03Bar[],lines:NonNullable<ReturnType<typeof w03Lines>>):W03Metrics{
 const t=bars.length-1,C=bars.map(b=>b.c),H=bars.map(b=>b.h),L=bars.map(b=>b.l),G=lines.green;
 const lane=(X:number[])=>{
  let last=-1000,found:number|null=null;
  for(let a=224;a<=t;a++){
   if(!(C[a]>X[a]&&C[a-1]<=X[a-1]&&C[a]>G[a])||a-last<40)continue;
   last=a;
   for(let j=a+1;j<=Math.min(t,a+20);j++){
    if(L[j]<=X[j]&&H[j]>=X[j]&&C[j]>=X[j]&&C[j-1]>=X[j-1]&&C[j]>G[j]){
     if(j===t&&L[j]>G[j]&&C[j]>X[j])found=a;
     break; // first strict contact consumes the anchor, even if the extra gate fails
    }
   }
  }
  return found;
 };
 const a=lane(lines.blue),q=lane(lines.old),lanes:W03Lane[]=[];
 if(a!==null)lanes.push('new');if(q!==null)lanes.push('old');
 const pivot=(v:number[],i:number,high:boolean)=>i>=3&&i+3<=t&&v.slice(i-3,i+4).every((x,k)=>k===3||(high?v[i]>x:v[i]<x));
 const highs:number[]=[],lows:number[]=[];
 for(let i=t-56;i<=t-3;i++){if(pivot(H,i,true))highs.push(i);if(pivot(L,i,false))lows.push(i)}
 let timeRatio:number|null=null,priceRatio:number|null=null;
 for(const h of highs){const l=lows.filter(i=>i<h).at(-1);if(l===undefined||H[h]<=L[l])continue;let v=h+1;for(let i=v+1;i<=t;i++)if(L[i]<L[v])v=i;timeRatio=(v-h)/(h-l);priceRatio=(H[h]-L[v])/(H[h]-L[l]);}
 let shape:W03Metrics['shape']='OLD_ONLY';
 if(a!==null){
  const X=lines.blue;let h=a;for(let i=a+1;i<t;i++)if(H[i]>H[h])h=i;let v=h+1;for(let i=v+1;i<=t;i++)if(L[i]<L[v])v=i;
  const tr:number[]=[];for(let i=a-14;i<a;i++)tr.push(Math.max(H[i]-L[i],Math.abs(H[i]-C[i-1]),Math.abs(L[i]-C[i-1])));
  const atr=mean(tr);
  const strict=bars[a].o<=X[a]&&C[a]>X[a]&&C[a]>X[a-1]&&C[a]>C[a-1]&&h>a&&H[h]>H[a]&&H[h]-C[a]>=atr&&H[h]-L[v]>=atr&&v<t&&C[t]>C[t-1]&&L[t]>=L[v]&&pivot(H,h,true)&&pivot(L,v,false);
  shape=strict?'STRICT':'NOT_STRICT';
 }
 return {lanes,anchorNew:a===null?null:bars[a].t,anchorOld:q===null?null:bars[q].t,gap:Math.abs(lines.blue[t]/lines.old[t]-1)*100,relativeAmount:bars[t].amount/mean(bars.slice(t-20,t).map(b=>b.amount)),rise61:100*(C[t]/Math.min(...L.slice(t-60,t+1))-1),timeRatio,priceRatio,shape};
}
