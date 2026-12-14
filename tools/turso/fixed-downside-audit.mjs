/** Fixed individual downside feature checks. Never modifies searches, ranking, DB or prior holdouts. */
import {createHash} from 'node:crypto';
import {writeFile,mkdir,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createClient} from '@libsql/client';
import {bundle} from './direction-research.mjs';
import {classifyHistory,evaluate} from './price-structure-10-20.mjs';
import {reconstructVerifiedDay} from './research-v2-eod-export.mjs';
import {compare} from './discovery-high15-conditional.mjs';
import {rrStudy,rrTests} from './fixed-risk-reward.mjs';
import {recheck,recheckTests} from './down10-existing-signal-recheck.mjs';
import {locationTests} from './reobserved-signal-price-location.mjs';
import {envStudy,envTests} from './env20-lower-risk-stability.mjs';
import {stopLineStudy,stopLineTests} from './stock-specific-stop-lines.mjs';
import {storedCandidates,patternStopStudy,patternStopTests} from './pattern-stop-context.mjs';
import {scannerPathStudy,scannerPathTests} from './scanner-continuous-path.mjs';
import {contextStudy,contextTests} from './stop-line-context-audit.mjs';

const SOURCE='48e936147d4bb560f36c62545bccae3b48aa1a185ff41b3ff81740fc7be5e3cf';
const GLOBAL='DAILY_KRX_TARGET_KOSDAQ_GLOBAL_COPY_V1';
const RULES=[
 {family:'MA',feature:'ma5_10_gap_change5',value:'1',name:'MA5_10',lower:-5,upper:-2},
 {family:'MA',feature:'ma20_40_gap_change5',value:'1',name:'MA20_40',lower:-5,upper:-2},
 {family:'PRICE',feature:'prior10_range_width',value:'4',name:'RANGE10',lower:40,upper:80},
 {family:'TECH_AMOUNT',feature:'current_amount_vs_prior10',value:'7',name:'AMOUNT10',lower:10,upper:null}];
