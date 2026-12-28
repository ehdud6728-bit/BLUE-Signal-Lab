// No DB calls. A completed, trusted same-repository parent must have the
// explicit apply-only receipt. Never infer the trading day from runner time.
import {readFileSync,writeFileSync,mkdirSync,appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const REPO='ehdud6728-bit/BLUE-Signal-Lab',NAME='BLUE_EOD_FOLLOWUP_RECEIPT';
const need=(x,m)=>{if(!x)throw Error(m)};
const day=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>/^\d+$/.test(String(x||''));
const count=x=>Number.isInteger(x)&&x>=1700&&x<=10000;
export function trustedParent(e){
 const r=e?.workflow_run;
 need(e?.repository?.full_name===REPO&&r?.head_repository?.full_name===REPO&&r.head_branch==='main'&&r.conclusion==='success'&&r.status==='completed'&&['schedule','workflow_dispatch'].includes(r.event)&&r.path==='.github/workflows/blue_turso_daily_verified_eod_auto.yml'&&id(r.id),'UNTRUSTED_EOD_PARENT');
 return r;
}
export function seal(manifest,g80,{target,run,event,mode,signalSaved}){
 need(day(target)&&id(run)&&['schedule','workflow_dispatch'].includes(event)&&mode==='apply','INVALID_EOD_SEAL_SCOPE');
 const m=manifest?.days?.[0],g=g80?.results?.[0];
 need(manifest?.format==='BLUE_TURSO_VERIFIED_EOD_RANGE_V1'&&manifest.start_day===target&&manifest.end_day===target&&manifest.days.length===1&&m?.day===target&&count(m.rows)&&manifest.total_rows===m.rows&&['KRX_PYKRX_EXACT_DAY_VERIFIED','KRX_OPENAPI_EXACT_DAY_VERIFIED'].includes(m.source)&&sha(m.sha256),'INVALID_EOD_SEAL_MANIFEST');
 need(g80?.mode==='apply'&&g80.scope==='single'&&g80.end===target&&g80.expected===1&&g80.completed===1&&g80.results.length===1&&g?.day===target&&g.status==='STORED_VERIFIED'&&g.observed===m.rows&&g.source_day_sha256===m.sha256,'INVALID_G80_SEAL');
 return {schema:'BLUE_EOD_FOLLOWUP_V1',day:target,run_id:String(run),event,source:m.source,rows:m.rows,hash:m.sha256,signal_saved:signalSaved===true};
}
export function validateReceipt(r,parent){
 need(r?.schema==='BLUE_EOD_FOLLOWUP_V1'&&r.run_id===String(parent.id)&&r.event===parent.event&&day(r.day)&&count(r.rows)&&sha(r.hash)&&['KRX_PYKRX_EXACT_DAY_VERIFIED','KRX_OPENAPI_EXACT_DAY_VERIFIED'].includes(r.source)&&typeof r.signal_saved==='boolean','INVALID_EOD_FOLLOWUP_RECEIPT');
 return r;
}
export function locateReceipt(data){
 need(Array.isArray(data?.artifacts)&&Number.isInteger(data.total_count)&&data.total_count<=100,'EOD_ARTIFACT_LIST');
 const matches=data.artifacts.filter(a=>a.name===NAME);
 need(matches.length<=1,'AMBIGUOUS_EOD_RECEIPT');
 if(!matches.length)return false;
 need(matches[0].expired===false,'EOD_RECEIPT_EXPIRED');return true;
}
export function alreadyPublished(archive,target){
 need(day(archive?.asof)&&day(target),'INVALID_ARCHIVE_DAY');return archive.asof>=target;
}
// Scheduled/manual recovery uses only Actions metadata; never scans market data.
export async function locateRecoveryParent(get){
 const data=await get('/actions/workflows/blue_turso_daily_verified_eod_auto.yml/runs?branch=main&status=success&per_page=8');
 need(Array.isArray(data?.workflow_runs)&&data.workflow_runs.length<=8,'INVALID_RECOVERY_RUN_LIST');
 for(const candidate of data.workflow_runs){
  if(!['schedule','workflow_dispatch'].includes(candidate.event))continue;
  const parent=trustedParent({repository:{full_name:REPO},workflow_run:candidate});
  if(locateReceipt(await get('/actions/runs/'+parent.id+'/artifacts?per_page=100')))return parent;
 }
 return null;
}
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const output=x=>appendFileSync(process.env.GITHUB_OUTPUT,Object.entries(x).map(([k,v])=>k+'='+v+'\n').join(''));
async function main(){
 need(process.env.GITHUB_REPOSITORY===REPO&&process.env.GITHUB_REF==='refs/heads/main','WRONG_EOD_FOLLOWUP_REPOSITORY');
 const mode=process.argv[2];
 if(mode==='seal'){
  const r=seal(read('output/turso_daily_eod/manifest.json'),read('output/g82/SUMMARY.json'),{target:process.env.TRADE_DAY,run:process.env.GITHUB_RUN_ID,event:process.env.GITHUB_EVENT_NAME,mode:process.env.MODE,signalSaved:process.env.SIGNAL_SAVED==='true'});
  mkdirSync('output/eod-followup',{recursive:true});writeFileSync('output/eod-followup/receipt.json',JSON.stringify(r)+'\n');console.log('BLUE_EOD_FOLLOWUP_SEALED',JSON.stringify(r));return;
 }
 const event=process.env.GITHUB_EVENT_NAME;
 const recovery=event==='schedule'||(event==='workflow_dispatch'&&process.env.RECOVERY_REQUESTED==='true');
 need((event==='workflow_run'||recovery)&&process.env.GH_TOKEN&&process.env.GITHUB_OUTPUT,'INVALID_FOLLOWUP_EVENT');
 const direct=event==='workflow_run'?trustedParent(read(process.env.GITHUB_EVENT_PATH)):null;
 async function get(path){const res=await fetch('https://api.github.com/repos/'+REPO+path,{headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(15000)});need(res.ok,'EOD_FOLLOWUP_API_'+res.status);return res.json()}
 if(mode==='locate'){
  const parent=direct||await locateRecoveryParent(get);
  const present=!!parent&&(recovery||locateReceipt(await get('/actions/runs/'+parent.id+'/artifacts?per_page=100')));
  output({present,parent_id:present?parent.id:''});console.log(present?'EOD_RECEIPT_FOUND':'EOD_RECEIPT_NOT_PRESENT_SKIP');return;
 }
 need(mode==='validate','INVALID_FOLLOWUP_MODE');
 if(recovery)need(id(process.env.EOD_PARENT_ID),'INVALID_RECOVERY_PARENT_ID');
 const parent=direct||trustedParent({repository:{full_name:REPO},workflow_run:await get('/actions/runs/'+process.env.EOD_PARENT_ID)});
 if(recovery)need(String(parent.id)===process.env.EOD_PARENT_ID,'RECOVERY_PARENT_ID_MISMATCH');
 const r=validateReceipt(read('input/eod-followup/receipt.json'),parent);
 const kind=process.env.FOLLOWUP_KIND;need(['pattern','r10','rotation'].includes(kind)&&(!recovery||kind==='pattern'),'INVALID_FOLLOWUP_KIND');
 if(kind==='pattern'){
  if(process.env.PUBLISH_ENABLED==='true'&&alreadyPublished(read('research/adaptive-history/latest.json'),r.day)){output({ready:false});console.log('EOD_PATTERN_ALREADY_PUBLISHED');return;}
  if(process.env.PUBLISH_ENABLED!=='true'){
   const name='BLUE_EOD_PATTERN_DONE_'+r.day;
   const data=await get('/actions/artifacts?name='+name+'&per_page=100');
   need(Array.isArray(data.artifacts)&&Number.isInteger(data.total_count)&&data.total_count<=100,'PATTERN_DONE_LIST');
   for(const a of data.artifacts.filter(x=>x.name===name&&x.expired===false&&id(x.workflow_run?.id))){
    const run=await get('/actions/runs/'+a.workflow_run.id);
    if(run.conclusion==='success'&&run.head_branch==='main'&&['workflow_run','schedule','workflow_dispatch'].includes(run.event)&&run.path==='.github/workflows/blue_pattern_performance_audited.yml'){output({ready:false});console.log('EOD_PATTERN_ALREADY_STUDIED');return;}
   }
  }
 }
 output({ready:true,day:r.day,hash:r.hash,rows:r.rows});console.log('EOD_FOLLOWUP_TARGET',r.day,'signal_saved_by_parent='+r.signal_saved);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('BLUE_EOD_FOLLOWUP_FAILED',/^[A-Z0-9_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
