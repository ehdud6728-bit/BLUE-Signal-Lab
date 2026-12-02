/** Missing full-market indicator dates only. Existing EOD/signals are never written.
 * Inventory counts/hash references are readiness checks, not full content validation.
 */
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const HASH=/^[a-f0-9]{64}$/;
const need=(ok,reason)=>{if(!ok)throw Error(reason)};
const valid=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const count=x=>x!==null&&x!==undefined&&Number.isSafeInteger(Number(x))&&Number(x)>=0&&Number(x)<=10000;
const sha=x=>createHash('sha256').update(x).digest('hex');
export function validateInputs({start,end,mode,limit,confirm},today){
 need(valid(start)&&valid(end)&&valid(today)&&start<=end&&end<today&&(Date.parse(end)-Date.parse(start))/86400000<62,'INDICATOR_BATCH_RANGE');
 need(['inventory','dry_run','apply'].includes(mode)&&Number.isInteger(limit)&&limit>=1&&limit<=5,'INDICATOR_BATCH_MODE');
 need(mode!=='apply'||confirm==='blue-turso-indicator-backfill','INDICATOR_BATCH_CONFIRM');
}
export function classify(e,a,actual,matching){
 if(!count(e.row_count)||Number(e.row_count)<1700||!HASH.test(String(e.day_sha256))||!['KRX_PYKRX_EXACT_DAY_VERIFIED','KRX_OPENAPI_EXACT_DAY_VERIFIED'].includes(e.source))return 'EOD_AUDIT_INVALID';
 if(!count(actual)||!count(matching))return 'INDICATOR_COUNT_INVALID';
 if(!a)return Number(actual)===0?'MISSING':'PARTIAL_WITHOUT_AUDIT';
 if(!count(a.row_count)||Number(a.row_count)!==Number(e.row_count)||!count(a.matched_stocks)||Number(a.matched_stocks)>Number(a.row_count)||!HASH.test(String(a.source_payload_sha256))||!HASH.test(String(a.source_audit_sha256))||Number(actual)!==Number(a.row_count)||Number(matching)!==Number(a.row_count))return 'INDICATOR_AUDIT_CONFLICT';
 return 'AUDIT_COUNT_MATCH';
}
export async function inventory(db,start,end){
 const tables=new Set((await db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_eod_ingest_audit_v1','blue_eod_daily_v1','blue_indicators_daily_v1','blue_indicators_audit_v1')")).rows.map(x=>x.name));
 need(tables.has('blue_eod_ingest_audit_v1')&&tables.has('blue_eod_daily_v1'),'EOD_TABLE_MISSING');
 const has=tables.has('blue_indicators_daily_v1'),audit=tables.has('blue_indicators_audit_v1');
 need(has===audit,'INDICATOR_SCHEMA_PARTIAL');
 const e=(await db.execute({sql:'SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day BETWEEN ? AND ? ORDER BY trade_day DESC',args:[start,end]})).rows;
 const a=audit?(await db.execute({sql:'SELECT trade_day,row_count,matched_stocks,source_payload_sha256,source_audit_sha256 FROM blue_indicators_audit_v1 WHERE trade_day BETWEEN ? AND ?',args:[start,end]})).rows:[];
 const n=has?(await db.execute({sql:'SELECT s.trade_day,COUNT(*) AS actual,SUM(CASE WHEN s.source_payload_sha256=a.source_payload_sha256 THEN 1 ELSE 0 END) AS matching FROM blue_indicators_daily_v1 s LEFT JOIN blue_indicators_audit_v1 a ON a.trade_day=s.trade_day WHERE s.trade_day BETWEEN ? AND ? GROUP BY s.trade_day',args:[start,end]})).rows:[];
 const am=new Map(a.map(x=>[x.trade_day,x])),nm=new Map(n.map(x=>[x.trade_day,x]));
 need(e.length<=62&&new Set(e.map(x=>x.trade_day)).size===e.length&&am.size===a.length&&nm.size===n.length,'INDICATOR_INVENTORY_DUPLICATE');
 const days=new Set(e.map(x=>x.trade_day));
 const orphan=[...new Set([...am.keys(),...nm.keys()])].filter(d=>!days.has(d)).map(day=>({day,status:'INDICATOR_WITHOUT_EOD_AUDIT'}));
 return [...e.map(x=>({day:x.trade_day,expected:Number(x.row_count),eod_hash:x.day_sha256,status:classify(x,am.get(x.trade_day),nm.get(x.trade_day)?.actual??0,nm.get(x.trade_day)?.matching??0)})),...orphan];
}
function command(args,timeout=900000){
 const p=spawnSync('python3',args,{encoding:'utf8',timeout,maxBuffer:12*1024*1024});
 if(p.error||p.signal)throw Error('SCANNER_RUNTIME_FAILURE');
 if(p.status!==0){
  const msg=p.stderr||'';
  for(const reason of ['HISTORY_KRX_RESEARCH_UNIVERSE_MISMATCH','GLOBAL_SCOPE_UNIVERSE_MISMATCH','GLOBAL_SCOPE_PARITY_FAILED'])if(msg.includes(reason))throw Error(reason);
  throw Error('SCANNER_FAILED');
 }
}
async function run(){
 const start=process.env.START_DAY,end=process.env.END_DAY,mode=process.env.MODE,limit=Number(process.env.BATCH_LIMIT),confirm=process.env.CONFIRM_WRITE;
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 validateInputs({start,end,mode,limit,confirm},today);
 need(process.env.GITHUB_REPOSITORY==='ehdud6728-bit/BLUE-Signal-Lab'&&process.env.GITHUB_REF==='refs/heads/main'&&process.env.GITHUB_EVENT_NAME==='workflow_dispatch','INDICATOR_BATCH_GUARD');
 const {createClient}=await import('@libsql/client');
 const {reconstructVerifiedDay}=await import('./research-v2-eod-export.mjs');
 const {verifyIndicatorSnapshot,importIndicatorSnapshot}=await import('./indicator-snapshot-import.mjs');
 const url=process.env.TURSO_DATABASE_URL,authToken=process.env.TURSO_AUTH_TOKEN;
 need(/^(libsql|https):\/\//.test(url||'')&&authToken,'INDICATOR_BATCH_CONFIG');
 const db=createClient({url,authToken,intMode:'string'});
 const root='output/indicator-backfill';
 await mkdir(root,{recursive:true});
 const report={schema:'BLUE_INDICATOR_ONLY_BACKFILL_V1',start,end,mode,inventory:[],completed:[],failed:[],fatal:null,source_history_sha256:{},original_eod_signal_writes:0};
 const save=async()=>{await writeFile(join(root,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('BLUE_INDICATOR_BACKFILL',JSON.stringify(report));};
 try{
  report.inventory=await inventory(db,start,end);
  const selected=report.inventory.filter(x=>x.status==='MISSING').slice(0,limit);
  report.selected=selected.map(x=>x.day);
  await save();
  if(mode==='inventory'||!selected.length)return;
  const local=join(root,'marcap');await mkdir(local,{recursive:true});
  const years=[...new Set(selected.flatMap(x=>[Number(x.day.slice(0,4))-1,Number(x.day.slice(0,4))]))].sort();
  // Reuse the existing source URL; pin the exact downloaded bytes once per run.
  command(['-c','import sys, pathlib, requests; sys.path.insert(0,"scripts"); from market_scan import URL; p=pathlib.Path(sys.argv[1]); [(lambda r,y: (r.raise_for_status(),(p/f"marcap-{y}.parquet").write_bytes(r.content)))(requests.get(URL.format(y),timeout=120),y) for y in map(int,sys.argv[2:])]',local,...years.map(String)],600000);
  for(const y of years)report.source_history_sha256[y]=sha(await readFile(join(local,'marcap-'+y+'.parquet')));
  for(const item of selected){
   const day=item.day,dir=join(root,day),eod=join(dir,'eod'),ind=join(dir,'indicators'),src=join(dir,'source');
   let stage='EOD';
   try{
    const a=(await db.execute({sql:'SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',args:[day]})).rows;
    need(a.length===1&&a[0].day_sha256===item.eod_hash,'EOD_AUDIT_CHANGED');
    const rows=(await db.execute({sql:'SELECT trade_day,code,market,name,open,high,low,close,volume,amount,source FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',args:[day]})).rows;
    const {manifest,payload}=reconstructVerifiedDay(day,a[0],rows);
    await mkdir(eod,{recursive:true});await writeFile(join(eod,'manifest.json'),JSON.stringify(manifest)+'\n');await writeFile(join(eod,'daily.jsonl'),payload);
    stage='SCAN';
    const y=Number(day.slice(0,4));
    command(['scripts/market_scan_r11.py','--date',day,'--years',(y-1)+','+y,'--local-data-dir',local,'--reuse-target-eod-dir',eod,'--daily-global-scope','--scan-workers','2','--scan-chunk-size','500','--daily-provider','auto','--out',src,'--turso-indicators-out',ind]);
    stage='VALIDATE';
    const audit=JSON.parse(await readFile(join(src,'AUDIT.json'),'utf8'));
    need(audit.asof===day&&audit.scope==='DAILY_KRX_TARGET_KOSDAQ_GLOBAL_COPY_V1'&&audit.target_ohlcva_exact===true&&audit.unaffected_history_exact===true&&audit.observed_stocks===rows.length&&audit.target_rows===rows.length&&audit.intraday_verified===false,'INDICATOR_SCOPE_MISMATCH');
    need([y-1,y].every(k=>audit.source_sha256_by_year?.[k]===report.source_history_sha256[k]),'INDICATOR_HISTORY_HASH_MISMATCH');
    const im=JSON.parse(await readFile(join(ind,'manifest.json'),'utf8')),ip=await readFile(join(ind,'records.jsonl'));
    const ir=verifyIndicatorSnapshot(im,ip);
    need(im.day===day&&ir.length===rows.length&&ir.every((x,i)=>x.code===rows[i].code&&x.market===rows[i].market&&x.close_price===Number(rows[i].close)),'INDICATOR_TARGET_MISMATCH');
    stage='WRITE';
    const result=await importIndicatorSnapshot({manifest:im,payload:ip,mode});
    report.completed.push({day,status:result.status,rows:result.rows,written:result.written,payload_sha256:im.payload_sha256,source_audit_sha256:im.source_audit_sha256});
   }catch(err){
    const code=String(err?.message||'');
    const isolated=(stage==='EOD'&&/^V2_REPLAY_(BAD_AUDIT|EOD_COUNT_MISMATCH|BAD_ROW|BAD_PRICE|BAD_OHLC|PARTIAL_MARKET|ORIGINAL_KRX_HASH_MISMATCH)$/.test(code))||(stage==='SCAN'&&['HISTORY_KRX_RESEARCH_UNIVERSE_MISMATCH','GLOBAL_SCOPE_UNIVERSE_MISMATCH','GLOBAL_SCOPE_PARITY_FAILED'].includes(code))||(stage==='VALIDATE'&&['INDICATOR_SCOPE_MISMATCH','INDICATOR_TARGET_MISMATCH'].includes(code));
    const reason=isolated?code:'FAILED_'+stage;
    report.failed.push({day,stage,reason,isolated});
    if(!isolated){report.fatal={day,reason};break;}
   }
   await save();
  }
 }catch{report.fatal={reason:'BATCH_SETUP_OR_INVENTORY_FAILED'};}
 finally{db.close();await save();if(report.fatal||report.failed.length||report.inventory.some(x=>!['MISSING','AUDIT_COUNT_MATCH'].includes(x.status)))process.exitCode=1;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(()=>{console.error('BLUE_INDICATOR_BACKFILL_GUARD_FAILED');process.exitCode=1});
