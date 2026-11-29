/** Separate early-Nov temporal replication; frozen GC rule, no optimization or DB writes. */
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadSnapshots} from './global-corrected-high15-replay.mjs';
import {validateEodRange} from './eod-range-import.mjs';
import {classifyHistory,stochastic,evaluate,stats} from './price-structure-10-20.mjs';
import {seal} from './discovery-high15-case-seal.mjs';
const DAYS=['2026-11-02','2026-11-03','2026-11-04','2026-11-05','2026-11-06','2026-11-09','2026-11-10','2026-11-11','2026-11-12','2026-11-13'];
const CUTOFF='2026-11-27',root='output/early-nov-gc',scope='DAILY_KRX_TARGET_KOSDAQ_GLOBAL_COPY_V1';
const YEARS={'2025':'2bfd93c217eb74263bc5020b23fa6debb6b02531c11eaccc2826639bc191559e','2026':'9d5fb93ca4d9d5527e5b15a10b0289e7b15be65353636cb62fd1a01d442536d8'};
const need=(x,m)=>{if(!x)throw Error(m)},sha=x=>createHash('sha256').update(x).digest('hex');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
export function gcEvidence(row,calendar,barAt,auditStart){
 const h=classifyHistory(row.chart,row.trade_day,calendar,row.code,barAt,61,auditStart);
 if(!h.bars)return {flag:'UNKNOWN',history:h.status,checked:0};
 const s=stochastic(h.bars,12,5,5);
 return {flag:s?s.gc?'YES':'NO':'UNKNOWN',history:h.status,checked:h.checked??0,k:s?.k??null,d:s?.d??null};
}

/** Predeclared exploratory structure: no post-discovery input and no optimization. */
export const GC_STRUCTURE_KEYS=Object.freeze(['prior_lower_high_and_low','prior_higher_high_and_low','prior_ma5_10_20_spread_le2','close_break_prior10_high','close_cross_ma20','amount_recovery_prior5_vs_previous5','upper_supply_room_ge8_or_absent']);
export function gcStructureFeatures(row,calendar,at,start,base){
 const f=Object.fromEntries(GC_STRUCTURE_KEYS.map(k=>[k,'UNKNOWN']));
 const set=(k,v)=>{f[k]=v?'YES':'NO'},mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
 const q=classifyHistory(row.chart,row.trade_day,calendar,row.code,at,21,start);
 if(q.bars){
  const a=q.bars,p=a.slice(0,-1),recent=p.slice(-5),old=p.slice(-10,-5);
  const hi=x=>Math.max(...x.map(b=>b.h)),lo=x=>Math.min(...x.map(b=>b.l));
  set('prior_lower_high_and_low',hi(recent)<hi(old)&&lo(recent)<lo(old));
  set('prior_higher_high_and_low',hi(recent)>hi(old)&&lo(recent)>lo(old));
  const ma=[5,10,20].map(n=>mean(p.slice(-n).map(b=>b.c)));
  set('prior_ma5_10_20_spread_le2',Math.max(...ma)/Math.min(...ma)-1<=.02);
  set('close_break_prior10_high',a.at(-1).c>hi(p.slice(-10)));
  set('close_cross_ma20',p.at(-1).c<=ma[2]&&a.at(-1).c>mean(a.slice(-20).map(b=>b.c)));
  const amounts=p.slice(-10).map(b=>at(b.t,row.code));
  if(amounts.every(b=>b&&b.market===base.market&&Number.isSafeInteger(b.amount)&&b.amount>0)){
   set('amount_recovery_prior5_vs_previous5',mean(amounts.slice(-5).map(b=>b.amount))>mean(amounts.slice(0,5).map(b=>b.amount)));
  }
 }
 // Stored daily H/L-uniform estimate; never treated as real traded-volume-at-price.
 const e=row.extras??{},ref=Number(e.supply_reference_price),rel=Number(e.supply_strength_relative_pct);
 if(e.supply_strength_method==='DAILY_HL_UNIFORM_120_V2'){
  if(e.supply_profile_status==='NO_UPPER_CONCENTRATION')set('upper_supply_room_ge8_or_absent',true);
  else if(e.supply_profile_status==='READY'&&Number.isFinite(ref)&&ref>base.close&&Number.isFinite(rel)&&rel>=25&&rel<=100&&e.supply_strength_grade===(rel>=75?'강':rel>=50?'중':'약'))set('upper_supply_room_ge8_or_absent',ref/base.close-1>=.08);
 }
 return f;
}
export function gcStructureSummary(events){
 const groups=[
  ['ALL_GC',events.filter(e=>e.flag==='YES')],
  ['BB20_LOWER_GC',events.filter(e=>e.flag==='YES'&&e.signalNames.includes('BB20_LOWER'))],
  ['BB20_LOWER_NO_GC',events.filter(e=>e.flag==='NO'&&e.signalNames.includes('BB20_LOWER'))],
  ['BB20_LOWER_UNKNOWN_GC',events.filter(e=>e.flag==='UNKNOWN'&&e.signalNames.includes('BB20_LOWER'))]
 ];
 return groups.map(([scope,a])=>({scope,baseline:stats(a),features:GC_STRUCTURE_KEYS.map(key=>{
  const yes=a.filter(e=>e.gcStructure?.[key]==='YES'),no=a.filter(e=>e.gcStructure?.[key]==='NO'),unknown=a.filter(e=>!['YES','NO'].includes(e.gcStructure?.[key]));
  const y=stats(yes),n=stats(no),u=stats(unknown),all=stats(a);
  need(y.n+n.n+u.n===all.n&&y.complete+n.complete+u.complete===all.complete&&y.targets[15].hits+n.targets[15].hits+u.targets[15].hits===all.targets[15].hits&&y.outcome_summary.loss.n+n.outcome_summary.loss.n+u.outcome_summary.loss.n===all.outcome_summary.loss.n,'EARLY_GC_STRUCTURE_RECONCILE');
  return {key,yes:y,no:n,unknown:u,small_sample:y.stocks<30||n.stocks<30||y.dates<3||n.dates<3,source:key==='upper_supply_room_ge8_or_absent'?'STORED_ESTIMATE_NOT_INDEPENDENT':'AUDITED_KRX_21_BAR'};
 })}));
}

