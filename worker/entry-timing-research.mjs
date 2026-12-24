// Research-only: archived D0 remains unchanged; next-open model, no production imports.
export const SAMPLE_DAYS=['2026-11-23','2026-11-30','2026-12-07','2026-12-14'];
export function measuredPath(slots,offset,h,stop=null){
 const needed=slots.slice(offset,offset+h);
 if(needed.length!==h||needed.some((s,i)=>s.offset!==offset+i+1||!s.bar))return {status:'INCOMPLETE'};
 const bars=needed.map(s=>s.bar),entry=bars[0].o;
 if(stop!==null&&entry<=stop)return {status:'OPEN_BELOW'};
 let out=bars.at(-1).c,exit=bars.length-1,stopped=false;
 for(const [i,b] of bars.entries())if(stop!==null&&b.l<stop){out=Math.min(stop,b.o);exit=i;stopped=true;break}
 const r=x=>100*(x/entry-1);
 return {status:'COMPLETE',ret:r(out),mfe:r(Math.max(...bars.map(b=>b.h))),mae:r(Math.min(...bars.map(b=>b.l))),stopped,recovery:stopped&&bars.slice(exit+1).some(b=>b.c>entry)};
}
export function observedRecross(row){
 if(!['RETOUCH_FAIL','REPEAT_FAIL','GAP_BELOW'].includes(row.state))return null;
 let prev=row.bars.at(-1),low=prev.l;
 for(const s of row.follow??[]){
  const b=s.bar;if(!b||b.blue===null)return null;
  low=Math.min(low,b.l);
  if(prev.c<=prev.blue&&b.c>b.blue)return {offset:s.offset,day:s.day,entryLow:b.l,legLow:low,crossLow:row.crossLow,upperRed:b.blue>b.green&&b.c>b.blue,blueRising:b.blue>prev.blue};
  prev=b;
 }
 return null;
}
export function describe(view){
 const events=[];
 for(const row of view.items){
  const stage=({BREAKOUT:'CROSS',WAVE_RECLAIM:'FIRST_WAVE',FIRST_RECLAIM:'FIRST_RECLAIM',REPEAT_RECLAIM:'REPEAT_RECLAIM'})[row.state];
  if(stage){const b=row.bars.at(-1),p=row.bars.at(-2);events.push({code:row.code,day:view.day,stage,offset:0,close:b.c,entryLow:b.l,crossLow:row.crossLow,legLow:null,upperRed:row.watermelon.upper_red,blueRising:b.blue>p.blue,slots:row.follow??[]})}
  const r=observedRecross(row);if(r)events.push({...r,code:row.code,stage:'POST_FAILURE_RECROSS',close:row.follow[r.offset-1].bar.c,slots:row.follow});
 }
 return events;
}
export function summarize(events){
 const groups=new Map(),seen=new Set();
 for(const e of events){
  const key=e.code+'|'+e.day+'|'+e.stage;if(seen.has(key))continue;seen.add(key);
  const near=e.crossLow==null?null:Math.max(e.entryLow,e.crossLow);
  for(const h of [5,10,15]){
   const no=measuredPath(e.slots,e.offset,h),lines={NONE:null,ENTRY_LOW:e.entryLow,CROSS_LOW:e.crossLow,NEAR:near,LEG_LOW:e.legLow};
   // Same eligible group for the no-stop, current low and near structure comparison.
   const models=Object.entries(lines).filter(([k,v])=>k==='NONE'||(v!==null&&v<=e.close)).map(([k,v])=>[k,measuredPath(e.slots,e.offset,h,v)]);
   const common=['NONE','ENTRY_LOW','CROSS_LOW','NEAR'].every(k=>models.find(([n,m])=>n===k&&m.status==='COMPLETE'));
   const add=(lane,k,m)=>{const g=e.stage+'|'+h+'|'+lane+'|'+k;if(!groups.has(g))groups.set(g,[]);if(m.status==='COMPLETE')groups.get(g).push(m)};
   add('ALL','NONE',no);
   if(common)for(const [k,m] of models)if(k!=='LEG_LOW'&&m.status==='COMPLETE')add('COMMON',k,m);
   if(no.status==='COMPLETE'&&h===5){add('CONTEXT',e.upperRed?'UPPER_RED':'UPPER_OFF',no);add('CONTEXT',e.blueRising?'BLUE_UP':'BLUE_NOT_UP',no)}
  }
 }
 const median=a=>{const x=[...a].sort((a,b)=>a-b),i=Math.floor(x.length/2);return x.length%2?x[i]:(x[i-1]+x[i])/2};
 const round=x=>Math.round(x*1000)/1000;
 return [...groups].filter(([,a])=>a.length).map(([key,a])=>({key,n:a.length,median:round(median(a.map(v=>v.ret))),mean:round(a.reduce((s,v)=>s+v.ret,0)/a.length),positive:round(100*a.filter(v=>v.ret>0).length/a.length),mfe:round(median(a.map(v=>v.mfe))),mae:round(median(a.map(v=>v.mae))),worst:round(Math.min(...a.map(v=>v.ret))),stops:a.filter(v=>v.stopped).length,afterStopRecovery:a.filter(v=>v.recovery).length}));
}
