/** G157 RESEARCH_ONLY: immutable recorded rotation receipts, no writes. */
import {createClient} from '@libsql/client';
import {decodeSnapshot} from './rotation-outcomes.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {asofStructure,longOutcome,summarizeLong,LONG_H,HISTORY} from './rotation-pattern-research-long.mjs';
const ok=(v,c)=>{if(!v)throw Error(c)};
const day=s=>typeof s==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const kst=t=>new Date(t.getTime()+32400000).toISOString().slice(0,10);
const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const integer=x=>x!==null&&x!==undefined&&/^\d+$/.test(String(x))&&Number.isSafeInteger(Number(x))?Number(x):null;
const round=x=>Math.round(x*10000)/10000;
const horizons=[3,5,10,15,20];
const baseNames=new Set(['ENV20','ENV40','ENV20_LOWER_TOUCH','BB30_LOWER_RECLAIM',...[20,30,40].flatMap(n=>['','_ALT','_LOWER','_LOWER_ALT'].map(s=>'BB'+n+s))]);
const barKey=(d,m,c)=>d+'/'+m+'/'+c;
const groupKey=r=>r.recorded_day+'/'+r.market+'/'+r.sector_code;
const knownBar=b=>b&&[b.open,b.high,b.low,b.close].every(x=>Number.isSafeInteger(x)&&x>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close);
export function pathOutcome(path,h){
 if(path.length<h)return {status:'PENDING'};
 const p=path.slice(0,h);
 if(!p.every(knownBar))return {status:'MISSING'};
 if(p.some((b,i)=>i>0&&Math.abs(b.open/p[i-1].close-1)>=.4))return {status:'SUSPICIOUS_GAP'};
 const entry=p[0].open;
 // Same G155 next-open basis: 0.25 percentage point cost, gross target 15.25%.
 const hit=b=>10000*b.high>=11525*entry,drop=b=>100*b.low<95*entry;
 const hitDay=p.findIndex(hit),dropDay=p.findIndex(drop);
 let state='MISS';
 if(hitDay>=0)state=dropDay<0||dropDay>hitDay?'STABLE':dropDay===hitDay?'AMBIGUOUS':'AFTER_DROP';
 return {status:'OBSERVED',state,peak:round(100*(Math.max(...p.map(b=>b.high))/entry-1)-.25),low:round(100*(Math.min(...p.map(b=>b.low))/entry-1)),end:round(100*(p.at(-1).close/entry-1)-.25),hitDay:hitDay<0?null:hitDay+1};
}
export function candle(b){
 if(!knownBar(b))return null;
 const {open:o,high:h,low:l,close:c}=b,s=h-l,body=Math.abs(c-o),lower=Math.min(o,c)-l,upper=h-Math.max(o,c);
 if(!s)return 'FLAT';
 if(body*10<=s)return 'DOJI';
 if(lower*5>=s*3&&upper*20<=s*3)return 'LOWER_WICK';
 if(upper*5>=s*3&&lower*20<=s*3)return 'UPPER_WICK';
 if(body*10>=s*7)return c>o?'LONG_BULL':'LONG_BEAR';
 return c>o?'BULL':'BEAR';
}
export function labelPatterns(signals,bar,prior){
 if(!Array.isArray(signals)||signals.some(x=>!baseNames.has(x))||new Set(signals).size!==signals.length||!knownBar(bar))return null;
 const labels=[...signals],shape=candle(bar);
 for(const p of signals){
  if(shape)labels.push(p+'|'+shape);
  if(p!=='ENV20_LOWER_TOUCH'||shape!=='BULL')continue;
  const s=bar.high-bar.low,body=bar.close-bar.open;
  if(10*body>=3*s&&2*body<s)labels.push(p+'|BULL|BODY_30_50');
  if(prior.at(-1)&&bar.close<prior.at(-1).close)labels.push(p+'|BULL|NEGATIVE');
  for(const n of [10,20]){
   const w=prior.slice(-n);
   if(w.length!==n||!w.every(b=>knownBar(b)&&Number.isSafeInteger(b.amount)&&b.amount>=0)||!Number.isSafeInteger(bar.amount)||bar.amount<0)continue;
   const total=w.reduce((a,b)=>a+BigInt(b.amount),0n);
   if(total>0n&&BigInt(bar.amount)*BigInt(2*n)<total)labels.push(p+'|BULL|AMOUNT_'+n+'|LT_0_5');
  }
 }
 return labels;
}
const med=x=>{const a=[...x].sort((a,b)=>a-b);return a.length?round((a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2):null};
const mean=x=>x.length?round(x.reduce((a,b)=>a+b,0)/x.length):null;
export function stats(rows,h){
 const good=rows.filter(r=>r.outcomes[h].status==='OBSERVED'),v=good.map(r=>r.outcomes[h]);
 const rate=fn=>v.length?round(100*v.filter(fn).length/v.length):null;
 return {n:rows.length,observed:v.length,dates:new Set(good.map(r=>r.recorded_day)).size,stocks:new Set(good.map(r=>r.market+'/'+r.code)).size,pending:rows.filter(r=>r.outcomes[h].status==='PENDING').length,missing:rows.filter(r=>r.outcomes[h].status==='MISSING').length,suspicious:rows.filter(r=>r.outcomes[h].status==='SUSPICIOUS_GAP').length,hit15_pct:rate(x=>x.state!=='MISS'),stable15_pct:rate(x=>x.state==='STABLE'),ambiguous:v.filter(x=>x.state==='AMBIGUOUS').length,mean_peak:mean(v.map(x=>x.peak)),median_peak:med(v.map(x=>x.peak)),median_low:med(v.map(x=>x.low)),mean_end:mean(v.map(x=>x.end)),median_end:med(v.map(x=>x.end))};
}
/** A stock may occur in multiple groups. Do not multiply its aggregate weight.
 * Conflicting roles across groups are kept in group comparisons, excluded from pooled roles. */
export function dedup(rows){
 const m=new Map(),conflicts=new Set();
 for(const r of rows){const k=barKey(r.recorded_day,r.market,r.code),old=m.get(k);
  if(old&&(old.role!==r.role||old.source_day!==r.source_day||JSON.stringify(old.labels)!==JSON.stringify(r.labels)))conflicts.add(k);
  else if(!old)m.set(k,r);
 }
 return {rows:[...m].filter(([k])=>!conflicts.has(k)).map(([,r])=>r),conflicts:conflicts.size};
}
export function summarize(rows){
 const pool=dedup(rows),reports=[],matched=[],roleMatched=[];
 for(const role of ['LEADER','FOLLOWER']){
  const scope=pool.rows.filter(r=>r.role===role);
  const known=scope.filter(r=>r.labels!==null);
  const names=[...new Set(known.flatMap(r=>r.labels))].sort();
  for(const h of horizons){
   reports.push({role,pattern:'ALL',h,...stats(scope,h)});
   reports.push({role,pattern:'ANY_TECH',h,...stats(known.filter(r=>r.labels.length),h)});
   reports.push({role,pattern:'NO_TECH',h,...stats(known.filter(r=>!r.labels.length),h)});
   reports.push({role,pattern:'UNKNOWN_TECH',h,...stats(scope.filter(r=>r.labels===null),h)});
   for(const name of names)reports.push({role,pattern:name,h,...stats(known.filter(r=>r.labels.includes(name)),h)});
  }
  const cells=new Map();
  for(const r of rows.filter(r=>r.role===role&&r.labels!==null&&r.outcomes[20].status==='OBSERVED')){
   const k=groupKey(r),a=cells.get(k)||[];a.push(r);cells.set(k,a);
  }
  for(const pattern of ['ANY_TECH',...names]){
   const byDay=new Map(),positive=new Set(),negative=new Set();
   for(const cell of cells.values()){
    const has=r=>pattern==='ANY_TECH'?r.labels.length>0:r.labels.includes(pattern);
    // Detail controls must be within the same BULL base; absent prior data is not a negative.
    const pieces=pattern.split('|'),detail=pieces.length>2;
    const eligible=detail?cell.filter(r=>r.detailKnown&&r.labels.includes(pieces.slice(0,2).join('|'))):cell;
    const a=eligible.filter(has),b=eligible.filter(r=>!has(r));if(!a.length||!b.length)continue;
    const rate=x=>100*x.filter(r=>r.outcomes[20].state==='STABLE').length/x.length;
    const date=cell[0].recorded_day,x=byDay.get(date)||[];
    x.push(rate(a)-rate(b));byDay.set(date,x);
    for(const r of a)positive.add(barKey(r.recorded_day,r.market,r.code));
    for(const r of b)negative.add(barKey(r.recorded_day,r.market,r.code));
   }
   if(byDay.size)matched.push({role,pattern,h:20,dates:byDay.size,positive:positive.size,negative:negative.size,stable_lift_pp:mean([...byDay.values()].map(mean)),status:'DESCRIPTIVE_ONLY'});
  }
 }
 const cells=new Map();
 for(const r of rows.filter(r=>r.labels!==null&&r.outcomes[20].status==='OBSERVED')){
  const k=groupKey(r),a=cells.get(k)||[];a.push(r);cells.set(k,a);
 }
 for(const pattern of ['ALL','ANY_TECH','NO_TECH',...new Set(rows.flatMap(r=>r.labels??[]))]){
  const byDay=new Map(),leaders=new Set(),followers=new Set();
  for(const cell of cells.values()){
   const has=r=>pattern==='ALL'||(pattern==='ANY_TECH'?r.labels.length>0:pattern==='NO_TECH'?r.labels.length===0:r.labels.includes(pattern));
   const a=cell.filter(r=>r.role==='FOLLOWER'&&has(r)),b=cell.filter(r=>r.role==='LEADER'&&has(r));
   if(!a.length||!b.length)continue;
   const rate=x=>100*x.filter(r=>r.outcomes[20].state==='STABLE').length/x.length;
   const date=cell[0].recorded_day,x=byDay.get(date)||[];x.push(rate(a)-rate(b));byDay.set(date,x);
   for(const r of a)followers.add(barKey(r.recorded_day,r.market,r.code));
   for(const r of b)leaders.add(barKey(r.recorded_day,r.market,r.code));
  }
  if(byDay.size)roleMatched.push({pattern,h:20,dates:byDay.size,followers:followers.size,leaders:leaders.size,follower_minus_leader_pp:mean([...byDay.values()].map(mean)),status:'DESCRIPTIVE_ONLY'});
 }
 // Entry type is a property of the archived sector observation. A stock can
 // appear in both entry types in different sectors; dedup separately and label overlap.
 const entryReports=[];
 for(const entry of ['NEW_ENTRY','CONTINUING','UNKNOWN']){
  const scoped=dedup(rows.filter(r=>r.entry_type===entry));
  for(const role of ['LEADER','FOLLOWER']){
   const roleRows=scoped.rows.filter(r=>r.role===role);
   for(const pattern of ['ALL','ANY_TECH','NO_TECH','UNKNOWN_TECH']){
    const v=roleRows.filter(r=>pattern==='ALL'||(pattern==='ANY_TECH'?r.labels?.length>0:pattern==='NO_TECH'?r.labels?.length===0:r.labels===null));
    entryReports.push({entry,role,pattern,h:20,...stats(v,20)});
   }
  }
 }
 return {unique_role_observations:pool.rows.length,role_conflicts:pool.conflicts,reports,matched,role_matched:roleMatched,entry_reports:entryReports,entry_groups_may_overlap:true};
}
export async function study(db,calendar,now=new Date(),{long=false}={}){
 const today=kst(now);let reads=0;
 const read=async(sql,args=[])=>{ok(/^SELECT\s/i.test(sql),'READ_ONLY');reads++;return (await db.execute({sql,args})).rows};
 ok(Array.isArray(calendar)&&calendar.length>0&&calendar.length<=400&&calendar.every((d,i)=>day(d)&&d<=today&&(!i||d>calendar[i-1])),'CALENDAR_INVALID');
 const tbl=await read("SELECT name FROM sqlite_master WHERE type='table' AND name='blue_rotation_observations_v1'");
 if(!tbl.length)return {status:'NO_ARCHIVE_TABLE',archived_receipts:0,reads,writes:0};
 const stored=await read('SELECT receipt_day,source_observed_at,payload_json,payload_sha256,recorded_at FROM blue_rotation_observations_v1 ORDER BY receipt_day DESC LIMIT 60');
 if(!stored.length)return {status:'NO_ARCHIVED_RECEIPTS',archived_receipts:0,reads,writes:0};
 const snapshots=stored.map(r=>{
  const a=decodeSnapshot({...r,observed_at_utc:r.source_observed_at}),raw=JSON.parse(r.payload_json);
  ok(Number.isFinite(Date.parse(r.recorded_at))&&kst(new Date(r.recorded_at))===a.receipt_day&&Date.parse(r.recorded_at)>=Date.parse(a.source_observed_at)&&Date.parse(r.recorded_at)<=now.getTime(),'ARCHIVE_TIME');
  ok(calendar.includes(a.source_day)&&a.receipt_day>=calendar[0],'CALENDAR_COVERAGE');
  return {...a,recorded_day:a.receipt_day,recorded_at:r.recorded_at,signal_status:raw.signal_status};
 });
 const oldest=snapshots.map(a=>a.source_day).sort()[0],start=calendar[Math.max(0,calendar.indexOf(oldest)-(long?HISTORY-1:20))];
 const audits=await read('SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day>=? AND trade_day<=? ORDER BY trade_day LIMIT '+(long?401:201),[start,today]);
 ok(audits.length<=(long?400:200),'AUDIT_RANGE');
 const counts=await read('SELECT trade_day,COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day>=? AND trade_day<=? GROUP BY trade_day',[start,today]);
 const countMap=new Map(counts.map(x=>[x.trade_day,integer(x.n)]));
 const audited=new Map();
 for(const a of audits){
  ok(calendar.includes(a.trade_day)&&!audited.has(a.trade_day)&&integer(a.row_count)>=1700&&integer(a.row_count)<=10000&&countMap.get(a.trade_day)===integer(a.row_count)&&sha(a.day_sha256)&&['KRX_PYKRX_EXACT_DAY_VERIFIED','KRX_OPENAPI_EXACT_DAY_VERIFIED'].includes(a.source),'EOD_AUDIT_MISMATCH');audited.set(a.trade_day,a);
 }
 const asof=audits.at(-1)?.trade_day??null;
 const dates=calendar.filter(d=>d>=start&&d<=asof),validDates=dates.filter(d=>audited.has(d)),bars=new Map();
 const codes=[...new Set(snapshots.flatMap(a=>a.candidates.map(c=>c.code)))];
 for(let i=0;i<codes.length;i+=25)for(let j=0;j<validDates.length;j+=20){
  const cs=codes.slice(i,i+25),ds=validDates.slice(j,j+20);
  const r=await read('SELECT trade_day,market,code,open,high,low,close,amount FROM blue_eod_daily_v1 WHERE trade_day IN ('+ds.map(()=>'?').join(',')+') AND code IN ('+cs.map(()=>'?').join(',')+')',[...ds,...cs]);
  for(const x of r){const k=barKey(x.trade_day,x.market,x.code),b=Object.fromEntries(['open','high','low','close','amount'].map(y=>[y,integer(x[y])]));
   ok(ds.includes(x.trade_day)&&cs.includes(x.code)&&['KOSPI','KOSDAQ'].includes(x.market)&&!bars.has(k),'EOD_BAR_SCOPE');if(knownBar(b))bars.set(k,b);
  }
 }
 // Archived collector already verified the signal snapshot when signal_status=AUDITED.
 // Re-check day-level count and source hash, and exact candidate labels at read time.
 const signalProof=new Map();
 for(const d of [...new Set(snapshots.filter(a=>a.signal_status==='AUDITED').map(a=>a.source_day))]){
  const a=(await read('SELECT row_count,observed_stocks,source_payload_sha256 FROM blue_research_signal_audit_v1 WHERE trade_day=?',[d]))[0];
  if(!a||!audited.has(d)||integer(a.observed_stocks)!==integer(audited.get(d).row_count)||!sha(a.source_payload_sha256))continue;
  const count=(await read('SELECT COUNT(*) AS n FROM blue_research_signals_v1 WHERE trade_day=? AND source_payload_sha256=?',[d,a.source_payload_sha256]))[0];
  if(integer(count?.n)!==integer(a.row_count))continue;
  const targets=[...new Set(snapshots.filter(x=>x.source_day===d).flatMap(x=>x.candidates.map(c=>c.code)))],map=new Map();
  for(let i=0;i<targets.length;i+=50){const cs=targets.slice(i,i+50);for(const x of await read('SELECT code,close_price,signal_names FROM blue_research_signals_v1 WHERE trade_day=? AND source_payload_sha256=? AND code IN ('+cs.map(()=>'?').join(',')+')',[d,a.source_payload_sha256,...cs])){ok(!map.has(x.code)&&cs.includes(x.code),'SIGNAL_SCOPE');map.set(x.code,x);}}
  signalProof.set(d,map);
 }
 const rows=[],delayed=[];let stale=0,anchorMismatch=0,delayedAnchorMismatch=0;
 for(const a of snapshots)for(const c of a.candidates){
  const isDelayed=a.source_day!==a.recorded_day;if(isDelayed)stale++; // never pool delayed signals with same-day signals
  const b=bars.get(barKey(a.source_day,c.market,c.code));
  if(!b||b.close!==c.signal_close){if(isDelayed)delayedAnchorMismatch++;else anchorMismatch++;continue;}
  const get=d=>bars.get(barKey(d,c.market,c.code)),prior=calendar.slice(Math.max(0,calendar.indexOf(a.source_day)-20),calendar.indexOf(a.source_day)).map(get);
  const proof=signalProof.get(a.source_day),s=proof?.get(c.code);
  const expected=s?String(s.signal_names).split(',').sort():[];
  const labels=proof&&Array.isArray(c.signals)&&JSON.stringify([...c.signals].sort())===JSON.stringify(expected)&&(!s||integer(s.close_price)===b.close)?labelPatterns(expected,b,prior):null;
  const path=dates.filter(d=>d>a.recorded_day).slice(0,long?60:20).map(get);
  // Delayed receipts must also have a complete source-to-entry bridge.
  // Never use a stale signal close as the preceding close for the gap check.
  const bridge=dates.filter(d=>d>=a.source_day&&d<=a.recorded_day).map(get);
  const bridgeMissing=!bridge.length||!bridge.every(knownBar);
  const bridgeGap=!bridgeMissing&&bridge.some((q,i)=>i>0&&Math.abs(q.open/bridge[i-1].close-1)>=.4);
  const firstGap=!bridgeMissing&&path[0]&&Math.abs(path[0].open/bridge.at(-1).close-1)>=.4;
  const outcomes=Object.fromEntries(horizons.map(h=>[h,path.length<h?{status:'PENDING'}:bridgeMissing?{status:'MISSING'}:bridgeGap||firstGap?{status:'SUSPICIOUS_GAP'}:pathOutcome(path,h)]));
  const detailKnown=prior.length===20&&prior.every(x=>knownBar(x)&&Number.isSafeInteger(x.amount)&&x.amount>=0)&&Number.isSafeInteger(b.amount)&&b.amount>=0&&prior.slice(-10).some(x=>x.amount>0);
  const extra=long?{
   structure:isDelayed?{status:'DELAYED_NOT_EVALUATED',rebound:'UNKNOWN',pullback:'UNKNOWN'}:asofStructure(calendar.slice(Math.max(0,calendar.indexOf(a.source_day)-HISTORY+1),calendar.indexOf(a.source_day)+1).map(get)),
   long:Object.fromEntries(LONG_H.map(h=>[h,longOutcome(path,h,bridgeMissing?'MISSING':bridgeGap||firstGap?'SUSPICIOUS_GAP':'OK')]))
  }:{};
  (isDelayed?delayed:rows).push({...c,recorded_day:a.recorded_day,source_day:a.source_day,source_delay_sessions:calendar.filter(d=>d>a.source_day&&d<=a.recorded_day).length,labels,detailKnown,outcomes,...extra});
 }
 return {status:rows.length?'RESEARCH_ONLY':'NO_ALIGNED_COHORT',archived_receipts:snapshots.length,archive_first:stored.at(-1).receipt_day,archive_last:stored[0].receipt_day,asof,stale_candidates_excluded:stale,anchor_mismatch:anchorMismatch,delayed_cohort:{status:delayed.length?'DELAYED_DESCRIPTIVE_ONLY':'NO_DELAYED_COHORT',anchor_mismatch:delayedAnchorMismatch,group_observations:delayed.length,unknown_signal:delayed.filter(r=>r.labels===null).length,source_delay_sessions:[...new Set(delayed.map(r=>r.source_delay_sessions))].sort((a,b)=>a-b),...summarize(delayed)},group_observations:rows.length,unknown_signal:rows.filter(r=>r.labels===null).length,unknown_detail:rows.filter(r=>r.labels?.includes('ENV20_LOWER_TOUCH|BULL')&&!r.detailKnown).length,missing_calendar_days:dates.filter(d=>!audited.has(d)),calendar_basis:'XKRX_LIBRARY_NOT_INDEPENDENT_OFFICIAL',entry_basis:'NEXT_SESSION_OPEN_AFTER_RECORDING',cost_pp:.25,corporate_actions_verified:false,independent_oos:false,...summarize(rows),...(long?{long_research:summarizeLong(rows,delayed)}:{}),reads,writes:0};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let db;
 try{
  ok(process.env.TURSO_DATABASE_URL&&process.env.TURSO_AUTH_TOKEN,'DB_MISSING');
  db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
  const r=await study(db,JSON.parse(await readFile(process.argv[2],'utf8')),new Date(),{long:process.argv.includes('--long')});
  if(process.argv.includes('--long')&&process.env.LONG_REPORT_PATH)await writeFile(process.env.LONG_REPORT_PATH,JSON.stringify(r,null,2));
  console.log('G157_ROTATION_PATTERN_RESEARCH',JSON.stringify(r));
 }catch(e){console.error('G157_RESEARCH_FAILED',/^[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1;}
 finally{db?.close();}
}
