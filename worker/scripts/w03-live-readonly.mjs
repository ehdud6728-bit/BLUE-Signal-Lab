// G149 operational read-only diagnostic. No DB writes, no credential output.
import {tursoW03,w03FailureCode} from '../src/turso-w03.ts';
import {G80Missing} from '../src/g80-overlay.ts';
const env=process.env,days=['2026-12-07','2026-12-11'];
const now=()=>Date.now(),safe=e=>e instanceof G80Missing?'G80_OVERLAY_NOT_COLLECTED':w03FailureCode(e);
if(!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN){console.log('TURSO_CONFIG_MISSING');process.exit(1)}
let failed=false;
for(const day of days){
 const started=now();let stage='seed',seed;
 try{
  seed=await tursoW03(env,new URLSearchParams({day,phase:'seed',min_amount_eok:'0'}),day);
  if(seed.status!=='READY'||seed.day!==day||seed.phase!=='seed'||!Array.isArray(seed.items)||new Set(seed.items.map(x=>x.code)).size!==seed.items.length)throw Error('SEED_CONTRACT');
  console.log(JSON.stringify({day,stage,observed:seed.observed,eligible:seed.eligible,seeds:seed.items.length,elapsed_ms:now()-started}));
  stage='check';let next=0;const out=new Array(seed.items.length);
  await Promise.all(Array.from({length:Math.min(4,seed.items.length)},async()=>{
   for(;;){const i=next++;if(i>=seed.items.length)return;const x=seed.items[i];
    try{
     const r=await tursoW03(env,new URLSearchParams({day,phase:'check',min_amount_eok:'0',proof:seed.overlay_sha256,pairs:x.code+':'+x.close}),day);
     if(r.status!=='READY'||r.phase!=='check'||r.day!==day||r.overlay_sha256!==seed.overlay_sha256||r.observed!==seed.observed||r.eligible!==seed.eligible||r.items.length!==1||r.items[0].code!==x.code||r.items[0].close!==x.close||!['MATCH','NO_MATCH','UNKNOWN'].includes(r.items[0].verdict)||! /^[a-f0-9]{64}$/.test(r.history_proof))throw Error('CHECK_CONTRACT');
     out[i]={verdict:r.items[0].verdict,reason:r.items[0].reason,proof:r.history_proof};
    }catch(e){out[i]={verdict:'ERROR',reason:safe(e)};}
   }
  }));
  const counts={},reasons={};for(const x of out){if(!x)throw Error('CHECK_MISSING');counts[x.verdict]=(counts[x.verdict]??0)+1;if(x.reason){const k=/^(HISTORY_[A-Z_]+|LINE_PARITY_FAILED|G147_[A-Z_]+|W03_STORAGE_READ_FAILED|G80_OVERLAY_NOT_COLLECTED)$/.test(x.reason)?x.reason:'OTHER';reasons[k]=(reasons[k]??0)+1;}}
  const proofs=new Set(out.filter(x=>x.proof).map(x=>x.proof));
  if(counts.ERROR||proofs.size>1)failed=true;
  if(seed.items.length&&!(counts.MATCH||counts.NO_MATCH))failed=true;
  console.log(JSON.stringify({day,stage,status:counts.ERROR||proofs.size>1?'READ_FAILED':counts.UNKNOWN?'READ_OK_WITH_UNKNOWN':'READ_OK',counts,reasons,historyProofs:proofs.size,elapsed_ms:now()-started}));
 }catch(e){failed=true;console.log(JSON.stringify({day,stage,status:'READ_FAILED',reason:safe(e),elapsed_ms:now()-started}));}
}
if(failed)process.exitCode=1;
