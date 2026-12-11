/** G127 display-only stored EMA224 (first valid close seed, alpha=2/225).
 * Old snapshots without this field remain unverified. No 180-bar fallback.
 */
type Bar={t:string;o:number;h:number;l:number;c:number};
type Row=Bar&{offset:number};
type EmaBar=Bar&{price:number;history:number};
export type MiniEmaPoint={day:string;offset:number;price:number;history:number};
const pos=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const dayOK=(s:unknown):s is string=>typeof s==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const valid=(b:any):b is Bar=>!!b&&dayOK(b.t)&&[b.o,b.h,b.l,b.c].every(pos)&&b.h>=Math.max(b.o,b.l,b.c)&&b.l<=Math.min(b.o,b.h,b.c);
const same=(a:Bar,b:Bar)=>a.t===b.t&&a.o===b.o&&a.h===b.h&&a.l===b.l&&a.c===b.c;
const next=(p:number,c:number)=>p+(2/225)*(c-p);
const jump=(p:Bar,b:Bar)=>Math.abs(b.o/p.c-1)>=.4;
const link=(p:EmaBar,b:EmaBar)=>b.history===p.history+1&&!jump(p,b)&&Math.abs(b.price-next(p.price,b.c))<=Math.max(1e-7,1e-10*b.price);
export function makeMiniEmaSeed(raw:unknown,day:string,baseline:number){
 if(!Array.isArray(raw)||!raw.length||raw.length>180||!dayOK(day)||!pos(baseline)||!raw.every((b,i)=>valid(b)&&(!i||raw[i-1].t<b.t))||raw.at(-1).t!==day||raw.at(-1).c!==baseline)return null;
 const bars:EmaBar[]=[];
 for(const b of raw.slice(-31)){
  const a=b.ema224_v1;
  if(a===undefined||a===null){if(bars.length)return null;continue;}
  if(!Array.isArray(a)||a.length!==2||!pos(a[0])||!Number.isSafeInteger(a[1])||a[1]<224||a[1]>100000)return null;
  const v={t:b.t,o:b.o,h:b.h,l:b.l,c:b.c,price:a[0],history:a[1]};
  if(bars.length&&!link(bars.at(-1)!,v))return null;
  bars.push(v);
 }
 if(!bars.length||bars.at(-1)!.t!==day)return null;
 return {version:1,basis:'STORED_HISTORY_EMA224_V1',day,baseline,bars};
}
export function miniEmaPoints(seed:unknown,visible:unknown,day:string,baseline:number|null|undefined):MiniEmaPoint[]{
 const s=seed as ReturnType<typeof makeMiniEmaSeed>;
 if(!s||s.version!==1||s.basis!=='STORED_HISTORY_EMA224_V1'||s.day!==day||s.baseline!==baseline||!pos(baseline)||!Array.isArray(s.bars)||!s.bars.length||s.bars.length>31||!Array.isArray(visible)||!visible.length||visible.length>31)return [];
 const archive=s.bars;
 if(!archive.every((b,i)=>valid(b)&&pos(b.price)&&Number.isSafeInteger(b.history)&&b.history>=224&&b.history<=100000&&(!i||archive[i-1].t<b.t&&link(archive[i-1],b))))return [];
 const last=archive.at(-1)!;
 if(last.t!==day||last.c!==baseline||!visible.every((b,i)=>valid(b)&&Number.isInteger((b as Row).offset)&&Math.abs((b as Row).offset)<=30&&(!i||visible[i-1].offset<(b as Row).offset&&visible[i-1].t<b.t)))return [];
 const rows=visible as Row[],anchor=rows.find(b=>b.offset===0);
 if(!anchor||!same(anchor,last))return [];
 for(const b of rows.filter(b=>b.offset<0)){const k=archive.length-1+b.offset;if(k>=0&&!same(archive[k],b))return [];}
 const out:MiniEmaPoint[]=[];let prev:EmaBar=last,expected=1;
 for(const b of rows){
  if(b.offset<=0){const a=archive[archive.length-1+b.offset];if(a)out.push({day:b.t,offset:b.offset,price:a.price,history:a.history});continue;}
  if(b.offset!==expected||jump(prev,b))break;
  const price=next(prev.price,b.c);prev={...b,price,history:prev.history+1};expected++;
  out.push({day:b.t,offset:b.offset,price,history:prev.history});
 }
 return out;
}
