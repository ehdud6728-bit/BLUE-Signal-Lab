/** One-time read-only reconstruction of run 47367058077, not a new selection.
 * Executed from a checkout of the original commit. No cleartext ranking is emitted.
 */
import {createHash,createPublicKey} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createClient} from '@libsql/client';
import {inspect,dictionaryIdentities,masterIdentities} from './e01-discovery-priority.mjs';
import {seal} from './discovery-high15-case-seal.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const need=(v,m)=>{if(!v)throw Error(m)};
const FROZEN=Object.freeze({
 run:47367058077,commit:'c98445cebf3b13f7abfb78bc92e30aa3d3251f99',
 reference_day:'2026-12-03',payload:'321f9ed1a1fdca08617a6c8ac31fc10f9a90e5736af63ca11cd5bdadbc00578f',
 coverage:'d9ce245caa7fa5b441806e72877c1c997e615fffc9c3536fe80d11ec711d8dba',
 first:'fc09c9729dea0eaad53c8aa54b99ffa6027190d9752e8bf3ce7f70ddcba691e8',
 master:{KOSPI:'dde9275582d9be4e5d5c07a8bc7f1878a19a5833f2a4f60aae0ce7462cd7479f',KOSDAQ:'bbe926f0d5644c9f27af68103da07fcfadd64211eea7f8dd9543956bf5d404b4'},
 dictionary:{
 'business-theme-reference.ts':'d8bb48b867ad8b602a59009a96e2caed41af9acaa12cd8316803fa6126dd9e9d',
 'business-theme-batch-20261204.ts':'461c762ea94256e536b6e9527e422a871e21f7d6d362c1a76005d101979b1332',
 'business-theme-import-20261204.ts':'eb75339bc2cb7177a343af3716309d638e47ec8913a2df25f34508e2408b6f09',
 'business-theme-kosdaq-001-reviewed.ts':'55d431ed6e3ca23a6d87979172d3bac6e64937b736133a6ca3a62f2ec637b9bc'
 }});
const transferPem="-----BEGIN PUBLIC KEY-----\nMIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEApBMRH6pX8xb/AcuVYbdn\naYW5Uvb84OhMd2xIg/kcHrDpPoF+yK2Jzj9FAO8dXz/PIVTZ0O1gUVe/1OEF64s7\nnIOt8RcbRC4ir1bNZkb9uw/Sg8/Xn0BVbLhSpOnYk5o2Xqb0tdGe/7QfAtpWEtnX\nAtQNnOEJvm5aO5j1qyPcvAWUv4uWCNcvt8kXWeoovYzSHBRTpiL8fsA7U0ZpnXfr\n2KuqaRXDeTa7dVta/bdN1IycI0ctRqeRLw7avsRn56jD+yA2/tt/cgsrQcRsnzQG\n2mowUZP1sFlff9wwf73ANKVIpP4AannFejCT84LigiEEbK6bmkqZ/kPzZmoBOeMd\nR0zPfary/uhW6OxkwPAk0/IkEBamEYP8/YSagOHkyg68a2PF6bGqL3Qv1OZ9OKz+\nEPLq0eNHXQ7XyvSfkzZ90IcsuEe/vkHLrmLxWRs60M8rGJv+R7n6DhrJv1lxyYKF\nVmWY9mNQ6M/LpuCNQw/xMNmjiyuEKdg8si5VGnXUCQzNAgMBAAE=\n-----END PUBLIC KEY-----\n";
export const RECIPIENT='07ea901904ebe29ab31e6fe0032974f2b2511fea6b0fd516ad2bdab3b56ab57f';
export function verifyRecovery(report,privateReport,expected=FROZEN){
 need(report?.selected===500&&report.reference_day===expected.reference_day&&report.full_days===12&&report.partial_days===2&&report.writes===0,'E01_RECOVERY_COUNTS');
 need(sha(JSON.stringify(report.coverage))===expected.coverage,'E01_RECOVERY_COVERAGE_CHANGED');
 need(sha(JSON.stringify(report.first_batch))===expected.first,'E01_RECOVERY_FIRST_BATCH_CHANGED');
 const raw=JSON.stringify(privateReport);
 need(privateReport?.ranked?.length===500&&sha(raw)===expected.payload,'E01_RECOVERY_PAYLOAD_CHANGED');
 return raw;
}
export function frozenReader(db){
 return {execute(q){
  need(typeof q?.sql==='string'&&/^SELECT\b/i.test(q.sql),'E01_RECOVERY_NON_SELECT');
  // Original run explicitly lacked Dec 4 audit. The reconstruction is as-of
  // that immutable observation, not the later database state.
  if(q.args?.[0]==='2026-12-04'){
   need(q.sql==='SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?','E01_RECOVERY_UNEXPECTED_LATE_DAY');
   return Promise.resolve({rows:[]});
  }
  return db.execute(q);
 }};
}
async function main(){
 const sources=[];
 for(const [file,hash] of Object.entries(FROZEN.dictionary)){
  const data=await readFile('web/src/'+file,'utf8');need(sha(data)===hash,'E01_RECOVERY_DICTIONARY_CHANGED');sources.push(data);
 }
 const dictionary=dictionaryIdentities(sources);need(dictionary.size===40,'E01_RECOVERY_DICTIONARY_COUNT');
 const masterData=JSON.parse(await readFile('output/dart-theme-pilot/master.json','utf8'));
 const today=new Date(Date.now()+32400000).toISOString().slice(0,10);
 const master=masterIdentities(masterData,today);
 const url=process.env.TURSO_DATABASE_URL,authToken=process.env.TURSO_AUTH_TOKEN;
 need(/^(libsql|https):\/\//.test(url||'')&&authToken,'E01_RECOVERY_CONFIG');
 const db=createClient({url,authToken,intMode:'string'});
 try{
  const {report,privateReport}=await inspect(frozenReader(db),dictionary,master);
  const raw=verifyRecovery(report,privateReport);
  need(sha(createPublicKey(transferPem).export({type:'spki',format:'der'}))===RECIPIENT,'E01_RECOVERY_RECIPIENT');
  const envelope=seal(raw,transferPem);
  need(envelope.payload_sha256===FROZEN.payload&&envelope.recipient_sha256===RECIPIENT,'E01_RECOVERY_ENVELOPE');
  const summary={schema:'BLUE_E01_FROZEN_RECOVERY_V1',status:'EXACT_PAYLOAD_MATCH',source_run:FROZEN.run,source_commit:FROZEN.commit,reference_day:FROZEN.reference_day,selected:500,remaining_after_first_batch:450,coverage_sha256:FROZEN.coverage,first_batch_sha256:FROZEN.first,private_payload_sha256:FROZEN.payload,recipient_sha256:RECIPIENT,master_receipt_day:masterData.receipt_day,master_hashes:masterData.hashes,master_hashes_equal_original:['KOSPI','KOSDAQ'].every(m=>masterData.hashes[m]===FROZEN.master[m]),writes:0};
  await mkdir('output/e01-frozen-recovery',{recursive:true});
  await writeFile('output/e01-frozen-recovery/ranking.sealed.json',JSON.stringify(envelope)+'\n');
  await writeFile('output/e01-frozen-recovery/report.json',JSON.stringify(summary,null,2)+'\n');
  console.log('BLUE_E01_FROZEN_RECOVERY',JSON.stringify(summary));
 }finally{db.close()}
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)main().catch(e=>{console.error('BLUE_E01_FROZEN_RECOVERY_FAILED',/^(E01_|V2_REPLAY_)[A-Z0-9_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
