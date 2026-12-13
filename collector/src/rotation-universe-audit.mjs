/** Read-only diagnostic: compare the entire stored index universe against
 * the existing KIS master membership resolver BEFORE applying the top-12 cap.
 * No ranking, capture or production changes. Current master is not historical proof.
 */
import {createClient} from '@libsql/client';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {masterMembership} from './rotation-leaders.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const normDay=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const requireOk=(v,c)=>{if(!v)throw Error(c)};
const markets=['KOSPI','KOSDAQ'];
export function audit(trend,master,leaders){
 requireOk(trend.schema==='BLUE_ROTATION_TRENDS_V1'&&leaders.schema==='BLUE_ROTATION_LEADERS_V1'&&master.schema==='BLUE_KIS_STOCK_MASTER_V1','AUDIT_SCHEMA');
 requireOk(normDay(trend.receipt_day)&&normDay(leaders.day)&&leaders.trend_receipt_day===trend.receipt_day,'AUDIT_DATE');
 requireOk(Array.isArray(master.rows)&&master.rows.length<=10000&&markets.every(m=>/^[a-f0-9]{64}$/.test(master.hashes?.[m])),'AUDIT_MASTER');
 const exact=markets.every(m=>master.hashes[m]===leaders.master_hashes?.[m]);
 const result=[];
 for(const market of markets){
  const t=trend.markets.find(m=>m.market===market),l=leaders.markets.find(m=>m.market===market);
  requireOk(t&&l&&Array.isArray(t.rows)&&Array.isArray(l.groups)&&Array.isArray(t.benchmark_days)&&t.benchmark_days.at(-1)===leaders.day&&t.rows.length<=100&&new Set(t.rows.map(s=>s.code)).size===t.rows.length,'AUDIT_MARKET');
  const previous=t.benchmark_days.at(-2),isNew=s=>s.trend.previous_day===previous&&['LEADING','WEAKENING','LAGGING','NEUTRAL'].includes(s.trend.previous_quadrant);
  const improving=t.rows.filter(s=>s.trend?.day===leaders.day&&s.trend.quadrant==='IMPROVING'&&Number.isFinite(s.trend.momentum)&&s.trend.momentum>0)
   .sort((a,b)=>Number(isNew(b))-Number(isNew(a))||b.trend.momentum-a.trend.momentum||a.code.localeCompare(b.code));
  const limit=leaders.sector_limit;
  requireOk(Number.isInteger(limit)&&limit>=1&&limit<=12,'AUDIT_LIMIT');
  const selected=improving.slice(0,limit).map(s=>s.code);
  requireOk(JSON.stringify(selected)===JSON.stringify(l.groups.map(s=>s.code)),'AUDIT_RANK_REPLAY_MISMATCH');
  const ranked=new Map(improving.map((s,i)=>[s.code,i+1]));
  const rows=t.rows.map(s=>{
   const proof=masterMembership(master.rows,market,s),old=l.groups.find(g=>g.code===s.code);
   return {code:s.code,name:s.name,quadrant:s.trend?.day===leaders.day?s.trend.quadrant:null,improving_rank:ranked.get(s.code)??null,old_selected:selected.includes(s.code),master_match_count:proof.codes.size,master_match_type:proof.source,old_membership_source:old?.membership_source??null,old_membership_reason:old?.membership_reason??null};
  });
  const backed=rows.filter(s=>s.improving_rank!==null&&s.master_match_count>0).sort((a,b)=>a.improving_rank-b.improving_rank);
  result.push({market,total:rows.length,master_matched:rows.filter(s=>s.master_match_count>0).length,improving:improving.length,old_selected:selected.length,old_selected_master_matched:rows.filter(s=>s.old_selected&&s.master_match_count>0).length,improving_master_matched:backed.length,master_candidate_outside_old_cap:backed.filter(s=>!s.old_selected).map(s=>s.code),rows});
 }
 return {status:'DESCRIPTIVE_ONLY',source_day:leaders.day,receipt_day:leaders.receipt_day,master_receipt_day:master.receipt_day,master_hash_match:exact,master_basis:exact?'IDENTICAL_MASTER_BYTES':'CURRENT_MASTER_ONLY',limits:['MASTER_CODE_MATCH_NOT_INDEPENDENT_INDEX_IDENTITY_PROOF','NO_CROSS_FAMILY_MEMBERSHIP_PROOF','NO_RANKING_OR_SIGNAL_CHANGE'],markets:result};
}
function test(){
 const day='2026-12-11',receipt='2026-12-13',mk=(code,name,momentum)=>({code,name,trend:{day,quadrant:'IMPROVING',momentum,previous_day:'2026-12-10',previous_quadrant:'LAGGING'}});
 const t={schema:'BLUE_ROTATION_TRENDS_V1',receipt_day:receipt,markets:markets.map(m=>({market:m,benchmark_days:['2026-12-10',day],rows:[mk('9999','unmapped',9),mk('1234','industry',8)]}))};
 const hashes={KOSPI:'a'.repeat(64),KOSDAQ:'b'.repeat(64)};
 const l={schema:'BLUE_ROTATION_LEADERS_V1',day,receipt_day:receipt,trend_receipt_day:receipt,sector_limit:1,master_hashes:hashes,markets:markets.map(m=>({market:m,groups:[{code:'9999',membership_source:'UNMAPPED'}]}))};
 const master={schema:'BLUE_KIS_STOCK_MASTER_V1',receipt_day:receipt,hashes,rows:markets.map(m=>({market:m,code:'005930',sectors:['1234']}))};
 const out=audit(t,master,l);
 assert.equal(out.master_hash_match,true);assert.equal(out.markets[1].old_selected_master_matched,0);assert.deepEqual(out.markets[1].master_candidate_outside_old_cap,['1234']);
 assert.equal(audit(t,{...master,hashes:{...hashes,KOSDAQ:'c'.repeat(64)}},l).master_basis,'CURRENT_MASTER_ONLY');
 assert.throws(()=>audit(t,master,{...l,sector_limit:2}),/AUDIT_RANK_REPLAY_MISMATCH/);
 console.log('ROTATION_UNIVERSE_AUDIT_TESTS 5');
}
async function main(){
 if(process.argv.includes('--test'))return test();
 const [receipt,file]=process.argv.slice(2);
 requireOk(normDay(receipt)&&file,'AUDIT_ARGS');
 const master=JSON.parse(await readFile(file,'utf8'));
 const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{
  const read=async(table,day)=>{
   const r=await db.execute({sql:'SELECT payload_json,payload_sha256 FROM '+table+' WHERE receipt_day=?',args:[day]});
   requireOk(r.rows.length===1&&typeof r.rows[0].payload_json==='string'&&hash(r.rows[0].payload_json)===r.rows[0].payload_sha256,'AUDIT_PAYLOAD_HASH_OR_MISSING');
   return {payload:JSON.parse(r.rows[0].payload_json),sha:r.rows[0].payload_sha256};
  };
  const l=await read('blue_rotation_leaders_v1',receipt);
  requireOk(l.payload.receipt_day===receipt&&normDay(l.payload.trend_receipt_day),'AUDIT_RECEIPT');
  const t=await read('blue_market_trends_v1',l.payload.trend_receipt_day);
  requireOk(t.payload.receipt_day===l.payload.trend_receipt_day&&t.sha===l.payload.trend_sha256,'AUDIT_TREND_LINK');
  console.log('ROTATION_UNIVERSE_AUDIT',JSON.stringify({...audit(t.payload,master,l.payload),db_selects:2,db_writes:0}));
 }finally{db.close()}
}
main().catch(e=>{console.error('ROTATION_UNIVERSE_AUDIT_FAILED',/^AUDIT_[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
