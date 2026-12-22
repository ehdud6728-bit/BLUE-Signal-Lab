/** Retrospective reference only. Never writes the forward ledger or source data. */
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {receipts,signals,readPrices,window,classifyDiscovery,observe,pathState} from './env20-p2-forward.mjs';
export const HISTORY_VERSION='BLUE_P2_HISTORY_20261222_V1',TABLE='blue_env20_p2_history_archive_v1';
const sha=x=>createHash('sha256').update(x).digest('hex'),hash=x=>sha(JSON.stringify(x)),need=(x,m)=>{if(!x)throw Error(m)},k=r=>r.day+'|'+r.code, pct=(a,b)=>100*(a/b-1);
const count=(rows,field)=>{const c={};for(const x of rows)c[x[field]]=(c[x[field]]??0)+1;return c};
const order=(a,b)=>a.day.localeCompare(b.day)||a.code.localeCompare(b.code);
const hashMembers=(a)=>hash(a.sort((x,y)=>x[0].localeCompare(y[0])||x[1].localeCompare(y[1])));
const med=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?(s[(s.length-1)>>1]+s[s.length>>1])/2:null;};
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const q=(db,sql,args=[])=>db.execute({sql,args});
const day=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const projection=b=>[b.day,b.code,b.market,b.open,b.high,b.low,b.close,b.amount];
export function validateManifest(m){
 need(m?.version===HISTORY_VERSION,'HISTORY_MANIFEST');
 for(const [id,v] of Object.entries({recent:m.recent,v3:m.v3})){
  need(v.calendar.length>=36&&v.calendar.length<=500&&v.calendar.every((d,i)=>day(d)&&(!i||d>v.calendar[i-1]))&&v.calendar.at(-1)===v.end&&v.end<'2026-12-22'&&v.days.length<=20&&v.days.every((d,i)=>v.calendar.includes(d)&&(!i||d>v.days[i-1]))&&/^[a-f0-9]{64}$/.test(v.member_sha256)&&/^[a-f0-9]{64}$/.test(v.source_path_sha256)&&/^[a-f0-9]{64}$/.test(v.preview_payload_sha256),'HISTORY_MANIFEST_DATES');
  need(v.target_count===(id==='recent'?11:65),'HISTORY_EXPECTED_COUNT');
 }
}
export function v3Seed(r,cal,prices,verified){
 const i=cal.indexOf(r.day),d0=prices.get(k(r)),ds=cal.slice(i-20,i+1);
 if(i<20||!d0||ds.length!==21||ds.some(d=>!verified.has(d)))return null;
 const a=ds.map(d=>prices.get(d+'|'+r.code)?.amount);
 if(a.some(x=>!Number.isSafeInteger(x)||x<0))return null;
 const total=a.slice(0,20).reduce((s,z)=>s+BigInt(z),0n),n=20n*BigInt(a.at(-1));
 if(total<=0n||n*2n<total||n>=total||!window(r.day,r.code,cal,prices,verified,0,5))return null;
 const strict=classifyDiscovery(r,cal,prices,verified);
 return {...r,status:'TARGET',market:d0.market,d0_close:d0.close,d0_low:d0.low,amount_numerator:String(n),amount_denominator:String(total),history_hash:strict.history_hash};
}
export function buildCases(seeds,cal,prices,verified,end){
 const seen=new Set(),out=[];
 for(const s of [...seeds].sort(order)){
  let bars=[];const max=Math.min(15,cal.indexOf(end)-cal.indexOf(s.day));need(max>=0,'HISTORY_OFFSET');
  for(let i=0;i<=max;i++){const p=window(s.day,s.code,cal,prices,verified,0,i);if(!p)break;bars=p;}
  const offset=bars.length?bars.length-1:null,asof=bars.at(-1)?.day??null,full=offset===max,strict=!!s.history_hash;
  const state=bars.length?pathState(bars):{stage:'NOT_OBSERVED'};
  let obs=strict&&asof?observe(s,asof,cal,prices,verified):null,dec=null;
  if(strict&&state.p2!==undefined&&offset>=state.p2+2)dec=observe(s,bars[state.p2+2].day,cal,prices,verified);
  if(dec?.decision){
   const key=dec.p2_day+'|'+s.code;
   if(seen.has(key))dec={...dec,decision:'DUPLICATE_OPPORTUNITY'};seen.add(key);
  }else if(state.p2!==undefined)seen.add(state.p2_day+'|'+s.code);
  const outcomes=[];
  if(dec&&['CONFIRM','NO_CONFIRM'].includes(dec.decision)){
   for(const [h,j] of [['P2_PLUS5',state.p2+5],['D0_PLUS15',15]]){
    if(j>max)continue;
    if(offset<j){outcomes.push({horizon:h,status:'UNKNOWN_SOURCE_OR_PATH',end:cal[cal.indexOf(s.day)+j],observed:end});continue;}
    const path=bars.slice(state.p2+3,j+1),entry=path[0].open;
    outcomes.push({horizon:h,status:'COMPLETE',end:bars[j].day,observed:end,entry_day:path[0].day,ret:pct(path.at(-1).close,entry),mfe:pct(Math.max(...path.map(b=>b.high)),entry),mae:pct(Math.min(...path.map(b=>b.low)),entry),...(offset>=state.p2+5?{reclaim_by_p2_5:bars.slice(state.p2+3,state.p2+6).some(b=>b.close>state.peak_close)}:{})});
   }
  }
  let group=!full||!strict?'UNKNOWN':dec?.decision==='ALREADY_RECLAIMED'?'EARLY':dec?.decision==='DUPLICATE_OPPORTUNITY'?'DUPLICATE':dec?.decision??(obs?.already_reclaimed?'EARLY':state.stage==='NO_FIRST_WAVE'||state.stage==='NO_P2'?'NO_PATTERN':state.stage==='WAIT_FIRST_WAVE'||state.stage==='WAIT_P2'?'WAIT':'PULLBACK');
  const peak=state.peak!==undefined?bars[state.peak]?.close:null;
  out.push({day:s.day,code:s.code,market:s.market,display_name:s.name||null,name_asof_day:s.name?s.day:null,d0_close:s.d0_close,d0_low:s.d0_low,amount_ratio:Number(s.amount_numerator)/Number(s.amount_denominator),asof,offset,stage:!full?'PATH_UNKNOWN':!strict?'SOURCE_CHANGED_OR_MISSING':state.stage,group,first_wave_pct:peak?pct(peak,s.d0_close):null,dip_pct:state.dip_pct??null,p2_day:state.p2_day??null,peak_close:peak,decision:dec?.decision??null,decision_day:dec?.asof??null,features:obs?.features??{},decision_features:dec?.decision?dec.features:null,outcomes,chart_status:bars.length?'VERIFIED_CAPTURE_PATH':'NOT_AVAILABLE',bars:bars.map(({day,open,high,low,close,volume})=>({day,open,high,low,close,volume})),history_quality:!strict?'HISTORY_MISSING':!full?'PATH_INCOMPLETE':'COMPLETE_TO_CUTOFF'});
 }
 return out.sort((a,b)=>b.day.localeCompare(a.day)||a.code.localeCompare(b.code));
}
function cohort(rows,g,h){
 const a=rows.filter(r=>r.decision===g),o=a.flatMap(r=>r.outcomes.filter(x=>x.horizon===h)),good=o.filter(x=>x.status==='COMPLETE');
 return {decisions:a.length,complete:good.length,unknown:o.length-good.length,pending:a.length-o.length,positive:good.filter(x=>x.ret>0).length,mean:avg(good.map(x=>x.ret)),median:med(good.map(x=>x.ret)),mean_mfe:avg(good.map(x=>x.mfe)),mean_mae:avg(good.map(x=>x.mae))};
}
export function assemble(id,m,discovery,rows){
 const cohorts=Object.fromEntries(['CONFIRM','NO_CONFIRM'].map(g=>[g,Object.fromEntries(['P2_PLUS5','D0_PLUS15'].map(h=>[h,cohort(rows,g,h)]))]));
 return {version:HISTORY_VERSION,lane:id,member_sha256:m.member_sha256,source_path_sha256:m.source_path_sha256,reference:m.reference,asof:m.end,from:m.days[0],capture_days:m.days,total:rows.length,page:1,page_size:Math.max(1,rows.length),discoveries:count(discovery,'status'),groups:count(rows,'group'),cohorts,rows,status:'READY'};
}
export async function buildLane(db,id,m){
 const cal=m.calendar,verified=await receipts(db,cal),rows=[],discovery=[];
 if(id==='recent'){
  const src=await signals(db,m.days,verified);
  need(JSON.stringify(src.audited)===JSON.stringify(m.days),'HISTORY_RECENT_SIGNAL_DAYS');
  const prices=await readPrices(db,cal,[...new Set(src.seeds.map(r=>r.code))].sort());
  const d=src.seeds.map(r=>classifyDiscovery(r,cal,prices,verified));
  need(d.length===m.source_count&&hashMembers(d.map(r=>[r.day,r.code,r.status,r.history_hash??null]))===m.member_sha256,'HISTORY_RECENT_MEMBERSHIP');
  const target=d.filter(r=>r.status==='TARGET');
  need(hashMembers(target.map(r=>[r.day,r.code,window(r.day,r.code,cal,prices,verified,-20,cal.indexOf(m.end)-cal.indexOf(r.day))?.map(projection)??null]))===m.source_path_sha256,'HISTORY_RECENT_PATH');
  discovery.push(...d);rows.push(...buildCases(target,cal,prices,verified,m.end));
 }else{
  const allPrices=new Map(),seeds=[];
  for(const day of m.days){
   const src=await signals(db,[day],verified);need(src.audited.length===1&&src.audited[0]===day,'HISTORY_V3_SIGNAL_DAY');
   const i=cal.indexOf(day),span=cal.slice(i-20,i+16);
   need(span.length===36&&span.at(-1)<m.end,'HISTORY_V3_D15');
   const prices=await readPrices(db,span,[...new Set(src.seeds.map(r=>r.code))].sort());
   for(const r of src.seeds){const v=v3Seed(r,cal,prices,verified);if(v)seeds.push(v);}
   for(const [k,b] of prices)allPrices.set(k,b);
  }
  need(hashMembers(seeds.map(r=>[r.day,r.code,r.amount_numerator,r.amount_denominator]))===m.member_sha256,'HISTORY_V3_MEMBERSHIP');
  need(hashMembers(seeds.map(r=>[r.day,r.code,cal.slice(cal.indexOf(r.day)-20,cal.indexOf(r.day)+16).map(d=>allPrices.get(d+'|'+r.code)).filter(Boolean).map(projection)]))===m.source_path_sha256,'HISTORY_V3_PATH');
  discovery.push(...seeds);rows.push(...buildCases(seeds,cal,allPrices,verified,m.end));
 }
 need(rows.length===m.target_count,'HISTORY_TARGET_COUNT');
 return assemble(id,m,discovery,rows);
}
export async function publish(db,lane){
 const raw=JSON.stringify(lane),h=sha(raw);need(Buffer.byteLength(raw)<=1024*1024,'HISTORY_PAYLOAD_BOUND');
 await q(db,'CREATE TABLE IF NOT EXISTS '+TABLE+'(lane TEXT PRIMARY KEY,payload_json TEXT NOT NULL,payload_sha256 TEXT NOT NULL)');
 // Immutable, retry safe. A different payload is refused, not overwritten.
 await q(db,'INSERT INTO '+TABLE+' VALUES(?,?,?) ON CONFLICT DO NOTHING',[lane.lane,raw,h]);
 const r=(await q(db,'SELECT payload_json,payload_sha256 FROM '+TABLE+' WHERE lane=?',[lane.lane])).rows;
 need(r.length===1&&String(r[0].payload_json)===raw&&String(r[0].payload_sha256)===h,'HISTORY_PUBLISH_CONFLICT');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let db;try{
  const mode=process.argv[2];need(['preview','publish'].includes(mode),'HISTORY_MODE');
  if(mode==='publish')need(process.env.GITHUB_REPOSITORY==='ehdud6728-bit/BLUE-Signal-Lab'&&process.env.GITHUB_REF==='refs/heads/main'&&process.env.GITHUB_EVENT_NAME==='push','HISTORY_PUBLISH_SCOPE');
  const manifest=JSON.parse(await readFile('research/p2-history-manifest.json','utf8'));validateManifest(manifest);
  const {createClient}=await import('@libsql/client');db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
  const output={version:HISTORY_VERSION,mode,lanes:[]};
  for(const id of ['recent','v3']){
   try{
    const lane=await buildLane(db,id,manifest[id]),raw=JSON.stringify(lane);
    // Lock the independently inspected real-data preview, including volume and all feature values.
    need(sha(raw)===manifest[id].preview_payload_sha256,'HISTORY_PREVIEW_PAYLOAD_CHANGED');
    const {validateHistoryLane}=await import('../../worker/src/turso-p2-history-view.ts');
    await validateHistoryLane(id,raw,sha(raw));
    if(mode==='publish')await publish(db,lane);
    output.lanes.push({lane:id,status:'READY',total:lane.total,member_sha256:lane.member_sha256,source_path_sha256:lane.source_path_sha256,payload_sha256:hash(lane),groups:lane.groups,quality:count(lane.rows,'history_quality'),chart_count:lane.rows.filter(r=>r.bars.length).length,d15:lane.rows.filter(r=>r.bars.length===16).length,cohorts:lane.cohorts});
   }catch(e){output.lanes.push({lane:id,status:'BLOCKED',reason:/^(HISTORY|P2)_[A-Z_]+$/.test(String(e?.message))?e.message:'SOURCE_OR_STORAGE_ERROR'});}
  }
  await mkdir('output/p2-history',{recursive:true});await writeFile('output/p2-history/aggregate.json',JSON.stringify(output,null,2));console.log('BLUE_P2_HISTORY',JSON.stringify(output));
  if(output.lanes.some(r=>r.status!=='READY'))process.exitCode=1;
 }catch(e){console.error('BLUE_P2_HISTORY_FAILED',/^HISTORY_[A-Z_]+$/.test(String(e?.message))?e.message:'UNCLASSIFIED');process.exitCode=1;}finally{db?.close();}
}
