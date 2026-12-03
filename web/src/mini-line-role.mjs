import {activeRoleSignals,PRICE_SIGNALS,makeLineRoles,classifyLineSignal,linePriceFunction} from './line-role.mjs';
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const date=x=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const validBar=x=>x&&date(x.t)&&[x.o,x.h,x.l,x.c].every(positive)&&x.h>=Math.max(x.o,x.l,x.c)&&x.l<=Math.min(x.o,x.h,x.c);
const same=(a,b)=>a&&b&&['t','o','h','l','c'].every(k=>a[k]===b[k]);
const jump=(a,b)=>Math.abs(b.o/a.c-1)>=.4;
const required=id=>id.startsWith('MA')?Number(id.slice(2)):id.startsWith('ENV')?Number(id.slice(3,5)):Number(id.slice(2,4))+(id.endsWith('_ALT')?20:26);
const maxBars=285;
const pack=b=>[b.t,b.o,b.h,b.l,b.c];
const unpack=x=>Array.isArray(x)&&x.length===5?{t:x[0],o:x[1],h:x[2],l:x[3],c:x[4]}:null;
export function makeMiniLineSeed(raw,day,base,signals,extras){
 const ids=activeRoleSignals(signals,extras).price;
 if(!ids.length||!Array.isArray(raw)||!raw.length||raw.length>5000||!date(day)||!positive(base)||raw.at(-1)?.t!==day||raw.at(-1)?.c!==base||!raw.every((b,i)=>validBar(b)&&(!i||raw[i-1].t<b.t)))return null;
 const limit=Math.min(maxBars,61+Math.max(...ids.map(s=>required(PRICE_SIGNALS[s]))));
 let start=Math.max(0,raw.length-limit);
 for(let i=start+1;i<raw.length;i++)if(jump(raw[i-1],raw[i]))start=i;
 return {version:1,basis:'DISCOVERY_STORED_UNADJUSTED',day,baseline:base,signals:ids,bars:raw.slice(start).map(pack)};
}
export function candleShape(b){
 const range=b.h-b.l,body=b.c-b.o;
 if(range<=0)return 'OTHER';
 if(Math.abs(body)<=.1*range)return 'DOJI';
 return body>0&&body>=.6*range&&b.h-b.c<=.2*range&&b.o-b.l<=.2*range?'CLEAN_BULL':'OTHER';
}
export function miniLineOverlays(seed,visible,day,base){
 if(!seed||seed.version!==1||seed.basis!=='DISCOVERY_STORED_UNADJUSTED'||seed.day!==day||seed.baseline!==base||!date(day)||!positive(base)||!Array.isArray(seed.signals)||!seed.signals.length||seed.signals.length>20||new Set(seed.signals).size!==seed.signals.length||!seed.signals.every(s=>typeof s==='string'&&Object.hasOwn(PRICE_SIGNALS,s))||!Array.isArray(seed.bars)||!seed.bars.length||seed.bars.length>maxBars||!Array.isArray(visible)||!visible.length||visible.length>31)return [];
 const archive=seed.bars.map(unpack);
 if(!archive.every((b,i)=>validBar(b)&&(!i||archive[i-1].t<b.t&&!jump(archive[i-1],b)))||archive.at(-1).t!==day||archive.at(-1).c!==base||!visible.every((b,i)=>validBar(b)&&Number.isInteger(b.offset)&&(!i||visible[i-1].offset<b.offset&&visible[i-1].t<b.t)))return [];
 const anchor=visible.find(b=>b.offset===0);
 if(!same(anchor,archive.at(-1)))return [];
 const indices=new Map(archive.map((b,i)=>[b.t,i]));
 for(const b of visible.filter(x=>x.offset<0))if(indices.has(b.t)&&!same(b,archive[indices.get(b.t)]))return [];
 const bars=[...archive],i0=bars.length-1;
 let expected=1;
 for(const b of visible.filter(x=>x.offset>0)){
  if(b.offset!==expected||jump(bars.at(-1),b))break;
  indices.set(b.t,bars.length);bars.push(b);expected++;
 }
 const line=linePriceFunction(bars),roles=makeLineRoles(archive),out=[],used=new Set();
 for(const signal of seed.signals){
  const id=PRICE_SIGNALS[signal],role=classifyLineSignal(signal,roles,day,base);
  if(!role||role.role==='UNVERIFIED'||used.has(id))continue;
  used.add(id);
  const points=[];let failed=false,supported=false,firstOpen=null,supportDay=null,failedDay=null,fullStreak=0;
  const resistance=role.role==='RESISTANCE_BREAK';
  for(let j=i0;j<bars.length;j++){
   const b=bars[j],v=line(id,j),p=line(id,j-1);
   if(!positive(v)||!positive(p))break;
   const support=j>i0&&bars[j-1].l>p&&b.l<=v&&v<=b.h&&b.c>=v;
   const bodyAbove=b.o>v&&b.c>v,full=b.l>v,shape=candleShape(b);
   const justOpen=!failed&&!firstOpen&&j-i0<=5&&b.o>v;
   if(justOpen)firstOpen={day:b.t,position:full?'FULL':bodyAbove?'BODY_TOUCH':b.c===v?'CLOSE_AT':'CLOSE_BELOW',shape};
   if(b.c<v&&!failed){failed=true;failedDay=b.t;}
   if(!failed&&support&&!supported){supported=true;supportDay=b.t;}
   fullStreak=!failed&&full?fullStreak+1:0;
   points.push({day:b.t,price:v,phase:failed?'FAILED':supported?(resistance?'SUPPORT_FLIP':'SUPPORT_REACTION'):'AFTER',event:failedDay===b.t?'FAIL':supportDay===b.t?'SUPPORT':justOpen?'OPEN':j===i0?'DISCOVERY':null,position:full?'FULL':bodyAbove?'BODY_TOUCH':b.c<v?'CLOSE_BELOW':'OTHER',shape,fullStreak});
  }
  for(const b of visible.filter(x=>x.offset<0)){
   const j=indices.get(b.t);if(j===undefined)continue;
   const v=line(id,j);if(positive(v))points.push({day:b.t,price:v,phase:'BEFORE',event:role.lastR===b.t?'RESISTANCE':null,position:'OTHER',shape:candleShape(b),fullStreak:0});
  }
  points.sort((a,b)=>a.day.localeCompare(b.day));
  const last=points.filter(x=>x.day>=day).at(-1);if(!last)continue;
  out.push({id,signal,role:role.role,points,firstOpen,supportDay,failedDay,asof:last.day,lastState:last.phase,fullStreak:last.fullStreak,lastPosition:last.position,lastShape:last.shape,partial:visible.at(-1).t>last.day});
 }
 return out.sort((a,b)=>Number(b.role==='RESISTANCE_BREAK')-Number(a.role==='RESISTANCE_BREAK'));
}
