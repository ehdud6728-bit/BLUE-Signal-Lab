/** Read-only selection from hash-reconstructed current EOD and KIS identity. */
import {createClient} from '@libsql/client';
import {readFile,writeFile} from 'node:fs/promises';
import {reconstructVerifiedDay} from './research-v2-eod-export.mjs';
import {priorCodes,selectProductHoldout,digest} from './dart-product-holdout.mjs';
const need=(v,m)=>{if(!v)throw Error(m)};
const norm=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/g,'').toUpperCase();
const CALIBRATION=Object.freeze({'005930':['HBM','파운드리'],'000660':['HBM'],'042700':['반도체 장비'],'277810':['로봇','협동로봇'],'373220':['2차전지','ESS'],'247540':['양극재'],'196170':['피하주사 제형'],'207940':['CDMO'],'034020':['원자력','가스터빈'],'267260':['변압기']});
export function selectPilot(rows,master,today,excluded=[],mode='baseline'){
 need(master?.schema==='BLUE_KIS_STOCK_MASTER_V1'&&master.receipt_day===today&&Array.isArray(master.rows)&&['KOSPI','KOSDAQ'].every(m=>/^[a-f0-9]{64}$/.test(master.hashes?.[m])),'DART_MASTER_INVALID');
 const names=new Map();for(const x of master.rows){need(/^[0-9A-Z]{6}$/.test(x.code)&&['KOSPI','KOSDAQ'].includes(x.market)&&typeof x.name==='string'&&x.name.trim()&&!names.has(x.code),'DART_MASTER_ROW');names.set(x.code,x);}
 const eligible=[];let missing=0,conflict=0;
 for(const r of rows){const m=names.get(r.code);if(!m){missing++;continue;}if(r.market!==m.market||(norm(r.name)&&norm(r.name)!==r.code&&norm(r.name)!==norm(m.name))){conflict++;continue;}
  eligible.push({code:r.code,name:m.name,market:r.market,amount:String(r.amount)});}
 eligible.sort((a,b)=>BigInt(a.amount)>BigInt(b.amount)?-1:BigInt(a.amount)<BigInt(b.amount)?1:a.code.localeCompare(b.code));
 if(mode==='product-holdout'){
  const result=selectProductHoldout(eligible,new Set([...Object.keys(CALIBRATION),...excluded]));
  return {...result,counts:{eod:rows.length,identity_matched:eligible.length,master_missing:missing,identity_conflict:conflict,calibration:0,unreviewed:10}};
 }
 if(mode==='holdout'){
  const skip=new Set([...Object.keys(CALIBRATION),...excluded,'064400','006400','028050','066570','353200','263860','271160','100790','222800','030530']);
  const selected=['KOSPI','KOSDAQ'].flatMap(m=>{
   const pool=eligible.filter(r=>r.market===m&&!skip.has(r.code));
   need(pool.length>=20,'DART_HOLDOUT_INSUFFICIENT');
   // Two deterministic interior positions in each turnover quintile.
   return Array.from({length:10},(_,i)=>{
    const index=Math.floor((i+0.5)*pool.length/10);
    return {...pool[index],group:'HOLDOUT',reference_labels:[],turnover_decile:i+1};
   });
  });
  need(new Set(selected.map(x=>x.code)).size===20,'DART_HOLDOUT_DUPLICATE');
  return {counts:{eod:rows.length,identity_matched:eligible.length,master_missing:missing,identity_conflict:conflict,calibration:0,unreviewed:20},stocks:selected};
 }
 need(mode==='baseline','DART_UNIVERSE_MODE');
 const calibration=eligible.filter(r=>Object.hasOwn(CALIBRATION,r.code)).map(r=>({...r,group:'CALIBRATION',reference_labels:CALIBRATION[r.code]}));
 const skip=new Set([...Object.keys(CALIBRATION),...excluded]);
 const holdout=['KOSPI','KOSDAQ'].flatMap(m=>eligible.filter(r=>r.market===m&&!skip.has(r.code)).slice(0,5).map(r=>({...r,group:'UNREVIEWED',reference_labels:[]})));
 need(calibration.length>=8&&holdout.length===10,'DART_PILOT_INSUFFICIENT');
 return {counts:{eod:rows.length,identity_matched:eligible.length,master_missing:missing,identity_conflict:conflict,calibration:calibration.length,unreviewed:holdout.length},stocks:[...calibration,...holdout]};
}
async function main(){
 const url=process.env.TURSO_DATABASE_URL,authToken=process.env.TURSO_AUTH_TOKEN;
 need(url&&authToken,'DART_UNIVERSE_CONFIG');
 const db=createClient({url,authToken,intMode:'string'});
 try{
  const today=new Date(Date.now()+32400000).toISOString().slice(0,10);
  const audit=(await db.execute('SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 ORDER BY trade_day DESC LIMIT 1')).rows[0];
  need(audit&&audit.trade_day<=today&&Date.parse(today)-Date.parse(audit.trade_day)<=7*86400000,'DART_EOD_STALE');
  const rows=(await db.execute({sql:'SELECT trade_day,code,market,name,open,high,low,close,volume,amount,source FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',args:[audit.trade_day]})).rows;
  reconstructVerifiedDay(audit.trade_day,audit,rows);
  const master=JSON.parse(await readFile('output/dart-theme-pilot/master.json','utf8'));
  // Existing static dictionary codes only; no dynamic imports or name guesses.
  const excluded=new Set();
  const product=process.argv.includes('--product-holdout');
  const evidenceHashes={};
  for(const file of ['business-theme-reference.ts','business-theme-batch-20261204.ts','business-theme-import-20261204.ts','business-theme-kosdaq-001-reviewed.ts']){
   const content=await readFile('web/src/'+file,'utf8');
   if(product)evidenceHashes[file]=digest(content);
   for(const m of content.matchAll(/['"]([0-9A-Z]{6})['"]\s*:/g))excluded.add(m[1]);
  }
  if(product){
   const fixed=await readFile('scripts/dart_fixed_replay.py','utf8');
   const holdout=await readFile('scripts/dart_business_evidence_pilot.py','utf8');
   const extract=(s,name)=>{const v=s.match(new RegExp(name+'="""([\\s\\S]*?)"""'));need(v,'DART_PRIOR_MANIFEST_INVALID');return v[1];};
   for(const code of priorCodes(extract(fixed,'FIXTURES'),extract(holdout,'HOLDOUT_RAW')))excluded.add(code);
   for(const file of ['BLUE_THEME_IMPORT_BATCH01_REVIEW_20261204_KO.md','BLUE_THEME_KOSDAQ_BATCH001_REVIEW_20261204_KO.md','BLUE_BUSINESS_THEME_DICTIONARY_20261204_KO.md','BLUE_THEME_BUSINESS_REFERENCE_20261204_KO.md']){
    const source=await readFile('docs/'+file,'utf8');
    for(const m of source.matchAll(/(?<![0-9A-Z])[0-9A-Z]{6}(?![0-9A-Z])/g)){if(/\d/.test(m[0]))excluded.add(m[0]);}
    evidenceHashes[file]=digest(source);
   }
   evidenceHashes.FIXTURES=digest(extract(fixed,'FIXTURES'));
   evidenceHashes.HOLDOUT_RAW=digest(extract(holdout,'HOLDOUT_RAW'));
  }
  const pilot=selectPilot(rows,master,today,[...excluded],product?'product-holdout':process.argv.includes('--holdout')?'holdout':'baseline');
  const result={schema:product?'BLUE_DART_PRODUCT_HOLDOUT_SELECTION_V1':'BLUE_DART_THEME_PILOT_INPUT_V1',reference_day:audit.trade_day,eod_sha256:audit.day_sha256,receipt_day:today,master_hashes:master.hashes,...pilot};
  if(product)Object.assign(result,{exclusion_source_hashes:evidenceHashes,classification_executed:false,reference_labels_frozen:false,writes:0});
  await writeFile(product?'output/dart-theme-pilot/product-holdout-selection.json':'output/dart-theme-pilot/universe.json',JSON.stringify(result,null,2)+'\n');
  console.log('BLUE_DART_PILOT_UNIVERSE',JSON.stringify({reference_day:audit.trade_day,...pilot.counts,writes:0}));
 }finally{db.close();}
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)main().catch(e=>{console.error('BLUE_DART_UNIVERSE_FAILED',/^(DART_|V2_REPLAY_)[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
