import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {digest,enqueuePaper,processPaperQueue,readPaperResult,askViaWorker,PAPER_QUEUE} from './paper-gemini-queue.mjs';
const model='gemini-3.5-flash-lite',prompt='BLUE 가상매매 전진 연구. fixture',base=Date.parse('2026-12-03T03:00:00Z');
function setup(){
 const db=new DatabaseSync(':memory:'),client={async execute(q){const s=db.prepare(q.sql);return /^SELECT/.test(q.sql)?{rows:s.all(...q.args)}:{rowsAffected:Number(s.run(...q.args).changes)}}};
 db.exec('CREATE TABLE blue_ai_paper_calls_v1(id TEXT PRIMARY KEY,day TEXT,created_at TEXT,model TEXT,prompt_sha256 TEXT)');
 return {db,client,claim:async(id='1')=>db.prepare('INSERT INTO blue_ai_paper_calls_v1 VALUES(?,?,?,?,?)').run(id,'2026-12-03',new Date(base).toISOString(),model,await digest(prompt))};
}
const response=()=>Response.json({candidates:[{content:{parts:[{text:'{"decisions":[]}' }]}}]});
test('no registry/no queue no provider; counted private request, exactly one call and scrubbed result',async()=>{
 const {db,client,claim}=setup();let calls=0;
 const fetchFn=async(url,opts)=>{calls++;assert.match(url,/^https:\/\/generativelanguage.googleapis.com\//);assert.equal(opts.headers['x-goog-api-key'],'fixture');assert.equal(opts.redirect,'error');return response()};
 try{
  assert.equal((await processPaperQueue(client,{key:'fixture',clock:()=>base,fetchFn})).status,'IDLE');
  await assert.rejects(enqueuePaper(client,{id:'1',model,prompt,clock:()=>base}),/CLAIM/);
  await claim();
  const receipt=await enqueuePaper(client,{id:'1',model,prompt,clock:()=>base});
  assert.equal(await readPaperResult(client,receipt,()=>base),null);
  const results=await Promise.all([processPaperQueue(client,{key:'fixture',clock:()=>base+1000,fetchFn}),processPaperQueue(client,{key:'fixture',clock:()=>base+1000,fetchFn})]);
  assert.equal(results.filter(x=>x.status==='READY').length,1);assert.equal(calls,1);
  assert.deepEqual(await readPaperResult(client,receipt,()=>base+2000),{decisions:[]});
  assert.deepEqual({...db.prepare('SELECT status,prompt,result_json FROM '+PAPER_QUEUE).get()},{status:'CONSUMED',prompt:null,result_json:null});
  await assert.rejects(readPaperResult(client,receipt,()=>base+2000),/RESPONSE/);
 }finally{db.close()}
});
test('missing key, tampered prompt and expired queue never call provider',async()=>{
 const {db,client,claim}=setup();let calls=0;
 const fetchFn=async()=>{calls++;return response()};
 try{
  await claim('1');const a=await enqueuePaper(client,{id:'1',model,prompt,clock:()=>base});
  assert.equal((await processPaperQueue(client,{clock:()=>base+1000,fetchFn})).status,'PAPER_BRIDGE_KEY_MISSING');
  await assert.rejects(readPaperResult(client,a,()=>base+2000),/KEY_MISSING/);
  await claim('2');const b=await enqueuePaper(client,{id:'2',model,prompt,clock:()=>base});
  db.prepare('UPDATE '+PAPER_QUEUE+' SET prompt=? WHERE id=?').run(prompt+' modified','2');
  assert.equal((await processPaperQueue(client,{key:'fixture',clock:()=>base+1000,fetchFn})).status,'PAPER_BRIDGE_INPUT');
  await assert.rejects(readPaperResult(client,b,()=>base+2000),/INPUT/);
  await claim('3');const c=await enqueuePaper(client,{id:'3',model,prompt,clock:()=>base});
  assert.equal((await processPaperQueue(client,{key:'fixture',clock:()=>base+151000,fetchFn})).status,'IDLE');
  await assert.rejects(readPaperResult(client,c,()=>base+151000),/EXPIRED/);
  assert.equal(calls,0);assert.equal(db.prepare('SELECT COUNT(*) n FROM '+PAPER_QUEUE+' WHERE prompt IS NOT NULL').get().n,0);
 }finally{db.close()}
});
test('runner polls worker and verifies reply hash; failed upstream not retried',async()=>{
 const {db,client,claim}=setup();let t=base,calls=0;
 try{
  await claim('1');
  const result=await askViaWorker(client,{id:'1',model,prompt,clock:()=>t,sleep:async ms=>{t+=ms;await processPaperQueue(client,{key:'fixture',clock:()=>t,fetchFn:async()=>{calls++;return response()}})}});
  assert.deepEqual(result,{decisions:[]});assert.equal(calls,1);
  await claim('2');const rec=await enqueuePaper(client,{id:'2',model,prompt,clock:()=>t});
  await processPaperQueue(client,{key:'fixture',clock:()=>t,fetchFn:async()=>{calls++;return new Response('',{status:429})}});
  await assert.rejects(readPaperResult(client,rec,()=>t),/QUOTA/);
  assert.equal((await processPaperQueue(client,{key:'fixture',clock:()=>t,fetchFn:async()=>{calls++;return response()}})).status,'IDLE');assert.equal(calls,2);
 }finally{db.close()}
});
