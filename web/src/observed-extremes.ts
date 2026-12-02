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
