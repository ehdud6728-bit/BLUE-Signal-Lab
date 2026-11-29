/** Frozen comparable target-hit inputs only. No raw artifact or DB write. */
import {createHash,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {pathToFileURL} from 'node:url';
import {summarizeDynamic} from './post-target-dynamic-exit.mjs';
const SCHEMA='BLUE_TARGET_RESEARCH_CACHE_V1',cutoff='2026-11-27',root='output/early-nov-gc';
const sha=b=>createHash('sha256').update(b).digest('hex');
function need(ok,why){if(!ok)throw Error(why)}
function keyBytes(hex){need(typeof hex==='string'&&/^[0-9a-fA-F]{64}$/.test(hex),'RESEARCH_CACHE_KEY_REQUIRED_64_HEX');return Buffer.from(hex,'hex')}
function encrypt(data,hex){
 const key=keyBytes(hex),plain=Buffer.from(JSON.stringify(data)),digest=sha(plain),iv=randomBytes(12);
 try{need(plain.length<=64*1024*1024,'CACHE_PAYLOAD_LIMIT');const c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(SCHEMA+'|'+digest));const encrypted=Buffer.concat([c.update(gzipSync(plain)),c.final()]);return {schema:SCHEMA,digest,iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),ciphertext:encrypted.toString('base64')}}finally{key.fill(0)}
}
function decrypt(x,hex){
 need(x?.schema===SCHEMA&&/^[a-f0-9]{64}$/.test(x.digest)&&typeof x.ciphertext==='string'&&x.ciphertext.length<90*1024*1024,'CACHE_ENVELOPE');
 const key=keyBytes(hex),iv=Buffer.from(x.iv,'base64'),tag=Buffer.from(x.tag,'base64');need(iv.length===12&&tag.length===16,'CACHE_IV_TAG');
 try{const c=createDecipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(SCHEMA+'|'+x.digest));c.setAuthTag(tag);const plain=gunzipSync(Buffer.concat([c.update(Buffer.from(x.ciphertext,'base64')),c.final()]),{maxOutputLength:64*1024*1024});need(sha(plain)===x.digest,'CACHE_DIGEST');return JSON.parse(plain.toString('utf8'))}finally{key.fill(0)}
}
function packedGroup(period,horizon,sample,cases,calendar,at,sectorAt,baseline){
 return {period,horizon,sample,baseline,cases:cases.map(({e,path,j})=>{
  const i=calendar.indexOf(e.day);need(i>=9,'CACHE_HISTORY');
  const bars=calendar.slice(i-9,i+1+horizon).map(d=>at(d,e.code)??null);
  const sector=path.map(b=>[b.day,sectorAt(b.day,e.code,e.base.market)??null]);
  return {e,path,j,bars,sector};
 })};
}
function validateBundle(b){
 need(b?.schema===SCHEMA&&b.cutoff===cutoff&&Array.isArray(b.calendar)&&b.calendar.at(-1)===cutoff&&b.calendar.every((d,i)=>!i||d>b.calendar[i-1]),'CACHE_SCHEMA');
 need(sha(JSON.stringify(b.calendar))===b.calendar_sha256&&b.sources?.length===19&&b.coverage?.length===40&&b.market_days?.length===40,'CACHE_PROOF');
 need(/^[a-f0-9]{64}$/.test(b.index_sha256)&&new Set(b.coverage.map(x=>x.day)).size===40&&b.coverage.every(x=>/^[a-f0-9]{64}$/.test(x.sha256)&&Number.isSafeInteger(x.rows)&&x.rows>0)&&new Set(b.market_days.map(x=>x.day+'|'+x.market)).size===40&&b.sources.every(x=>/^[a-f0-9]{64}$/.test(x.payload_sha256)&&Number.isSafeInteger(x.n)&&x.n>0),'CACHE_PROOF_IDENTITIES');
 need(new Set(b.sources.map(x=>x.day)).size===19&&b.sources.reduce((n,x)=>n+x.n,0)===3775&&b.sources.filter(x=>x.period==='EARLY').reduce((n,x)=>n+x.n,0)===2099,'CACHE_COHORT');
 const expected={'EARLY|5|ALL_COMPARABLE_TARGET_HITS':340,'EARLY|10|ALL_COMPARABLE_TARGET_HITS':522,'LATE|5|ALL_COMPARABLE_TARGET_HITS':66,'LATE|10|ALL_COMPARABLE_TARGET_HITS':0,'EARLY|5|EARLY_COMMON_HIT_D1_D4_MATURE_H10':338,'EARLY|10|EARLY_COMMON_HIT_D1_D4_MATURE_H10':338};
 need(b.groups?.length===6&&new Set(b.groups.map(g=>[g.period,g.horizon,g.sample].join('|'))).size===6,'CACHE_GROUPS');
 for(const g of b.groups){need(g.cases.length===expected[[g.period,g.horizon,g.sample].join('|')]&&new Set(g.cases.map(c=>c.e.day+'|'+c.e.code)).size===g.cases.length,'CACHE_GROUP_COUNT');
  for(const c of g.cases){const i=b.calendar.indexOf(c.e.day);need(i>=9&&c.path.length===g.horizon&&c.bars.length===10+g.horizon&&c.sector.length===g.horizon&&c.j>=0&&c.j<g.horizon-1,'CACHE_CASE');
   const valid=(x,d)=>x&&x.day===d&&x.code===c.e.code&&['KOSPI','KOSDAQ'].includes(x.market)&&['open','high','low','close','amount'].every(k=>Number.isSafeInteger(x[k])&&x[k]>0)&&x.low<=Math.min(x.open,x.close)&&x.high>=Math.max(x.open,x.close);
   need(valid(c.e.base,c.e.day)&&JSON.stringify(c.bars[9])===JSON.stringify(c.e.base),'CACHE_BASE');
   for(let k=0;k<c.bars.length;k++)need(c.bars[k]===null||valid(c.bars[k],b.calendar[i-9+k]),'CACHE_BAR');
   for(let k=0;k<c.path.length;k++)need(valid(c.path[k],b.calendar[i+1+k])&&c.path[k].market===c.e.base.market&&JSON.stringify(c.path[k])===JSON.stringify(c.bars[10+k])&&c.sector[k][0]===c.path[k].day,'CACHE_PATH');
   need(c.path.findIndex(x=>100n*BigInt(x.high)>=115n*BigInt(c.path[0].open))===c.j,'CACHE_HIT');
  }
 }
 return b;
}
function sign(x){return x>0?'UP':x<0?'DOWN':'FLAT'}
function strata(c,marketAt,sectorAt){
 const e=c.e,h=c.path[c.j],m=marketAt(h.day,e.base.market),d=marketAt(e.day,e.base.market),s=sectorAt(h.day,e.code,e.base.market);
 const relation=d?.index_close>0&&m?.index_close>0?sign(h.close-e.base.close)+'|'+sign(m.index_close-d.index_close):'UNKNOWN';
 return {target_market_trend:m?.trend??'UNKNOWN',target_market_breadth:m?.breadth_state??'UNKNOWN',target_market_turnover:m?.turnover_state??'UNKNOWN',stock_market_direction:relation,target_market_industry_breadth:m?.trend&&m.trend!=='UNKNOWN'&&s?.rest&&s.rest!=='UNKNOWN'?m.trend+'|'+s.rest:'UNKNOWN'};
}
function computeGroup(g,calendar,marketDays){
 const bars=new Map(),sectors=new Map(),m=new Map(marketDays.map(x=>[x.day+'|'+x.market,x]));
 const put=(map,k,v)=>{if(map.has(k))need(JSON.stringify(map.get(k))===JSON.stringify(v),'CACHE_CONFLICT');else map.set(k,v)};
 for(const c of g.cases){for(const b of c.bars)if(b)put(bars,b.day+'|'+b.code,b);for(const [d,s] of c.sector)put(sectors,d+'|'+c.e.code+'|'+c.e.base.market,s)}
 const at=(d,c)=>bars.get(d+'|'+c),marketAt=(d,mk)=>m.get(d+'|'+mk),sectorAt=(d,c,mk)=>sectors.get(d+'|'+c+'|'+mk)??null;
 const calc=xs=>summarizeDynamic(xs,calendar,at,marketAt,sectorAt).find(x=>x.scope==='ALL').policies;
 const all=calc(g.cases);need(JSON.stringify(all)===JSON.stringify(g.baseline),'CACHE_POLICY_PARITY');
 const features={};for(const c of g.cases)for(const [f,v] of Object.entries(strata(c,marketAt,sectorAt))){features[f]??=new Map();if(!features[f].has(v))features[f].set(v,[]);features[f].get(v).push(c)}
 const partitions=Object.entries(features).map(([feature,groups])=>{const out=[...groups].map(([value,cs])=>({value,n:cs.length,policies:calc(cs)}));need(out.reduce((s,x)=>s+x.n,0)===g.cases.length,'REGIME_PARTITION');return {feature,groups:out}});
 return {period:g.period,horizon:g.horizon,sample:g.sample,n:g.cases.length,baseline:all,partitions};
}
async function parallel(b){
 // Bounded CPU workers: independent period/horizon groups, stable output order.
 const out=new Array(b.groups.length);let next=0;
 async function lane(){while(next<b.groups.length){const i=next++;out[i]=await new Promise((resolve,reject)=>{const w=new Worker(new URL(import.meta.url),{workerData:{g:b.groups[i],calendar:b.calendar,marketDays:b.market_days}});let value,received=false;w.on('message',x=>{received=true;value=x});w.on('error',reject);w.on('exit',code=>code===0&&received?resolve(value):reject(Error('REGIME_WORKER_FAILED')));})}}
 await Promise.all([lane(),lane()]);return out;
}
async function runBundle(b){
 validateBundle(b);const rows=await parallel(b);
 const report={schema:'BLUE_TARGET_REGIME_EXIT_V1',cutoff:b.cutoff,calendar_sha256:b.calendar_sha256,index_sha256:b.index_sha256,sources:b.sources,coverage:b.coverage,sector_proof:b.sector_proof,rows,writes:0,limitations:['Same fixed policies; no adaptive policy selected. Regime known at first target-day close. Stock and market direction measured discovery close to target close. Flat is separate.','Industry feature uses breadth, not industry index return. Unknown remains unknown. 10-day late sample not mature. Same dates, no independent holdout; no costs or fills.']};
 await mkdir(root+'/market-public',{recursive:true});await writeFile(root+'/market-public/regime.json',JSON.stringify(report,null,2)+'\n');
 console.log('BLUE_REGIME_RESULT',JSON.stringify({groups:rows.map(r=>({period:r.period,h:r.horizon,sample:r.sample,n:r.n,features:r.partitions.map(p=>({feature:p.feature,groups:p.groups.map(g=>({value:g.value,n:g.n,policies:g.policies.map(x=>({id:x.id,mean:x.mean,delta:x.delta_vs_immediate_mean,down10:x.down10_while_held}))}))}))})),writes:0}));
}
async function publishResearchBundle(b){
 validateBundle(b);
 const hex=process.env.BLUE_RESEARCH_CACHE_KEY;
 if(hex){const envelope=encrypt(b,hex);await mkdir(root+'/research-cache',{recursive:true});await writeFile(root+'/research-cache/bundle.json',JSON.stringify(envelope));console.log('BLUE_RESEARCH_CACHE_DIGEST',envelope.digest)}
 else console.log('BLUE_RESEARCH_CACHE_SKIPPED_NO_KEY');
 await runBundle(b);
}
async function selfTest(){
 let n=0;const t=x=>{need(x,'REUSE_TEST');n++},key='ab'.repeat(32),b={a:1},x=encrypt(b,key);t(JSON.stringify(decrypt(x,key))===JSON.stringify(b));t(x.ciphertext!==encrypt(b,key).ciphertext);let bad=false;try{decrypt({...x,tag:Buffer.alloc(16).toString('base64')},key)}catch{bad=true}t(bad);bad=false;try{decrypt(x,'cd'.repeat(32))}catch{bad=true}t(bad);bad=false;try{encrypt(b,'bad')}catch{bad=true}t(bad);t(sign(0)==='FLAT');const e={day:'d0',code:'A',base:{market:'KOSPI',close:100}},c={e,path:[{day:'d1',close:110}],j:0};const m=d=>({index_close:d==='d0'?100:90,trend:'DOWN',breadth_state:'BROAD_DOWN'});t(strata(c,m,()=>null).stock_market_direction==='UP|DOWN');t(strata(c,()=>null,()=>null).stock_market_direction==='UNKNOWN');t(strata(c,m,()=>null).target_market_industry_breadth==='UNKNOWN');t(strata(c,m,()=>({rest:'BROAD_UP'})).target_market_industry_breadth==='DOWN|BROAD_UP');
 const cal=Array.from({length:16},(_,i)=>'d'+i),mk='KOSPI',code='A',bars=cal.map(day=>({day,code,market:mk,open:100,high:110,low:90,close:100,amount:100}));
 Object.assign(bars[10],{high:116,close:110});Object.assign(bars[11],{open:108,high:112,low:95,close:99});
 const at=(d,c)=>c===code?bars[cal.indexOf(d)]:null,marketDays=cal.map(day=>({day,market:mk,index_close:100,trend:'MIXED',breadth_state:'MIXED',turnover_state:'LT_1_5'})),ma=(d,m)=>marketDays.find(x=>x.day===d&&x.market===m),sa=()=>null;
 const sample=[{e:{day:cal[9],code,base:bars[9],signalNames:['TEST']},path:bars.slice(10,15),j:0}];
 const baseline=summarizeDynamic(sample,cal,at,ma,sa).find(x=>x.scope==='ALL').policies,g=packedGroup('EARLY',5,'TEST',sample,cal,at,sa,baseline),direct=computeGroup(g,cal,marketDays);
 t(direct.n===1&&direct.partitions.every(p=>p.groups.reduce((a,b)=>a+b.n,0)===1));
 const result=await parallel({groups:[g,g],calendar:cal,market_days:marketDays});t(result.length===2&&result.every(x=>JSON.stringify(x)===JSON.stringify(direct)));
 bad=false;try{computeGroup({...g,baseline:[]},cal,marketDays)}catch(e){bad=e.message==='CACHE_POLICY_PARITY'}t(bad);
 return n;
}
if(!isMainThread){parentPort.postMessage(computeGroup(workerData.g,workerData.calendar,workerData.marketDays));}
else if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv.includes('--test'))selfTest().then(n=>console.log('BLUE_RESEARCH_REUSE_TESTS',n)).catch(e=>{console.error('BLUE_REUSE_TEST_FAILED',e.message);process.exitCode=1});
 else (async()=>{const hex=process.env.BLUE_RESEARCH_CACHE_KEY;const envelope=JSON.parse(await readFile(root+'/research-cache/bundle.json','utf8'));need(envelope.digest===process.env.BLUE_CACHE_EXPECTED_DIGEST,'CACHE_EXPECTED_DIGEST');await runBundle(decrypt(envelope,hex))})().catch(e=>{console.error('BLUE_REUSE_FAILED',/^[A-Z_0-9]+$/.test(e.message)?e.message:'SANITIZED');process.exitCode=1});
}
export {packedGroup,publishResearchBundle,SCHEMA};
