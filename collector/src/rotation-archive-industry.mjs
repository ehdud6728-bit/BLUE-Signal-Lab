/** G158-only source guard: fresh Q3 and explicit completed-session cutoff. */
import {execFile} from 'node:child_process';
import {masterMembership} from './rotation-leaders.mjs';
const expected=Object.freeze({'1006':'일반서비스','1011':'유통','1013':'운송·창고','1014':'금융','1019':'음식료·담배','1020':'섬유·의류','1021':'종이·목재','1022':'출판·매체복제','1023':'화학','1024':'제약','1025':'비금속','1026':'금속','1027':'기계·장비','1028':'전기·전자','1029':'의료·정밀기기','1030':'운송장비·부품','1031':'기타제조'});
const need=(v,c)=>{if(!v)throw Error(c)};
const day=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const kst=t=>new Date(t.getTime()+32400000).toISOString().slice(0,10);
export function completedCutoff(context,now){
 const {expectedDay,expectedReceipt,calendar,master}=context;
 const receipt=kst(now);
 need(day(expectedDay)&&expectedReceipt===receipt&&expectedDay<=receipt,'ARCHIVE_SOURCE_DATE');
 need(Array.isArray(calendar)&&calendar.length>=2&&calendar.length<=400&&calendar.every((x,i)=>day(x.day)&&Number.isFinite(Date.parse(x.close))&&kst(new Date(x.close))===x.day&&(!i||x.day>calendar[i-1].day))&&calendar[0].day<=receipt&&calendar.at(-1).day>receipt,'ARCHIVE_SOURCE_CALENDAR');
 need(calendar.filter(x=>Date.parse(x.close)<=now.getTime()).at(-1)?.day===expectedDay,'ARCHIVE_SOURCE_NOT_CLOSED');
 need(master?.schema==='BLUE_KIS_STOCK_MASTER_V1'&&master.receipt_day===receipt&&Array.isArray(master.rows)&&master.rows.length<=10000&&['KOSPI','KOSDAQ'].every(m=>/^[a-f0-9]{64}$/.test(master.hashes?.[m])),'ARCHIVE_SOURCE_MASTER');
 return expectedDay;
}
export function guardedQ3(parsed,master){
 need(parsed.market==='KOSDAQ'&&parsed.sector_coverage.status==='COMPLETE_RESPONSE'&&JSON.stringify(parsed.sectors.map(s=>s.code).sort())===JSON.stringify(Object.keys(expected).sort()),'ARCHIVE_Q3_UNIVERSE_DRIFT');
 for(const s of parsed.sectors){
  need(s.name===expected[s.code],'ARCHIVE_Q3_NAME_DRIFT');
  const p=masterMembership(master.rows,'KOSDAQ',s);
  need(p.source==='KIS_MASTER_CODE'&&p.codes.size>0,'ARCHIVE_Q3_MEMBERSHIP');
 }
 return parsed;
}
export function archiveProofRequest(markets,context){
 const a=markets.find(m=>m.market==='KOSPI'),b=markets.find(m=>m.market==='KOSDAQ'),d=context.expectedDay;
 need(a?.benchmark?.day===d&&b?.benchmark?.day===d&&a.benchmark_days.length>=27&&b.benchmark_days.length>=27&&JSON.stringify(a.benchmark_days.slice(-27))===JSON.stringify(b.benchmark_days.slice(-27)),'ARCHIVE_INDEX_CALENDAR');
 need(a.rows.some(s=>s.trend?.day===d)&&b.rows.length===17&&b.rows.every(s=>s.trend?.day===d&&s.trend.previous_day===b.benchmark_days.at(-2)),'ARCHIVE_INDEX_HISTORY');
 const eligible=context.master.rows.filter(r=>r.market==='KOSDAQ').map(r=>r.code);
 return {day:d,eligible,groups:b.rows.map(s=>({market:'KOSDAQ',code:s.code,name:s.name,benchmark:b.benchmark,benchmark_days:b.benchmark_days.slice(-26),trend:s.trend,master_members:[...masterMembership(context.master.rows,'KOSDAQ',s).codes].sort()}))};
}
export function krxProof(request,env){
 const keys=['PATH','HOME','LANG','LC_ALL','TZ','KRX_ID','KRX_PW','KRX_DATA_ID','KRX_DATA_PW'];
 const childEnv=Object.fromEntries(keys.filter(k=>typeof env[k]==='string').map(k=>[k,env[k]]));
 return new Promise(resolve=>{
  const child=execFile('python',['scripts/rotation_archive_krx_proof.py'],{env:childEnv,encoding:'utf8',timeout:240000,maxBuffer:256*1024},(err,stdout)=>{
   if(err)return resolve({status:'UNAVAILABLE',groups:[]});
   try{resolve(JSON.parse(stdout))}catch{resolve({status:'UNAVAILABLE',groups:[]})}
  });
  child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(request));
 });
}
export function completeProof(proof,request){
 return proof?.status==='PASS'&&proof.day===request.day&&Array.isArray(proof.groups)&&proof.groups.length===request.groups.length&&new Set(proof.groups.map(g=>g.code)).size===request.groups.length&&request.groups.every(s=>proof.groups.some(g=>g.code===s.code&&g.history==='PASS'&&g.membership==='PASS'));
}
