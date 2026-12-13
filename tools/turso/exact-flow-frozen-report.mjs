/** Existing frozen-cohort descriptive statistics only; no signal combinations or fresh outcome prices. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {bundle,buildReport} from './direction-research.mjs';
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
const sha=x=>createHash('sha256').update(x).digest('hex');
async function run(){
 const b=await bundle(),p=JSON.parse(await readFile('output/direction/flow-features.json','utf8'));
 need(p.schema==='BLUE_DIRECTION_FLOW_FEATURES_V1'&&p.source_digest===sha(JSON.stringify(b))&&b.events.length===3775,'FLOW_REPORT_SOURCE');
 need(p.proof?.status==='EXACT_SERIES_FROZEN_COHORT_DESCRIPTIVE_ONLY'&&p.proof.coverage.attempted_codes===p.proof.coverage.required_codes&&!p.proof.coverage.series_status.UNAVAILABLE,'FLOW_REPORT_COVERAGE');
 need(Object.keys(p.features).length===b.events.length,'FLOW_REPORT_EVENT_COUNT');
 for(const e of b.events){
  const a=p.features[e.day+'|'+e.code];
  need(a&&Object.keys(a).length>0&&Object.keys(a).every(k=>/^(prior_)?flow_(foreign_total|institution)_/.test(k)),'FLOW_REPORT_FEATURES');
  e.features.CONTEXT_FLOW=a;
 }
 b.flow_proof=p.proof;
 const report=buildReport(b,'CONTEXT_FLOW');
 report.status='RETROSPECTIVE_DESCRIPTIVE_ONLY';
 report.limits.push('D0 and prior D-1 features are explicitly separate; prior features never use D0. No new outcome prices, no independent full-cohort source or corporate-action verification. No strategy ranking or promotion.');
 await mkdir('output/direction/public',{recursive:true});
 const raw=JSON.stringify(report);
 await writeFile('output/direction/public/exact-flow-report.json',raw,{flag:'wx'});
 console.log('BLUE_FLOW_FROZEN_OUTCOME_REPORT',JSON.stringify({status:report.status,events:b.events.length,rows:report.rows.length,report_sha256:sha(raw),writes:0,research_eligible:false}));
}
run().catch(e=>{console.error('BLUE_FLOW_FROZEN_OUTCOME_FAILED',/^[A-Z_]+$/.test(e.message)?e.message:'SANITIZED');process.exitCode=1});
