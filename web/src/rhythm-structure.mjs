import {makeLineRoles} from './line-role.mjs';
// Descriptive, exact-as-of stored-bar geometry. No recommendation, forecast, or scanner flag.
export const CORE_LINES=['ENV20_LOW','ENV20_MID','ENV20_HIGH',...([20,30,40].flatMap(n=>['LOW','HIGH'].map(s=>'BB'+n+'_'+s)))];
const MA=[5,10,40,50,60,112,224];
export const LINE_IDS=[...CORE_LINES,...MA.map(n=>'MA'+n)];
const GROUPS={FAST:[3,5,10,20],MID:[30,40,60,112,120],LONG:[224,240,448,480],ALL:[3,5,10,20,30,40,60,112,120,224,240,448,480]};
const CLOUD_IDS=[...Object.keys(GROUPS),'ICHIMOKU_CURRENT'];
const good=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const date=s=>typeof s==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const sideOf=(c,x)=>c>x?'ABOVE':c<x?'BELOW':'AT';
const median=a=>{const s=[...a].sort((x,y)=>x-y),k=Math.floor(s.length/2);return s.length?s.length%2?s[k]:(s[k-1]+s[k])/2:null};
const change=(a,b)=>100*(a/b-1);
export function validStructureBars(b,day,baseline){
 return date(day)&&good(baseline)&&Array.isArray(b)&&b.length>=1&&b.length<=5000&&b.at(-1)?.t===day&&b.at(-1)?.c===baseline&&b.every((v,i)=>v&&date(v.t)&&(!i||b[i-1].t<v.t)&&[v.o,v.h,v.l,v.c].every(good)&&v.h>=Math.max(v.o,v.l,v.c)&&v.l<=Math.min(v.o,v.h,v.c));
}
function ewm(values,alpha,min){
 let v=null,n=0;return values.map(x=>{if(!finite(x))return null;v=v===null?x:v+alpha*(x-v);return ++n>=min?v:null});
}
function momentum(b){
 const c=b.map(x=>x.c),d=c.map((x,i)=>i?x-c[i-1]:null);
 const g=ewm(d.map(x=>x===null?null:Math.max(0,x)),1/14,14),l=ewm(d.map(x=>x===null?null:Math.max(0,-x)),1/14,14);
 const r=g.map((x,i)=>x===null||l[i]===null?null:l[i]===0?(x===0?50:100):100-100/(1+x/l[i]));
 const avg=(a,n)=>a.map((_,i)=>i+1>=n&&a.slice(i-n+1,i+1).every(finite)?a.slice(i-n+1,i+1).reduce((s,v)=>s+v,0)/n:null);
 const fast=ewm(c,2/13,12),slow=ewm(c,2/27,26),macd=fast.map((x,i)=>x===null||slow[i]===null?null:x-slow[i]),signal=ewm(macd,2/10,9);
 const sk=avg(b.map((x,i)=>{if(i<13)return null;const p=b.slice(i-13,i+1),h=Math.max(...p.map(z=>z.h)),l=Math.min(...p.map(z=>z.l));return h===l?50:100*(x.c-l)/(h-l)}),3);
 const row=(a,s)=>{const x=a.at(-1),y=s.at(-1),p=a.at(-2),q=s.at(-2);return ![x,y].every(finite)?{value:null,signal:null,cross:'UNKNOWN'}:{value:x,signal:y,cross:![p,q].every(finite)?'UNKNOWN':p<=q&&x>y?'UP':p>=q&&x<y?'DOWN':'NONE'}};
 const ratio=k=>{const a=b.slice(-21).map(x=>x[k]);if(a.length!==21||!a.every(x=>finite(x)&&x>=0))return null;const mean=a.slice(0,-1).reduce((s,x)=>s+x,0)/20;return mean>0?a.at(-1)/mean:null};
 return {rsi:row(r,avg(r,9)),macd:row(macd,signal),slow:row(sk,avg(sk,3)),volumeRatio:ratio('v'),amountRatio:ratio('a')};
}
export function makeRhythmStructure(raw,day,baseline){
 if(!validStructureBars(raw,day,baseline))return null;
 // Use latest unbroken stored segment. Do not extrapolate missing long windows.
 let start=0;for(let i=1;i<raw.length;i++)if(Math.abs(raw[i].o/raw[i-1].c-1)>=.4)start=i;
 const b=raw.slice(start),c=b.map(x=>x.c),n=b.length,i=n-1;if(n<21)return null;
 const sum=[0];for(const x of c)sum.push(sum.at(-1)+x);
 const mean=(j,k)=>j+1>=k?(sum[j+1]-sum[j+1-k])/k:null;
 const mid=(j,k)=>{if(j+1<k)return null;let h=-Infinity,l=Infinity;for(let t=j-k+1;t<=j;t++){h=Math.max(h,b[t].h);l=Math.min(l,b[t].l)}return (h+l)/2};
 const values=[];const cloudRows=[];const active={SUPPORT:new Map(),RESISTANCE:new Map()};
 const last={SUPPORT:null,RESISTANCE:null},transition={SUPPORT:null,RESISTANCE:null},events=[];
 for(let j=0;j<n;j++){
  const m=mean(j,20),lv=[m===null?null:.8*m,m,m===null?null:1.2*m];
  for(const k of [20,30,40]){
   const end=j-26,a=mean(end,k);
   if(a===null){lv.push(null,null);continue}
   let q=0;for(let t=end-k+1;t<=end;t++)q+=(c[t]-a)**2;
   const sd=Math.sqrt(q/k);lv.push(a-2*sd,a+2*sd);
  }
  for(const k of MA)lv.push(mean(j,k));
  values.push(lv.map(x=>good(x)?x:null));
  const cl=Object.values(GROUPS).map(g=>{const v=g.map(k=>mean(j,k));return v.every(good)?[Math.min(...v),Math.max(...v)]:null});
  const a=mid(j-26,9),z=mid(j-26,26),w=mid(j-26,52);
  cl.push([a,z,w].every(good)?[Math.min((a+z)/2,w),Math.max((a+z)/2,w)]:null);
  cloudRows.push(cl);
  if(!j)continue;
  for(const side of ['SUPPORT','RESISTANCE']){
   const sign=side==='SUPPORT'?1:-1,prev=values[j-1],cur=values[j],reactions=[],breaks=[],clouds=[];
   for(let k=0;k<LINE_IDS.length;k++){
    const id=LINE_IDS[k],v=cur[k];
    if(active[side].has(id)&&(!good(v)||sign*(c[j]-v)<0)){active[side].delete(id);breaks.push(id)}
    if(!good(v)||!good(prev[k]))continue;
    if(sign*((sign===1?b[j-1].l:b[j-1].h)-prev[k])>0&&b[j].l<=v&&v<=b[j].h&&sign*(c[j]-v)>=0){
     reactions.push(id);if(!active[side].has(id))active[side].set(id,j);
    }
   }
   for(let k=0;k<CLOUD_IDS.length;k++){
    const a=cl[k],p=cloudRows[j-1][k];if(!a||!p)continue;
    const v=a[sign===1?1:0],u=p[sign===1?1:0];
    if(sign*((sign===1?b[j-1].l:b[j-1].h)-u)>0&&b[j].l<=v&&v<=b[j].h&&sign*(c[j]-v)>=0)clouds.push(CLOUD_IDS[k]);
   }
   const core=reactions.filter(id=>CORE_LINES.includes(id));
   if(core.length){
    const old=last[side];
    if(old&&old.ids.join(',')!==core.join(',')){
     const oldV=old.ids.length===1?cur[LINE_IDS.indexOf(old.ids[0])]:null,newV=core.length===1?cur[LINE_IDS.indexOf(core[0])]:null;
     transition[side]={fromDay:b[old.j].t,toDay:b[j].t,from:old.ids,to:core,
      oldState:old.ids.every(x=>active[side].has(x)&&active[side].get(x)<=old.j)?'INTACT':old.ids.every(x=>!active[side].has(x)||active[side].get(x)>old.j)?'BROKEN':'MIXED',
      height:good(oldV)&&good(newV)?newV>oldV?'HIGHER':newV<oldV?'LOWER':'EQUAL':'MULTIPLE'};
    }
    last[side]={j,ids:core};
   }
   if(reactions.length||breaks.length||clouds.length){events.push({day:b[j].t,side,reactions,breaks,clouds});if(events.length>8)events.shift()}
  }
 }
 const cur=values[i];const levels=LINE_IDS.flatMap((id,k)=>good(cur[k])?[{id,price:cur[k],distance:change(cur[k],baseline),slope:i>=5&&good(values[i-5][k])?change(cur[k],values[i-5][k]):null}]:[]);
 const list=side=>[...active[side]].map(([id,j])=>({id,day:b[j].t,age:i-j,price:cur[LINE_IDS.indexOf(id)]})).sort((a,z)=>Math.abs(a.price-baseline)-Math.abs(z.price-baseline));
 const cloud=CLOUD_IDS.map((id,k)=>{const v=cloudRows[i][k],p=i>=5?cloudRows[i-5][k]:null;
  if(!v)return {id,position:'UNKNOWN',low:null,high:null,width:null,change5:null};
  const width=x=>200*(x[1]-x[0])/(x[0]+x[1]);
  return {id,position:baseline>v[1]?'ABOVE':baseline<v[0]?'BELOW':'INSIDE',low:v[0],high:v[1],width:width(v),change5:p?width(v)-width(p):null};
 });
 const piv=[];for(let j=3;j<=i-3;j++){
  const q=[...c.slice(j-3,j),...c.slice(j+1,j+4)];
  const typ=q.every(x=>x<c[j])?'H':q.every(x=>x>c[j])?'L':null;if(!typ)continue;
  const p=piv.at(-1);
  if(p?.typ===typ){if(typ==='H'?c[j]>c[p.j]:c[j]<c[p.j])piv[piv.length-1]={j,typ}}
  else piv.push({j,typ});
 }
 const p=piv.at(-1);let wave=null;
 if(p){
  const hist=[];for(let k=1;k<piv.length;k++){const a=piv[k-1],z=piv[k];if(a.typ===p.typ){const dur=z.j-a.j,move=change(c[z.j],c[a.j]);hist.push({dur,move,speed:move/dur})}}
  const h=hist.slice(-5),elapsed=i-p.j,move=change(baseline,c[p.j]);wave={anchor:p.typ,day:b[p.j].t,confirmed:b[p.j+3].t,price:c[p.j],elapsed,move,speed:move/elapsed,
   history:h.length,priorDuration:median(h.map(x=>x.dur)),priorMove:median(h.map(x=>x.move)),priorSpeed:median(h.map(x=>x.speed))};
 }
 return {version:1,source:'STORED_BAR_GEOMETRY',asof:day,baseline,bars:n,segmentStart:b[0].t,levels,cloud,support:list('SUPPORT'),resistance:list('RESISTANCE'),transition,events,wave,momentum:momentum(b),lineRoles:makeLineRoles(b)};
}
const idList=(a,ids)=>Array.isArray(a)&&a.length<=ids.length&&new Set(a).size===a.length&&a.every(x=>ids.includes(x));
const nullable=x=>x===null||finite(x);
export function validRhythmStructure(x,day,base){
 if(!x||x.version!==1||x.source!=='STORED_BAR_GEOMETRY'||x.asof!==day||!date(day)||!good(base)||x.baseline!==base||!Number.isInteger(x.bars)||x.bars<21||x.bars>5000||!date(x.segmentStart)||x.segmentStart>day)return false;
 const past=d=>date(d)&&d>=x.segmentStart&&d<=day;
 if(!Array.isArray(x.levels)||!idList(x.levels.map(v=>v?.id),LINE_IDS)||!x.levels.every(v=>good(v.price)&&finite(v.distance)&&nullable(v.slope)))return false;
 for(const key of ['support','resistance']){
  const q=x[key];if(!Array.isArray(q)||!idList(q.map(v=>v?.id),LINE_IDS)||!q.every(v=>past(v.day)&&Number.isInteger(v.age)&&v.age>=0&&v.age<x.bars&&good(v.price)&&x.levels.some(l=>l.id===v.id&&l.price===v.price)))return false;
  const t=x.transition?.[key.toUpperCase()];if(t!==null&&(!t||!past(t.fromDay)||!past(t.toDay)||t.fromDay>=t.toDay||!idList(t.from,CORE_LINES)||!t.from.length||!idList(t.to,CORE_LINES)||!t.to.length||!['INTACT','BROKEN','MIXED'].includes(t.oldState)||!['HIGHER','LOWER','EQUAL','MULTIPLE'].includes(t.height)))return false;
 }
 if(!Array.isArray(x.cloud)||x.cloud.length!==CLOUD_IDS.length||!idList(x.cloud.map(v=>v?.id),CLOUD_IDS)||!x.cloud.every(v=>v.position==='UNKNOWN'?v.low===null&&v.high===null&&v.width===null&&v.change5===null:['ABOVE','BELOW','INSIDE'].includes(v.position)&&good(v.low)&&good(v.high)&&v.low<=v.high&&finite(v.width)&&v.width>=0&&nullable(v.change5)))return false;
 if(!Array.isArray(x.events)||x.events.length>8||!x.events.every((v,i)=>v&&past(v.day)&&(!i||x.events[i-1].day<=v.day)&&['SUPPORT','RESISTANCE'].includes(v.side)&&idList(v.reactions,LINE_IDS)&&idList(v.breaks,LINE_IDS)&&idList(v.clouds,CLOUD_IDS)))return false;
 const w=x.wave;if(w!==null&&(!w||!['H','L'].includes(w.anchor)||!past(w.day)||!past(w.confirmed)||w.day>=w.confirmed||!good(w.price)||!Number.isInteger(w.elapsed)||w.elapsed<3||w.elapsed>=x.bars||![w.move,w.speed].every(finite)||!Number.isInteger(w.history)||w.history<0||w.history>5||![w.priorDuration,w.priorMove,w.priorSpeed].every(nullable)))return false;
 const m=x.momentum;return !!m&&['rsi','macd','slow'].every(k=>m[k]&&nullable(m[k].value)&&nullable(m[k].signal)&&['UP','DOWN','NONE','UNKNOWN'].includes(m[k].cross))&&[m.volumeRatio,m.amountRatio].every(v=>v===null||finite(v)&&v>=0);
}
export function joinStructurePath(archive,day,base,path){
 if(!validStructureBars(archive,day,base)||!path||path.status!=='READY'||path.scope!=='structure'||path.basis!=='AUDITED_STORED_BARS_NOT_EXCHANGE_CALENDAR'||path.day!==day||path.truncated!==false||!Array.isArray(path.bars)||path.bars.length>500||!path.bars.length||path.bars[0].t!==day||!validStructureBars(path.bars,path.asof,path.bars.at(-1)?.c))return null;
 const a=archive.at(-1),z=path.bars[0];
 if(['o','h','l','c'].some(k=>a[k]!==z[k])||path.bars.some((x,i)=>i&&Math.abs(x.o/path.bars[i-1].c-1)>=.4))return null;
 const b=[...archive.slice(0,-1),{...a,...z},...path.bars.slice(1)];
 return makeRhythmStructure(b,path.asof,b.at(-1).c);
}
