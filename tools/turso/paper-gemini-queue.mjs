/** Private Turso request/response handoff. No HTTP endpoint, no secret copying. */
import {session} from './paper-tracking-core.mjs';
export const PAPER_QUEUE='blue_ai_paper_gemini_queue_v1';
export const PAPER_MODELS=['gemini-3.5-flash-lite','gemini-3.1-flash-lite'];
export const TTL=150000;
const CALLS='blue_ai_paper_calls_v1', q=(db,sql,args=[])=>db.execute({sql,args});
const need=(ok,code)=>{if(!ok)throw Error(code)};
const enc=new TextEncoder();
export const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const idOK=id=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id);
const safePrompt=p=>typeof p==='string'&&p.startsWith('BLUE 가상매매 전진 연구.')&&enc.encode(p).length<=100000;
const exists=async db=>(await q(db,"SELECT name FROM sqlite_master WHERE type='table' AND name=?",[PAPER_QUEUE])).rows.length===1;
export async function prepareQueue(db){
 await q(db,'CREATE TABLE IF NOT EXISTS '+PAPER_QUEUE+' (id TEXT PRIMARY KEY,day TEXT NOT NULL,model TEXT NOT NULL,prompt_sha256 TEXT NOT NULL,prompt TEXT,status TEXT NOT NULL,created_ms INTEGER NOT NULL,expires_ms INTEGER NOT NULL,result_json TEXT,result_sha256 TEXT,error_code TEXT)');
}
export async function enqueuePaper(db,{id,model,prompt,clock=Date.now}){
 const now=clock(),s=session(now),hash=await digest(prompt);
 need(idOK(id)&&PAPER_MODELS.includes(model)&&safePrompt(prompt)&&s.regular,'PAPER_BRIDGE_INPUT');
 await prepareQueue(db);
 const r=await q(db,'INSERT OR IGNORE INTO '+PAPER_QUEUE+'(id,day,model,prompt_sha256,prompt,status,created_ms,expires_ms) SELECT ?,?,?,?,? ,\'PENDING\',?,? WHERE EXISTS(SELECT 1 FROM '+CALLS+' WHERE id=? AND day=? AND model=? AND prompt_sha256=?)',[id,s.day,model,hash,prompt,now,now+TTL,id,s.day,model,hash]);
 need(r.rowsAffected===1,'PAPER_BRIDGE_CLAIM');
 return {id,hash,expires:now+TTL};
}
const safeErrors=new Set(['PAPER_BRIDGE_KEY_MISSING','PAPER_BRIDGE_INPUT','PAPER_BRIDGE_EXPIRED','PAPER_BRIDGE_QUOTA','PAPER_BRIDGE_AUTH','PAPER_BRIDGE_MODEL','PAPER_BRIDGE_PROVIDER','PAPER_BRIDGE_RESPONSE','PAPER_BRIDGE_CAP']);
export async function processPaperQueue(db,{key='',clock=Date.now,fetchFn=fetch}={}){
 const now=clock(),s=session(now);
 if(!s.regular||!await exists(db))return {status:'IDLE',ai_calls:0};
 // Clear abandoned prompts and replies; never retry an already claimed call.
 await q(db,'UPDATE '+PAPER_QUEUE+" SET status='EXPIRED',prompt=NULL,result_json=NULL,result_sha256=NULL WHERE expires_ms<=? AND status IN ('PENDING','CLAIMED','READY')",[now]);
 const r=(await q(db,'SELECT p.id,p.day,p.model,p.prompt_sha256,p.prompt,p.created_ms,p.expires_ms FROM '+PAPER_QUEUE+' p JOIN '+CALLS+" c ON c.id=p.id AND c.day=p.day AND c.model=p.model AND c.prompt_sha256=p.prompt_sha256 WHERE p.status='PENDING' AND p.day=? AND p.expires_ms>? ORDER BY p.created_ms,p.id LIMIT 1",[s.day,now+50000])).rows[0];
 if(!r)return {status:'IDLE',ai_calls:0};
 const claim=await q(db,'UPDATE '+PAPER_QUEUE+" SET status='CLAIMED',prompt=NULL WHERE id=? AND status='PENDING' AND expires_ms>? AND prompt_sha256=?",[r.id,now+50000,r.prompt_sha256]);
 if(claim.rowsAffected!==1)return {status:'IDLE',ai_calls:0};
 let calls=0;
 try{
  const t=clock();
  need(idOK(r.id)&&PAPER_MODELS.includes(r.model)&&safePrompt(r.prompt)&&await digest(r.prompt)===r.prompt_sha256&&Number(r.expires_ms)-Number(r.created_ms)===TTL&&Number(r.created_ms)<=t&&session(t).regular&&session(t).day===r.day,'PAPER_BRIDGE_INPUT');
  need(t+50000<Number(r.expires_ms),'PAPER_BRIDGE_EXPIRED');
  need(typeof key==='string'&&key.length>0,'PAPER_BRIDGE_KEY_MISSING');
  const n=Number((await q(db,'SELECT COUNT(*) n FROM '+CALLS+' WHERE day=?',[r.day])).rows[0]?.n);
  need(Number.isSafeInteger(n)&&n>=1&&n<=60,'PAPER_BRIDGE_CAP');
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),45000);
  let raw;
  try{
   calls=1;
   const res=await fetchFn('https://generativelanguage.googleapis.com/v1beta/models/'+r.model+':generateContent',{method:'POST',redirect:'error',signal:ctrl.signal,headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents:[{parts:[{text:r.prompt}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:4096}})});
   if(!res.ok)throw Error(res.status===429?'PAPER_BRIDGE_QUOTA':res.status===401||res.status===403?'PAPER_BRIDGE_AUTH':res.status===404?'PAPER_BRIDGE_MODEL':'PAPER_BRIDGE_PROVIDER');
   const data=await res.json();
   raw=(data?.candidates?.[0]?.content?.parts??[]).filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('');
   need(raw.length>0&&enc.encode(raw).length<=30000,'PAPER_BRIDGE_RESPONSE');
   try{JSON.parse(raw)}catch{throw Error('PAPER_BRIDGE_RESPONSE')}
  }finally{clearTimeout(timer)}
  const done=clock();
  need(done<Number(r.expires_ms)&&session(done).regular&&session(done).day===r.day,'PAPER_BRIDGE_EXPIRED');
  const saved=await q(db,'UPDATE '+PAPER_QUEUE+" SET status='READY',result_json=?,result_sha256=? WHERE id=? AND status='CLAIMED' AND expires_ms>?",[raw,await digest(raw),r.id,done]);
  need(saved.rowsAffected===1,'PAPER_BRIDGE_EXPIRED');
  return {status:'READY',ai_calls:calls};
 }catch(e){
  const code=safeErrors.has(e?.message)?e.message:'PAPER_BRIDGE_PROVIDER';
  await q(db,'UPDATE '+PAPER_QUEUE+" SET status='FAILED',error_code=?,result_json=NULL,result_sha256=NULL WHERE id=? AND status='CLAIMED'",[code,r.id]);
  return {status:code,ai_calls:calls};
 }
}
export async function readPaperResult(db,receipt,clock=Date.now){
 const r=(await q(db,'SELECT status,prompt_sha256,expires_ms,result_json,result_sha256,error_code FROM '+PAPER_QUEUE+' WHERE id=?',[receipt.id])).rows[0];
 need(r&&r.prompt_sha256===receipt.hash&&Number(r.expires_ms)===receipt.expires,'PAPER_BRIDGE_RECEIPT');
 if(clock()>=receipt.expires||r.status==='EXPIRED')throw Error('PAPER_BRIDGE_EXPIRED');
 if(r.status==='FAILED')throw Error(safeErrors.has(r.error_code)?r.error_code:'PAPER_BRIDGE_PROVIDER');
 if(r.status==='PENDING'||r.status==='CLAIMED')return null;
 need(r.status==='READY'&&typeof r.result_json==='string'&&await digest(r.result_json)===r.result_sha256,'PAPER_BRIDGE_RESPONSE');
 const raw=JSON.parse(r.result_json);
 need(raw&&typeof raw==='object'&&!Array.isArray(raw),'PAPER_BRIDGE_RESPONSE');
 // Result is consumed only by the single serialized runner; do not leave raw replies.
 const changed=await q(db,'UPDATE '+PAPER_QUEUE+" SET status='CONSUMED',result_json=NULL,result_sha256=NULL WHERE id=? AND status='READY' AND result_sha256=? AND expires_ms>?",[receipt.id,r.result_sha256,clock()]);
 need(changed.rowsAffected===1,'PAPER_BRIDGE_RECEIPT');return raw;
}
export async function askViaWorker(db,{id,model,prompt,clock=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 const receipt=await enqueuePaper(db,{id,model,prompt,clock});
 while(clock()<receipt.expires){
  const result=await readPaperResult(db,receipt,clock);
  if(result!==null)return result;
  await sleep(2500);
 }
 throw Error('PAPER_BRIDGE_EXPIRED');
}
