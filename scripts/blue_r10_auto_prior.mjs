// Read-only selection of prior successful R10 evidence. No DB writes.
import {pathToFileURL} from 'node:url';
import {appendFileSync} from 'node:fs';

export function selectPrior(runs, artifactsByRun){
 for(const r of runs){
  if(r.status!=='completed'||r.conclusion!=='success'||r.head_branch!=='main')continue;
  const all=artifactsByRun.get(r.id);
  if(!Array.isArray(all))throw Error('ARTIFACT_LOOKUP_REQUIRED');
  const matches=all.filter(a=>a.name==='BLUE_R10_FORWARD_EVIDENCE');
  if(matches.length>1)throw Error('AMBIGUOUS_PRIOR_ARTIFACT');
  if(!matches.length)continue; // Successful schedule no-op has no artifact.
  if(matches[0].expired!==false)throw Error('LATEST_PRIOR_ARTIFACT_EXPIRED');
  return String(r.id);
 }
 return '';
}
async function main(){
 const repo=process.env.GITHUB_REPOSITORY, token=process.env.GH_TOKEN;
 if(repo!=='ehdud6728-bit/BLUE-Signal-Lab'||!token||!process.env.GITHUB_OUTPUT)throw Error('INVALID_REPOSITORY_OR_AUTH');
 const api='https://api.github.com/repos/'+repo;
 async function get(path){
  const res=await fetch(api+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});
  if(!res.ok)throw Error('GITHUB_API_'+res.status);
  return res.json();
 }
 const asof=process.env.EOD_TARGET_DAY;
 if(!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(asof||'')||!Number.isFinite(Date.parse(asof))||new Date(asof).toISOString().slice(0,10)!==asof)throw Error('INVALID_VERIFIED_EOD_TARGET');
 const data=await get('/actions/workflows/blue_wave_r10_forward.yml/runs?branch=main&status=success&per_page=30');
 if(!Array.isArray(data.workflow_runs))throw Error('INVALID_RUN_RESPONSE');
 const runs=data.workflow_runs.filter(r=>String(r.id)!==process.env.GITHUB_RUN_ID);
 const artifacts=new Map();
 let prior='';
 for(const run of runs){
  if(run.status!=='completed'||run.conclusion!=='success'||run.head_branch!=='main')continue;
  const response=await get('/actions/runs/'+run.id+'/artifacts?per_page=100');
  if(!Array.isArray(response.artifacts)||response.total_count>100)throw Error('INVALID_ARTIFACT_RESPONSE');
  if(!response.artifacts.some(a=>a.name==='BLUE_R10_FORWARD_EVIDENCE')){
   const jobs=await get('/actions/runs/'+run.id+'/jobs?per_page=100');
   if(!Array.isArray(jobs.jobs)||jobs.total_count>100)throw Error('INVALID_JOB_RESPONSE');
   const capture=jobs.jobs.flatMap(j=>j.steps||[]).find(x=>x.name==='Capture and evaluate verified EOD data');
   if(!capture||capture.conclusion!=='skipped')throw Error('SUCCESSFUL_CAPTURE_ARTIFACT_MISSING');
  }
  artifacts.set(run.id,response.artifacts);
  prior=selectPrior([run],artifacts);
  if(prior)break;
 }
 if(!prior&&Number(data.total_count)>runs.length)throw Error('PRIOR_SEARCH_LIMIT_REACHED');
 appendFileSync(process.env.GITHUB_OUTPUT,'asof='+asof+'\nprior_run='+prior+'\nready='+Boolean(prior)+'\n');
 console.log(prior?'R10_AUTO_PRIOR_FOUND '+prior:'R10_AUTO_WAITING_FOR_INITIAL_MANUAL_CAPTURE');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