const EXPECTED={"ma5_10_gap_change5":{"EARLY_3":[2096,241,86,20,16,0.38482653],"EARLY_5":[2093,241,111,39,16,0.05165447],"EARLY_10":[2086,240,147,57,16,-2.95712359],"LATE_3":[1298,142,44,14,9,-0.4078151],"LATE_5":[798,106,56,12,4,-2.46534719]},"ma20_40_gap_change5":{"EARLY_3":[2096,202,67,28,62,0.32348669],"EARLY_5":[2093,202,104,40,62,-0.0374755],"EARLY_10":[2086,202,134,53,61,-2.99197154],"LATE_3":[1298,121,31,17,39,-0.41681063],"LATE_5":[798,62,33,9,29,-2.53840231]},"prior10_range_width":{"EARLY_3":[2096,243,92,63,16,0.22757083],"EARLY_5":[2093,242,125,83,16,-0.0274983],"EARLY_10":[2086,240,159,104,16,-2.84507361],"LATE_3":[1298,154,56,22,9,-0.40737694],"LATE_5":[798,105,69,13,4,-2.40098926]},"current_amount_vs_prior10":{"EARLY_3":[2096,88,45,20,15,0.30494751],"EARLY_5":[2093,88,53,24,15,-0.00414605],"EARLY_10":[2086,87,65,27,15,-2.96857812],"LATE_3":[1298,54,23,10,8,-0.32125201],"LATE_5":[798,37,21,5,3,-2.53937519]}};
const DISCOVERY=['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18'],CUTOFF='2026-12-28';
const need=(v,m)=>{if(!v)throw Error(m)},sha=v=>createHash('sha256').update(v).digest('hex');
const num=x=>typeof x==='number'&&Number.isFinite(x),mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null,pct=(a,b)=>100*(a/b-1),rate=(n,d)=>d?100*n/d:null;
const med=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?(s[(s.length-1)>>1]+s[s.length>>1])/2:null};
const positive=x=>Number.isSafeInteger(x)&&x>0;
const bin=(x,edges)=>!num(x)?'UNKNOWN':String(edges.findIndex(v=>x<v)===-1?edges.length:edges.findIndex(v=>x<v));
function state(e,rule){
 const f=e.features[rule.family]?.[rule.feature];
 if(!f||f.v==='UNKNOWN')return 'UNKNOWN';
 need(num(f.raw),'RISK_RAW_FEATURE');
 const yes=f.raw>=rule.lower&&(rule.upper===null||f.raw<rule.upper);
 need(yes===(f.v===rule.value),'RISK_BIN_PARITY');
 return yes?'RISK':'OTHER';
}
function stats(a,h){
 const r=a.map(e=>e.results[h]),n=r.length,hit=r.filter(x=>x.hit15).length,down=r.filter(x=>x.down10).length,both=r.filter(x=>x.hit15&&x.down10).length;
 return {n,stocks:new Set(a.map(e=>e.code)).size,dates:new Set(a.map(e=>e.day)).size,hit15:hit,down10:down,both,down_only:down-both,positive:r.filter(x=>x.return_pct>0).length,loss:r.filter(x=>x.return_pct<0).length,flat:r.filter(x=>x.return_pct===0).length,loss_pct:rate(r.filter(x=>x.return_pct<0).length,n),hit15_pct:rate(hit,n),down10_pct:rate(down,n),mean:mean(r.map(x=>x.return_pct)),median:med(r.map(x=>x.return_pct)),mean_peak:mean(r.map(x=>x.max_pct)),mean_low:mean(r.map(x=>x.min_pct)),net_mean_cost_0_3pp: n?mean(r.map(x=>x.return_pct))-.3:null};
}
function reportOne(events,h,rule){
 const a=events.filter(e=>e.results[h]?.complete),yes=a.filter(e=>state(e,rule)==='RISK'),no=a.filter(e=>state(e,rule)==='OTHER'),unknown=a.filter(e=>state(e,rule)==='UNKNOWN'),kept=[...no,...unknown];
 need(a.length===yes.length+kept.length,'RISK_PARTITION');
 const base=stats(a,h),excluded=stats(yes,h),remaining=stats(kept,h),other=stats(no,h),u=stats(unknown,h);
 const match=k=>compare(a.map(e=>({...e,base:{market:e.market},result:{status:e.results[h][k]?'HIT':'MISS'}})),e=>state(e,rule)==='UNKNOWN'?null:state(e,rule)==='RISK').overlap;
 const m=match('down10'),hp=match('hit15');
 const diff=(x,y)=>num(x)&&num(y)?x-y:null;
 const retention=rate(remaining.hit15,base.hit15),riskReduction=diff(base.down10_pct,remaining.down10_pct),meanDelta=diff(remaining.mean,base.mean),medianDelta=diff(remaining.median,base.median);
 const incompleteReasons={};for(const e of events.filter(e=>!e.results[h]?.complete)){const k=e.results[h]?.reason??'UNSPECIFIED';incompleteReasons[k]=(incompleteReasons[k]??0)+1}
 const gate={sufficient:events.length>0&&a.length/events.length>=.9&&excluded.stocks>=30&&other.stocks>=30&&excluded.dates>=3&&m.weight>=30&&a.length>0&&unknown.length/a.length<=.1,down_reduction_ge1: num(riskReduction)&&riskReduction>=1,hit_retention_ge85:num(retention)&&retention>=85,mean_improved:num(meanDelta)&&meanDelta>0,median_improved:num(medianDelta)&&medianDelta>0,matched_risk_positive:num(m.difference_pp)&&m.difference_pp>0};
 return {feature:rule.feature,period_horizon_n:events.length,mature:a.length,not_complete:events.length-a.length,incomplete_reasons:incompleteReasons,baseline:base,excluded,remaining,known_other:other,unknown:u,down_capture_pct:rate(excluded.down10,base.down10),hit_retention_pct:retention,down_reduction_pp:riskReduction,mean_delta_pp:meanDelta,median_delta_pp:medianDelta,matched_down:m,matched_hit:hp,gate,passes_proposed_observation_gate:Object.values(gate).every(Boolean)};
}
function summarize(events,periods,horizons,patterns=true){
 const rows=[];
 for(const p of periods){
  const pool=events.filter(e=>p==='ALL'||e.period===p);
  const names=patterns?['ALL',...new Set(pool.flatMap(e=>e.signalNames))]:['ALL'];
  for(const pattern of names)for(const h of horizons){
   const a=pattern==='ALL'?pool:pool.filter(e=>e.signalNames.includes(pattern));
   rows.push({period:p,pattern,horizon:h,rules:RULES.map(rule=>reportOne(a,h,rule))});
  }
 }
 return rows;
}
function verifyFrozen(rows){
 let n=0;
 for(const x of rows.filter(x=>x.pattern==='ALL'&&x.period!=='ALL'))for(const g of x.rules){
  const v=EXPECTED[g.feature][x.period+'_'+x.horizon];
  if(!v){need(g.mature===0,'RISK_FROZEN_UNEXPECTED_MATURE');continue}
  const actual=[g.mature,g.excluded.n,g.excluded.down10,g.excluded.hit15,g.unknown.n];
  need(actual.every((v2,i)=>v2===v[i])&&Math.abs(g.remaining.mean-v[5])<1e-7,'RISK_FROZEN_REPORT_PARITY');n++;
 }
 return n;
}
async function retrospective(){
 const b=await bundle();need(sha(JSON.stringify(b))===SOURCE,'RISK_SOURCE_DIGEST');
 const rows=summarize(b.events,['ALL','EARLY','LATE'],[3,5,10]),checked=verifyFrozen(rows);
 return {status:'RETROSPECTIVE_DESCRIPTIVE_ONLY',source:SOURCE,events:b.events.length,parity_checks:checked,rows};
}
function forwardFeatures(record,base,calendar,at){
 const f={MA:{},PRICE:{},TECH_AMOUNT:{}},day=base.day,code=base.code;
 const hist=n=>classifyHistory(record.chart,day,calendar,code,at,n,'2026-10-12').bars;
 const ma=(n,o)=>{const a=hist(Math.max(21,n+o));return a?mean(a.slice(a.length-o-n,a.length-o).map(b=>b.c)):null};
 const put=(family,k,x,edges)=>f[family][k]={raw:num(x)?x:null,v:bin(x,edges)};
 for(const [a,b] of [[5,10],[20,40]]){
  const v=[ma(a,0),ma(b,0),ma(a,5),ma(b,5)];
  put('MA','ma'+a+'_'+b+'_gap_change5',v.every(num)?Math.abs(pct(v[0],v[1]))-Math.abs(pct(v[2],v[3])):null,[-5,-2,-.5,.5,2,5]);
 }
 const h=hist(21)?.slice(-11,-1);
 put('PRICE','prior10_range_width',h?pct(Math.max(...h.map(b=>b.h)),Math.min(...h.map(b=>b.l))):null,[5,10,20,40,80]);
 const i=calendar.indexOf(day),a=i>=20?calendar.slice(i-20,i+1).map(d=>at(d,code)):null;
 const valid=a?.every((x,j)=>x&&x.market===base.market&&positive(x.amount)&&(!j||Math.abs(x.open/a[j-1].close-1)<.4));
 put('TECH_AMOUNT','current_amount_vs_prior10',valid?base.amount/mean(a.slice(-11,-1).map(x=>x.amount)):null,[.5,1,1.5,2,3,5,10]);
 return f;
}
function makeResult(e,cal,at,h){
 const r=evaluate(e,cal,at,h,'NEXT_OPEN');
 if(!r.complete)return {complete:false,reason:r.reason};
 return {complete:true,return_pct:r.return_pct,max_pct:r.max_pct,min_pct:r.min_pct,hit15:r.first[15]!==null,down10:r.risk.downside_first[10]!==null};
}

