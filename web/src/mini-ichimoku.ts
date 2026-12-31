/** G126: display-only standard Ichimoku (9,26,52), shift 25 stored bars.
 * Source is the existing exact-discovery archived chart, not refreshed quotes.
 * A stored-bar sequence does not independently prove the exchange calendar or adjustment basis.
 */
type Bar={t:string;o:number;h:number;l:number;c:number};
type Visible=Bar&{offset:number};
type Packed=[string,number,number,number,number];
export type MiniCloudPoint={day:string;offset:number;spanA:number;spanB:number;upper:number;lower:number};
const positive=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const date=(x:unknown):x is string=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const valid=(x:any):x is Bar=>!!x&&date(x.t)&&[x.o,x.h,x.l,x.c].every(positive)&&x.h>=Math.max(x.o,x.l,x.c)&&x.l<=Math.min(x.o,x.h,x.c);
const same=(a:Bar,b:Bar)=>a.t===b.t&&a.o===b.o&&a.h===b.h&&a.l===b.l&&a.c===b.c;
const jump=(a:Bar,b:Bar)=>Math.abs(b.o/a.c-1)>=.4;
const SHIFT=25, MIN=52+SHIFT, LIMIT=MIN+30;
export function makeMiniCloudSeed(raw:unknown,day:string,baseline:number){
 if(!date(day)||!positive(baseline)||!Array.isArray(raw)||raw.length<MIN||raw.length>5000)return null;
 const bars=raw.slice(-LIMIT);
 if(!bars.every((b,i)=>valid(b)&&(!i||bars[i-1].t<b.t))||bars.at(-1).t!==day||bars.at(-1).c!==baseline)return null;
 let start=0;
 for(let i=1;i<bars.length;i++)if(jump(bars[i-1],bars[i]))start=i;
 const tail=bars.slice(start);
 if(tail.length<MIN)return null;
 return {version:1,basis:'DISCOVERY_STORED_UNADJUSTED',day,baseline,shift:SHIFT,bars:tail.map((b:Bar):Packed=>[b.t,b.o,b.h,b.l,b.c])};
}
function midpoint(bars:Bar[],i:number,n:number){
 const w=bars.slice(i-n+1,i+1);
 return (Math.max(...w.map(b=>b.h))+Math.min(...w.map(b=>b.l)))/2;
}
export function miniCloudPoints(seed:unknown,visible:unknown,day:string,baseline:number|null|undefined):MiniCloudPoint[]{
 const s=seed as ReturnType<typeof makeMiniCloudSeed>;
 if(!s||s.version!==1||s.basis!=='DISCOVERY_STORED_UNADJUSTED'||s.day!==day||s.baseline!==baseline||s.shift!==SHIFT||!date(day)||!positive(baseline)||!Array.isArray(s.bars)||s.bars.length<MIN||s.bars.length>LIMIT||!Array.isArray(visible)||!visible.length||visible.length>31)return [];
 const bars:Bar[]=s.bars.map(x=>Array.isArray(x)&&x.length===5?{t:x[0],o:x[1],h:x[2],l:x[3],c:x[4]}:{t:'',o:0,h:0,l:0,c:0});
 if(!bars.every((b,i)=>valid(b)&&(!i||bars[i-1].t<b.t&&!jump(bars[i-1],b)))||bars.at(-1)!.t!==day||bars.at(-1)!.c!==baseline)return [];
 if(!visible.every((b,i)=>valid(b)&&Number.isInteger((b as Visible).offset)&&Math.abs((b as Visible).offset)<=30&&(!i||visible[i-1].offset<(b as Visible).offset&&visible[i-1].t<b.t)))return [];
 const rows=visible as Visible[],anchor=rows.find(b=>b.offset===0),last=bars.length-1;
 if(!anchor||!same(anchor,bars[last]))return [];
 for(const b of rows.filter(b=>b.offset<0)){
   const at=last+b.offset;
   if(at>=0&&!same(b,bars[at]))return [];
 }
 const out:MiniCloudPoint[]=[];
 let expected=1,prev:Bar=anchor,afterValid=true;
 for(const b of rows){
   if(b.offset>0){
     if(!afterValid||b.offset!==expected||jump(prev,b)){afterValid=false;continue;}
     expected++;prev=b;
   }
   const i=last+b.offset-SHIFT;
   // Both spans must exist. Never use any post-discovery price to compute them.
   if(i<51||i>last)continue;
   const spanA=(midpoint(bars,i,9)+midpoint(bars,i,26))/2,spanB=midpoint(bars,i,52);
   out.push({day:b.t,offset:b.offset,spanA,spanB,upper:Math.max(spanA,spanB),lower:Math.min(spanA,spanB)});
 }
 return out;
}


/** Extend a stored cloud only when overlapping values agree; never erase known points. */
type CloudBounds={day:string;offset:number;upper:number;lower:number};
export function mergeMiniCloud(archived:CloudBounds[],expanded:CloudBounds[]){
 if(!archived.length)return {points:expanded,agrees:true};
 if(!expanded.length)return {points:archived,agrees:true};
 const common=archived.flatMap(a=>{const b=expanded.find(p=>p.day===a.day);return b?[[a,b] as const]:[];});
 if(!common.length||common.some(([a,b])=>a.offset!==b.offset||(['upper','lower'] as const).some(k=>Math.abs(a[k]-b[k])>Math.max(1e-7,Math.abs(a[k])*1e-9))))return {points:archived,agrees:false};
 const byDay=new Map(expanded.map(p=>[p.day,p]));for(const p of archived)byDay.set(p.day,p);
 const points=[...byDay.values()].sort((a,b)=>a.offset-b.offset);
 if(points.some((p,i)=>i>0&&(points[i-1].offset>=p.offset||points[i-1].day>=p.day)))return {points:archived,agrees:false};
 return {points,agrees:true};
}
