// G150 operational stored snapshot verification. No writes or credentials in output.
import {tursoW03Snapshot,W03SnapshotMissing} from '../src/turso-w03-snapshot.ts';
import {G80Missing} from '../src/g80-overlay.ts';
import {w03Matches} from '../../web/src/w03-research.ts';
const env=process.env,days=['2026-12-07','2026-12-11'];
if(!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN){console.log('TURSO_CONFIG_MISSING');process.exit(1)}
let failed=false;
for(const day of days){
 const started=Date.now();
 try{
  const {snapshot:p}=await tursoW03Snapshot(env,new URLSearchParams({day}),day);
  const counts={MATCH:0,NO_MATCH:0,UNKNOWN:0},reasons={},patterns={base:0,lowrise:0,price:0,symmetry:0};
  for(const x of p.items){counts[x.verdict]++;if(x.reason)reasons[x.reason]=(reasons[x.reason]??0)+1;
   if(x.verdict==='MATCH')for(const k of Object.keys(patterns))if(w03Matches(x.metrics,k))patterns[k]++;
  }
  const allUnknown=p.items.length>0&&counts.UNKNOWN===p.items.length;
  if(allUnknown)failed=true;
  console.log(JSON.stringify({day,status:allUnknown?'ALL_UNKNOWN':counts.UNKNOWN?'STORED_WITH_UNKNOWN':'STORED_VERIFIED',observed:p.observed,eligible:p.eligible,seeds:p.items.length,counts,reasons,patterns,elapsed_ms:Date.now()-started}));
 }catch(e){failed=true;console.log(JSON.stringify({day,status:'READ_FAILED',reason:e instanceof W03SnapshotMissing?'W03_SNAPSHOT_NOT_COLLECTED':e instanceof G80Missing?'G80_OVERLAY_NOT_COLLECTED':'W03_SNAPSHOT_VALIDATION_FAILED',elapsed_ms:Date.now()-started}));}
}
if(failed)process.exitCode=1;
