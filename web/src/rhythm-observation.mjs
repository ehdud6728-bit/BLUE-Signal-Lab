import {makeRhythmStructure} from './rhythm-structure.mjs';
// Descriptive R8-style pivots on stored bars. NOT a validated forecast; no orders or filter.
function validDay(t){return typeof t==="string"&&/^20\d\d-\d\d-\d\d$/.test(t)&&Number.isFinite(Date.parse(t+"T00:00:00Z"))&&new Date(t+"T00:00:00Z").toISOString().slice(0,10)===t}

function positive(x){return typeof x==="number"&&Number.isFinite(x)&&x>0}

function validBars(b,day){return validDay(day)&&Array.isArray(b)&&b.length>0&&b.length<=5000&&b[b.length-1]?.t===day&&b.every((v,i)=>v&&validDay(v.t)&&(i===0||b[i-1].t<v.t)&&[v.o,v.h,v.l,v.c].every(positive)&&v.h>=Math.max(v.o,v.l,v.c)&&v.l<=Math.min(v.o,v.h,v.c))}

function median(a){const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2}

function makeRhythmRecord(bars,day,baseline,capturedAt,capture,allowStructure=true){
 if(!validBars(bars,day)||!positive(baseline)||bars.at(-1).c!==baseline||!["AT_ADD","RESTORED","DISPLAY"].includes(capture)||typeof capturedAt!=="string"||!Number.isFinite(Date.parse(capturedAt)))return null;
 let start=0;
 for(let i=1;i<bars.length;i++)if(Math.abs(bars[i].o/bars[i-1].c-1)>=.4)start=i;
 const b=bars.slice(start),c=b.map(v=>v.c),i=c.length-1,piv=[];
 for(let j=3;j<=i-3;j++){
  const near=[...c.slice(j-3,j),...c.slice(j+1,j+4)];
  if(near.every(x=>c[j]>x))piv.push([j,"H"]);
  else if(near.every(x=>c[j]<x))piv.push([j,"L"]);
 }
 const h=piv.findLast(([j,t])=>t==="H"&&j>=i-56)?.[0],l=piv.findLast(([j,t])=>t==="L"&&h!==undefined&&j<h&&j>=i-56)?.[0];
 const alt=[];
 for(const [j,t] of piv){
  if(l===undefined||j>l-3)break;
  const prev=alt.at(-1);
  if(prev?.[1]===t){if(t==="H"?c[j]>c[prev[0]]:c[j]<c[prev[0]])alt[alt.length-1]=[j,t]}
  else alt.push([j,t]);
 }
 const waves=[];
 for(let k=2;k<alt.length;k++){
  const [a,t]=alt[k-2],[z,u]=alt[k-1],[e,v]=alt[k];
  if(t==="L"&&u==="H"&&v==="L"&&c[a]<c[z]&&c[e]<c[z])waves.push({up:100*Math.log(c[z]/c[a])/(z-a),down:100*Math.log(c[e]/c[z])/(e-z)});
 }
 let up=null,down=null;
 if(h!==undefined&&l!==undefined&&c[h]>c[l]&&waves.length>=5){
  const w=waves.slice(-5);up=100*Math.log(c[h]/c[l])/(h-l)/median(w.map(x=>x.up));down=100*Math.log(c[i]/c[h])/(i-h)/median(w.map(x=>x.down));
 }
 // Exploratory analogue only: prior confirmed highs at the same elapsed
 // stored-bar offset and same side of high; outcomes never used to select.
 const paths=[],sampleDays=[],sampleDetails=[],elapsed=h===undefined?null:i-h;
 if(elapsed!==null&&up!==null&&down!==null){
  let nextStart=i;
  for(const [j,t] of [...piv].reverse()){
   if(t!=="H"||j>=h)continue;
   const a=j+elapsed;
   if(a+10>=nextStart||a+10>i||Math.sign(c[a]-c[j])!==Math.sign(c[i]-c[h]))continue;
   // At the analogue's own date, only pivots confirmed by that date are known.
   if(piv.some(([q,kind])=>kind==="H"&&j<q&&q<=a-3))continue;
   const path=c.slice(a,a+11).map(x=>100*(x/c[a]-1));
   paths.push(path);sampleDays.push(b[a].t);
   sampleDetails.push({day:b[a].t,highDay:b[j].t,high:c[j],close:c[a],endDay:b[a+10].t,relativeHigh:100*(c[a]/c[j]-1),ret3:path[3],ret5:path[5],ret10:path[10],path});
   nextStart=a;
   if(paths.length===5)break;
  }
 }
 const band=paths.length>=3?Array.from({length:11},(_,k)=>{const v=paths.map(p=>p[k]);return {step:k,low:Math.min(...v),mid:median(v),high:Math.max(...v)}}):[];
 const structure=allowStructure?makeRhythmStructure(b,day,baseline):null;
 return {version:2,...(structure?{structure}:{}),asof:day,baseline,capturedAt,capture,bars:b.length,source:"STORED_EOD_UNADJUSTED",waveCount:waves.length,up,down,highDay:h===undefined?null:b[h].t,high:h===undefined?null:c[h],priorLow:l===undefined?null:c[l],elapsed,sampleDays,band,sampleDetails,priorLowDay:l===undefined?null:b[l].t};
}

