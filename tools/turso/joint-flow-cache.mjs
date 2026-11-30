/** Retry cache for costly flow collection: authenticated ciphertext only, no raw artifacts. */
import {createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {bundle} from './direction-research.mjs';
const root='output/direction',schema='BLUE_JOINT_FLOW_CACHE_V1',limit=64*1024*1024;
const sha=x=>createHash('sha256').update(x).digest('hex'),need=(x,m)=>{if(!x)throw Error(m)};
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x);
function validate(p,b,digest){
 need(p?.schema==='BLUE_DIRECTION_FLOW_FEATURES_V1'&&p.source_digest===digest&&p.proof?.verified_days>0&&Object.keys(p.features??{}).length===b.events.length&&p.proof.fill?.limit===600,'JOINT_CACHE_SOURCE');
 need(b.events.every(e=>Object.hasOwn(p.features,e.day+'|'+e.code)&&Object.hasOwn(p.features[e.day+'|'+e.code],'prior_flow_institution_buy_turn')),'JOINT_CACHE_EVENTS');
}
function seal(raw,key,source){
 need(raw.length>0&&raw.length<=limit&&hex(source,64),'JOINT_CACHE_SIZE');
 const digest=sha(raw),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);
 c.setAAD(Buffer.from(schema+'|'+source+'|'+digest));
 const bytes=Buffer.concat([c.update(gzipSync(raw)),c.final()]);
 return {schema,source,digest,iv:iv.toString('hex'),tag:c.getAuthTag().toString('hex'),ciphertext:bytes.toString('base64')};
}
function open(p,key,source){
 need(p?.schema===schema&&p.source===source&&hex(p.digest,64)&&hex(p.iv,24)&&hex(p.tag,32)&&typeof p.ciphertext==='string'&&p.ciphertext.length<96*1024*1024,'JOINT_CACHE_ENVELOPE');
 const c=createDecipheriv('aes-256-gcm',key,Buffer.from(p.iv,'hex'));
 c.setAAD(Buffer.from(schema+'|'+source+'|'+p.digest));c.setAuthTag(Buffer.from(p.tag,'hex'));
 const raw=gunzipSync(Buffer.concat([c.update(Buffer.from(p.ciphertext,'base64')),c.final()]),{maxOutputLength:limit});
 need(sha(raw)===p.digest,'JOINT_CACHE_DIGEST');return raw;
}
async function run(mode){
 const k=process.env.BLUE_RESEARCH_CACHE_KEY;need(typeof k==='string'&&/^[a-fA-F0-9]{64}$/.test(k),'JOINT_CACHE_KEY');
 const key=Buffer.from(k,'hex');
 try {
  const b=await bundle(),source=sha(JSON.stringify(b)),rawPath=join(root,'flow-features.json'),sealed=join(root,'joint-flow.sealed.json');
  if(mode==='--seal'){const raw=await readFile(rawPath);validate(JSON.parse(raw),b,source);const e=seal(raw,key,source);await writeFile(sealed,JSON.stringify(e));console.log('BLUE_JOINT_CACHE_SEALED',e.digest);}
  else if(mode==='--restore'){const p=JSON.parse(await readFile(sealed,'utf8')),raw=open(p,key,source);validate(JSON.parse(raw),b,source);await writeFile(rawPath,raw);console.log('BLUE_JOINT_CACHE_RESTORED',p.digest);}
  else throw Error('JOINT_CACHE_MODE');
 }finally{key.fill(0)}
}
function test(){
 const key=Buffer.alloc(32,4),source='a'.repeat(64),raw=Buffer.from('fixture'),p=seal(raw,key,source);
 need(open(p,key,source).equals(raw),'JOINT_CACHE_TEST');
 for(const [e,s] of [[{...p,tag:'0'.repeat(32)},source],[p,'b'.repeat(64)]]){let failed=false;try{open(e,key,s)}catch{failed=true}need(failed,'JOINT_CACHE_TAMPER_TEST')}
 console.log('BLUE_JOINT_CACHE_TESTS 3');
}
(async()=>{const mode=process.argv[2];if(mode==='--test')test();else await run(mode)})().catch(e=>{console.error('BLUE_JOINT_CACHE_FAILED',/^[A-Z_0-9]+$/.test(e.message)?e.message:'SANITIZED');process.exitCode=1});