function scannerFlag(row){
 const x=row.extras,flag=x.slow_12_5_5_gc;
 if(x.diagnostic_status!=='R08_RESEARCH_EOD')return 'UNKNOWN';
 if([true,1,'1','true','True'].includes(flag)&&x.slow_12_5_5_last_gc===row.trade_day)return 'YES';
 if([false,0,'0','false','False'].includes(flag))return 'NO';
 return 'UNKNOWN';
}
export function summarize(events){
 const yes=events.filter(x=>x.flag==='YES'),no=events.filter(x=>x.flag==='NO'),unknown=events.filter(x=>x.flag==='UNKNOWN');
 return {overall:stats(events),yes:stats(yes),no:stats(no),unknown:stats(unknown)};
}
function checkPath(e,calendar,barAt,h,r,entry){
 const days=calendar.slice(calendar.indexOf(e.day)+1,calendar.indexOf(e.day)+1+h);
 let prev=e.base.close;const path=[];
 for(const d of days){const b=barAt(d,e.code);if(!b||b.market!==e.base.market||Math.abs(b.open/prev-1)>=.4)break;path.push(b);prev=b.close}
 if(path.length!==h){need(!r.complete,'EARLY_GC_PATH_INCOMPLETE');return}
 need(r.complete,'EARLY_GC_PATH_MISSING');
 const p=entry==='NEXT_OPEN'?path[0].open:e.base.close;
 const high=Math.max(...path.map(b=>b.high)),low=Math.min(...path.map(b=>b.low));
 need(r.entry===p&&r.exit===path.at(-1).close&&Math.abs(r.max_pct-(high-p)*100/p)<1e-8&&Math.abs(r.min_pct-(low-p)*100/p)<1e-8,'EARLY_GC_EXTREMA');
 for(const t of [3,5,7,10,15,20]){
  const up=path.findIndex(b=>BigInt(b.high)*100n>=BigInt(p)*BigInt(100+t));
  const down=path.findIndex(b=>BigInt(b.low)*100n<=BigInt(p)*BigInt(100-t));
  need(r.first[t]===(up<0?null:up+1)&&r.risk.downside_first[t]===(down<0?null:down+1),'EARLY_GC_TARGET_PATH');
 }
}
async function run(){
 const plan=await read(join(root,'calendar.json')),calendar=plan.calendar,proofDays=plan.proof_days;
 need(plan.cutoff===CUTOFF&&Array.isArray(calendar)&&new Set(calendar).size===calendar.length&&calendar.every((d,i)=>!i||d>calendar[i-1])&&calendar.at(-1)===CUTOFF&&DAYS.every(d=>calendar.includes(d)),'EARLY_GC_CALENDAR');
 const start=calendar[calendar.indexOf(DAYS[0])-20];
 need(start&&JSON.stringify(proofDays)===JSON.stringify(calendar.filter(d=>d>=start)),'EARLY_GC_PROOF_DATES');
 const all=new Map(),coverage=[];
 for(const day of proofDays){
  const path=day>='2026-10-12'?join('output/global-preflight/private-eod',day):join(root,'extra-eod',day);
  const m=await read(join(path,'manifest.json')),bytes=await readFile(join(path,'daily.jsonl'));
  const q=validateEodRange(m,bytes);
  need(q.dates.length===1&&q.dates[0]===day,'EARLY_GC_EOD_DAY');
  const rows=q.grouped.get(day),byCode=new Map();
  for(const r of rows){
   const b={day,code:r.code,market:r.market,name:r.name};
   for(const k of ['open','high','low','close','amount']){b[k]=Number(r[k]);need(Number.isSafeInteger(b[k])&&b[k]>0,'EARLY_GC_EOD_VALUE')}
   byCode.set(r.code,b);
  }
  all.set(day,byCode);coverage.push({day,n:rows.length,sha256:m.data_sha256,source:m.days[0].source,origin:day>='2026-10-12'?'IMMUTABLE_TURSO_READBACK':'EXACT_KRX_RUNNER_ONLY'});
 }
 const at=(d,c)=>all.get(d)?.get(c);
 const snaps=await loadSnapshots(root,DAYS),events=[],daySources=[],parity={known:0,match:0,mismatch:0,unknown:0};
 for(const [day,s] of snaps){
  need(JSON.stringify(s.audit.source_sha256_by_year)===JSON.stringify(YEARS)&&s.manifest.history_scope===scope&&s.manifest.observed_stocks===all.get(day).size,'EARLY_GC_SCOPE');
  daySources.push({day,n:s.rows.length,observed:s.manifest.observed_stocks,payload_sha256:s.manifest.payload_sha256});
  for(const row of s.rows){
   const base=at(day,row.code);need(base&&base.close===row.close_price,'EARLY_GC_SIGNAL_EOD');
   const evidence=gcEvidence(row,calendar,at,start),stored=scannerFlag(row);
   if(evidence.flag==='UNKNOWN'||stored==='UNKNOWN')parity.unknown++;
   else{parity.known++;if(evidence.flag===stored)parity.match++;else parity.mismatch++}
   events.push({day,code:row.code,base,signalNames:row.signal_names.split(','),flag:evidence.flag,evidence,stored,gcStructure:gcStructureFeatures(row,calendar,at,start,base),chart:row.chart.bars.slice(-61)});
  }
 }
 need(events.length&&new Set(events.map(e=>e.day+':'+e.code)).size===events.length,'EARLY_GC_EMPTY_OR_DUPLICATE');
 const patterns=[...new Set(events.flatMap(e=>e.signalNames))].sort(),rows=[],privateRows=events.map(e=>({...e,windows:{},future:calendar.slice(calendar.indexOf(e.day)+1,calendar.indexOf(e.day)+21).map(d=>({day:d,bar:at(d,e.code)??null}))}));
 for(const entry of ['NEXT_OPEN','DISCOVERY_CLOSE_REFERENCE'])for(const h of [5,10,20]){
  const list=events.map((e,i)=>{const result=evaluate(e,calendar,at,h,entry);checkPath(e,calendar,at,h,result,entry);privateRows[i].windows[entry]??={};privateRows[i].windows[entry][h]=result;return {...e,result}});
  rows.push({entry,horizon:h,...summarize(list),by_pattern:patterns.map(pattern=>({pattern,...summarize(list.filter(e=>e.signalNames.includes(pattern)))})),by_market:['KOSPI','KOSDAQ'].map(market=>({market,...summarize(list.filter(e=>e.base.market===market))})),by_discovery_day:DAYS.map(day=>({day,...summarize(list.filter(e=>e.day===day))}))});
 }
 const primary=rows.find(r=>r.entry==='NEXT_OPEN'&&r.horizon===10);
 need(events.length===2099&&primary.overall.complete===2086&&primary.yes.complete===279&&primary.no.complete===1699&&primary.unknown.complete===108&&primary.yes.targets[15].hits===58&&primary.no.targets[15].hits===449,'EARLY_GC_FROZEN_BASELINE_MISMATCH');
 const structure_study={primary_horizon:10,secondary_horizon:5,entry:'NEXT_OPEN',scope:'EXPLORATORY_SAME_EARLY_PERIOD_NOT_NEW_HOLDOUT',features_fixed:GC_STRUCTURE_KEYS,rows:[5,10].map(h=>({horizon:h,groups:gcStructureSummary(events.map((e,i)=>({...e,result:privateRows[i].windows.NEXT_OPEN[h]})))})),limitations:['Same dates as GC replication; not independent evidence for these new features. No causal adjustment, multiplicity correction, or rule selection.','Prior structure and turnover exclude discovery day except explicitly named close break/cross. Upper supply is stored estimate only. No actual execution, costs or intraday sequence.']};
 const report={structure_study,schema:'BLUE_EARLY_NOV_STOCH_GC_V1',source:'PINNED_GLOBAL_SCOPE_RECONSTRUCTED_NOT_ACTUAL_DISCOVERIES',discovery_days:DAYS,cutoff:CUTOFF,cohort:events.length,rule:'Stoch 12,5,5 exact discovery day GC; 61 bars, at least 21 audited overlap; fixed before this run',audit_start:start,source_commit:'ad832658580379c20b8f605797afb10ecfcc690f',source_hashes:YEARS,day_sources:daySources,calendar_sha256:sha(JSON.stringify(calendar)),coverage,scanner_parity:parity,rows,writes:0,limitations:['Temporal replication of this rule, not guaranteed blind across all prior BLUE research. Reconstructed signals, not original live discoveries.','61-bar history partially pinned MARCAP, verified overlap at least 21; corporate actions not fully independently certified.','Repeated stock-days and overlapping windows/patterns not independent; no fees or actual execution. Incomplete horizons not counted as failures.','5-day matches initial report; 10-day primary; 20-day extension only where mature. No threshold tuning or automatic promotion.']};
 await mkdir(join(root,'public'),{recursive:true});
 await writeFile(join(root,'public','report.json'),JSON.stringify(report,null,2)+'\n');
 const sealed=seal(JSON.stringify({schema:'BLUE_EARLY_NOV_STOCH_GC_PRIVATE_V1',cutoff:CUTOFF,cases:privateRows,calendar}));
 await writeFile(join(root,'public','cases.sealed.json'),JSON.stringify(sealed)+'\n');
 console.log('BLUE_EARLY_NOV_GC_RESULT',JSON.stringify({cohort:events.length,parity,primary:rows.filter(r=>r.entry==='NEXT_OPEN').map(r=>({h:r.horizon,n:r.overall.complete,gc:r.yes.complete,no:r.no.complete,unknown:r.unknown.complete,gc_peak:r.yes.max_return,no_peak:r.no.max_return,gc_hit15:r.yes.targets[15],no_hit15:r.no.targets[15],gc_down10:r.yes.outcome_summary.downside_targets[10],no_down10:r.no.outcome_summary.downside_targets[10]})),writes:0}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error('BLUE_EARLY_NOV_GC_FAILED',/^[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
