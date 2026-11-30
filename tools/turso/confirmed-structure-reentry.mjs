/** Fixed exploratory confirmation gates, compared on paired eligible cases. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {bundle} from './direction-research.mjs';
import {loadDays} from './pre-discovery-path.mjs';
import {history,level,replay,outcome} from './structural-stop-reentry.mjs';
const ROOT='output/direction',COST=.3,METHOD='PRIOR10_LOW',need=(v,m)=>{if(!v)throw Error(m)},pct=(a,b)=>100*(a/b-1),mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null,med=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?(s[(s.length-1)>>1]+s[s.length>>1])/2:null};
const STOP=['CLOSE_BASE','TWO_CLOSES','LOWER_LOW_AMOUNT'],RE=['ANY_SIGNAL','RECLAIM','RECLAIM_MA5'],policies=STOP.flatMap(s=>RE.map(r=>({id:s+'__'+r,stop:s,reentry:r})));
const stats=a=>({n:a.length,mean:mean(a),median:med(a),positive:a.filter(x=>x>0).length,negative:a.filter(x=>x<0).length});
function features(e,cal,at,i){
 const a=history(e,cal,at,i,6);if(!a)return null;
 const b=a[5],p=a[4],ma=mean(a.slice(1).map(x=>x.close)),prevMa=mean(a.slice(0,5).map(x=>x.close));
 return {close:b.close,low:b.low,prev_close:p.close,prev_low:p.low,ma5:ma,prior_ma5:prevMa,amount_ratio:b.amount/mean(a.slice(0,5).map(x=>x.amount)),higher_low:b.low>p.low,lower_low:b.low<p.low};
}
function stopGate(f,prev,stop,rule){
 if(!f)return null;if(f.close>stop)return false;
 if(rule==='CLOSE_BASE')return true;
 if(rule==='TWO_CLOSES')return prev.close<=stop;
 return f.lower_low&&f.close<f.prev_close&&f.amount_ratio>=1;
}
function reGate(f,oldStop,rule){
 if(rule==='ANY_SIGNAL')return true;
 if(!f)return null;
 if(rule==='RECLAIM')return f.close>oldStop;
 return f.close>oldStop&&f.close>f.ma5&&f.ma5>f.prior_ma5&&f.higher_low;
}
function simulate(e,cal,at,i,h,start,stop,rule){
 const end=i+h,entry=at(cal[start],e.code).open;
 for(let j=start;j<end;j++){
  const b=at(cal[j],e.code),prev=at(cal[j-1],e.code);
  if(b.close>stop)continue;
  // Base and two-close need only prices; amount gate needs full history.
  const f=rule==='LOWER_LOW_AMOUNT'?features(e,cal,at,j):{close:b.close};
  if(rule==='TWO_CLOSES'&&j===start)continue; // both breaches must occur during holding period
  const flag=stopGate(f,prev,stop,rule);if(flag===null)return null;
  if(flag)return {entry,entry_day:cal[start],exit:at(cal[j+1],e.code).open,exit_day:cal[j+1],exit_i:j+1,trigger_day:cal[j],reason:'STOP',stop,trigger_features:features(e,cal,at,j)};
 }
 return {entry,entry_day:cal[start],exit:at(cal[end],e.code).close,exit_day:cal[end],exit_i:end,reason:'HOLD_END',stop,trigger_features:null};
}
const net=t=>pct(t.exit,t.entry)-COST;
function evaluate(e,cal,at,events,observed,universe,h,policy){
 const i=cal.indexOf(e.day),end=i+h,stop=level(e,cal,at,i,METHOD),entry=at(cal[i+1],e.code).open;
 if(stop===null||stop<=0)return {status:'UNKNOWN_LEVEL'};
 if(stop>=at(e.day,e.code).close||stop>=entry)return {status:'INVALID_ENTRY_LEVEL'};
 const first=simulate(e,cal,at,i,h,i+1,stop,policy.stop);if(!first)return {status:'UNKNOWN_STOP'};
 const n=net(first),hold=pct(at(cal[end],e.code).close,entry)-COST,result={status:'OK',first,hold,stop_only:n,combined:n,reentry_status:'NOT_STOPPED',reentry:null,rejected:0,first_rejected:null};
 if(first.reason!=='STOP')return result;
 result.reentry_status='NO_SIGNAL';
 for(let j=first.exit_i+1;j<end;j++){
  const d=cal[j];
  if(!observed.has(d)||!universe[d]?.includes(e.code)){result.reentry_status='UNOBSERVED_SCAN';result.combined=null;break}
  const next=events.get(d+'|'+e.code);if(!next)continue;
  const f=features(e,cal,at,j),gate=reGate(f,stop,policy.reentry);
  if(gate===null){result.reentry_status='UNKNOWN_GATE';result.combined=null;break}
  const ns=level(next,cal,at,j,METHOD),open=at(cal[j+1],e.code).open;
  if(ns===null||ns<=0){result.reentry_status='UNKNOWN_LEVEL';result.combined=null;break}
  if(ns>=at(d,e.code).close||ns>=open)continue;
  if(!gate){result.rejected++;result.first_rejected??={day:d,signals:next.signalNames,features:f};continue}
  const second=simulate(e,cal,at,i,h,j+1,ns,policy.stop);
  if(!second){result.reentry_status='UNKNOWN_SECOND_STOP';result.combined=null;break}
  result.reentry_status='REENTERED';result.reentry={day:d,signals:next.signalNames,features:f,trade:second,net:net(second)};
  result.combined=100*((1+n/100)*(1+net(second)/100)-1);break;
 }
 return result;
}
function summarize(rows,idx){
 const ok=rows.filter(r=>r.x[idx].status==='OK'),stop=ok.filter(r=>r.x[idx].first.reason==='STOP'),known=ok.filter(r=>r.x[idx].combined!==null);
 const pair=rows.filter(r=>r.x.every(x=>x.status==='OK'&&x.combined!==null)),pairedStop=rows.filter(r=>r.x.every(x=>x.status==='OK'));
 const base=r=>r.x[0],x=r=>r.x[idx],re=known.filter(r=>x(r).reentry_status==='REENTERED');
 return {n:rows.length,eligible:ok.length,unknown_or_invalid:rows.length-ok.length,stops:stop.length,stop_only:stats(ok.map(r=>x(r).stop_only)),hold:stats(ok.map(r=>x(r).hold)),stop_minus_hold:stats(ok.map(r=>x(r).stop_only-x(r).hold)),reentries:re.length,reentry_net:stats(re.map(r=>x(r).reentry.net)),rejected_signals:ok.reduce((s,r)=>s+x(r).rejected,0),unknown_combined:ok.length-known.length,combined:stats(known.map(r=>x(r).combined)),common_stop_n:pairedStop.length,common_stop_delta_vs_base:stats(pairedStop.map(r=>x(r).stop_only-base(r).stop_only)),common_n:pair.length,common_stocks:new Set(pair.map(r=>r.e.code)).size,common_dates:new Set(pair.map(r=>r.e.day)).size,common_combined:stats(pair.map(r=>x(r).combined)),common_base:stats(pair.map(r=>base(r).combined)),common_hold:stats(pair.map(r=>x(r).hold)),common_delta_vs_base:stats(pair.map(r=>x(r).combined-base(r).combined)),common_delta_vs_hold:stats(pair.map(r=>x(r).combined-x(r).hold)),small_sample:new Set(pair.map(r=>r.e.code)).size<30||new Set(pair.map(r=>r.e.day)).size<3};
}
function examples(rows,idx,cal,at,h){
 if(idx===0)return [];
 const pool=rows.filter(r=>r.x.every(x=>x.status==='OK'&&x.combined!==null));
 const delta=r=>r.x[idx].combined-r.x[0].combined,changed=pool.filter(r=>Math.abs(delta(r))>1e-8);
 const out=[];
 for(const sign of [1,-1]){
  const a=changed.filter(r=>delta(r)*sign>0).sort((a,b)=>delta(a)-delta(b)||a.e.day.localeCompare(b.e.day)||a.e.code.localeCompare(b.e.code));
  if(!a.length)continue;
  const r=a[Math.floor((a.length-1)/2)],e=r.e,i=cal.indexOf(e.day);
  out.push({period:e.period,horizon:h,policy:policies[idx].id,category:sign>0?'IMPROVED':'WORSENED',category_n:a.length,code:e.code,name:at(e.day,e.code).name||null,day:e.day,market:e.market,market_trend:e.features.CONTEXT_FLOW.market_trend.v,signals:e.signalNames,outcome:r.o,baseline:r.x[0],candidate:r.x[idx],delta_pct:delta(r),price_path:cal.slice(Math.max(0,i-10),i+h+1).map(day=>{const b=at(day,e.code);return b?{day,open:b.open,high:b.high,low:b.low,close:b.close,amount:b.amount}:null})});
 }
 return out;
}
async function run(){
 const b=await bundle(),all=await loadDays(b),cal=b.calendar,at=(d,c)=>all.get(d)?.get(c),events=new Map(b.events.map(e=>[e.day+'|'+e.code,e])),observed=new Set(b.sources.map(s=>s.day)),rows=[],cases=[],parity={checked:0};
 need(observed.size===19&&b.sources.every(s=>b.events.filter(e=>e.day===s.day).length===s.n),'CONFIRM_SCAN_SCOPE');
 for(const period of ['EARLY','LATE'])for(const h of [5,10]){
  const a=b.events.filter(e=>e.period===period&&e.results[h].complete).map(e=>{
   const o=outcome(e,h,cal,at),x=policies.map(p=>evaluate(e,cal,at,events,observed,b.universe,h,p)),old=replay(e,cal,at,events,observed,b.universe,h,METHOD,'CLOSE_NEXT_OPEN'),base=x[0];
   need(base.status===old.status,'CONFIRM_BASE_STATUS');
   if(base.status==='OK'){
    need(Math.abs(base.stop_only-old.stop_only)<1e-8&&(base.combined===null&&old.combined===null||typeof base.combined==='number'&&typeof old.combined==='number'&&Math.abs(base.combined-old.combined)<1e-8),'CONFIRM_BASE_PARITY');
   }
   parity.checked++;return {e,o,x};
  });
  if(!a.length)continue;
  for(let idx=0;idx<policies.length;idx++)cases.push(...examples(a,idx,cal,at,h));
  for(const pattern of ['ALL',...new Set(a.flatMap(r=>r.e.signalNames))])for(const regime of ['ALL','DOWN','UP','MIXED','UNKNOWN']){
   const g=a.filter(r=>(pattern==='ALL'||r.e.signalNames.includes(pattern))&&(regime==='ALL'||r.e.features.CONTEXT_FLOW.market_trend.v===regime));if(!g.length)continue;
   for(let idx=0;idx<policies.length;idx++)rows.push({period,horizon:h,pattern,regime,policy:policies[idx].id,...summarize(g,idx)});
  }
 }
 const report={schema:'BLUE_CONFIRMED_STRUCTURE_REENTRY_V1',source_digest:createHash('sha256').update(JSON.stringify(b)).digest('hex'),cutoff:b.cutoff,source_events:b.events.length,source:'FROZEN_CORRECTED_REPLAY_NOT_LIVE_DISCOVERIES',policies,method:METHOD,parity,cost_pct_per_round_trip:COST,rows,cases,writes:0,limits:['Exploratory fixed hypotheses, same reused period; not independent validation. Original prior10 low less 0.5% fixed from signal day. Base stop at close breach then next open; two closes below support during holding, or breach with lower low/lower close and amount >= preceding five-day mean. No intraday order inference.','Reentry only after a later observed existing signal, next open if new stop remains below signal close and entry. Reclaim old stop or reclaim plus higher low, close above rising MA5. One reentry; common terminal day; no new discovery rule. Unknown scan or required features censored, never false.','Paired all-nine-known cohort used for comparisons; selection and missingness can affect results. Also show each policy eligible and stop-only common cohort. Costs assumed 0.3pp per round trip; gap risk, no actual executions; overlapping stocks/dates.','Cases chosen near median change separately for improvement/deterioration for each nonbase policy; name only if audited source has it, otherwise code. No full raw stock export, DB writes, promotion or deploy.']};
 await mkdir(join(ROOT,'public'),{recursive:true});await writeFile(join(ROOT,'public','CONFIRMED_STRUCTURE_REENTRY.json'),JSON.stringify(report));
 console.log('BLUE_CONFIRMED_STRUCTURE_REENTRY',JSON.stringify({events:b.events.length,rows:rows.length,cases:cases.length,parity:parity.checked,days:all.size,writes:0}));
}
function test(){
 const f={close:90,prev_close:95,lower_low:true,amount_ratio:1.2,ma5:89,prior_ma5:88,higher_low:true};
 need(stopGate(f,{close:91},92,'CLOSE_BASE')===true,'CONFIRM_TEST_BASE');
 need(stopGate(f,{close:93},92,'TWO_CLOSES')===false&&stopGate(f,{close:91},92,'TWO_CLOSES')===true,'CONFIRM_TEST_TWO');
 need(stopGate(f,{close:91},92,'LOWER_LOW_AMOUNT')===true&&stopGate({...f,amount_ratio:.8},{close:91},92,'LOWER_LOW_AMOUNT')===false,'CONFIRM_TEST_AMOUNT');
 need(reGate(f,85,'RECLAIM_MA5')===true&&reGate({...f,ma5:91},85,'RECLAIM_MA5')===false&&reGate(f,91,'RECLAIM')===false,'CONFIRM_TEST_RE');
 need(reGate(null,85,'RECLAIM')===null&&reGate(null,85,'ANY_SIGNAL')===true,'CONFIRM_TEST_UNKNOWN');
 const cal=['a','b','c','d','e'],bars=[100,89,91,88,100].map((close,i)=>({close,open:i===4?80:100,low:close-1,high:101,amount:100,market:'KOSPI'})),e={code:'A',market:'KOSPI'},at=d=>bars[cal.indexOf(d)];
 need(simulate(e,cal,at,0,4,1,92,'CLOSE_BASE').exit_day==='c'&&simulate(e,cal,at,0,4,1,92,'TWO_CLOSES').exit_day==='d','CONFIRM_TEST_DELAY');
 need(simulate(e,cal,at,0,4,1,92,'LOWER_LOW_AMOUNT')===null,'CONFIRM_TEST_HISTORY');
 console.log('BLUE_CONFIRMED_STRUCTURE_TESTS 7');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)(async()=>{if(process.argv.includes('--test'))test();else await run()})().catch(e=>{console.error('BLUE_CONFIRMED_STRUCTURE_FAILED',JSON.stringify({kind:e.name,reason:/^[A-Z_0-9]+$/.test(e.message)?e.message:'SANITIZED',frames:String(e.stack??'').split('\n').map(l=>l.match(/(?:confirmed-structure-reentry|structural-stop-reentry|pre-discovery-path|direction-research)\.mjs:\d+:\d+/)?.[0]).filter(Boolean).slice(0,6)}));process.exitCode=1});