// Only extend outcomes of the existing 3775 events. Never recompute or select features.
const EXTENSION_DAYS=['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11'];
const LAG_REPORT_SHA='526082f2c94ff71474a0bab018e3706e08532c41aa81bca53b85753627e3b0df';
function sameOutcome(a,r){
 if(a.complete!==r.complete)return false;
 if(!a.complete)return a.reason===r.reason;
 return Math.abs(a.return_pct-r.return_pct)<1e-8&&Math.abs(a.max_pct-r.max_pct)<1e-8&&Math.abs(a.min_pct-r.min_pct)<1e-8&&a.hit15===(r.first[15]!==null)&&a.down10===(r.risk.downside_first[10]!==null)&&a.first15===r.first[15]&&a.firstDown10===r.risk.downside_first[10];
}
function firstPerStock(events){
 const seen=new Set();
 return [...events].sort((a,b)=>a.day.localeCompare(b.day)||a.code.localeCompare(b.code)).filter(e=>{if(seen.has(e.code))return false;seen.add(e.code);return true});
}
function extendEvent(e,oldCal,newCal,at){
 const base=at(e.day,e.code);
 need(base&&base.market===e.market,'RISK_EXTENSION_ANCHOR');
 let complete=0;
 for(const h of [3,5,10,20]){
  const r=evaluate({...e,base},oldCal,at,h,'NEXT_OPEN');
  need(sameOutcome(e.results[h],r),'RISK_EXTENSION_FROZEN_PATH_PARITY');
  if(r.complete)complete++;
 }
 const results={...e.results};
 for(const h of [3,5,10]){
  const old=e.results[h],r=evaluate({...e,base},newCal,at,h,'NEXT_OPEN');
  if(old.complete)need(sameOutcome(old,r),'RISK_EXTENSION_CHANGED_OUTCOME');
  else if(old.reason!=='HORIZON_NOT_MATURE')need(!r.complete&&old.reason===r.reason,'RISK_EXTENSION_CHANGED_MISSING');
  results[h]=r.complete?{complete:true,return_pct:r.return_pct,max_pct:r.max_pct,min_pct:r.min_pct,hit15:r.first[15]!==null,down10:r.risk.downside_first[10]!==null,first15:r.first[15],firstDown10:r.risk.downside_first[10]}:{complete:false,reason:r.reason};
 }
 return {event:{...e,results},checked:complete};
}
async function extended(){
 const b=await bundle();need(sha(JSON.stringify(b))===SOURCE,'RISK_SOURCE_DIGEST');
 const original=summarize(b.events,['ALL','EARLY','LATE'],[3,5,10]),checked=verifyFrozen(original);
 // Authenticate exact previous extension report, not a new or mutable calendar.
 const bytes=await readFile('output/risk/lag/flow-entry-lag.json');
 need(sha(bytes)===LAG_REPORT_SHA,'RISK_EXTENSION_REPORT_DIGEST');
 const lag=JSON.parse(bytes);
 need(lag.schema==='BLUE_FLOW_ENTRY_LAG_V1'&&lag.source===SOURCE&&lag.frozen_outcomes_recomputed===8371&&lag.extension?.status==='ALL_10_AUDITED_DAYS'&&lag.later?.cutoff===EXTENSION_DAYS.at(-1)&&JSON.stringify(lag.extension.days.map(x=>x.day))===JSON.stringify(EXTENSION_DAYS),'RISK_EXTENSION_REPORT_SCOPE');
 const start=b.events.reduce((d,e)=>d<e.day?d:e.day,b.events[0].day);
 need(start==='2026-11-02'&&b.cutoff==='2026-11-27'&&b.calendar.at(-1)===b.cutoff,'RISK_EXTENSION_ORIGINAL_SCOPE');
 const oldDays=b.calendar.filter(d=>d>=start),days=[...oldDays,...EXTENSION_DAYS],newCal=[...b.calendar,...EXTENSION_DAYS];
 need(oldDays.length===20&&days.length===30&&newCal.every((d,i)=>!i||d>newCal[i-1]),'RISK_EXTENSION_CALENDAR');
 const proof=new Map([...b.coverage.filter(p=>p.day>=start).map(p=>[p.day,{n:p.n,sha256:p.sha256}]),...lag.extension.days.map(p=>[p.day,{n:p.rows,sha256:p.sha256}])]);
 need(proof.size===days.length&&days.every(d=>proof.has(d)&&positive(proof.get(d).n)&&/^[a-f0-9]{64}$/.test(proof.get(d).sha256)),'RISK_EXTENSION_PROOF');
 const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
 const select=async(sql,args)=>{need(/^SELECT\b/i.test(sql),'RISK_SELECT_ONLY');return (await db.execute({sql,args})).rows};
 const all=new Map(),coverage=[];
 try{
  for(const d of days){
   const a=await select('SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',[d]);
   need(a.length===1,'RISK_EXTENSION_EOD_AUDIT_MISSING');
   const raw=await select('SELECT trade_day,code,market,name,open,high,low,close,volume,amount,source FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',[d]);
   const {manifest}=reconstructVerifiedDay(d,a[0],raw),p=proof.get(d);
   need(manifest.total_rows===p.n&&manifest.data_sha256===p.sha256,'RISK_EXTENSION_EOD_HASH_CHANGED');
   const rows=new Map(raw.map(r=>[r.code,{day:d,code:r.code,market:r.market,...Object.fromEntries(['open','high','low','close','amount'].map(k=>[k,Number(r[k])]))}]));
   need(rows.size===p.n&&[...rows.values()].every(r=>['open','high','low','close','amount'].every(k=>positive(r[k]))),'RISK_EXTENSION_EOD_VALUES');
   all.set(d,rows);coverage.push({day:d,n:p.n,sha256:p.sha256});
  }
 }finally{db.close()}
 const at=(d,c)=>all.get(d)?.get(c);
 let pathChecks=0;
 const events=b.events.map(e=>{const x=extendEvent(e,b.calendar,newCal,at);pathChecks+=x.checked;return x.event});
 need(pathChecks===8371&&events.length===3775,'RISK_EXTENSION_PATH_COUNT');
 // Explicitly preserve old features and discovery membership, exclude no extra events.
 need(events.every((e,i)=>e.features===b.events[i].features&&e.day===b.events[i].day&&e.code===b.events[i].code&&e.signalNames===b.events[i].signalNames),'RISK_EXTENSION_FEATURE_CHANGED');
 const maturation=[3,5,10].map(h=>{
  const before=b.events.filter(e=>e.results[h].complete).length,after=events.filter(e=>e.results[h].complete).length;
  const newly=events.filter((e,i)=>e.results[h].complete&&!b.events[i].results[h].complete);
  need(after-before===newly.length,'RISK_EXTENSION_MATURATION');
  return {horizon:h,before,after,newly_mature:newly.length,newly_matured_rows:summarize(newly,['ALL','EARLY','LATE'],[h],false)};
 });
 const firstStockRows=[];
 for(const period of ['ALL','EARLY','LATE']){
  const pool=events.filter(e=>period==='ALL'||e.period===period);
  const first=firstPerStock(pool);
  for(const h of [3,5,10])firstStockRows.push({period,horizon:h,pattern:'ALL',selection:'FIRST_DISCOVERY_PER_STOCK_IN_PERIOD_BEFORE_MATURITY',rules:RULES.map(rule=>reportOne(first,h,rule))});
 }
 const rows=summarize(events,['ALL','EARLY','LATE'],[3,5,10]);
 return {status:'EXTENDED_RETROSPECTIVE_ONLY_NOT_HOLDOUT',source:SOURCE,events:events.length,original_cutoff:b.cutoff,cutoff:EXTENSION_DAYS.at(-1),extension_report_sha256:LAG_REPORT_SHA,parity_checks:checked,frozen_path_checks:pathChecks,coverage,maturation,first_stock_sensitivity:firstStockRows,rows};
}

