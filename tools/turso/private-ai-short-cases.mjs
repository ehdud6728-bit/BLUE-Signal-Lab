import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {verifyCaseBundle} from '../../worker/src/private-ai-case-contract.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
// The raw input is runner-private and never uploaded as an Actions artifact.
// Preserve the first accepted immutable cohort for each published date.
export async function persist(db,raw,mode){
 need(['inspect','apply'].includes(mode),'AI_CASE_MODE');
 need(Buffer.byteLength(raw)<=128*1024*1024,'AI_CASE_BUNDLE_SIZE');
 const b=verifyCaseBundle(JSON.parse(raw));
 const entries=b.groups.map(g=>{
  const payload=JSON.stringify({schema:b.schema,asof:b.asof,window_start:b.window_start,group:g});
  need(Buffer.byteLength(payload)<=2*1024*1024,'AI_CASE_GROUP_SIZE');
  return {g,payload,hash:sha(payload)};
 });
 const summary={asof:b.asof,groups:entries.length,rows:entries.reduce((n,x)=>n+x.g.rows.length,0),source_sha256:b.source_sha256,snapshot_sha256:b.snapshot_sha256};
 if(mode==='inspect')return {...summary,status:'INSPECT_ONLY',writes:0};
 const q=(sql,args=[])=>db.execute({sql,args});
 await q(`CREATE TABLE IF NOT EXISTS blue_private_ai_short_cases_v1(
  asof TEXT NOT NULL,group_name TEXT NOT NULL,pattern TEXT NOT NULL,horizon INTEGER NOT NULL,
  payload_json TEXT NOT NULL,payload_sha256 TEXT NOT NULL,source_sha256 TEXT NOT NULL,snapshot_sha256 TEXT NOT NULL,
  PRIMARY KEY(asof,group_name,pattern,horizon))`);
 // Preflight existing entries before inserting; changed data is never overwritten.
 const existing=(await q('SELECT group_name,pattern,horizon,payload_sha256,snapshot_sha256 FROM blue_private_ai_short_cases_v1 WHERE asof=?',[b.asof])).rows;
 const prior=new Map(existing.map(x=>[x.group_name+'/'+x.pattern+'/'+x.horizon,x]));
 for(const x of entries){
  const old=prior.get(x.g.group+'/'+x.g.pattern+'/'+x.g.horizon);
  need(!old||old.payload_sha256===x.hash&&old.snapshot_sha256===b.snapshot_sha256,'AI_CASE_IMMUTABLE_CONFLICT');
 }
 let inserted=0;
 for(const x of entries){
  const {g,payload,hash}=x;const key=[b.asof,g.group,g.pattern,g.horizon];
  if(!prior.has(g.group+'/'+g.pattern+'/'+g.horizon)){
   await q('INSERT INTO blue_private_ai_short_cases_v1 VALUES(?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',[...key,payload,hash,b.source_sha256,b.snapshot_sha256]);inserted++;
  }
  const found=(await q('SELECT payload_json,payload_sha256,snapshot_sha256 FROM blue_private_ai_short_cases_v1 WHERE asof=? AND group_name=? AND pattern=? AND horizon=?',key)).rows;
  need(found.length===1&&found[0].payload_json===payload&&found[0].payload_sha256===hash&&found[0].snapshot_sha256===b.snapshot_sha256,'AI_CASE_READBACK');
 }
 return {...summary,status:'PRIVATE_CASES_STORED',inserted_or_attempted:inserted,readback_verified:entries.length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let db;
 try{
  const [mode,input]=process.argv.slice(2);
  if(mode==='apply'){const {createClient}=await import('@libsql/client');db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});}
  console.log('BLUE_PRIVATE_AI_SHORT_CASES',JSON.stringify(await persist(db,await readFile(input,'utf8'),mode)));
 }catch(e){console.error('BLUE_PRIVATE_AI_SHORT_CASES_FAILED',/^[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1;}finally{db?.close();}
}