function validRhythmRecord(x,day,baseline){
 if(!x||![1,2].includes(x.version)||x.asof!==day||!validDay(day)||!positive(baseline)||x.baseline!==baseline||x.source!=="STORED_EOD_UNADJUSTED"||!["AT_ADD","RESTORED","DISPLAY"].includes(x.capture)||typeof x.capturedAt!=="string"||!Number.isFinite(Date.parse(x.capturedAt))||!Number.isInteger(x.bars)||x.bars<1||x.bars>5000||!Number.isInteger(x.waveCount)||x.waveCount<0||x.waveCount>x.bars)return false;
 if(!(x.up===null&&x.down===null)&&!(positive(x.up)&&Number.isFinite(x.down)))return false;
 if(x.highDay!==null&&(!validDay(x.highDay)||x.highDay>=day)||x.high!==null&&!positive(x.high)||x.priorLow!==null&&!positive(x.priorLow)||x.elapsed!==null&&(!Number.isInteger(x.elapsed)||x.elapsed<3||x.elapsed>56))return false;
 if(!Array.isArray(x.sampleDays)||x.sampleDays.length>5||new Set(x.sampleDays).size!==x.sampleDays.length||!x.sampleDays.every(t=>validDay(t)&&t<day)||!Array.isArray(x.band))return false;
 if(x.priorLowDay!==undefined&&x.priorLowDay!==null&&(!validDay(x.priorLowDay)||!x.highDay||x.priorLowDay>=x.highDay))return false;
 if(x.sampleDetails!==undefined){
  if(!Array.isArray(x.sampleDetails)||x.sampleDetails.length!==x.sampleDays.length)return false;
  if(!x.sampleDetails.every((v,i)=>v&&v.day===x.sampleDays[i]&&validDay(v.highDay)&&v.highDay<v.day&&validDay(v.endDay)&&v.endDay>v.day&&v.endDay<x.asof&&positive(v.high)&&positive(v.close)&&Number.isFinite(v.relativeHigh)&&Math.abs(v.relativeHigh-100*(v.close/v.high-1))<1e-8&&Array.isArray(v.path)&&v.path.length===11&&v.path[0]===0&&v.path.every(n=>Number.isFinite(n)&&n>-100)&&v.ret3===v.path[3]&&v.ret5===v.path[5]&&v.ret10===v.path[10]))return false;
 }
 if(x.band.length===0)return x.sampleDays.length<3;
 if(x.band.length!==11||x.sampleDays.length<3||x.up===null||x.down===null)return false;
 return x.band.every((v,i)=>v&&v.step===i&&[v.low,v.mid,v.high].every(n=>Number.isFinite(n)&&n>-100)&&v.low<=v.mid&&v.mid<=v.high&&(i!==0||v.low===0&&v.mid===0&&v.high===0));
}

function compareRhythm(record,bars,day){
 if(record?.version!==2||!validRhythmRecord(record,record?.asof,record?.baseline)||!validBars(bars,day)||day<record.asof)return null;
 const at=bars.findIndex(v=>v.t===record.asof);
 if(at<0||bars[at].c!==record.baseline)return null;
 const after=bars.slice(at);
 if(after.some((v,i)=>i>0&&Math.abs(v.o/after[i-1].c-1)>=.4))return null;
 const actual=after.slice(0,11).map((v,step)=>({step,day:v.t,ret:100*(v.c/record.baseline-1)}));
 const point=actual.at(-1),band=record.band[point.step];
 return {actual,step:after.length-1,state:!band||after.length>11?"UNAVAILABLE":point.step===0?"START":point.ret<band.low?"BELOW":point.ret>band.high?"ABOVE":"WITHIN"};
}
export {makeRhythmRecord,validRhythmRecord,compareRhythm};
