export const ENTRY_VERSION='G80_ENTRY_OBSERVATION_V1';
export type EntryBar={t:string;o:number;h:number;l:number;c:number;blue:number;green:number;v:number};
export type EntryState='BREAKOUT'|'WAVE_RECLAIM'|'FIRST_RECLAIM'|'RETOUCH_FAIL'|'GAP_BELOW'|'REPEAT_RECLAIM'|'REPEAT_FAIL'|'UNKNOWN_HISTORY';
export const ENTRY_LABELS:Record<EntryState,string>={BREAKOUT:'종가 돌파 · 눌림 대기',WAVE_RECLAIM:'1차 파동 후 첫 눌림 회복',FIRST_RECLAIM:'첫 접촉 회복 · 파동 미확인',RETOUCH_FAIL:'첫 접촉 지지 실패',GAP_BELOW:'점선 아래 갭 이탈',REPEAT_RECLAIM:'반복 접촉 회복',REPEAT_FAIL:'반복 접촉 이탈',UNKNOWN_HISTORY:'돌파 이력 부족'};
export type EntryEvent={state:EntryState;crossDay:string|null;crossLow:number|null;priorPeak:number|null;contactLow:number|null;wave:boolean;elapsed:number|null};
export function classifyEntry(bars:EntryBar[]):EntryEvent|null{
 const n=bars.length-1;if(n<1)return null;
 const a=bars[n-1],b=bars[n];
 const breakout=(i:number)=>bars[i-1].c<=bars[i-1].blue&&bars[i].c>bars[i].blue;
 const result=(state:EntryState,i:number|null,wave=false):EntryEvent=>({state,crossDay:i===null?null:bars[i].t,crossLow:i===null?null:bars[i].l,priorPeak:i===null||i===n?null:Math.max(...bars.slice(i,n).map(x=>x.c)),contactLow:state==='BREAKOUT'?null:b.l,wave,elapsed:i===null?null:n-i});
 if(breakout(n))return result('BREAKOUT',n);
 if(a.c<a.blue||b.l>b.blue)return null;
 let i=n-1;while(i>=1&&!breakout(i)){if(bars[i].c<bars[i].blue)return result('UNKNOWN_HISTORY',null);i--}
 if(i<1)return result('UNKNOWN_HISTORY',null);
 const repeat=bars.slice(i+1,n).some(x=>x.l<=x.blue);
 const peak=Math.max(...bars.slice(i,n).map(x=>x.c));
 const wave=peak>bars[i].c&&b.c<peak&&b.l<a.l;
 if(b.h<b.blue)return result('GAP_BELOW',i,wave);
 if(b.c<b.blue)return result(repeat?'REPEAT_FAIL':'RETOUCH_FAIL',i,wave);
 return result(repeat?'REPEAT_RECLAIM':wave?'WAVE_RECLAIM':'FIRST_RECLAIM',i,wave);
}
/** No future bars; earlier window must share its last bar with the current first bar. */
export function prependEntryBars(old:EntryBar[],current:EntryBar[]):EntryBar[]|null{
 const a=old.at(-1),b=current[0];if(!a||!b||a.t!==b.t)return null;
 for(const k of ['o','h','l','c','v'] as const)if(a[k]!==b[k])return null;
 for(const k of ['blue','green'] as const)if(Math.abs(a[k]-b[k])>Math.max(1e-7,Math.abs(b[k])*1e-9))return null;
 // Near-equal lines may still change crossing classification. Do not merge if relation differs.
 if((a.c>a.blue)!==(b.c>b.blue)||(a.c<a.blue)!==(b.c<b.blue)||(a.l<=a.blue)!==(b.l<=b.blue))return null;
 return [...old.slice(0,-1),...current];
}
export type EntryItem=EntryEvent & {code:string;name:string;market:string;close:number;amount:number;blue:number;green:number;watermelon:{upper_green:boolean;upper_red:boolean;lower_red:boolean};bars:EntryBar[];history:string;existingPattern:boolean|null;existingSignals:string[];nameAsOf?:string|null;follow?:FollowSlot[]};
export type EntryView={version:string;day:string;latestEod:string;eligible:number;observed:number;overlay_sha256:string;items:EntryItem[];unresolved:number;archiveWindows:number;cloud:'UNVERIFIED';followDays?:string[]};

/** Future observation only: never feed these bars into classifyEntry. */
export type FollowPrice={t:string;o:number;h:number;l:number;c:number;v:number};
export type FollowBar=FollowPrice & {blue:number|null;green:number|null};
export type FollowSlot={day:string;offset:number;bar:FollowBar|null};
export type FollowMetric={offset:number;day:string|null;status:'OBSERVED'|'PENDING'|'MISSING';closePct:number|null;highPct:number|null;lowPct:number|null};
export function followMetrics(close:number,slots:FollowSlot[]):FollowMetric[]{
 return [1,3,5,10,15].map(offset=>{
  const end=slots.find(s=>s.offset===offset),prefix=slots.slice(0,offset);
  const valid=end&&prefix.length===offset&&prefix.every((s,i)=>s.offset===i+1&&s.bar!==null);
  const status=valid?'OBSERVED':end?'MISSING':'PENDING';
  if(!valid)return {offset,day:end?.day??null,status,closePct:null,highPct:null,lowPct:null};
  const bars=prefix.map(s=>s.bar!);const ret=(v:number)=>100*(v/close-1);
  return {offset,day:end.day,status,closePct:ret(bars.at(-1)!.c),highPct:ret(Math.max(...bars.map(b=>b.h))),lowPct:ret(Math.min(...bars.map(b=>b.l)))};
 });
}
export function followContact(slots:FollowSlot[]){
 // Never skip a missing candle or indicator when naming the FIRST encounter.
 for(const s of slots){
  const b=s.bar;if(!b||b.blue===null)return {kind:'UNKNOWN' as const,day:s.day};
  if(b.l<=b.blue)return {kind:b.h<b.blue?'GAP' as const:b.c>=b.blue?'RECLAIM' as const:'FAIL' as const,day:s.day};
 }
 return {kind:'NONE' as const,day:null};
}
export function sameFollowPrice(a:FollowPrice,b:FollowPrice){return a.t===b.t&&(['o','h','l','c','v'] as const).every(k=>a[k]===b[k])}
