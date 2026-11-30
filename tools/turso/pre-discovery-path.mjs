/** Prior-session sequence study. Fixed features; no post-signal data used as features. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {bundle,buildReport} from './direction-research.mjs';
import {validateEodRange} from './eod-range-import.mjs';
const ROOT='output/direction',FAMILY='PRIOR_PATH';
const WINDOWS=[3,5,10,20],RET=[-20,-10,-5,-2,0,2,5,10,20],RATIO=[.5,.7,1,1.5,2,3],COUNT=[1,2,4,6,10],GAP=[-10,-5,-2,0,2,5,10];
const need=(x,m)=>{if(!x)throw Error(m)},num=x=>typeof x==='number'&&Number.isFinite(x),pct=(a,b)=>b>0?100*(a/b-1):null;
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const sign=x=>!num(x)?'UNKNOWN':x>0?'UP':x<0?'DOWN':'FLAT';
function feat(f,k,v,edges){f[k]={v:edges?(num(v)?String(edges.filter(x=>v>=x).length):'UNKNOWN'):v??'UNKNOWN',raw:edges&&num(v)?v:null}}
function validPath(e,calendar,at,n,endOffset=1){
 const end=calendar.indexOf(e.day)-endOffset+1,start=end-n;
 if(start<0||end<=start)return null;
 const p=calendar.slice(start,end).map(d=>at(d,e.code));
 if(p.length!==n||p.some((b,i)=>!b||b.market!==e.market||!['open','high','low','close','amount'].every(k=>num(b[k])&&b[k]>0)||b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close)||(i&&Math.abs(b.open/p[i-1].close-1)>=.4)))return null;
 return p
}
const hi=a=>Math.max(...a.map(b=>b.high)),lo=a=>Math.min(...a.map(b=>b.low)),avgAmount=a=>mean(a.map(b=>b.amount)),avgRange=a=>mean(a.map(b=>100*(b.high-b.low)/b.close));
function drawdown(a){let peak=a[0].close,dd=0;for(const b of a){peak=Math.max(peak,b.close);dd=Math.min(dd,pct(b.close,peak))}return dd}
function priorSignals(e,calendar,events,universe,observed,n){
 const i=calendar.indexOf(e.day),ds=calendar.slice(Math.max(0,i-n),i);
 if(ds.length!==n||ds.some(d=>!observed.has(d)||!universe.get(d)?.has(e.code)))return null;
 const matches=ds.map(d=>events.get(d+'|'+e.code)??null);
 const current=new Set(e.signalNames);
 const repeats=matches.filter(x=>x&&x.signalNames.some(p=>current.has(p))).length;
 const other=matches.filter(x=>x&&!x.signalNames.some(p=>current.has(p))).length;
 const last=matches.findLastIndex(x=>x!==null);
 return {count:matches.filter(Boolean).length,repeats,other,last:last<0?'NONE':matches[last].signalNames.some(p=>current.has(p))?'SAME_OR_OVERLAPPING':'DIFFERENT',lastOffset:last<0?'NONE':String(n-last)}
}
export function priorFeatures(e,calendar,at,events,universe,observed){
 const f={};
 for(const n of WINDOWS){
  const a=validPath(e,calendar,at,n),p=a?.at(-1),first=a?.[0],k='pre'+n+'_';
  feat(f,k+'first_open_to_last_close',a?pct(p.close,first.open):null,RET);
  feat(f,k+'close_drawdown',a?drawdown(a):null,RET);
  feat(f,k+'close_recovery_from_low',a?pct(p.close,lo(a)):null,RET);
  feat(f,k+'close_distance_to_high',a?pct(p.close,hi(a)):null,RET);
  feat(f,k+'up_close_days',a?a.slice(1).filter((x,i)=>x.close>a[i].close).length:null,COUNT);
  feat(f,k+'down_close_days',a?a.slice(1).filter((x,i)=>x.close<a[i].close).length:null,COUNT);
  const half=Math.floor(n/2),early=a?.slice(0,half),late=a?.slice(-half);
  feat(f,k+'half_amount_ratio',a?avgAmount(late)/avgAmount(early):null,RATIO);
  feat(f,k+'half_range_ratio',a&&avgRange(early)>0?avgRange(late)/avgRange(early):null,RATIO);
  feat(f,k+'high_low_transition',a?sign(hi(late)-hi(early))+'|'+sign(lo(late)-lo(early)):'UNKNOWN');
  const prior=priorSignals(e,calendar,events,universe,observed,n);
  feat(f,k+'prior_scan_days',prior?String(prior.count):'UNKNOWN');
  feat(f,k+'overlapping_signal_days',prior?String(prior.repeats):'UNKNOWN');
  feat(f,k+'different_signal_days',prior?String(prior.other):'UNKNOWN');
  feat(f,k+'last_signal_relation',prior?.last??'UNKNOWN');
  feat(f,k+'last_signal_offset',prior?.lastOffset??'UNKNOWN');
 }
 for(const offset of [1,2,3,5,10,20]){
  const a=validPath(e,calendar,at,2,offset);
  feat(f,'dminus'+offset+'_close_change',a?pct(a[1].close,a[0].close):null,RET);
  const b=validPath(e,calendar,at,1,offset)?.[0];
  feat(f,'dminus'+offset+'_candle_body',b?pct(b.close,b.open):null,RET);
  const c=validPath(e,calendar,at,4,offset);
  feat(f,'dminus'+offset+'_amount_vs_prev3',c?c[3].amount/avgAmount(c.slice(0,3)):null,RATIO);
 }
 const ma=(n,o)=>{const a=validPath(e,calendar,at,n,o);return a?mean(a.map(b=>b.close)):null};
 for(const n of [5,10,20]){
  const x=ma(n,1),y=ma(n,6),p=validPath(e,calendar,at,1)?.[0];
  feat(f,'pre_ma'+n+'_slope5',num(x)&&num(y)?pct(x,y):null,GAP);
  feat(f,'pre_price_vs_ma'+n,p&&num(x)?pct(p.close,x):null,RET);
 }
 const array=o=>{const a=[5,10,20].map(n=>ma(n,o));return !a.every(num)?'UNKNOWN':a[0]>a[1]&&a[1]>a[2]?'BULL':a[0]<a[1]&&a[1]<a[2]?'BEAR':'MIXED'};
 const before=array(6),last=array(1);
 feat(f,'pre_short_array',last);feat(f,'pre_short_transition5',before==='UNKNOWN'||last==='UNKNOWN'?'UNKNOWN':before+'>'+last);
 const a=ma(5,1),b=ma(10,1),c=ma(5,6),d=ma(10,6);
 feat(f,'pre_ma5_10_gap_change5',[a,b,c,d].every(num)?Math.abs(pct(a,b))-Math.abs(pct(c,d)):null,GAP);
 const one=priorSignals(e,calendar,events,universe,observed,1);
 feat(f,'previous_session_signal_relation',one?.last??'UNKNOWN');
 return f
}
export async function loadDays(b){
 const all=new Map();
 for(const p of b.coverage){
  const path=p.day>='2026-10-12'?join('output/global-preflight/private-eod',p.day):join('output/early-nov-gc/extra-eod',p.day);
  const m=JSON.parse(await readFile(join(path,'manifest.json'),'utf8')),payload=await readFile(join(path,'daily.jsonl'));
  const x=validateEodRange(m,payload);
  need(x.dates.length===1&&x.dates[0]===p.day&&m.data_sha256===p.sha256&&x.total===p.n,'PRIOR_SOURCE_HASH_OR_COUNT');
  const rows=new Map(x.grouped.get(p.day).map(r=>[r.code,{market:r.market,name:r.name,...Object.fromEntries(['open','high','low','close','amount'].map(k=>[k,Number(r[k])]))}]));
  need(rows.size===p.n&&rows.size===b.universe[p.day].length&&b.universe[p.day].every(c=>rows.has(c))&&[...rows.values()].every(r=>['open','high','low','close','amount'].every(k=>Number.isSafeInteger(r[k])&&r[k]>0)),'PRIOR_UNIVERSE');
  all.set(p.day,rows);
 }
 need(all.size===b.calendar.length&&b.calendar.every(d=>all.has(d)),'PRIOR_CALENDAR');return all
}
async function run(){
 const b=await bundle(),all=await loadDays(b),at=(d,c)=>all.get(d)?.get(c),events=new Map(b.events.map(e=>[e.day+'|'+e.code,e])),observed=new Set(b.sources.map(s=>s.day)),universe=new Map(Object.entries(b.universe).map(([d,a])=>[d,new Set(a)]));
 need(observed.size===19&&b.sources.every(s=>b.events.filter(e=>e.day===s.day).length===s.n),'PRIOR_SCAN_SCOPE');
 for(const e of b.events)e.features[FAMILY]=priorFeatures(e,b.calendar,at,events,universe,observed);
 const r=buildReport(b,FAMILY);
 r.limits=['All trajectory inputs exclude discovery session; last available bar D-1. Return window = D-n open to D-1 close; up/down close counts have n-1 comparisons. High/low half blocks exclude middle bar for odd n. Fixed exploratory bins; no threshold optimization or independent holdout.','Prior scan sequence known only when every earlier session is inside 19 frozen reconstructed scan days and ticker eligible on all sessions. Absence means no qualifying recorded scan row, not absence of every technical condition. 20-day scan sequence unobservable.','Exact original KRX payload hashes and cohort membership verified. Missing history or >=40% open discontinuity remains UNKNOWN; smaller corporate actions not independently excluded. Prior 112/224 daily paths and investor flow sequences not available in this input.','Next-open entry; H-th close and high/low targets; overlapping stocks/dates; same day/market matching not causal; no costs or actual fills.'];
 r.bins={return_pct:RET,ratio:RATIO,count:COUNT,gap:GAP};r.feature_scope='STRICTLY_BEFORE_DISCOVERY';
 await mkdir(join(ROOT,'public'),{recursive:true});await writeFile(join(ROOT,'public',FAMILY+'.json'),JSON.stringify(r));
 console.log('BLUE_PRIOR_PATH_REPORT',JSON.stringify({events:b.events.length,days:all.size,scan_days:observed.size,rows:r.rows.length,features:r.rows.reduce((n,x)=>n+x.features.length,0),coverage:Object.fromEntries(Object.keys(b.events[0].features[FAMILY]).map(k=>[k,b.events.filter(e=>e.features[FAMILY][k].v!=='UNKNOWN').length])),writes:0}));
}
function test(){
 const cal=Array.from({length:30},(_,i)=>'2026-01-'+String(i+1).padStart(2,'0')),day=cal.at(-1),e={day,code:'A',market:'KOSPI',signalNames:['ENV20']};
 const bars=new Map(cal.map((d,i)=>[d,{market:'KOSPI',open:100+i,high:102+i,low:99+i,close:101+i,amount:100+i}]));
 const events=new Map([[cal.at(-2)+'|A',{signalNames:['ENV20']}],[cal.at(-3)+'|A',{signalNames:['BB30']}]]),universe=new Map(cal.map(d=>[d,new Set(['A'])])),observed=new Set(cal.slice(10));
 const f=()=>priorFeatures(e,cal,(d,c)=>bars.get(d),events,universe,observed);
 const a=f();need(a.pre3_overlapping_signal_days.v==='1'&&a.pre3_different_signal_days.v==='1'&&a.previous_session_signal_relation.v==='SAME_OR_OVERLAPPING','PRIOR_TEST');
 need(a.pre20_prior_scan_days.v==='UNKNOWN'&&a.pre20_first_open_to_last_close.raw!==null,'PRIOR_TEST');
 need(a.pre3_first_open_to_last_close.raw===pct(bars.get(cal.at(-2)).close,bars.get(cal.at(-4)).open),'PRIOR_TEST');
 bars.set(day,{market:'KOSPI',open:5000,high:6000,low:1,close:5000,amount:99999});need(JSON.stringify(a)===JSON.stringify(f()),'PRIOR_LOOKAHEAD');
 bars.delete(cal.at(-3));need(f().pre3_first_open_to_last_close.v==='UNKNOWN','PRIOR_TEST');
 console.log('BLUE_PRIOR_PATH_TESTS 5');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){(async()=>{if(process.argv.includes('--test'))test();else await run()})().catch(e=>{console.error('BLUE_PRIOR_PATH_FAILED',/^[A-Z_0-9]+$/.test(e.message)?e.message:'SANITIZED');process.exitCode=1})}
