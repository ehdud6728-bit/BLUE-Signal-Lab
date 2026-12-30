/** Read-only, byte-verified EOD and deterministically sampled archived G80 payloads. */
import {createHash} from 'node:crypto';
import {writeFile,appendFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createClient} from '@libsql/client';
import {storedDay} from './g82-stored-eod.mjs';
import {blueStateMatches} from '../../web/src/blue-state-filter.ts';
import {watermelonObservation} from '../../web/src/watermelon-state.ts';
const sha=x=>createHash('sha256').update(x).digest('hex');
const need=(x,m)=>{if(!x)throw Error(m)};
const end='2026-12-18',nDays=120,perDay=64;
const root=process.argv[2];need(root,'TRANSITION_OUT');
const c=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
const q=async(sql,args=[])=>{need(/^SELECT\b/i.test(sql),'TRANSITION_SELECT_ONLY');return (await c.execute({sql,args})).rows};
const days=[],samples=[],ids=[],receiptStatuses={};
try{
 await mkdir(root,{recursive:true});await writeFile(join(root,'ledger.jsonl'),'');
 const a=await q('SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day<=? ORDER BY trade_day DESC LIMIT ?',[end,nDays]);
 need(a.length===nDays&&String(a[0].trade_day)===end,'TRANSITION_SCOPE');
 const tables=new Set((await q("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_g80_overlay_v1','blue_g80_overlay_audit_v1')")).map(x=>String(x.name)));
 for(const x of a.reverse()){
  const day=String(x.trade_day);let p;
  try{p=await storedDay(c,day);need(p&&p.manifest.days[0].sha256===String(x.day_sha256)&&p.manifest.total_rows===Number(x.row_count),'TRANSITION_EOD_RECEIPT_CHANGED');}
  catch(e){days.push({day,status:'EOD_READBACK_FAILED'});continue;}
  await appendFile(join(root,'ledger.jsonl'),p.buffer);days.push({day,status:'VERIFIED',count:p.manifest.total_rows,sha256:p.manifest.data_sha256});
  if(tables.size!==2){receiptStatuses[day]='NO_TABLE';continue;}
  const r=(await q('SELECT row_count,candidate_count,observed,source_day_sha256,overlay_sha256,version FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',[day]))[0];
  if(!r){receiptStatuses[day]='NO_RECEIPT';continue;}
  const rows=await q('SELECT code,close_price,candidate,row_sha256 FROM blue_g80_overlay_v1 WHERE trade_day=? ORDER BY code',[day]);
  const eod=new Map(p.buffer.toString('utf8').trimEnd().split('\n').map(l=>{const z=JSON.parse(l);return [z.code,z]}));
  const by=new Map(rows.map(z=>[String(z.code),z]));
  if(!(r.version==='G80_OVERLAY_V1'&&String(r.source_day_sha256)===String(x.day_sha256)&&Number(r.observed)===Number(x.row_count)&&rows.length===Number(r.row_count)&&rows.filter(z=>Number(z.candidate)===1).length===Number(r.candidate_count)&&by.size===rows.length&&rows.every(z=>eod.get(String(z.code))?.close===String(z.close_price))&&sha(JSON.stringify(rows.map(z=>[String(z.code),String(z.row_sha256)])))===r.overlay_sha256)){
   receiptStatuses[day]='BAD_RECEIPT';continue;
  }
  receiptStatuses[day]='VERIFIED';ids.push({day,rows:rows.map(z=>String(z.code))});
  // Sample independent of price, indicator state or subsequent performance.
  const wanted=rows.map(z=>({code:String(z.code),key:sha(day+'|'+String(z.code))})).sort((a,b)=>a.key.localeCompare(b.key)).slice(0,perDay).map(z=>z.code);
  if(!wanted.length)continue;
  const got=await q('SELECT code,close_price,candidate,payload_json,row_sha256 FROM blue_g80_overlay_v1 WHERE trade_day=? AND code IN ('+wanted.map(()=>'?').join(',')+') ORDER BY code',[day,...wanted]);
  need(got.length===wanted.length,'TRANSITION_G80_SAMPLE_COUNT');
  for(const z of got){
   const code=String(z.code),m=by.get(code),v=JSON.parse(String(z.payload_json));
   need(m&&String(z.row_sha256)===String(m.row_sha256)&&sha(String(z.payload_json))===String(z.row_sha256)&&v.code===code&&v.day===day&&v.close===Number(z.close_price)&&Number(v.candidate)===Number(z.candidate),'TRANSITION_G80_PAYLOAD');
   need(Array.isArray(v.bars)&&v.bars.length===11&&v.bars.every((b,i)=>['o','h','l','c','v','blue','green'].every(k=>Number.isFinite(b[k])&&b[k]>0)&&(!i||b.t>v.bars[i-1].t)),'TRANSITION_G80_BARS');
   const b=v.bars.at(-1),e=eod.get(code);need(b.t===day&&['o','h','l','c','v'].every((k,i)=>b[k]===Number(e[['open','high','low','close','volume'][i]])),'TRANSITION_G80_ANCHOR');
   const points=v.bars.map(b=>[b.c,b.blue,b.green]);
   samples.push({code,day,history_start:v.history_start,bars:v.bars.map(b=>({t:b.t,o:b.o,h:b.h,l:b.l,c:b.c,v:b.v,blue:b.blue,green:b.green})),
    support:blueStateMatches(v.bars,'support'),first_support:blueStateMatches(v.bars,'first_support'),above:blueStateMatches(v.bars,'above'),breakout:blueStateMatches(v.bars,'breakout'),
    upper_green:watermelonObservation(points,'upper_green'),upper_red:watermelonObservation(points,'upper_red')});
  }
 }
 need(days.filter(x=>x.status==='VERIFIED').length>=60,'TRANSITION_TOO_FEW_EOD_RECEIPTS');
 need(samples.length>=320,'TRANSITION_TOO_FEW_G80_SAMPLES');
 await writeFile(join(root,'proof.json'),JSON.stringify({days,ids,samples,receiptStatuses,db_writes:0,scope_end:end}));
 console.log('TRANSITION_INPUT_AUDIT',JSON.stringify({days:days.length,verified_days:days.filter(x=>x.status==='VERIFIED').length,rows:days.reduce((s,x)=>s+(x.count||0),0),g80_days:ids.length,samples:samples.length,receipt_status:Object.values(receiptStatuses).reduce((a,k)=>(a[k]=(a[k]||0)+1,a),{}),db_writes:0}));
}finally{c.close()}
