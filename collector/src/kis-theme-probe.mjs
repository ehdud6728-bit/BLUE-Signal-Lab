/** Explicit current ETF membership probe. No orders, no new token, no DB writes.
 * Membership is a proxy, never proof of a company's business theme.
 */
import {createClient} from '@libsql/client';
import {tursoDirectCachedToken} from './turso-direct.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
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
 {code:'395160',name:'KODEX AI반도체TOP2플러스',theme:'AI 반도체'}
]);
const need=(v,m)=>{if(!v)throw Error(m)};
export function parseComponents(body,universe){
 need(body?.rt_cd==='0','ETF_REJECTED');
 need(body.output1&&typeof body.output1==='object'&&!Array.isArray(body.output1),'ETF_SUMMARY_MISSING');
 const a=body.output2;
 need(Array.isArray(a)&&a.length>0&&a.length<=3000,'ETF_ROWS_INVALID');
 const seen=new Set(),matched=[],unmatched={not_in_eod:0,name_mismatch:0,non_stock_code:0};
 for(const x of a){
  need(x&&typeof x.stck_shrn_iscd==='string'&&typeof x.hts_kor_isnm==='string','ETF_FIELDS_INVALID');
  const c=x.stck_shrn_iscd.trim(),n=x.hts_kor_isnm.trim();
  need(c.length>0&&c.length<=32&&n.length>0&&n.length<=100&&!seen.has(c),'ETF_MEMBER_INVALID');seen.add(c);
  if(!CODE.test(c)){unmatched.non_stock_code++;continue;}
  const r=universe.get(c);
  if(!r){unmatched.not_in_eod++;continue;}
  if(!r.name||norm(n)!==norm(r.name)){unmatched.name_mismatch++;continue;}
  const w=x.etf_cnfg_issu_rlim;
  const weight=typeof w==='string'&&/^\d+(\.\d+)?$/.test(w.trim())&&Number(w)<=100?Number(w):null;
  matched.push({code:c,weight});
 }
 return {received:a.length,matched,unmatched};
}
export async function probeKisThemes(env=process.env,{factory=createClient,token=tursoDirectCachedToken,fetchFn=fetch,wait=pause,now=new Date()}={}){
 const url=String(env.TURSO_DATABASE_URL||'').trim(),authToken=String(env.TURSO_AUTH_TOKEN||'').trim();
 need(/^(https|libsql):\/\//.test(url)&&authToken,'THEME_DB_NOT_CONFIGURED');
 const db=factory({url,authToken,intMode:'string'});
 let calls=0;
 const summary={status:'NOT_READY',source:'KIS_ETF_COMPONENT_STOCK_PRICE',observed_at_utc:now.toISOString(),kis_calls:0,turso_writes:0,token_issuance:0,funds:[],limits:['CURRENT_ETF_MEMBERSHIP_PROXY_ONLY','REQUESTED_FUND_ID_NOT_INDEPENDENTLY_VERIFIED','NOT_HISTORICAL_MEMBERSHIP','NO_COMPLETE_THEME_UNIVERSE','NO_PROVIDER_ROWS_EXPORTED']};
 try{
  const auth=await token(db,env,now);
  if(!auth.token)return {...summary,status:auth.status||'TOKEN_NOT_READY'};
  const day=(await db.execute('SELECT trade_day,row_count FROM blue_eod_ingest_audit_v1 ORDER BY trade_day DESC LIMIT 1')).rows[0];
  const today=new Date(now.getTime()+32400000).toISOString().slice(0,10);
  need(day&&DAY.test(day.trade_day)&&day.trade_day<=today&&Date.parse(today)-Date.parse(day.trade_day)<=7*86400000,'EOD_REFERENCE_MISSING');
  const rows=(await db.execute({sql:'SELECT code,market,name FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',args:[day.trade_day]})).rows;
  need(rows.length===Number(day.row_count)&&rows.length>=1700&&rows.every(r=>CODE.test(r.code)&&['KOSPI','KOSDAQ'].includes(r.market))&&new Set(rows.map(r=>r.code)).size===rows.length,'EOD_REFERENCE_INVALID');
  const universe=new Map(rows.map(r=>[r.code,r])),unique=new Set(),themes=new Map();
  summary.eod_reference=day.trade_day;summary.eod_stocks=rows.length;
  for(const fund of FUNDS){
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
    if(fund.theme&&!continuation){if(!themes.has(fund.theme))themes.set(fund.theme,new Set());for(const m of parsed.matched){unique.add(m.code);themes.get(fund.theme).add(m.code);}}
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
  return summary;
 }finally{db.close();}
}
async function main(){
 const report=await probeKisThemes();
 await mkdir('output/kis-theme-probe',{recursive:true});
 await writeFile('output/kis-theme-probe/report.json',JSON.stringify(report,null,2)+'\n');
 console.log('BLUE_KIS_THEME_PROBE',JSON.stringify(report));
 if(report.status!=='INSPECT_ONLY')process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('BLUE_KIS_THEME_PROBE_FAILED',/^(THEME_|EOD_)[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
