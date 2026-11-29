/** Search-day MA position only. Never mix with later quote or infer slope. */
export const MA_PERIODS=[20,40,60,112,224] as const;
type Period=typeof MA_PERIODS[number];
const positive=(x:unknown):number|null=>{
 if(typeof x!=='number'&&(typeof x!=='string'||!/^\d+(?:\.\d+)?$/.test(x.trim())))return null;
 const n=Number(x);return Number.isFinite(n)&&n>0?n:null;
};
function alignment(values:(number|null)[]){
 if(values.some(v=>v===null))return '미확인';
 const a=values as number[];
 return a.every((v,i)=>i===0||a[i-1]>v)?'정배열':a.every((v,i)=>i===0||a[i-1]<v)?'역배열':'혼합';
}
export function movingAverageSummary(price:unknown,extras?:Record<string,unknown>){
 const p=positive(price);
 const lines=MA_PERIODS.map(period=>{
  const value=positive(extras?.['ma'+period]);
  const gap=p!==null&&value!==null?(p/value-1)*100:null;
  return {period,value,gap:gap!==null&&Number.isFinite(gap)?gap:null};
 });
 const valid=lines.filter((x):x is {period:Period;value:number;gap:number|null}=>x.value!==null);
 const entries=[...valid.map(x=>({label:String(x.period),value:x.value,isPrice:false})),...(p===null?[]:[{label:'주가',value:p,isPrice:true}])].sort((a,b)=>b.value-a.value);
 const groups:{value:number;labels:{label:string;isPrice:boolean}[]}[]=[];
 for(const e of entries){
  const g=groups.at(-1);
  if(g&&g.value===e.value)g.labels.push({label:e.label,isPrice:e.isPrice});
  else groups.push({value:e.value,labels:[{label:e.label,isPrice:e.isPrice}]});
 }
 return {price:p,lines,groups,known:valid.length,mid:alignment(lines.slice(0,3).map(x=>x.value)),long:alignment(lines.slice(2).map(x=>x.value)),all:alignment(lines.map(x=>x.value))};
}
export function formatMAGap(gap:number|null){
 if(gap===null)return '—';
 if(gap===0)return '0.0%';
 if(Math.abs(gap)<.05)return gap>0?'+<0.1%':'−<0.1%';
 return (gap>0?'+':'−')+Math.abs(gap).toFixed(1)+'%';
}
