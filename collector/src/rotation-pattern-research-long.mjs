/** Research only. Actual recorded industry rotation, never retroactive theme membership.
 * Long price-path diagnostics; no scanner/ranking/DB writes. */
const known=b=>b&&[b.open,b.high,b.low,b.close].every(x=>Number.isSafeInteger(x)&&x>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close);
const gap=(a,b)=>Math.abs(b.open/a.close-1)>=.4;
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const med=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return (s[(s.length-1)>>1]+s[s.length>>1])/2};
export const LONG_H=[20,40,60];
export const HISTORY=81;
export function asofStructure(bars){
 // Exactly 81 verified calendar bars including source day, no future pivot.
 // Diagnostic state, not the earlier full-history event/suppression algorithm.
 if(bars.length!==HISTORY||!bars.every(known)||bars.some((b,i)=>i&&gap(bars[i-1],b)))return {status:'UNKNOWN_HISTORY',rebound:'UNKNOWN',pullback:'UNKNOWN'};
 const c=bars.map(b=>b.close),i=c.length-1,piv=[];
 for(let t=4;t<=i;t++){
  const j=t-2,w=[c[j-2],c[j-1],c[j+1],c[j+2]];
  const type=w.every(x=>c[j]>x)?'H':w.every(x=>c[j]<x)?'L':null;
  if(!type)continue;
  if(piv.at(-1)?.type===type){
   const old=piv.at(-1).j;
   if(type==='H'?c[j]>c[old]:c[j]<c[old])piv[piv.length-1]={type,j};
  }else{piv.push({type,j});if(piv.length>4)piv.shift()}
 }
 const within=(n,l,h)=>n>=l&&n<=h;
 const slope=(a,b,e)=>((Math.log(c[e]/c[b])/(e-b))/(Math.log(c[a]/c[b])/(b-a)));
 const out={status:'KNOWN',rebound:'NO_MATCH',pullback:'NO_MATCH',rebound_ratio:null,pullback_ratio:null,pullback_up_down_ratio:null};
 if(piv.length>=2&&piv.at(-2).type==='H'&&piv.at(-1).type==='L'){
  const a=piv.at(-2).j,b=piv.at(-1).j;
  if(within(b-a,3,30)&&within(i-b,2,10)&&c[b]<=.95*c[a]&&c[i]>=1.03*c[b]){
   const r=slope(a,b,i);out.rebound=r>=1?'FAST':'SLOW';out.rebound_ratio=r;
  }
 }
 if(piv.length===4&&piv.map(p=>p.type).join('')==='HLHL'&&piv[3].j===i-2){
  const [a,b,e,k]=piv.map(p=>p.j);
  if(within(b-a,3,30)&&within(e-b,2,15)&&within(k-e,2,15)&&c[b]<=.95*c[a]&&c[e]>=1.03*c[b]&&c[k]<=.99*c[e]){
   const r=slope(a,b,e),pr=(Math.log(c[e]/c[k])/(k-e))/(Math.log(c[e]/c[b])/(e-b));
   out.pullback=r>=1&&pr<1&&bars[k].low>bars[b].low?'SHAPE':'OTHER';out.pullback_up_down_ratio=r;out.pullback_ratio=pr;
  }
 }
 return out;
}
export function longOutcome(path,h,bridgeStatus='OK'){
 if(path.length<h)return {status:'PENDING'};
 if(bridgeStatus!=='OK')return {status:bridgeStatus};
 const p=path.slice(0,h);
 if(!p.every(known))return {status:'MISSING'};
 if(p.some((b,i)=>i&&gap(p[i-1],b)))return {status:'SUSPICIOUS_GAP'};
 const entry=p[0].open,ret=x=>100*(x/entry-1),first=fn=>{const j=p.findIndex(fn);return j<0?null:j+1};
 const dn=first(b=>100n*BigInt(b.low)<=90n*BigInt(entry));
 const r={status:'OBSERVED',entry,peak:ret(Math.max(...p.map(b=>b.high))),low:ret(Math.min(...p.map(b=>b.low))),end:ret(p.at(-1).close)-.25,down10:dn,peak_day:p.findIndex(b=>b.high===Math.max(...p.map(q=>q.high)))+1};
 for(const target of [15,30,50]){
  const j=first(b=>100n*BigInt(b.high)>=BigInt(100+target)*BigInt(entry));
  r['hit'+target]=j;
  r['order'+target]=j===null?'NO_TARGET':dn===null||j<dn?'UP_FIRST':j===dn?'SAME_DAY':'DOWN_FIRST';
  r['prior_low'+target]=j===null?null:j===1?0:Math.min(0,ret(Math.min(...p.slice(0,j-1).map(b=>b.low))));
 }
 let advance=null,pull=null,reclaim=null,pk=null,pkday=null,trough=null,troughday=null;
 for(let j=0;j<p.length;j++){
  const c=p[j].close,d=j+1;
  if(advance===null){if(100n*BigInt(c)>=105n*BigInt(entry)){advance=d;pk=c;pkday=d}}
  else if(pull===null){
   if(c>pk){pk=c;pkday=d}
   if(100n*BigInt(c)<=95n*BigInt(pk)){pull=d;trough=c;troughday=d}
  }else if(reclaim===null){
   if(c<trough){trough=c;troughday=d}
   if(c>pk)reclaim=d;
  }
 }
 return {...r,advance,pull,reclaim,phase:advance===null?'NO_ADVANCE':pull===null?'ADVANCE_NO_PB':reclaim===null?'PB_NO_RECLAIM':'PB_RECLAIM',pull_depth:pull===null?null:100*(1-trough/pk),pull_days:pull===null?null:troughday-pkday,post_pull_peak:pull!==null&&pull<h?ret(Math.max(...p.slice(pull).map(b=>b.high))):null};
}
const id=r=>r.recorded_day+'/'+r.market+'/'+r.code;
function unique(rows){
 const m=new Map(),bad=new Set();
 for(const r of rows){const k=id(r),o=m.get(k);if(o&&(o.role!==r.role||o.source_day!==r.source_day||JSON.stringify(o.labels)!==JSON.stringify(r.labels)||JSON.stringify(o.structure)!==JSON.stringify(r.structure)||JSON.stringify(o.long)!==JSON.stringify(r.long)))bad.add(k);else if(!o)m.set(k,r)}
 return {rows:[...m].filter(([k])=>!bad.has(k)).map(([,r])=>r),conflicts:bad.size};
}
function stats(rows,h){
 const g=rows.filter(r=>r.long[h].status==='OBSERVED'),v=g.map(r=>r.long[h]),n=v.length;
 const rate=fn=>n?100*v.filter(fn).length/n:null;
 const count=s=>rows.filter(r=>r.long[h].status===s).length;
 return {n:rows.length,observed:n,stocks:new Set(g.map(r=>r.code)).size,dates:new Set(g.map(r=>r.recorded_day)).size,pending:count('PENDING'),missing:count('MISSING'),suspicious:count('SUSPICIOUS_GAP'),peak_median:med(v.map(x=>x.peak)),low_median:med(v.map(x=>x.low)),end_mean:mean(v.map(x=>x.end)),end_median:med(v.map(x=>x.end)),peak_day_median:med(v.map(x=>x.peak_day)),hit15:rate(x=>x.hit15!==null),hit30:rate(x=>x.hit30!==null),hit50:rate(x=>x.hit50!==null),up30_before_down10:rate(x=>x.order30==='UP_FIRST'),same_day30_10:v.filter(x=>x.order30==='SAME_DAY').length,down10:rate(x=>x.down10!==null),hit30_day_median:med(v.map(x=>x.hit30).filter(x=>x!==null)),prior_low30_median:med(v.map(x=>x.prior_low30).filter(x=>x!==null)),phases:Object.fromEntries(['NO_ADVANCE','ADVANCE_NO_PB','PB_NO_RECLAIM','PB_RECLAIM'].map(k=>[k,v.filter(x=>x.phase===k).length])),pull_depth_median:med(v.map(x=>x.pull_depth).filter(x=>x!==null)),pull_days_median:med(v.map(x=>x.pull_days).filter(x=>x!==null)),post_pull_peak_median:med(v.map(x=>x.post_pull_peak).filter(x=>x!==null))};
}
const tests=[['REBOUND_FAST','rebound','FAST','SLOW'],['PULLBACK_SHAPE','pullback','SHAPE','OTHER']];
export function summarizeLong(rows,delayed){
 const reports=[],matched=[],examples=[];
 for(const [cohort,source] of [['ALIGNED',rows],['DELAYED',delayed]]){
  const u=unique(source);
  for(const role of ['LEADER','FOLLOWER']){
   const a=u.rows.filter(r=>r.role===role);
   const groups=[['ALL',a],['NEW_ENTRY',unique(source.filter(r=>r.entry_type==='NEW_ENTRY'&&u.rows.some(x=>id(x)===id(r)))).rows.filter(r=>r.role===role)],['CONTINUING',unique(source.filter(r=>r.entry_type==='CONTINUING'&&u.rows.some(x=>id(x)===id(r)))).rows.filter(r=>r.role===role)],['ANY_TECH',a.filter(r=>r.labels?.length)],['NO_TECH',a.filter(r=>r.labels?.length===0)],['UNKNOWN_TECH',a.filter(r=>r.labels===null)]];
   if(cohort==='ALIGNED'){
    for(const [name,k,t,c] of tests){groups.push([name,a.filter(r=>r.structure[k]===t)],[name+'_CONTROL',a.filter(r=>r.structure[k]===c)],[name+'_NO_MATCH',a.filter(r=>r.structure[k]==='NO_MATCH')]);}
    groups.push(['UNKNOWN_HISTORY',a.filter(r=>r.structure.status!=='KNOWN')]);
   }
   for(const [group,g] of groups)for(const h of LONG_H)reports.push({cohort,role,group,h,role_conflicts:u.conflicts,...stats(g,h)});
   if(cohort==='ALIGNED'){
    for(const [name,k,t,c] of tests)for(const h of LONG_H){
     // Exact same day, market, archived industry, role. Conflicting pooled roles excluded.
     const valid=new Set(a.map(id)),cells=new Map(),seen=new Set();
     for(const r of source.filter(r=>r.role===role&&valid.has(id(r))&&r.long[h].status==='OBSERVED'&&[t,c].includes(r.structure[k]))){
      const z=r.recorded_day+'/'+r.market+'/'+r.sector_code,token=z+'/'+r.code;
      if(seen.has(token))continue;seen.add(token);
      const q=cells.get(z)??{day:r.recorded_day,a:[],b:[]};q[r.structure[k]===t?'a':'b'].push(r);cells.set(z,q);
     }
     const days=new Map(),p=new Set(),q=new Set();
     for(const cell of cells.values()){
      if(!cell.a.length||!cell.b.length)continue;
      const rate=(g,fn)=>100*mean(g.map(r=>Number(fn(r.long[h]))));
      const delta={hit30:rate(cell.a,x=>x.hit30!==null)-rate(cell.b,x=>x.hit30!==null),stable30:rate(cell.a,x=>x.order30==='UP_FIRST')-rate(cell.b,x=>x.order30==='UP_FIRST'),reclaim:rate(cell.a,x=>x.phase==='PB_RECLAIM')-rate(cell.b,x=>x.phase==='PB_RECLAIM'),end:mean(cell.a.map(r=>r.long[h].end))-mean(cell.b.map(r=>r.long[h].end))};
      const d=days.get(cell.day)??[];d.push(delta);days.set(cell.day,d);cell.a.forEach(r=>p.add(id(r)));cell.b.forEach(r=>q.add(id(r)));
     }
     const delta=key=>mean([...days.values()].map(v=>mean(v.map(x=>x[key]))));
     matched.push({role,group:name,h,days:days.size,treat:p.size,control:q.size,hit30_lift_pp:delta('hit30'),stable30_lift_pp:delta('stable30'),reclaim_lift_pp:delta('reclaim'),end_lift_pp:delta('end'),status:days.size?'DESCRIPTIVE_ONLY':'NO_MATCHED_DATES'});
    }
   }
   const mature=a.filter(r=>r.long[60].status==='OBSERVED');
   for(const [outcome,g] of [['HIT30',mature.filter(r=>r.long[60].hit30!==null)],['MISS30',mature.filter(r=>r.long[60].hit30===null)]]){
    const r=[...g].sort((x,y)=>id(x).localeCompare(id(y)))[0];
    if(r)examples.push({cohort,role,outcome,code:r.code,name:r.name??null,market:r.market,recorded_day:r.recorded_day,source_day:r.source_day,sector_code:r.sector_code,structure:r.structure,long:r.long});
   }
  }
 }
 return {status:'RESEARCH_ONLY_NOT_PROMOTABLE',primary:'actual recorded rotation, D60 gross +30 before -10, D20/40 secondary; no ranking change',reports,matched,examples,coverage:{aligned:rows.length,delayed:delayed.length,aligned_history_known:rows.filter(r=>r.structure.status==='KNOWN').length,aligned_D60_observed:unique(rows).rows.filter(r=>r.long[60].status==='OBSERVED').length},limits:['No retrospective theme mapping; delayed receipts separate, no pre-recording outcomes. Only actual archived candidates, no market-wide nonrotation control.','81-bar source-day state diagnostic; same pivot/ratio definitions as previous hypothesis, not exact full-history event extraction and 10-session suppression. No future pivot or outcome in features.','Fixed +5% close advance, -5% close pullback, close above earlier peak; gross +15/30/50, -10 order, same-day ambiguous; terminal return cost 0.25pp matches existing G157 assumption. Descriptive, not executable stop policy.','Existing audited day counts/source/hash format and receipt hash checks reused; independent EOD content hash reconstruction/vendor/corporate actions and independent OOS not certified. Repeated observations and entry groups may overlap; no inferential or promotion claim.']};
}
