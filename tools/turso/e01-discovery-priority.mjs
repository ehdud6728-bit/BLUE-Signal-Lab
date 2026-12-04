/** E01 research queue only. Immutable audited snapshot SELECTs; no strategy changes. */
import {createHash} from 'node:crypto';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createClient} from '@libsql/client';
import {reconstructVerifiedDay} from './research-v2-eod-export.mjs';
import {seal} from './discovery-high15-case-seal.mjs';
const need=(v,m)=>{if(!v)throw Error(m)};
const sha=x=>createHash('sha256').update(x).digest('hex');
const HASH=/^[a-f0-9]{64}$/,CODE=/^[0-9A-Z]{6}$/;
const SCOPE='DAILY_KRX_TARGET_KOSDAQ_GLOBAL_COPY_V1';
export const DAYS=Object.freeze(['2026-11-16','2026-11-17','2026-11-18','2026-11-19','2026-11-20','2026-11-23','2026-11-24','2026-11-25','2026-11-26','2026-11-27','2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04']);
const FILES=['business-theme-reference.ts','business-theme-batch-20261204.ts','business-theme-import-20261204.ts','business-theme-kosdaq-001-reviewed.ts'];
const norm=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/g,'').toUpperCase();
const integer=(v,min,max)=>v!==null&&v!==undefined&&Number.isSafeInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
export function dictionaryIdentities(sources){
 const result=new Map();
 for(const source of sources){
  const rows=[...source.matchAll(/['"]([0-9A-Z]{6})['"]\s*:\s*\{\s*['"]?name['"]?\s*:\s*(['"])(.*?)\2/g)];
  need(rows.length>0,'E01_DICTIONARY_FORMAT');
  for(const [,code,,name] of rows){
   need(name.trim()&&(!result.has(code)||norm(result.get(code))===norm(name)),'E01_DICTIONARY_IDENTITY_CONFLICT');
   result.set(code,name);
  }
 }
 return result;
}
export function verifySignals(day,audit,eod,rows){
 const n=Number(audit.row_count),obs=Number(audit.observed_stocks),events=Number(audit.signal_events);
 need(integer(audit.row_count,0,10000)&&integer(audit.observed_stocks,1700,10000)&&obs<=eod.size&&n<=obs&&integer(audit.signal_events,n,30*n)&&HASH.test(audit.source_payload_sha256),'E01_SIGNAL_AUDIT_INVALID');
 const h=createHash('sha256');let previous='',count=0,global=true;const codes=[];
 for(const r of rows){
  const raw=String(r.record_json),names=String(r.signal_names).split(','),p=eod.get(r.code);
  need(r.trade_day===day&&CODE.test(r.code)&&r.code>previous&&p&&String(p.close)===String(r.close_price)&&r.source_payload_sha256===audit.source_payload_sha256&&sha(raw)===r.row_sha256,'E01_SIGNAL_ROW_MISMATCH');
  need(names.length<=30&&names.every(x=>/^[A-Z0-9_]{2,60}$/.test(x))&&names.join(',')===[...new Set(names)].sort().join(','),'E01_SIGNAL_NAMES');
  const record=JSON.parse(raw);
  need(record.trade_day===day&&record.code===r.code&&record.signal_names===r.signal_names&&String(record.close_price)===String(r.close_price),'E01_SIGNAL_RECORD_MISMATCH');
  if(day>='2026-11-30'&&record.extras?.history_scope!==SCOPE)global=false;
  previous=r.code;count+=names.length;h.update(raw+'\n');codes.push(r.code);
 }
 need(rows.length===n&&count===events&&h.digest('hex')===audit.source_payload_sha256,'E01_SIGNAL_PAYLOAD_MISMATCH');
 return {codes,full:obs===eod.size&&global&&!(day>='2026-11-30'&&n===0),observed:obs,global_scope_valid:day<'2026-11-30'?null:global&&n>0};
}
export function masterIdentities(master,today){
 need(master?.schema==='BLUE_KIS_STOCK_MASTER_V1'&&master.receipt_day===today&&Array.isArray(master.rows)&&['KOSPI','KOSDAQ'].every(m=>HASH.test(master.hashes?.[m])),'E01_MASTER_INVALID');
 const out=new Map();
 for(const r of master.rows){
  need(CODE.test(r.code)&&['KOSPI','KOSDAQ'].includes(r.market)&&typeof r.name==='string'&&norm(r.name)&&norm(r.name)!==r.code&&!out.has(r.code),'E01_MASTER_ROW_INVALID');
  out.set(r.code,r);
 }
 need(out.size>=1700&&['KOSPI','KOSDAQ'].every(m=>master.rows.filter(r=>r.market===m).length>=400),'E01_MASTER_COVERAGE_INVALID');
 return out;
}
const meaningfulName=(r,code)=>Boolean(norm(r?.name)&&norm(r.name)!==code);
export function rankQueue(days,current,dictionary,master){
 const rawCodes=new Set(),counts=new Map(),names=new Map(),excluded=new Map();
 const exclude=(code,reason)=>{if(!excluded.has(code))excluded.set(code,reason)};
 for(const d of days)for(const code of new Set(d.codes)){
  rawCodes.add(code);
  const old=d.eod.get(code),now=current.get(code),m=master.get(code);
  if(!old||!now){exclude(code,'LATEST_EOD_MISSING');continue}
  if(!m){exclude(code,'MASTER_MISSING');continue}
  if(old.market!==now.market||now.market!==m.market){exclude(code,'MARKET_CONFLICT');continue}
  if([old,now].some(r=>meaningfulName(r,code)&&norm(r.name)!==norm(m.name))){exclude(code,'NAME_CONFLICT');continue}
  counts.set(code,(counts.get(code)||0)+1);names.set(code,m);
 }
 let reviewed=0,identity_conflict=0,placeholder_resolved=0;
 const ranked=[];
 for(const [code,count] of counts){
  if(excluded.has(code))continue;
  const now=names.get(code);
  if(!meaningfulName(current.get(code),code))placeholder_resolved++;
  if(dictionary.has(code)){
   if(norm(dictionary.get(code))===norm(now.name))reviewed++;
   else identity_conflict++;
   continue;
  }
  ranked.push({code,name:now.name,market:now.market,discovery_days:count});
 }
 const reason_counts={};for(const reason of excluded.values())reason_counts[reason]=(reason_counts[reason]||0)+1;
 need(rawCodes.size===ranked.length+reviewed+identity_conflict+excluded.size,'E01_IDENTITY_COUNT_MISMATCH');
 ranked.sort((a,b)=>b.discovery_days-a.discovery_days||a.code.localeCompare(b.code));
 return {ranked:ranked.slice(0,500).map((r,i)=>({rank:i+1,...r})),eligible_unreviewed:ranked.length,unique_discovered:rawCodes.size,reviewed,identity_conflict,changed_or_unavailable:excluded.size,identity_exclusion_reasons:reason_counts,placeholder_resolved};
}
export async function inspect(db,dictionary,master){
 const select=async(sql,args)=>{need(/^SELECT\b/i.test(sql),'E01_NON_SELECT');return (await db.execute({sql,args})).rows};
 const coverage=[],full=[],partial=[];let current=null,reference_day=null;
 for(const day of DAYS){
  const a=await select('SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',[day]);
  need(a.length<=1,'E01_DUP_EOD_AUDIT');
  if(!a.length){coverage.push({day,status:'MISSING_EOD_AUDIT'});continue}
  const raw=await select('SELECT trade_day,code,market,name,open,high,low,close,volume,amount,source FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',[day]);
  reconstructVerifiedDay(day,a[0],raw);
  const eod=new Map(raw.map(r=>[r.code,r]));current=eod;reference_day=day;
  const s=await select('SELECT row_count,observed_stocks,signal_events,source_payload_sha256 FROM blue_research_signal_audit_v1 WHERE trade_day=?',[day]);
  need(s.length<=1,'E01_DUP_SIGNAL_AUDIT');
  const c={day,eod_rows:raw.length,eod_sha256:a[0].day_sha256};coverage.push(c);
  if(!s.length){c.status='MISSING_SIGNAL_AUDIT';continue}
  const n=Number(s[0].row_count);need(integer(s[0].row_count,0,10000),'E01_SIGNAL_AUDIT_INVALID');
  const rows=[];
  for(let offset=0;offset<=n;offset+=5){
   const page=await select('SELECT trade_day,code,close_price,signal_names,record_json,row_sha256,source_payload_sha256 FROM blue_research_signals_v1 WHERE trade_day=? ORDER BY code LIMIT ? OFFSET ?',[day,5,offset]);
   rows.push(...page);need(rows.length<=n,'E01_EXTRA_ROWS');if(page.length<5)break;
  }
  const verified=verifySignals(day,s[0],eod,rows);
  Object.assign(c,{status:verified.full?'FULL_RECORDED_UNIVERSE':'PARTIAL_OR_UNPROVEN_SCOPE',observed:verified.observed,rows:n,signal_payload_sha256:s[0].source_payload_sha256,global_scope_valid:verified.global_scope_valid});
  (verified.full?full:partial).push({day,codes:verified.codes,eod});
 }
 need(current&&full.length>0,'E01_NO_FULL_AUDITED_DAYS');
 const q=rankQueue(full,current,dictionary,master);
 // Only identities for the first review batch; never expose per-code counts,
 // ranks, dates, signal names, prices, or outcomes in cleartext public artifacts.
 const batch=q.ranked.slice(0,50).map(({code,name,market})=>({code,name,market})).sort((a,b)=>a.code.localeCompare(b.code));
 const privateReport={schema:'BLUE_E01_PRIVATE_PRIORITY_V1',reference_day,days:full.map(d=>d.day),ranked:q.ranked};
 const report={schema:'BLUE_E01_PRIORITY_REPORT_V2',status:q.ranked.length?'INSPECT_ONLY':'EMPTY_QUEUE',start:DAYS[0],end:DAYS.at(-1),reference_day,coverage,full_days:full.length,partial_days:partial.length,unique_discovered:q.unique_discovered,already_reviewed:q.reviewed,identity_conflict:q.identity_conflict,changed_or_unavailable:q.changed_or_unavailable,identity_exclusion_reasons:q.identity_exclusion_reasons,placeholder_resolved:q.placeholder_resolved,eligible_unreviewed:q.eligible_unreviewed,selected:q.ranked.length,first_batch:batch,first_batch_order:'CODE_ASC_NOT_RANK',selection_target_met:q.ranked.length===500,writes:0,limitations:['EOD_RECORDED_SIGNAL_DAYS_NOT_USER_CLICK_HISTORY','FULL_RECORDED_UNIVERSE_COUNTS_NOT_INDEPENDENT_MEMBER_PROOF','MISSING_OR_PARTIAL_DAYS_EXCLUDED','V1_SNAPSHOT_ONLY','CURRENT_KIS_FILTERED_MASTER_IDENTITY_NOT_HISTORICAL_MEMBERSHIP','MISSING_MASTER_CODES_EXCLUDED','NO_RETURNS_OR_PREDICTIONS']};
 return {report,privateReport};
}
async function main(){
 const sources=await Promise.all(FILES.map(f=>readFile('web/src/'+f,'utf8')));
 const dictionary=dictionaryIdentities(sources);
 need(dictionary.size>=33,'E01_DICTIONARY_TOO_SMALL');
 const today=new Date(Date.now()+32400000).toISOString().slice(0,10);
 const masterData=JSON.parse(await readFile('output/dart-theme-pilot/master.json','utf8'));
 const master=masterIdentities(masterData,today);
 const url=process.env.TURSO_DATABASE_URL,authToken=process.env.TURSO_AUTH_TOKEN;
 need(/^(libsql|https):\/\//.test(url||'')&&authToken,'E01_MISSING_CONFIG');
 const db=createClient({url,authToken,intMode:'string'});
 try{
  const {report,privateReport}=await inspect(db,dictionary,master);
  report.master_receipt_day=masterData.receipt_day;report.master_hashes=masterData.hashes;report.master_rows=master.size;
  report.dictionary_sources=Object.fromEntries(FILES.map((f,i)=>[f,sha(sources[i])]));
  const envelope=seal(JSON.stringify(privateReport));
  report.private_payload_sha256=envelope.payload_sha256;
  await mkdir('output/e01-priority',{recursive:true});
  await writeFile('output/e01-priority/report.json',JSON.stringify(report,null,2)+'\n');
  await writeFile('output/e01-priority/ranking.sealed.json',JSON.stringify(envelope)+'\n');
  const {coverage,first_batch,dictionary_sources,...summary}=report;console.log('BLUE_E01_PRIORITY',JSON.stringify(summary));
  if(!report.selected)throw Error('E01_EMPTY_QUEUE');
 }finally{db.close()}
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)main().catch(e=>{console.error('BLUE_E01_PRIORITY_FAILED',/^(E01_|V2_REPLAY_)[A-Z0-9_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
