/** Explicit current ETF membership probe. No orders, no new token; explicit publish only to isolated reference table.
 * Membership is a proxy, never proof of a company's business theme.
 */
import {createClient} from '@libsql/client';
import {tursoDirectCachedToken} from './turso-direct.mjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const HOST='https://openapi.koreainvestment.com:9443';
const CODE=/^[0-9A-Z]{6}$/;
const DAY=/^20\d{2}-\d{2}-\d{2}$/;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const norm=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/g,'').toUpperCase();
export const FUNDS=Object.freeze([
 {code:'069500',name:'KODEX 200',theme:null},
 {code:'091160',name:'KODEX 반도체',theme:'반도체'},
 {code:'445290',name:'KODEX 로봇액티브',theme:'로봇'},
 {code:'487240',name:'KODEX AI전력핵심설비',theme:'AI 전력설비'},
 {code:'305540',name:'TIGER 2차전지테마',theme:'2차전지'},
 {code:'396500',name:'TIGER 반도체TOP10',theme:'반도체'},
 {code:'395160',name:'KODEX AI반도체TOP2플러스',theme:'AI 반도체'},
 {code:'0080G0',name:'KODEX 방산TOP10',theme:'방산'},
 {code:'0115D0',name:'KODEX 조선TOP10',theme:'조선'},
 {code:'0098F0',name:'KODEX 원자력SMR',theme:'원자력·SMR'}
]);
const need=(v,m)=>{if(!v)throw Error(m)};
// An empty/code-only EOD name is not an identity conflict. Current official
// master may supply its name, but never override a real conflicting EOD name.
export function joinNames(rows,master,today){
 const at=Date.parse(master?.observed_at_utc);
 need(master?.schema==='BLUE_KIS_STOCK_MASTER_V1'&&Number.isFinite(at)&&master.receipt_day===today&&new Date(at+32400000).toISOString().slice(0,10)===today&&at<=Date.now()+60000&&['KOSPI','KOSDAQ'].every(m=>/^[a-f0-9]{64}$/.test(master.hashes?.[m]))&&Array.isArray(master.rows)&&master.rows.length<=10000,'THEME_MASTER_INVALID');
 const map=new Map();
 for(const r of master.rows){
  need(CODE.test(r.code)&&['KOSPI','KOSDAQ'].includes(r.market)&&typeof r.name==='string'&&r.name.trim().length>0&&r.name.length<=100&&!map.has(r.code),'THEME_MASTER_ROW');
  map.set(r.code,r);
 }
 const coverage={eod_named:0,eod_missing_name:0,master_filled:0,master_missing:0,master_conflict:0};
 const universe=new Map();
 for(const r of rows){
  const n=norm(r.name),m=map.get(r.code),missing=!n||n===r.code;
  if(missing)coverage.eod_missing_name++;else coverage.eod_named++;
  if(m&&(m.market!==r.market||(!missing&&norm(m.name)!==n))){coverage.master_conflict++;universe.set(r.code,{...r,name:null,identity:'CONFLICT'});continue;}
  if(missing&&m){coverage.master_filled++;universe.set(r.code,{...r,name:m.name,identity:'CURRENT_KIS_MASTER'});}
  else if(missing){coverage.master_missing++;universe.set(r.code,{...r,name:null,identity:'MISSING'});}
  else universe.set(r.code,{...r,identity:'EOD_NAME'});
 }
 return {universe,coverage};
}
export function parseComponents(body,universe){
 need(body?.rt_cd==='0','ETF_REJECTED');
 need(body.output1&&typeof body.output1==='object'&&!Array.isArray(body.output1),'ETF_SUMMARY_MISSING');
 const a=body.output2;
 need(Array.isArray(a)&&a.length>0&&a.length<=3000,'ETF_ROWS_INVALID');
 const seen=new Set(),matched=[],unmatched={not_in_eod:0,name_mismatch:0,non_stock_code:0,reference_name_missing:0,reference_conflict:0};
 for(const x of a){
  need(x&&typeof x.stck_shrn_iscd==='string'&&typeof x.hts_kor_isnm==='string','ETF_FIELDS_INVALID');
  const c=x.stck_shrn_iscd.trim(),n=x.hts_kor_isnm.trim();
  need(c.length>0&&c.length<=32&&n.length>0&&n.length<=100&&!seen.has(c),'ETF_MEMBER_INVALID');seen.add(c);
  if(!CODE.test(c)){unmatched.non_stock_code++;continue;}
  const r=universe.get(c);
  if(!r){unmatched.not_in_eod++;continue;}
  if(r.identity==='CONFLICT'){unmatched.reference_conflict++;continue;}
  if(!r.name||norm(r.name)===c){unmatched.reference_name_missing++;continue;}
  if(norm(n)!==norm(r.name)){unmatched.name_mismatch++;continue;}
  const w=x.etf_cnfg_issu_rlim;
  const weight=typeof w==='string'&&/^\d+(\.\d+)?$/.test(w.trim())&&Number(w)<=100?Number(w):null;
  matched.push({code:c,weight});
 }
 return {received:a.length,matched,unmatched};
}
const sha=x=>createHash('sha256').update(x).digest('hex');
export async function publishEtfReferences(db,payload){
 const raw=JSON.stringify(payload),digest=sha(raw);
 need(payload.schema==='BLUE_KIS_ETF_THEME_REFERENCE_V1'&&Object.keys(payload.rows).length>0&&Buffer.byteLength(raw)<=300000,'THEME_PUBLISH_PAYLOAD');
 await db.execute('CREATE TABLE IF NOT EXISTS blue_kis_etf_theme_reference_v1 (observed_at_utc TEXT PRIMARY KEY, receipt_day TEXT NOT NULL, eod_day TEXT NOT NULL, payload_json TEXT NOT NULL, payload_sha256 TEXT NOT NULL)');
 await db.execute({sql:'INSERT INTO blue_kis_etf_theme_reference_v1 VALUES(?,?,?,?,?) ON CONFLICT(observed_at_utc) DO NOTHING',args:[payload.observed_at_utc,payload.receipt_day,payload.eod_day,raw,digest]});
 const r=(await db.execute({sql:'SELECT receipt_day,eod_day,payload_json,payload_sha256 FROM blue_kis_etf_theme_reference_v1 WHERE observed_at_utc=?',args:[payload.observed_at_utc]})).rows;
 need(r.length===1&&r[0].receipt_day===payload.receipt_day&&r[0].eod_day===payload.eod_day&&r[0].payload_json===raw&&r[0].payload_sha256===digest,'THEME_PUBLISH_READBACK');
 return digest;
}
export async function probeKisThemes(env=process.env,{factory=createClient,token=tursoDirectCachedToken,fetchFn=fetch,wait=pause,now=new Date(),master,mode='inspect',scope='expanded',receiptClock=()=>new Date()}={}){
 need(['inspect','publish'].includes(mode)&&['core','expanded'].includes(scope),'THEME_MODE');
 const requested=scope==='core'?FUNDS.slice(0,7):FUNDS;
 const url=String(env.TURSO_DATABASE_URL||'').trim(),authToken=String(env.TURSO_AUTH_TOKEN||'').trim();
 need(/^(https|libsql):\/\//.test(url)&&authToken,'THEME_DB_NOT_CONFIGURED');
 const db=factory({url,authToken,intMode:'string'});
 let calls=0;
 const summary={status:'NOT_READY',source:'KIS_ETF_COMPONENT_STOCK_PRICE',scope,observed_at_utc:now.toISOString(),kis_calls:0,turso_writes:0,token_issuance:0,funds:[],limits:['CURRENT_ETF_MEMBERSHIP_PROXY_ONLY','REQUESTED_FUND_ID_NOT_INDEPENDENTLY_VERIFIED','NOT_HISTORICAL_MEMBERSHIP','NO_COMPLETE_THEME_UNIVERSE','NO_PROVIDER_ROWS_EXPORTED','CURRENT_KIS_MASTER_NAME_FALLBACK_NOT_INDEPENDENT_SOURCE']};
 try{
  const auth=await token(db,env,now);
  if(!auth.token)return {...summary,status:auth.status||'TOKEN_NOT_READY'};
  const day=(await db.execute('SELECT trade_day,row_count,day_sha256 FROM blue_eod_ingest_audit_v1 ORDER BY trade_day DESC LIMIT 1')).rows[0];
  const today=new Date(now.getTime()+32400000).toISOString().slice(0,10);
  need(day&&DAY.test(day.trade_day)&&day.trade_day<=today&&Date.parse(today)-Date.parse(day.trade_day)<=7*86400000,'EOD_REFERENCE_MISSING');
  const rows=(await db.execute({sql:'SELECT code,market,name FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',args:[day.trade_day]})).rows;
  need(rows.length===Number(day.row_count)&&rows.length>=1700&&rows.every(r=>CODE.test(r.code)&&['KOSPI','KOSDAQ'].includes(r.market))&&new Set(rows.map(r=>r.code)).size===rows.length,'EOD_REFERENCE_INVALID');
  const {universe,coverage}=joinNames(rows,master,today),unique=new Set(),themes=new Map(),membership=Object.create(null);
  summary.name_coverage=coverage;
  summary.eod_reference=day.trade_day;summary.eod_stocks=rows.length;
  for(const fund of requested){
   try{
    if(calls)await wait(1200);
    const u=new URL(HOST+'/uapi/etfetn/v1/quotations/inquire-component-stock-price');
    for(const [k,v] of Object.entries({FID_COND_MRKT_DIV_CODE:'J',FID_INPUT_ISCD:fund.code,FID_COND_SCR_DIV_CODE:'11216'}))u.searchParams.set(k,v);
    calls++;
    const r=await fetchFn(u,{headers:{authorization:'Bearer '+auth.token,appkey:env.KIS_APP_KEY,appsecret:env.KIS_APP_SECRET,tr_id:'FHKST121600C0',custtype:'P'},signal:AbortSignal.timeout(15000),redirect:'error'});
    if([401,403,429].includes(r.status))throw Error('PROVIDER_STOP');
    need(r.ok,'ETF_HTTP_FAILURE');
    const body=await r.json();
    if(['EGW00201','EGW00123'].includes(body?.msg_cd))throw Error('PROVIDER_STOP');
    const parsed=parseComponents(body,universe);
    const continuation=['M','F'].includes(r.headers.get('tr_cont'));
    if(fund.theme&&!continuation){
     if(!themes.has(fund.theme))themes.set(fund.theme,new Set());
     for(const m of parsed.matched){
      unique.add(m.code);themes.get(fund.theme).add(m.code);
      const identity=universe.get(m.code);
      const entry=membership[m.code]??={name:identity.name,market:identity.market,refs:[]};
      entry.refs.push({label:fund.theme,fund_code:fund.code,fund_name:fund.name});
     }
    }
    summary.funds.push({...fund,status:continuation?'PARTIAL_CONTINUATION':parsed.matched.length?'MATCHED_RESPONSE':'NO_MATCHED_STOCKS',received:parsed.received,matched:parsed.matched.length,unmatched:parsed.unmatched,weight_known:parsed.matched.filter(m=>m.weight!==null).length});
   }catch(e){
    summary.funds.push({...fund,status:'UNAVAILABLE',reason:/^(ETF_[A-Z_]+|PROVIDER_STOP)$/.test(e?.message||'')?e.message:'REQUEST_UNAVAILABLE'});
    if(e?.message==='PROVIDER_STOP'){summary.status='PROVIDER_STOP';break;}
   }
  }
  summary.kis_calls=calls;
  summary.theme_unique_stocks=unique.size;summary.theme_coverage_pct=100*unique.size/rows.length;
  summary.themes=[...themes].map(([theme,codes])=>({theme,matched_stocks:codes.size}));
  if(summary.status!=='PROVIDER_STOP')summary.status=summary.funds.some(f=>f.theme&&f.status==='MATCHED_RESPONSE')?'INSPECT_ONLY':'NO_USABLE_THEME_RESPONSE';
  if(mode==='publish'){
   // Preserve last good snapshot on any failed request, missing response, or
   // identity mismatch. Nonstock/unknown codes may be valid excluded holdings.
   const complete=summary.status==='INSPECT_ONLY'&&summary.funds.length===requested.length&&summary.funds.every(f=>f.status==='MATCHED_RESPONSE'&&f.unmatched.name_mismatch===0&&f.unmatched.reference_conflict===0);
   const finished=receiptClock();
   if(!complete||!unique.size||!Number.isFinite(finished.getTime())||finished<now||new Date(finished.getTime()+32400000).toISOString().slice(0,10)!==today||! /^[a-f0-9]{64}$/.test(String(day.day_sha256))){
    summary.status='PUBLISH_BLOCKED_INCOMPLETE';return summary;
   }
   const payload={schema:'BLUE_KIS_ETF_THEME_REFERENCE_V1',source:'KIS_ETF_COMPONENT_STOCK_PRICE',receipt_day:today,observed_at_utc:finished.toISOString(),eod_day:day.trade_day,eod_sha256:day.day_sha256,master_hashes:master.hashes,eod_stocks:rows.length,funds:summary.funds.map(({code,name,theme,received,matched})=>({code,name,theme,received,matched})),rows:membership};
   summary.payload_sha256=await publishEtfReferences(db,payload);
   summary.status='PUBLISHED_READBACK_MATCH';summary.turso_writes='ETF_REFERENCE_TABLE_ONLY';summary.published_at_utc=payload.observed_at_utc;
  }
  return summary;
 }finally{db.close();}
}
async function main(){
 const master=JSON.parse(await readFile('output/kis-theme-probe/master.json','utf8'));
 const report=await probeKisThemes(process.env,{master,mode:process.argv[2]||'inspect',scope:process.argv[3]||'expanded'});
 await mkdir('output/kis-theme-probe',{recursive:true});
 await writeFile('output/kis-theme-probe/report.json',JSON.stringify(report,null,2)+'\n');
 console.log('BLUE_KIS_THEME_PROBE',JSON.stringify(report));
 if(!['INSPECT_ONLY','PUBLISHED_READBACK_MATCH'].includes(report.status))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('BLUE_KIS_THEME_PROBE_FAILED',/^(THEME_|EOD_)[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
