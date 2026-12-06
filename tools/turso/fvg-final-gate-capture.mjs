/** Fixed research-only KIS final gate capture. Original production modules unchanged. */
import {readFileSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const U=JSON.parse(readFileSync(new URL('../../research/fvg_final_gates/universe.json',import.meta.url),'utf8'));
const sha=x=>createHash('sha256').update(x).digest('hex');
const C=U.codes;
if(C.length!==110||C.some((x,i)=>!/^[0-9A-Z]{6}$/.test(x)||(i&&C[i-1]>=x))||sha(JSON.stringify(C))!=='1662f064e55d122ec5638676e41041f4a986432b1191bdb19f0c7314c3c29e60')throw Error('UNIVERSE_INVALID');
const END='20261127',START='20231201';
export const TASKS=Object.freeze([
 ...C.filter(c=>c!=='0126Z0').map(code=>({code,kind:'RAW_WARMUP',flag:'1',start:START,end:['039490','278470','307950'].includes(code)?'20260227':'20240902',pages:['039490','278470','307950'].includes(code)?6:3})),
 ...['005070','018880','066970','361610','383220'].map(code=>({code,kind:'RAW_POST_2025',flag:'1',start:'20260227',end:END,pages:3})),
 ...C.map(code=>({code,kind:'ADJUSTED',flag:'0',start:START,end:END,pages:8}))
].map(Object.freeze));
export const MAX_GETS=TASKS.reduce((n,t)=>n+t.pages,0);
export const REPAIR_TASKS=Object.freeze(TASKS.filter(t=>t.code==='352820'&&t.kind==='RAW_WARMUP'));
if(REPAIR_TASKS.length!==1||REPAIR_TASKS[0].pages!==3)throw Error('REPAIR_SCOPE_INVALID');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const isDate=x=>typeof x==='string'&&/^\d{8}$/.test(x)&&!isNaN(Date.parse(x.slice(0,4)+'-'+x.slice(4,6)+'-'+x.slice(6,8)))&&new Date(x.slice(0,4)+'-'+x.slice(4,6)+'-'+x.slice(6,8)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')===x;
const iso=x=>x.slice(0,4)+'-'+x.slice(4,6)+'-'+x.slice(6,8);
const previous=x=>{const d=new Date(iso(x)+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10).replaceAll('-','');};
const fail=x=>{throw Error(x)};
const integer=x=>{const s=String(x??'');if(!/^\d+$/.test(s)||!Number.isSafeInteger(Number(s)))fail('INVALID_NUMERIC');return Number(s);};
const meta=x=>typeof x==='string'&&/^[0-9A-Za-z.+%-]{0,40}$/.test(x)?x:null;
export function pageUrl(t,end){
 if(!TASKS.includes(t)||!isDate(end)||end<t.start||end>t.end)fail('OUTSIDE_SCOPE');
 const q=new URLSearchParams({FID_COND_MRKT_DIV_CODE:'J',FID_INPUT_ISCD:t.code,FID_INPUT_DATE_1:t.start,FID_INPUT_DATE_2:end,FID_PERIOD_DIV_CODE:'D',FID_ORG_ADJ_PRC:t.flag});
 return 'https://openapi.koreainvestment.com:9443/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice?'+q;
}
export function parsePage(body,t,end){
 if(body?.msg_cd==='EGW00201')fail('STOP_RATE_LIMIT');
 if(String(body?.rt_cd)!=='0'||!Array.isArray(body.output2)||body.output2.length>100)fail('PROVIDER_REJECTED');
 // When the provider supplies an identity, require it to match.
 if(body.output1?.stck_shrn_iscd&&body.output1.stck_shrn_iscd!==t.code)fail('IDENTITY_MISMATCH');
 let last=null;
 return body.output2.map(x=>{
  const d=String(x.stck_bsop_date??'');
  if(!isDate(d)||d<t.start||d>end||(last!==null&&d>=last))fail('DATE_ORDER_SCOPE');
  last=d;
  const volume=integer(x.acml_vol),amount=integer(x.acml_tr_pbmn);
  const source=[x.stck_oprc,x.stck_hgpr,x.stck_lwpr,x.stck_clpr].map(v=>{try{return integer(v)}catch{return null}});
  const [o,h,l,c]=source;
  if(volume>0&&(source.some(v=>v===null||v<=0)||h<Math.max(o,l,c)||l>Math.min(o,h,c)))fail('INVALID_OHLC');
  return {code:t.code,date:iso(d),kind:t.kind,flag:t.flag,status:volume?'TRADED':'NO_TRADE',
   open:volume?o:null,high:volume?h:null,low:volume?l:null,close:volume?c:null,volume,amount:volume?amount:null,
   provider_open:o,provider_high:h,provider_low:l,provider_close:c,
   flng_cls_code:meta(x.flng_cls_code),prtt_rate:meta(x.prtt_rate),mod_yn:meta(x.mod_yn),revl_issu_reas:meta(x.revl_issu_reas)};
 });
}
export async function collect(t,getPage){
 let end=t.end;const rows=[],pages=[],seen=new Set();
 for(let i=0;i<t.pages;i++){
  const p=await getPage(t,end);
  if(!/^[0-9a-f]{64}$/.test(p.sha)||!Array.isArray(p.rows)||p.rows.length>100)fail('PAGE_EVIDENCE');
  pages.push({end,n:p.rows.length,sha256:p.sha});
  for(const r of p.rows){
   const d=r.date.replaceAll('-','');
   if(r.code!==t.code||r.flag!==t.flag||r.kind!==t.kind||!isDate(d)||d<t.start||d>end||seen.has(d))fail('PAGE_IDENTITY');
   seen.add(d);rows.push(r);
  }
  if(p.rows.length<100||p.rows.at(-1).date.replaceAll('-','')===t.start)return {rows:rows.reverse(),pages};
  end=previous(p.rows.at(-1).date.replaceAll('-',''));
 }
 fail('PAGINATION_INCOMPLETE');
}
const errors=new Set(['STOP_RATE_LIMIT','STOP_AUTH','STOP_GLOBAL_LIMIT','PROVIDER_REJECTED','IDENTITY_MISMATCH','DATE_ORDER_SCOPE','INVALID_OHLC','INVALID_NUMERIC','PAGE_EVIDENCE','PAGE_IDENTITY','PAGINATION_INCOMPLETE','NETWORK_OR_HTTP']);
export async function capture(out,env=process.env,{getToken,fetchFn=fetch,pause=sleep,profile='full'}={}){
 const selected=profile==='full'?TASKS:profile==='repair'?REPAIR_TASKS:null;
 if(!selected)fail('OUTSIDE_SCOPE');
 const maxGets=selected.reduce((n,t)=>n+t.pages,0);
 await mkdir(out,{recursive:true});
 const summary={schema:'BLUE_FVG_FINAL_KIS_CAPTURE_V1',universe_sha256:U.codes_sha256,profile,task_count:selected.length,max_gets:maxGets,source_commit:env.GITHUB_SHA??null,source_run_id:env.GITHUB_RUN_ID??null,writes:0,token_issuance:0,orders:0,raw_bodies_saved:false,point_in_time_adjustment_certified:false};
 let calls=0;const rows=[],audit=[];
 try{
  if(env.CONFIRM_FIXED_SCOPE!=='true'||!env.KIS_APP_KEY||!env.KIS_APP_SECRET||!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN)fail('SCOPE_OR_SECRETS_UNAVAILABLE');
  const reader=getToken??(await import('./stockhunter-r9-kis-bridge.mjs')).obtainExistingToken;
  const token=await reader(env,{now:new Date()});
  if(typeof token!=='string'||!token)fail('TOKEN_UNAVAILABLE');
  const gate=async(t,end)=>{
   if(calls>=maxGets)fail('STOP_GLOBAL_LIMIT');
   if(calls)await pause(1750);calls++;
   let res,bytes,body;
   try{
    res=await fetchFn(pageUrl(t,end),{method:'GET',headers:{authorization:'Bearer '+token,appkey:env.KIS_APP_KEY,appsecret:env.KIS_APP_SECRET,tr_id:'FHKST03010100',custtype:'P',accept:'application/json'},signal:AbortSignal.timeout(25000)});
    if(res.status===429)fail('STOP_RATE_LIMIT');if(res.status===401||res.status===403)fail('STOP_AUTH');if(!res.ok)fail('NETWORK_OR_HTTP');
    bytes=Buffer.from(await res.arrayBuffer());if(bytes.length>2000000)fail('NETWORK_OR_HTTP');body=JSON.parse(bytes.toString('utf8'));
   }catch(e){fail(errors.has(e.message)?e.message:'NETWORK_OR_HTTP')}
   return {rows:parsePage(body,t,end),sha:sha(bytes)};
  };
  for(const t of selected){
   try{const r=await collect(t,gate);rows.push(...r.rows);audit.push({...t,status:r.rows.length?'CAPTURED':'NO_HISTORY',rows:r.rows.length,pages:r.pages});}
   catch(e){const reason=errors.has(e.message)?e.message:'UNEXPECTED_TASK_ERROR';if(reason.startsWith('STOP_'))throw Error(reason);audit.push({...t,status:'SOURCE_UNAVAILABLE',reason,rows:0});}
   console.log('FVG_FINAL_TASK',audit.length+'/'+selected.length,t.code,t.kind,audit.at(-1).status);
  }
  const data=Buffer.from(rows.map(x=>JSON.stringify(x)).join('\n')+'\n');
  await writeFile(resolve(out,'bars.jsonl'),data);
  Object.assign(summary,{status:audit.every(x=>x.status==='CAPTURED')?'CAPTURED_AUDIT_REQUIRED':'PARTIAL_REVIEW_REQUIRED',row_count:rows.length,rows_sha256:sha(data),audit});
 }catch(e){summary.status='FAIL_CLOSED';summary.reason=errors.has(e.message)?e.message:'SCOPE_TOKEN_OR_CAPTURE_UNAVAILABLE';}
 summary.api_get_count=calls;
 await writeFile(resolve(out,'manifest.json'),JSON.stringify(summary,null,2)+'\n');
 console.log('FVG_FINAL_KIS',summary.status,calls,summary.row_count??0);
 return summary;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const s=await capture(process.argv[2]??'output/fvg-final/kis',process.env,{profile:process.argv[3]??'full'});if(s.status==='FAIL_CLOSED')process.exitCode=2;}
