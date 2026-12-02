// Resolve only successful main-branch evidence. Fail closed on lost artifacts.
import {appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export async function select(get,workflow,artifact,captureStep,current){
 const data=await get('/actions/workflows/'+workflow+'/runs?branch=main&status=success&per_page=30');
 if(!Array.isArray(data.workflow_runs))throw Error('INVALID_RUN_LIST');
 for(const run of data.workflow_runs){
  if(String(run.id)===current||run.status!=='completed'||run.conclusion!=='success'||run.head_branch!=='main'||run.event==='pull_request')continue;
  const a=await get('/actions/runs/'+run.id+'/artifacts?per_page=100');
  if(!Array.isArray(a.artifacts)||a.total_count>100)throw Error('INVALID_ARTIFACT_LIST');
  const m=a.artifacts.filter(x=>x.name===artifact);
  if(m.length>1)throw Error('AMBIGUOUS_ARTIFACT');
  if(m.length===1){if(m[0].expired!==false)throw Error('LATEST_EVIDENCE_EXPIRED');return String(run.id);}
  const j=await get('/actions/runs/'+run.id+'/jobs?per_page=100');
  if(!Array.isArray(j.jobs)||j.total_count>100)throw Error('INVALID_JOB_LIST');
  const s=j.jobs.flatMap(x=>x.steps||[]).find(x=>x.name===captureStep);
  // Successful no-op may skip capture. A completed capture without artifact is not a no-op.
  if(!s||s.conclusion!=='skipped')throw Error('SUCCESSFUL_CAPTURE_ARTIFACT_MISSING');
 }
 if(Number(data.total_count)>data.workflow_runs.length)throw Error('PRIOR_SEARCH_LIMIT');
 return '';
}
async function main(){
 const repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN;
 if(repo!=='ehdud6728-bit/BLUE-Signal-Lab'||!token||!process.env.GITHUB_OUTPUT)throw Error('INVALID_REPO_OR_AUTH');
 async function get(path){
  const res=await fetch('https://api.github.com/repos/'+repo+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});
  if(!res.ok)throw Error('GITHUB_API_'+res.status);return res.json();
 }
 const current=process.env.GITHUB_RUN_ID;
 const source=await select(get,'blue_wave_r10_forward.yml','BLUE_R10_FORWARD_EVIDENCE','Capture and evaluate verified EOD data',current);
 if(!source)throw Error('R10_SOURCE_NOT_AVAILABLE');
 const prior=await select(get,'blue_rhythm_forward_v1.yml','BLUE_RHYTHM_FORWARD_V1','Capture frozen rhythm observations',current);
 appendFileSync(process.env.GITHUB_OUTPUT,'source_run='+source+'\nprior_run='+prior+'\n');
 console.log('STAGE5_SOURCE '+source+' PRIOR '+(prior||'INITIAL'));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
