/** Fixed flow timing study. No new flow requests, no production writes or rule selection. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createClient} from '@libsql/client';
import {bundle} from './direction-research.mjs';
import {loadDays} from './pre-discovery-path.mjs';
import {reconstructVerifiedDay} from './research-v2-eod-export.mjs';

const SOURCE='48e936147d4bb560f36c62545bccae3b48aa1a185ff41b3ff81740fc7be5e3cf';
const CHECKPOINT='08aa4fb6cb482a0dc8dc1257b5cd3fee63d8872476b6c23833424eef416d8c16';
const LAGS=[1,2,3,5,10],HOLDS=[3,5,10],ACTORS=['foreign_total','institution'],KINDS=['daily','rolling'];
const EXTRA=['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11'];
const need=(ok,m)=>{if(!ok)throw Error(m)},sha=x=>createHash('sha256').update(x).digest('hex');
const pct=(a,b)=>100*(a/b-1),mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
function median(a){if(!a.length)return null;const s=[...a].sort((a,b)=>a-b);return (s[(s.length-1)>>1]+s[s.length>>1])/2}
const rate=(n,d)=>d?100*n/d:null;
function barOk(b){return b&&['KOSPI','KOSDAQ'].includes(b.market)&&['open','high','low','close'].every(k=>Number.isSafeInteger(b[k])&&b[k]>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)}
export function outcome(e,cal,at,lag,h){
 const i=cal.indexOf(e.day),base=at(e.day,e.code);
 if(i<0||!barOk(base))return {complete:false,reason:'ANCHOR_BAR'};
 if(i+lag+h-1>=cal.length)return {complete:false,reason:'NOT_MATURE'};
 const path=[];let prev=base;
 for(let j=1;j<=lag+h-1;j++){
  const b=at(cal[i+j],e.code);
  if(!barOk(b)||b.market!==base.market||Math.abs(b.open/prev.close-1)>=.4)return {complete:false,reason:'MISSING_OR_DISCONTINUOUS_BAR'};
  path.push(b);prev=b;
 }
 const hold=path.slice(lag-1),p=hold[0].open,hi=Math.max(...hold.map(b=>b.high)),lo=Math.min(...hold.map(b=>b.low));
 const hit=t=>{const k=hold.findIndex(b=>100n*BigInt(b.high)>=BigInt(100+t)*BigInt(p));return k<0?null:k+1};
 const firstDown=hold.findIndex(b=>100n*BigInt(b.low)<=90n*BigInt(p));
 return {complete:true,ret:pct(hold.at(-1).close,p),peak:pct(hi,p),low:pct(lo,p),entry_vs_anchor_close:pct(p,base.close),entry_vs_immediate:pct(p,path[0].open),hit5:hit(5),hit10:hit(10),hit15:hit(15),down10:firstDown>=0,peakDay:lag+hold.findIndex(b=>b.high===hi),firstDown10:firstDown<0?null:firstDown+1};
}
function stats(rows,lag){
 const a=rows.map(x=>x.r),n=a.length,hit=t=>a.filter(r=>r['hit'+t]!==null),h15=hit(15);
 return {n,stocks:new Set(rows.map(x=>x.code)).size,dates:new Set(rows.map(x=>x.day)).size,mean:mean(a.map(r=>r.ret)),median:median(a.map(r=>r.ret)),positive_pct:rate(a.filter(r=>r.ret>0).length,n),hit5_pct:rate(hit(5).length,n),hit10_pct:rate(hit(10).length,n),hit15_pct:rate(h15.length,n),down10_pct:rate(a.filter(r=>r.down10).length,n),mean_peak:mean(a.map(r=>r.peak)),mean_low:mean(a.map(r=>r.low)),median_peak_session_after_anchor:median(a.map(r=>r.peakDay)),median_first15_session_after_anchor:median(h15.map(r=>lag+r.hit15-1)),median_first5_session_after_anchor:median(hit(5).map(r=>lag+r.hit5-1)),median_first10_session_after_anchor:median(hit(10).map(r=>lag+r.hit10-1)),median_entry_vs_anchor_close:median(a.map(r=>r.entry_vs_anchor_close)),median_entry_vs_immediate:median(a.map(r=>r.entry_vs_immediate))};
}
function matched(yes,no){
 const key=x=>x.day+'|'+x.market,groups=new Map();
 for(const [tag,rows] of [['yes',yes],['no',no]])for(const r of rows){const k=key(r);if(!groups.has(k))groups.set(k,{yes:[],no:[]});groups.get(k)[tag].push(r.r)}
 let w=0,groupsN=0,hit=0,down=0,ret=0;
 for(const g of groups.values()){
  const n=Math.min(g.yes.length,g.no.length);if(!n)continue;
  const dif=f=>mean(g.yes.map(f))-mean(g.no.map(f));w+=n;groupsN++;hit+=n*dif(r=>Number(r.hit15!==null));down+=n*dif(r=>Number(r.down10));ret+=n*dif(r=>r.ret);
 }
 return {groups:groupsN,weight:w,hit15_difference_pp:w?100*hit/w:null,down10_difference_pp:w?100*down/w:null,mean_return_difference_pp:w?ret/w:null};
}
function study(rows,cal,at,cutoff){
 const result=[];
 for(const actor of ACTORS)for(const kind of KINDS)for(const lane of ['RETROSPECTIVE_SELECTED_STOCKS','DISCOVERED_BY_ANCHOR'])for(const period of ['ALL','EARLY','LATE']){
  const pool=rows.filter(e=>e.actor===actor&&(lane!=='DISCOVERED_BY_ANCHOR'||e.known_discovery)&&(period==='ALL'||(period==='EARLY'?e.day<='2026-11-13':e.day>='2026-11-16')));
  const known=pool.filter(e=>e[kind]!=='UNKNOWN'),yes=known.filter(e=>e[kind]==='YES'),no=known.filter(e=>e[kind]==='NO');
  const comparisons=[];
  for(const h of HOLDS){
   const cache=new Map();
   const evaluated=(e,l)=>{const k=e.day+'|'+e.code+'|'+l;if(!cache.has(k))cache.set(k,outcome(e,cal,at,l,h));return cache.get(k)};
   const wrap=(e,l)=>({...e,market:at(e.day,e.code)?.market,r:evaluated(e,l)});
   const commonAll=yes.filter(e=>LAGS.every(l=>evaluated(e,l).complete));
   for(const lag of LAGS){
    const y=yes.map(e=>wrap(e,lag)),n=no.map(e=>wrap(e,lag)),valid=y.filter(e=>e.r.complete),controls=n.filter(e=>e.r.complete);
    const pair=yes.filter(e=>evaluated(e,1).complete&&evaluated(e,lag).complete);
    const base=pair.map(e=>wrap(e,1)),delay=pair.map(e=>wrap(e,lag));
    const earlier=stats(base,1),later=stats(delay,lag);
    const delta=delay.map((x,i)=>x.r.ret-base[i].r.ret);
    comparisons.push({lag,hold:h,available:stats(valid,lag),not_complete:y.length-valid.length,control:stats(controls,lag),matched:matched(valid,controls),paired_immediate:earlier,paired_delayed:later,paired_mean_delta:mean(delta),paired_median_delta:median(delta),paired_delayed_better_pct:rate(delta.filter(x=>x>0).length,delta.length),common_all_lags:stats(commonAll.map(e=>wrap(e,lag)),lag)});
   }
  }
  result.push({actor,definition:kind,lane,period,eligible_anchor_rows:pool.length,unknown:pool.length-known.length,onsets:yes.length,non_onset:no.length,comparisons});
 }
 return {cutoff,rows:result};
}
function baseline(b,cal,at){
 let checked=0;
 for(const e of b.events)for(const h of [3,5,10,20]){
  const a=e.results[h],r=outcome(e,cal,at,1,h);
  need(a.complete===r.complete,'LAG_FROZEN_MATURITY_PARITY');
  if(!a.complete)continue;
  need(Math.abs(a.return_pct-r.ret)<1e-8&&Math.abs(a.max_pct-r.peak)<1e-8&&Math.abs(a.min_pct-r.low)<1e-8&&a.hit15===(r.hit15!==null)&&a.down10===r.down10&&a.first15===r.hit15&&a.firstDown10===r.firstDown10,'LAG_FROZEN_OUTCOME_PARITY');
  checked++;
 }
 return checked;
}
async function extend(all){
 const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'}),newDays=new Map(),proof=[];
 try{
  for(const day of EXTRA){
   const a=(await db.execute({sql:'SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',args:[day]})).rows;
   need(a.length===1,'LAG_EXTENSION_AUDIT_MISSING');
   const rows=(await db.execute({sql:'SELECT trade_day,code,market,name,open,high,low,close,volume,amount,source FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',args:[day]})).rows;
   const {manifest,payload}=reconstructVerifiedDay(day,a[0],rows);
   const by=new Map(payload.toString('utf8').trim().split('\n').map(x=>{const r=JSON.parse(x);return [r.code,{market:r.market,name:r.name,...Object.fromEntries(['open','high','low','close','amount'].map(k=>[k,Number(r[k])]))}]}));
   need(by.size===manifest.total_rows&&[...by.values()].every(barOk),'LAG_EXTENSION_INVALID');
   newDays.set(day,by);proof.push({day,rows:by.size,sha256:manifest.data_sha256});
  }
  for(const [d,rows] of newDays)all.set(d,rows);
  return {status:'ALL_10_AUDITED_DAYS',days:proof};
 }catch(e){return {status:'UNAVAILABLE_OR_UNVERIFIED',verified_before_stop:proof,reason:/^[A-Z_]+$/.test(e.message)?e.message:'SANITIZED'};}
 finally{db.close()}
}
async function main(){
 const b=await bundle();need(sha(JSON.stringify(b))===SOURCE,'LAG_BUNDLE_DIGEST');
 const x=JSON.parse(await readFile('output/direction/flow-lag-anchors.json','utf8'));
 need(x.schema==='BLUE_FLOW_LAG_ANCHORS_V1'&&x.source===SOURCE&&x.checkpoint===CHECKPOINT&&Array.isArray(x.rows),'LAG_ANCHOR_SOURCE');
 const codes=new Set(b.events.map(e=>e.code)),universe=new Map(Object.entries(b.universe).map(([d,c])=>[d,new Set(c)])),seen=new Set(),first=new Map();
 for(const e of b.events)if(!first.has(e.code)||first.get(e.code)>e.day)first.set(e.code,e.day);
 for(const e of x.rows){const k=e.code+'|'+e.day+'|'+e.actor;need(!seen.has(k)&&codes.has(e.code)&&universe.get(e.day)?.has(e.code)&&e.day>='2026-11-02'&&e.day<='2026-11-26'&&ACTORS.includes(e.actor)&&KINDS.every(z=>['YES','NO','UNKNOWN'].includes(e[z]))&&e.known_discovery===(first.get(e.code)<=e.day),'LAG_ANCHOR_ROW');seen.add(k)}
 const expected=b.calendar.filter(d=>d>='2026-11-02'&&d<='2026-11-26').reduce((n,d)=>n+b.universe[d].filter(c=>codes.has(c)).length*ACTORS.length,0);
 need(seen.size===expected,'LAG_ANCHOR_COUNT');
 const all=await loadDays(b),at=(d,c)=>all.get(d)?.get(c);
 const checked=baseline(b,b.calendar,at);
 const frozen=study(x.rows,b.calendar,at,b.cutoff);
 const extension=await extend(all);
 const later=extension.status==='ALL_10_AUDITED_DAYS'?study(x.rows,[...b.calendar,...EXTRA],at,EXTRA.at(-1)):null;
 const report={schema:'BLUE_FLOW_ENTRY_LAG_V1',status:'RETROSPECTIVE_DESCRIPTIVE_ONLY',source:SOURCE,checkpoint:CHECKPOINT,frozen_outcomes_recomputed:checked,anchors:x.rows.length,lags:LAGS,holds:HOLDS,frozen,extension,later,writes:0,research_eligible:false,limits:['Flow anchors restricted to 2026-11-02..26 and stocks selected by frozen discovery cohort; retrospective selection and missing coverage, not all-market. DISCOVERED_BY_ANCHOR only requires discovery by that date, still not prospective/live.','Daily: prior net sell then current net buy. Rolling: previous five net sell and latest five net buy, first day only with previous state known. No joint signals.','Entry at T+lag open, holding H sessions including entry, same anchors compared against T+1; no T close execution or future price condition. Finalized flow publication timestamps not verified.','Original EOD hash and frozen outcomes verified; optional extra ten audited dates separately reported, independent calendar/adjusted prices/corporate actions not verified; 40% gap exclusion does not prove corporate-action parity. No costs or actual fills.','Overlapping anchors, multiple comparisons, no independent OOS; no winner ranking or promotion.']};
 await mkdir('output/direction/public',{recursive:true});const raw=JSON.stringify(report);
 await writeFile('output/direction/public/flow-entry-lag.json',raw,{flag:'wx'});
 console.log('BLUE_FLOW_ENTRY_LAG',JSON.stringify({status:report.status,anchors:report.anchors,frozen_outcomes_recomputed:checked,extension:extension.status,rows:frozen.rows.length,report_sha256:sha(raw),writes:0,research_eligible:false}));
}
function test(){
 need(/^[a-f0-9]{64}$/.test(CHECKPOINT)&&/^[a-f0-9]{64}$/.test(SOURCE),'LAG_TEST_SOURCE_PIN');
 const cal=Array.from({length:16},(_,i)=>String(i)),e={day:'0',code:'A'},at=(d,c)=>({market:'KOSPI',open:100+Number(d),close:101+Number(d),high:103+Number(d),low:99+Number(d)});
 const a=outcome(e,cal,at,1,3),b=outcome(e,cal,at,3,3);
 need(a.complete&&b.complete&&Math.abs(a.ret-pct(104,101))<1e-10&&Math.abs(b.ret-pct(106,103))<1e-10&&b.peakDay===5,'LAG_TEST_ENTRY');
 need(outcome(e,cal,at,10,10).reason==='NOT_MATURE','LAG_TEST_MATURITY');
 need(!outcome(e,cal,(d,c)=>d==='2'?null:at(d,c),3,3).complete,'LAG_TEST_WAIT_GAP');
 const r=study([{...e,actor:'institution',known_discovery:true,daily:'YES',rolling:'NO'}],cal,at,'15');
 const z=r.rows.find(x=>x.actor==='institution'&&x.definition==='daily'&&x.lane==='DISCOVERED_BY_ANCHOR'&&x.period==='ALL');
 need(z.comparisons.find(x=>x.lag===3&&x.hold===3).paired_delayed.n===1,'LAG_TEST_PAIR');
 need(z.comparisons.find(x=>x.lag===10&&x.hold===10).paired_delayed.n===0,'LAG_TEST_PAIR_MATURITY');
 console.log('BLUE_FLOW_ENTRY_LAG_TESTS 6');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){(async()=>{if(process.argv.includes('--test'))test();else await main()})().catch(e=>{console.error('BLUE_FLOW_ENTRY_LAG_FAILED',/^[A-Z_]+$/.test(e.message)?e.message:'SANITIZED');process.exitCode=1})}
