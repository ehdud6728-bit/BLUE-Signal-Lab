export const HORIZONS=[1,3,5,10,15];
const valid=b=>b&&[b.open,b.high,b.low,b.close].every(x=>Number.isSafeInteger(x)&&x>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close);
export function outcomes(entry,sessions,bars){
 if(!Number.isSafeInteger(entry.price)||entry.price<=0||!['PROVISIONAL','CONFIRMED'].includes(entry.kind)||!sessions.includes(entry.day)||new Set(sessions).size!==sessions.length||sessions.some((d,i)=>i&&d<=sessions[i-1]))throw Error('F_OUTCOME_INPUT');
 const start=sessions.indexOf(entry.day),map=new Map();
 for(const b of bars){if(map.has(b.day))throw Error('F_DUPLICATE_BAR');map.set(b.day,b)}
 return HORIZONS.map(h=>{
  const days=sessions.slice(start+1,start+1+h);
  if(days.length<h)return {h,status:'PENDING'};
  const path=days.map(d=>map.get(d));
  if(path.some(b=>!valid(b)))return {h,status:'MISSING',end:days.at(-1)};
  let prev=entry.price;
  for(const b of path){if(Math.abs(b.open/prev-1)>=.4)return {h,status:'REVIEW',end:days.at(-1)};prev=b.close}
  const pct=x=>100*(x/entry.price-1);
  return {h,status:'COMPLETE',end:days.at(-1),ret:pct(path.at(-1).close),mfe:pct(Math.max(...path.map(b=>b.high))),mae:pct(Math.min(...path.map(b=>b.low)))};
 });
}
