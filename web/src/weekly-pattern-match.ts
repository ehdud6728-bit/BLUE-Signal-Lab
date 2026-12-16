import {exactConditionMatch,verifiedCandleFeatures} from './stock-research-reference.ts';
export type WeeklyRow={pattern:string;group:string;tier:'SHORT_RECOMMENDATION'|'WATCH';n:number;wins:number;stocks:number;dates:number;up_pct:number;mean_pct:number;median_pct:number;baseline_n:number;baseline_up_pct:number|null;daily:{day:string;n:number;wins:number}[]};
export type WeeklySnapshot={asof:string;signal_days:string[];horizon:3;status:'READY';rows:WeeklyRow[]};
const dayValid=(d:unknown):d is string=>typeof d==='string'&&/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const rate=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
const finitePositive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
export function validatedWeeklySnapshot(data:unknown,asof:string){
 if(!data||typeof data!=='object'||!dayValid(asof))return null;
 const x=data as WeeklySnapshot;
 if(x.status!=='READY'||x.asof!==asof||x.horizon!==3||!Array.isArray(x.signal_days)||x.signal_days.length!==5||!x.signal_days.every((d,i)=>dayValid(d)&&d<asof&&(!i||x.signal_days[i-1]<d))||!Array.isArray(x.rows))return null;
 const valid=(r:WeeklyRow)=>{
  if(!r||typeof r.pattern!=='string'||!count(r.n)||!r.n||!count(r.wins)||r.wins>r.n||!count(r.stocks)||r.stocks<1||r.stocks>r.n||!count(r.dates)||r.dates<1||r.dates>5||!rate(r.up_pct)||r.up_pct<70||Math.abs(r.up_pct-100*r.wins/r.n)>.00501||!finitePositive(r.mean_pct)||!finitePositive(r.median_pct)||!count(r.baseline_n)||!(r.baseline_n===0?r.baseline_up_pct===null:rate(r.baseline_up_pct)))return false;
  if(r.tier!==(r.n>=30&&r.dates>=5&&r.stocks>=10?'SHORT_RECOMMENDATION':'WATCH'))return false;
  const [base,shape,detail,...rest]=r.pattern.split('|');
  if(!/^[A-Z0-9_]+$/.test(base)||rest.length||r.group!==(detail?'detail_rankings':shape?'candle_rankings':'rankings'))return false;
  return Array.isArray(r.daily)&&r.daily.length===5&&r.daily.every((d,i)=>d&&d.day===x.signal_days[i]&&count(d.n)&&count(d.wins)&&d.wins<=d.n)&&r.daily.reduce((a,d)=>a+d.n,0)===r.n&&r.daily.reduce((a,d)=>a+d.wins,0)===r.wins&&r.daily.filter(d=>d.n>0).length===r.dates;
 };
 return {asof:x.asof,signalDays:x.signal_days,rows:x.rows.filter(valid)};
}
export function weeklyMatches(data:unknown,asof:string,day:string,signals:string[],features:unknown){
 if(!dayValid(day)||!Array.isArray(signals))return null;
 const x=validatedWeeklySnapshot(data,asof);if(!x)return null;
 const f=verifiedCandleFeatures(features);
 const rows=x.rows.filter(r=>exactConditionMatch(r.pattern,signals,f)).sort((a,b)=>Number(b.tier==='SHORT_RECOMMENDATION')-Number(a.tier==='SHORT_RECOMMENDATION')||b.up_pct-a.up_pct||b.n-a.n||a.pattern.localeCompare(b.pattern));
 return {asof:x.asof,signalDays:x.signalDays,retrospective:day<=asof,rows};
}
 
/** Exact single-signal highlights only; never promote a compound condition to its base. */
export function weeklyStrongSignals(data:unknown,asof:string,day:string,signals:string[]){
 const match=weeklyMatches(data,asof,day,signals,undefined);
 return new Map((match?.rows||[]).filter(r=>r.group==='rankings'&&r.tier==='SHORT_RECOMMENDATION'&&!r.pattern.includes('|')).map(r=>[r.pattern,r]));
}

/** Subtract the recent matured sessions, not a comparison against an overlapping 28-day rate.
 * The published baseline percentage has two decimal places; require a unique integer win count. */
export function previousWeeklyPeriod(r:WeeklyRow){
 const n=r.baseline_n,rate=r.baseline_up_pct;
 if(!Number.isSafeInteger(n)||n<=r.n||rate===null||!Number.isFinite(rate)||rate<0||rate>100||!Number.isSafeInteger(r.n)||r.n<1||!Number.isSafeInteger(r.wins)||r.wins<0||r.wins>r.n)return null;
 const lo=Math.max(0,Math.ceil(n*(rate-.0050000001)/100)),hi=Math.min(n,Math.floor(n*(rate+.0050000001)/100));
 if(lo!==hi||lo<r.wins||lo-r.wins>n-r.n)return null;
 const priorN=n-r.n,priorWins=lo-r.wins;
 if(!Number.isSafeInteger(r.wins*priorN)||!Number.isSafeInteger(priorWins*r.n))return null;
 return {n:priorN,wins:priorWins,up_pct:100*priorWins/priorN,improving:r.wins*priorN>priorWins*r.n};
}
