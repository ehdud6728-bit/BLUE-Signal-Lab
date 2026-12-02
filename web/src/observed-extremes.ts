/** Read existing comparison extrema without deriving prices from other fields. */
type Input={day:string;period_high?:number|null;period_high_day?:string|null;period_high_source?:string|null;high_complete?:boolean;high_coverage_from?:string|null;high_coverage_to?:string|null;period_low?:number|null;period_low_day?:string|null;period_low_source?:string|null;low_complete?:boolean;low_coverage_from?:string|null;low_coverage_to?:string|null};
export type Extreme={kind:'high'|'low';price:number|null;day:string|null;source:string|null;complete:boolean;from:string|null;to:string|null};
const validDay=(d:unknown):d is string=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
export function orderedObservedExtremes(data:Input|undefined,today:string){
 const one=(kind:'high'|'low'):Extreme=>{
  const p=data?.[`period_${kind}`],d=data?.[`period_${kind}_day`];
  const known=validDay(data?.day)&&validDay(today)&&validDay(d)&&d>data!.day&&d<=today&&typeof p==='number'&&Number.isFinite(p)&&p>0;
  return {kind,price:known?p!:null,day:known?d!:null,source:known?data?.[`period_${kind}_source`]??null:null,complete:known&&data?.[`${kind}_complete`]===true,from:known?data?.[`${kind}_coverage_from`]??null:null,to:known?data?.[`${kind}_coverage_to`]??null:null};
 };
 const high=one('high'),low=one('low');
 const sameDay=!!high.day&&high.day===low.day;
 const rows=low.day&&(!high.day||low.day<high.day)?[low,high]:[high,low];
 return {rows,high,low,sameDay};
}

/** Sparse dated observations, not OHLC bars. No interpolation inside a date. */
/** Exactly the three preceding stored bars, anchored to the discovery close. */
export function priorObservedCloses(bars:unknown,day:unknown,baseline:unknown){
 if(!Array.isArray(bars)||bars.length<4||!validDay(day)||typeof baseline!=='number'||!Number.isFinite(baseline)||baseline<=0)return [];
 const tail=bars.slice(-4);
 if(tail.at(-1)?.t!==day||tail.at(-1)?.c!==baseline)return [];
 const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
 if(!tail.every((v,i)=>v&&validDay(v.t)&&(i===0||tail[i-1].t<v.t)&&[v.o,v.h,v.l,v.c].every(positive)&&v.h>=Math.max(v.o,v.l,v.c)&&v.l<=Math.min(v.o,v.h,v.c)&&(i===0||Math.abs(v.o/tail[i-1].c-1)<.4)))return [];
 return tail.slice(0,3).map(v=>({day:v.t as string,price:v.c as number}));
}
type PointKind='prior'|'baseline'|'high'|'low'|'latest';
type PlotPoint={kind:PointKind;day:string;price:number;ret:number;x:number;y:number};
type PlotInput=Input&{latest_price?:number|null;latest_day?:string|null};
export function observedPricePlot(data:PlotInput|undefined,baseline:number|null|undefined,today:string,prior?:unknown){
 if(!data||!validDay(data.day)||!validDay(today)||data.day>today||typeof baseline!=='number'||!Number.isFinite(baseline)||baseline<=0)return null;
 const {high,low}=orderedObservedExtremes(data,today);
 if(high.price!==null&&low.price!==null&&high.price<low.price)return null;
 const values:{kind:PointKind;day:string;price:number;ret:number}[]=[{kind:'baseline',day:data.day,price:baseline,ret:0}];
 const add=(kind:PointKind,day:unknown,price:unknown)=>{
  if(!validDay(day)||day<=data.day||day>today||typeof price!=='number'||!Number.isFinite(price)||price<=0)return;
  const ret=100*(price/baseline-1);
  if(Number.isFinite(ret))values.push({kind,day,price,ret});
 };
 add('high',high.day,high.price);add('low',low.day,low.price);add('latest',data.latest_day,data.latest_price);
 // Revalidate transmitted compact prior points at the display boundary.
 if(Array.isArray(prior)&&prior.length===3&&prior.every((v,i)=>v&&validDay(v.day)&&v.day<data.day&&(i===0||prior[i-1].day<v.day)&&typeof v.price==='number'&&Number.isFinite(v.price)&&v.price>0)){
  for(const v of prior){const ret=100*(v.price/baseline-1);if(Number.isFinite(ret))values.push({kind:'prior',day:v.day,price:v.price,ret});}
 }
 if(values.length<2)return null;
 values.sort((a,b)=>a.day.localeCompare(b.day));
 const start=Date.parse(values[0].day),end=Date.parse(values.at(-1)!.day);
 // Relative returns, a small minimum domain for flat or near-flat prices.
 const min=Math.min(-0.5,...values.map(v=>v.ret)),max=Math.max(0.5,...values.map(v=>v.ret));
 if(!Number.isFinite(max-min))return null;
 const y=(ret:number)=>12+58*(max-ret)/(max-min);
 const points:PlotPoint[]=values.map(v=>({...v,x:14+292*(Date.parse(v.day)-start)/(end-start),y:y(v.ret)}));
 const groups:PlotPoint[][]=[];
 for(const p of points){const last=groups.at(-1);if(last?.[0].day===p.day)last.push(p);else groups.push([p]);}
 // A date may have a single observed point or a known latest quote as an
 // anchor. Connect anchors on distinct dates only. No assumed intraday path.
 const anchor=(g:PlotPoint[])=>g.length===1?g[0]:g.find(p=>p.kind==='latest');
 const segments:{from:PlotPoint;to:PlotPoint}[]=[];
 const ranges=groups.filter(g=>g.length>1).map(g=>({day:g[0].day,x:g[0].x,top:Math.min(...g.map(p=>p.y)),bottom:Math.max(...g.map(p=>p.y))}));
 for(let i=1;i<groups.length;i++){
  const from=anchor(groups[i-1]),to=anchor(groups[i]);
  if(from&&to)segments.push({from,to});
 }
 return {points,segments,ranges,zeroY:y(0),firstDay:values[0].day,discoveryDay:data.day,discoveryX:points.find(p=>p.kind==='baseline')!.x,lastDay:values.at(-1)!.day,sameDay:ranges.length>0};
}