function matureByCalendar(events,cal,h){
 return events.filter(e=>{const i=cal.indexOf(e.day);need(i>=0,'RISK_DISCOVERY_DAY');return i+h<cal.length});
}
function recentReport(events,cal){
 const first=firstPerStock(events),byH=[],common=matureByCalendar(events,cal,5);
 for(const h of [1,3,5]){
  const mature=matureByCalendar(events,cal,h),firstMature=matureByCalendar(first,cal,h);
  const decorate=rows=>rows.map(row=>({...row,rules:row.rules.map(g=>{
   const b=g.baseline,k=g.remaining,x=g.excluded;
   return {...g,cash_equal_initial_event_mean:b.n? k.n?k.mean*k.n/b.n:0:null,cash_equal_initial_event_net_mean:b.n?k.n?(k.mean-.3)*k.n/b.n:0:null,strict_loss_reduction_pp:b.n&&k.n?b.loss_pct-k.loss_pct:null,mean_low_improvement_pp:b.n&&k.n?k.mean_low-b.mean_low:null,excluded_close_loss_pct:x.loss_pct};
  })}));
  byH.push({horizon:h,total_events:events.length,calendar_eligible:mature.length,calendar_pending:events.length-mature.length,eligible_days:EXTENSION_DAYS.filter(d=>cal.indexOf(d)+h<cal.length),rows:decorate(summarize(mature,['RECENT'],[h])),first_stock:decorate(summarize(firstMature,['RECENT'],[h],false)),common_d5_dates:decorate(summarize(common,['RECENT'],[h],false))});
 }
 return byH;
}
async function recentInputs(){
 const b=await bundle();need(sha(JSON.stringify(b))===SOURCE,'RISK_SOURCE_DIGEST');
 const bytes=await readFile('output/risk/lag/flow-entry-lag.json');need(sha(bytes)===LAG_REPORT_SHA,'RISK_EXTENSION_REPORT_DIGEST');
 const lag=JSON.parse(bytes);
 need(lag.schema==='BLUE_FLOW_ENTRY_LAG_V1'&&lag.source===SOURCE&&lag.frozen_outcomes_recomputed===8371&&lag.extension?.status==='ALL_10_AUDITED_DAYS'&&lag.later?.cutoff==='2026-12-11'&&JSON.stringify(lag.extension.days.map(x=>x.day))===JSON.stringify(EXTENSION_DAYS),'RISK_EXTENSION_REPORT_SCOPE');
 const cal=[...b.calendar,...EXTENSION_DAYS],pins=new Map([...b.coverage.map(p=>[p.day,{n:p.n,sha256:p.sha256}]),...lag.extension.days.map(p=>[p.day,{n:p.rows,sha256:p.sha256}])]);
 need(cal.length===50&&cal.every((d,i)=>!i||d>cal[i-1])&&cal.at(-1)==='2026-12-11'&&cal.includes('2026-10-12')&&pins.size===cal.length&&cal.every(d=>positive(pins.get(d)?.n)&&/^[a-f0-9]{64}$/.test(pins.get(d)?.sha256)),'RISK_RECENT_CALENDAR_PINS');
 return {proof:{provider:'AUTHENTICATED_PRIOR_FROZEN_CALENDAR_AND_EXTENSION',source:SOURCE,extension_report_sha256:LAG_REPORT_SHA,sessions:cal},cal,pins,b};
}
async function forward(recent=false,riskReward=false,patternContext=false){
 const discovery=recent?EXTENSION_DAYS:DISCOVERY,cutoff=recent?'2026-12-11':CUTOFF,horizons=recent?[1,3,5]:[3,5],period=recent?'RECENT':'FORWARD';
 need(Date.now()>=Date.parse(cutoff+'T22:30:00+09:00'),'RISK_FORWARD_NOT_MATURE');
 const inputs=recent?await recentInputs():null;
 const proof=recent?inputs.proof:JSON.parse(await readFile('output/risk/calendar.json','utf8')),cal=proof.sessions;
 if(!recent)need(proof.provider==='XKRX_EXCHANGE_CALENDARS'&&Array.isArray(cal)&&cal[0]==='2026-10-12'&&cal.at(-1)===CUTOFF&&cal.every((d,i)=>!i||d>cal[i-1])&&DISCOVERY.every(d=>cal.includes(d))&&cal.indexOf(CUTOFF)-cal.indexOf(DISCOVERY.at(-1))===5,'RISK_FORWARD_CALENDAR');
 const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
 const select=async(sql,args)=>{need(/^SELECT\b/i.test(sql),'RISK_SELECT_ONLY');return (await db.execute({sql,args})).rows};
 const all=new Map(),coverage=[],events=[],storedLines=new Map();
 try{
  for(const d of cal.filter(d=>!recent||d>='2026-10-12')){
   const a=await select('SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',[d]);
   need(a.length===1,'RISK_EOD_AUDIT_MISSING');
   const raw=await select('SELECT trade_day,code,market,name,open,high,low,close,volume,amount,source FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',[d]);
   const {manifest}=reconstructVerifiedDay(d,a[0],raw);
   if(recent){const pin=inputs.pins.get(d);need(manifest.total_rows===pin.n&&manifest.data_sha256===pin.sha256,'RISK_RECENT_EOD_PIN_CHANGED')}
   const rows=new Map(raw.map(r=>[r.code,{day:d,code:r.code,market:r.market,...(['stop_lines','stop_context'].includes(riskReward)?{name:r.name??null}:{}),...Object.fromEntries(['open','high','low','close','amount'].map(k=>[k,Number(r[k])]))}]));
   need(rows.size===manifest.total_rows&&[...rows.values()].every(r=>['open','high','low','close','amount'].every(k=>positive(r[k]))),'RISK_EOD_VALUES');
   all.set(d,rows);coverage.push({day:d,n:rows.size,sha256:manifest.data_sha256});
  }
  const at=(d,c)=>all.get(d)?.get(c),signalProof=[];
  for(const d of discovery){
   const audit=await select('SELECT row_count,observed_stocks,signal_events,source_payload_sha256 FROM blue_research_signal_audit_v1 WHERE trade_day=?',[d]);
   need(audit.length===1,'RISK_SIGNAL_AUDIT_MISSING');
   const a=audit[0],n=Number(a.row_count),observed=Number(a.observed_stocks),ne=Number(a.signal_events);
   need(Number.isSafeInteger(n)&&n>=0&&n<=observed&&observed===all.get(d).size&&Number.isSafeInteger(ne)&&ne>=n&&ne<=30*n&&/^[a-f0-9]{64}$/.test(a.source_payload_sha256),'RISK_SIGNAL_SCOPE');
   let last='',count=0,signals=0;const hash=createHash('sha256');
   for(let offset=0;offset<=n;offset+=5){
    const page=await select('SELECT trade_day,code,close_price,signal_names,record_json,row_sha256,source_payload_sha256 FROM blue_research_signals_v1 WHERE trade_day=? ORDER BY code LIMIT ? OFFSET ?',[d,5,offset]);
    for(const row of page){
     need(row.trade_day===d&&/^[0-9A-Z]{6}$/.test(row.code)&&row.code>last&&row.source_payload_sha256===a.source_payload_sha256&&sha(row.record_json)===row.row_sha256,'RISK_SIGNAL_ROW');
     last=row.code;count++;need(count<=n,'RISK_SIGNAL_EXTRA');
     hash.update(row.record_json+'\n');
     const record=JSON.parse(row.record_json),base=at(d,row.code),names=String(row.signal_names).split(',');
     need(base&&base.close===Number(row.close_price)&&record.trade_day===d&&record.code===row.code&&record.close_price===base.close&&record.signal_names===row.signal_names&&record.run_id==='blue_market_'+d.replaceAll('-','')&&record.extras?.history_scope===GLOBAL&&record.chart?.version==='R10_CHART_V1'&&record.chart?.asof===d&&record.chart?.bars?.at(-1)?.c===base.close&&names.length>0&&names.length<=30&&names.every(s=>/^[A-Z0-9_]{2,60}$/.test(s))&&names.join(',')===[...new Set(names)].sort().join(','),'RISK_SIGNAL_RECORD');
     signals+=names.length;
     if(patternContext)storedLines.set(d+'|'+row.code,storedCandidates(record,names,base.close));
     const e={day:d,code:row.code,market:base.market,base,period,signalNames:names,features:forwardFeatures(record,base,cal,at),results:{}};
     for(const h of horizons)e.results[h]=makeResult(e,cal,at,h);
     events.push(e);
    }
    if(page.length<5)break;
   }
   need(count===n&&signals===ne&&hash.digest('hex')===a.source_payload_sha256,'RISK_SIGNAL_PAYLOAD');
   signalProof.push({day:d,observed,n,signals,sha256:a.source_payload_sha256});
  }
  if(riskReward){
   need(sha(JSON.stringify(signalProof))==='c8bd65c16fadd9151f3e47059e0c233889a3d29bacb0fa523423526a5e27432d','RR_RECENT_SIGNAL_PROOF_CHANGED');
   const b=inputs.b,original=b.events.map(e=>extendEvent(e,b.calendar,cal,at));
   const checks=original.reduce((n,x)=>n+x.checked,0);need(checks===8371,'RR_FROZEN_PATH_COUNT');
   if(riskReward==='scanner_path'){
    const raw=await readFile('output/risk/pattern-stop/report.json');need(sha(raw)==='acf102203cf2fd9a45d55778019fa4784c3326cafa756d42e5c2c99ef67feb65','SCANNER_PATH_PRIOR_SHA');
    const old=JSON.parse(raw);
    const study=scannerPathStudy([...original.map(x=>x.event),...events],cal,at,old);
    return {...study,events:b.events.length+events.length,source:SOURCE,cutoff,coverage,signal_proof:signalProof,calendar_proof:proof,frozen_path_checks:checks};
   }
   let prior=null;
   if(['location','env_stability','stop_lines','stop_context'].includes(riskReward)){
    const raw=await readFile('output/risk/recheck/report.json');need(sha(raw)==='a76a621d2d1fa05ab7f574c46f4fae5a78200c752c78e5fac9af9d7f326a7ae0','LOCATION_PRIOR_SHA');
    prior=JSON.parse(raw);need(prior.mode==='signal_recheck'&&prior.status==='EXISTING_SIGNAL_REOBSERVATION_ONLY'&&prior.events===6638&&prior.writes===0,'LOCATION_PRIOR_SCHEMA');
   }
   let study=['recheck','location','env_stability','stop_lines','stop_context'].includes(riskReward)?recheck(original.map(x=>x.event),events,cal,at,[...b.sources.map(x=>x.day),...signalProof.map(x=>x.day)],prior):rrStudy(original.map(x=>x.event),events,cal,at);
   if(['env_stability','stop_lines','stop_context'].includes(riskReward)){
    const raw=await readFile('output/risk/location/report.json');need(sha(raw)==='fe61296db085f3db140a381f01af81e3ed4c8897473fcbc1fb02411a8223b86b','ENV_RR_PRIOR_SHA');
    const old=JSON.parse(raw);need(old.mode==='signal_location'&&old.status==='EXISTING_SIGNAL_PRICE_LOCATION_OBSERVATION_ONLY'&&old.events===6638&&old.writes===0&&old.cutoff===cutoff,'ENV_RR_PRIOR_SCHEMA');
    for(const k of ['rows','first_observations','pattern_observations','prior_recheck_rows','coverage_days','missing_signal_days'])need(JSON.stringify(study[k])===JSON.stringify(old[k]),'ENV_RR_PRIOR_LOCATION_PARITY');
    if(riskReward==='stop_context'){
     const rawStop=await readFile('output/risk/stop-lines/report.json');need(sha(rawStop)==='c520c1dded42e67fe68f1ed71d5ae327cf700e9ffbcadf65ac81a41955789899','STOP_CONTEXT_PRIOR_SHA');
     const oldStop=JSON.parse(rawStop);need(oldStop.mode==='stop_lines'&&oldStop.status==='STOCK_SPECIFIC_STOP_LINES_RESEARCH_ONLY'&&oldStop.events===6638&&oldStop.writes===0&&oldStop.cutoff===cutoff,'STOP_CONTEXT_PRIOR_SCHEMA');
     let h5=null;const replay=stopLineStudy(original.map(x=>x.event),events,study,cal,at,(a,r)=>{h5={a,r}});
     const namesOff=x=>({...x,name:null}),examplesOff=x=>x.map(y=>({...y,case:namesOff(y.case)}));
     need(JSON.stringify(replay.methods)===JSON.stringify(oldStop.methods)&&JSON.stringify(replay.rows)===JSON.stringify(oldStop.rows)&&JSON.stringify(replay.repeat_detail.map(namesOff))===JSON.stringify(oldStop.repeat_detail.map(namesOff))&&JSON.stringify(examplesOff(replay.examples))===JSON.stringify(examplesOff(oldStop.examples)),'STOP_CONTEXT_PRIOR_PARITY');
     need(h5&&h5.a.length===6638&&h5.r.length===154,'STOP_CONTEXT_H5_CAPTURE');
     if(patternContext){need(storedLines.size===events.length,'PATTERN_STOP_STORED_LEDGER');study=patternStopStudy(h5.a,cal,at,storedLines);}
     else study={...contextStudy(h5.a,h5.r,cal,at),name_coverage:{repeat_n:h5.r.length,repeat_named:h5.r.filter(x=>typeof x.name==='string'&&x.name.trim()).length,all_n:h5.a.length,all_named:h5.a.filter(x=>typeof x.name==='string'&&x.name.trim()).length}};
    }else study=riskReward==='stop_lines'?stopLineStudy(original.map(x=>x.event),events,study,cal,at):envStudy(original.map(x=>x.event),events,study,cal,at);
   }
   return {...study,events:b.events.length+events.length,source:SOURCE,cutoff,coverage,signal_proof:signalProof,calendar_proof:proof,frozen_path_checks:checks,rows:study.rows};
  }
  if(recent){
   const windows=recentReport(events,cal);
   return {status:'RECENT_DATE_RETROSPECTIVE_NOT_BLIND_HOLDOUT',events:events.length,discovery,cutoff,calendar_proof:proof,coverage,signal_proof:signalProof,windows,rows:windows.flatMap(w=>w.rows),primary:'ALL_D5',limits_recent:['New discovery dates disjoint from original 11/02–26, but overlap other prior research dates and older extended outcome dates; not untouched independent holdout.','Fixed cutoff; eligible denominator determined by calendar before outcomes, missing bars remain incomplete, first stock chosen before maturity. D1/D3 secondary; common D5 dates sensitivity.','Cash return assumes equal initial event allocations and uninvested excluded allocation, not actual portfolio. Cost sensitivity 0.3pp. No automatic operational promotion.']};
  }
  return {status:'FIXED_NEW_DATE_REPLAY_NOT_LIVE_TRADING',events:events.length,discovery:DISCOVERY,cutoff:CUTOFF,calendar_proof:proof,coverage,signal_proof:signalProof,rows:summarize(events,['FORWARD'],[3,5])};
 }finally{db.close()}
}
function test(){
 const rule=RULES[0],ev=(c,x,r,hit,down)=>({code:c,day:'2026-11-02',market:'KOSPI',signalNames:['A'],features:{MA:{[rule.feature]:{raw:x,v:bin(x,[-5,-2,-.5,.5,2,5])}}},results:{5:{complete:true,return_pct:r,max_pct:hit?20:2,min_pct:down?-12:-1,hit15:hit,down10:down}}});
 need(state(ev('a',-5,0,false,false),rule)==='RISK'&&state(ev('a',-2,0,false,false),rule)==='OTHER'&&state(ev('a',-6,0,false,false),rule)==='OTHER','RISK_TEST_BIN');
 const g=reportOne([ev('a',-3,-10,false,true),ev('b',0,8,true,false),ev('c',null,-2,false,false)],5,rule);
 need(g.excluded.n===1&&g.unknown.n===1&&g.remaining.n===2&&g.remaining.mean===3&&g.remaining.median===3&&g.hit_retention_pct===100&&g.down_reduction_pp>0&&!g.passes_proposed_observation_gate,'RISK_TEST_COMPLEMENT');
 const h=reportOne([ev('a',-3,-10,true,true)],5,rule);need(h.excluded.both===1&&h.excluded.down_only===0&&h.remaining.mean===null&&h.hit_retention_pct===0,'RISK_TEST_BOTH');
 need(reportOne([],5,rule).passes_proposed_observation_gate===false,'RISK_TEST_EMPTY');
 // Known source history fixture: all OHLC agree; D+1 mutation cannot affect D0 features.
 const cal=Array.from({length:47},(_,i)=>'2026-'+String(10+Math.floor(i/28)).padStart(2,'0')+'-'+String(i%28+1).padStart(2,'0'));
 const bars=cal.map((d,i)=>({day:d,code:'000001',market:'KOSPI',open:100+i,high:103+i,low:99+i,close:101+i,amount:100}));
 const day=cal[45],base=bars[45],record={chart:{asof:day,bars:bars.slice(0,46).map(b=>({t:b.day,o:b.open,h:b.high,l:b.low,c:b.close,v:100}))}};
 const at=d=>bars[cal.indexOf(d)];
 // classifyHistory has stricter validBar checks; unknown remains safe.
 const f=forwardFeatures(record,base,cal,at);bars[46].close=9999;
 need(JSON.stringify(f)===JSON.stringify(forwardFeatures(record,base,cal,at)),'RISK_TEST_NO_FUTURE');
 need(f.TECH_AMOUNT.current_amount_vs_prior10.raw===1,'RISK_TEST_AMOUNT');
 const direct=(n,o)=>{let t=0;for(let j=45-o-n+1;j<=45-o;j++)t+=bars[j].close;return t/n};
 for(const [a,b] of [[5,10],[20,40]])need(Math.abs(f.MA['ma'+a+'_'+b+'_gap_change5'].raw-(Math.abs(pct(direct(a,0),direct(b,0)))-Math.abs(pct(direct(a,5),direct(b,5)))))<1e-10,'RISK_TEST_MA_PARITY');
 need(Math.abs(f.PRICE.prior10_range_width.raw-pct(bars[44].high,bars[35].low))<1e-10,'RISK_TEST_RANGE_PARITY');
 const e={day:'2026-11-02',code:'000001',market:'KOSPI',features:{},signalNames:['A']};
 const ds=['2026-11-02','2026-11-03','2026-11-04','2026-11-05','2026-11-06','2026-11-09','2026-11-10','2026-11-11','2026-11-12','2026-11-13','2026-11-16'];
 const by=new Map(ds.map((d,i)=>[d,{market:'KOSPI',open:100+i,close:101+i,high:103+i,low:99+i}]));
 const a=(d,c)=>by.get(d),short=ds.slice(0,5);
 e.results=Object.fromEntries([3,5,10,20].map(h=>{const r=evaluate({...e,base:a(e.day)},short,a,h,'NEXT_OPEN');return [h,r.complete?{...makeResult({...e,base:a(e.day)},short,a,h),first15:r.first[15],firstDown10:r.risk.downside_first[10]}:r]}));
 const z=extendEvent(e,short,ds,a);
 need(z.checked===1&&z.event.results[3].complete&&z.event.results[5].complete&&z.event.results[10].complete&&!z.event.results[20].complete,'RISK_TEST_EXTENSION_MATURITY');
 need(z.event.features===e.features&&e.results[5].complete===false,'RISK_TEST_EXTENSION_IMMUTABLE');
 need(firstPerStock([{...e,day:'2026-11-03'},e,{...e,code:'000002'}]).length===2&&firstPerStock([{...e,day:'2026-11-03'},e])[0].day===e.day,'RISK_TEST_FIRST_STOCK');
 const rc=EXTENSION_DAYS,rr=rc.map((day,i)=>({...ev(String(i),-3,-1,false,true),day,period:'RECENT',results:Object.fromEntries([1,3,5].map(h=>[h,i+h<rc.length?{complete:true,return_pct:-1,max_pct:0,min_pct:-11,hit15:false,down10:true}:{complete:false,reason:'HORIZON_NOT_MATURE'}]))}));
 const recent=recentReport(rr,rc);
 need(recent.map(w=>w.calendar_eligible).join(',')==='9,7,5'&&recent.map(w=>w.calendar_pending).join(',')==='1,3,5','RISK_TEST_RECENT_ELIGIBILITY');
 need(recent.every(w=>w.rows[0].rules[0].mature===w.calendar_eligible&&w.rows[0].rules[0].baseline.loss===w.calendar_eligible&&w.rows[0].rules[0].cash_equal_initial_event_mean===0),'RISK_TEST_RECENT_LOSS_CASH');
 need(recent.every(w=>w.common_d5_dates[0].rules[0].mature===5),'RISK_TEST_RECENT_COMMON_DATES');
 console.log('BLUE_FIXED_DOWNSIDE_TESTS 15');
 console.log('BLUE_FIXED_RISK_REWARD_TESTS',rrTests());
 console.log('BLUE_DOWN10_RECHECK_TESTS',recheckTests());
 console.log('BLUE_SIGNAL_LOCATION_TESTS',locationTests());
 console.log('BLUE_ENV20_RISK_STABILITY_TESTS',envTests());
 console.log('BLUE_STOCK_STOP_LINE_TESTS',stopLineTests());
 console.log('BLUE_STOP_CONTEXT_TESTS',contextTests());
 console.log('BLUE_PATTERN_STOP_TESTS',patternStopTests());
 console.log('BLUE_SCANNER_PATH_TESTS',scannerPathTests());
}
async function main(){
 const mode=process.argv.find(x=>x.startsWith('--mode='))?.slice(7);
 need(['retrospective','extended','recent','forward','risk_reward','signal_recheck','signal_location','env_stability','stop_lines','stop_context','pattern_stop_context','scanner_path'].includes(mode),'RISK_MODE');
 const r=mode==='retrospective'?await retrospective():mode==='extended'?await extended():await forward(['recent','risk_reward','signal_recheck','signal_location','env_stability','stop_lines','stop_context','pattern_stop_context','scanner_path'].includes(mode),mode==='scanner_path'?'scanner_path':['stop_context','pattern_stop_context'].includes(mode)?'stop_context':mode==='stop_lines'?'stop_lines':mode==='env_stability'?'env_stability':mode==='signal_location'?'location':mode==='signal_recheck'?'recheck':mode==='risk_reward',mode==='pattern_stop_context');
 const out={schema:'BLUE_FIXED_DOWNSIDE_V1',mode,rules:RULES,...r,writes:0,research_eligible:false,limits:['Extended mode reuses the original frozen 3775 discovery events and unchanged feature values, extends only outcome paths to Dec 11, authenticates exact prior EOD hashes and reproduces original paths. Not independent OOS. First-stock sensitivity selects earliest date before checking outcome maturity; periods overlap, no trade portfolio simulation.','Four previously examined bins only. No joint rule, ranking, threshold tuning or operational filtering. Unknown retained but not safe.','Forward dates fixed before reading new observations; current audit does not independently establish original observation timestamp, vendor adjustment, official exchange calendar, corporate actions or execution costs. Missing full day blocks report.','T+1 open through H-th close; 0.3pp sensitivity illustrative, no execution or actual fees. 15% and -10% targets may overlap.','Same day/market matching not causal; repeated stocks/overlapping paths and multiple testing, subgroup rows overlap. No independent long-period confirmation.','Observation gate proposed in advance: >=30 unique stocks each known group, >=3 excluded dates, matched weight >=30, >=90% mature, <=10% unknown, >=1pp downside reduction, >=85% upside retention, both mean and median improve and matched downside difference positive. Passing only permits consideration of further independent validation, never production promotion.']};
 await mkdir('output/risk/public',{recursive:true});if(mode==='stop_lines'){delete out.rules;out.limits=r.limits_stop;}if(['stop_context','pattern_stop_context','scanner_path'].includes(mode)){delete out.rules;out.limits=r.limits_context;}
 const raw=JSON.stringify(out);await writeFile('output/risk/public/report.json',raw,{flag:'wx'});
 console.log('BLUE_FIXED_DOWNSIDE',JSON.stringify({mode,status:r.status,events:r.events,parity_checks:r.parity_checks??null,rows:r.rows.length,report_sha256:sha(raw),writes:0,research_eligible:false}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){(async()=>{if(process.argv.includes('--test'))test();else await main()})().catch(e=>{console.error('BLUE_FIXED_DOWNSIDE_FAILED',/^[A-Z_0-9]+$/.test(e.message)?e.message:'SANITIZED');process.exitCode=1})}
