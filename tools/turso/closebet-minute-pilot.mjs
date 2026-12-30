import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const ORIGIN='https://openapi.koreainvestment.com:9443';
export const CODES=['488280','211270'], DAYS=['20261228','20261229'], MAX_PAGES=6, MAX_GET=26;
const ENDPOINT='/uapi/domestic-stock/v1/quotations/inquire-time-dailychartprice';
const DAILY='/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice';
const REFERENCE={
  '488280:20261228':[15530,15670,14780,15100],
  '488280:20261229':[15230,19000,15230,16800],
  '211270:20261228':[13740,14150,13200,13880],
  '211270:20261229':[14070,14750,13620,14170],
};
class SafeError extends Error { constructor(code){super(code);this.code=code;} }
const requireOK=(ok,code)=>{if(!ok)throw new SafeError(code);};
const hash=b=>createHash('sha256').update(b).digest('hex');
const number=v=>{const s=String(v??'');requireOK(/^\d+$/.test(s)&&Number.isSafeInteger(Number(s)),'INVALID_NUMERIC');return Number(s);};
const parseTime=s=>{s=String(s??'');requireOK(/^\d{6}$/.test(s)&&s.endsWith('00'),'NON_MINUTE_TIMESTAMP');const hh=+s.slice(0,2),mm=+s.slice(2,4);requireOK(hh<24&&mm<60,'INVALID_TIMESTAMP');return hh*60+mm;};
const hhmm=m=>String(Math.floor(m/60)).padStart(2,'0')+String(m%60).padStart(2,'0')+'00';
const ohlc=r=>{let open=number(r.stck_oprc),high=number(r.stck_hgpr),low=number(r.stck_lwpr),close=number(r.stck_prpr??r.stck_clpr);requireOK(low>0&&high>=Math.max(open,close)&&low<=Math.min(open,close),'INVALID_OHLC');return {open,high,low,close};};
const checkScope=(code,day)=>requireOK(CODES.includes(code)&&DAYS.includes(day),'OUTSIDE_SCOPE');
export function minuteURL(code,day,cursor){
  checkScope(code,day);requireOK(Number.isInteger(cursor)&&cursor>=540&&cursor<=930,'OUTSIDE_SESSION');
  return ORIGIN+ENDPOINT+'?'+new URLSearchParams({FID_COND_MRKT_DIV_CODE:'J',FID_INPUT_ISCD:code,FID_INPUT_HOUR_1:hhmm(cursor),FID_INPUT_DATE_1:day,FID_PW_DATA_INCU_YN:'N',FID_FAKE_TICK_INCU_YN:'N'});
}
export function dailyURL(code){
  requireOK(CODES.includes(code),'OUTSIDE_SCOPE');
  return ORIGIN+DAILY+'?'+new URLSearchParams({FID_COND_MRKT_DIV_CODE:'J',FID_INPUT_ISCD:code,FID_INPUT_DATE_1:DAYS[0],FID_INPUT_DATE_2:DAYS[1],FID_PERIOD_DIV_CODE:'D',FID_ORG_ADJ_PRC:'1'});
}
function validBody(body){requireOK(String(body?.msg_cd??'')!=='EGW00201','RATE_LIMIT_STOP');requireOK(String(body?.rt_cd)==='0','PROVIDER_REJECTED');requireOK(Array.isArray(body.output2)&&body.output2.length>0,'EMPTY_RESPONSE');}
export function parseMinute(body,code,day,cursor){
  checkScope(code,day);validBody(body);requireOK(body.output2.length<=120,'OVER_120_ROWS');
  const seen=new Set(), rows=body.output2.map(r=>{
    requireOK(String(r.stck_bsop_date)===day,'WRONG_DATE');
    const minute=parseTime(r.stck_cntg_hour);requireOK(minute>=540&&minute<=cursor,'OUTSIDE_SESSION_OR_CURSOR');
    requireOK(!seen.has(minute),'DUPLICATE_MINUTE');seen.add(minute);
    return {code,day,minute,...ohlc(r),volume:number(r.cntg_vol),cumulative_amount:r.acml_tr_pbmn==null||String(r.acml_tr_pbmn).trim()===''?null:number(r.acml_tr_pbmn)};
  });
  return rows.sort((a,b)=>a.minute-b.minute);
}
export function parseDaily(body,code){
  validBody(body);const seen=new Set();return body.output2.map(r=>{
    const day=String(r.stck_bsop_date);checkScope(code,day);requireOK(!seen.has(day),'DUPLICATE_DAILY');seen.add(day);
    return {code,day,...ohlc({...r,stck_prpr:r.stck_clpr}),volume:number(r.acml_vol),amount:r.acml_tr_pbmn==null||String(r.acml_tr_pbmn).trim()===''?null:number(r.acml_tr_pbmn)};
  });
}
export async function collectSession(code,day,get){
  let cursor=930,rows=[],pages=[];
  for(let i=0;i<MAX_PAGES&&cursor>=540;i++){
    const result=await get(minuteURL(code,day,cursor),'FHKST03010230');
    const part=parseMinute(result.body,code,day,cursor);
    pages.push({cursor:hhmm(cursor),rows:part.length,sha256:result.sha256});
    rows=[...part,...rows];cursor=part[0].minute-1;
    if(part[0].minute<=541)break;
  }
  requireOK(new Set(rows.map(r=>r.minute)).size===rows.length,'CROSS_PAGE_DUPLICATE');
  return {code,day,rows,pages,reached_open:rows[0]?.minute<=541};
}
const pct=(a,b)=>100*(a/b-1);
export function assess(session,daily){
  const rows=session.rows, map=new Map(rows.map(r=>[r.minute,r]));
  requireOK(daily.code===session.code&&daily.day===session.day,'DAILY_IDENTITY_MISMATCH');
  const ref=REFERENCE[session.code+':'+session.day];
  const fields=['open','high','low','close'];
  const refOK=fields.every((f,i)=>daily[f]===ref[i]);
  const agg=rows.length?{open:rows[0].open,high:Math.max(...rows.map(r=>r.high)),low:Math.min(...rows.map(r=>r.low)),close:rows.at(-1).close,volume:rows.reduce((s,r)=>s+r.volume,0)}:null;
  const priceOK=!!agg&&fields.every(f=>agg[f]===daily[f]),volumeOK=!!agg&&agg.volume===daily.volume;
  // 09:00 vs 09:01 labelling is provider-dependent; accept either opening label,
  // require continuous evidence in the regular trading window, and auction close.
  const missing=[];for(let m=541;m<=919;m++)if(!map.has(m))missing.push(hhmm(m));
  const audit={reference_price_match:refOK,minute_daily_price_match:priceOK,minute_daily_volume_match:volumeOK,missing_regular_minutes:missing,first_minute:rows[0]?.minute??null,last_minute:rows.at(-1)?.minute??null,aggregate:agg,daily};
  if(!(refOK&&priceOK&&volumeOK&&session.reached_open&&map.has(930)&&missing.length===0))return {status:'HOLD_UNVERIFIED_SESSION',audit,features:null};
  // End before 15:20 to avoid using a potentially incomplete 15:20-labelled bar.
  const prefix=rows.filter(r=>r.minute<=919);
  const afternoon=prefix.filter(r=>r.minute>=840);
  const prior=prefix.filter(r=>r.minute>=780&&r.minute<840);
  const sumV=a=>a.reduce((s,r)=>s+r.volume,0);
  const v=sumV(prefix); const typicalVolume=prefix.reduce((s,r)=>s+(r.high+r.low+r.close)/3*r.volume,0);
  const end=prefix.at(-1).close;
  const amount=prefix.at(-1).cumulative_amount;
  const amountMonotone=rows.every((r,i)=>r.cumulative_amount!=null&&(!i||r.cumulative_amount>=rows[i-1].cumulative_amount));
  const amountMatch=amountMonotone&&daily.amount!=null&&rows.at(-1).cumulative_amount===daily.amount;
  return {status:'PRICE_VOLUME_RECONCILED',audit,features:{asof:'15:20 KST (through 15:19 label)',price_asof:end,price_before_1400:map.get(839).close,afternoon_return_pct:pct(end,map.get(839).close),afternoon_volume:sumV(afternoon),prefix_volume:v,afternoon_volume_share:v?sumV(afternoon)/v:null,afternoon_volume_per_min_vs_1300:sumV(prior)>0?(sumV(afternoon)/afternoon.length)/(sumV(prior)/prior.length):null,typical_price_volume_proxy:v?typicalVolume/v:null,amount_volume_ratio_if_daily_amount_matches:amountMatch&&v?amount/v:null,afternoon_high:Math.max(...afternoon.map(r=>r.high)),afternoon_low:Math.min(...afternoon.map(r=>r.low))},outcome:{asof_to_close_pct:pct(daily.close,end)}};
}
export async function runCapture({get,output}){
  const reports=[],dailyPages=[];
  for(const code of CODES){
    const res=await get(dailyURL(code),'FHKST03010100');
    const daily=parseDaily(res.body,code);requireOK(daily.length===2,'MISSING_DAILY_REFERENCE');
    dailyPages.push({code,sha256:res.sha256});
    for(const day of DAYS){
      const session=await collectSession(code,day,get);
      const result=assess(session,daily.find(r=>r.day===day));
      reports.push({code,day,...result,pages:session.pages});
      await writeFile(output+'/'+code+'_'+day+'.json',JSON.stringify({schema:'BLUE_MINUTE_PILOT_V1',source:'KIS_J',...session,...result},null,2));
    }
  }
  return {reports,dailyPages};
}
async function main(){
  const mode=process.argv[2]??'dry_run',output=process.argv[3]??'output/closebet-minute-pilot';
  await mkdir(output,{recursive:true});
  let calls=0;const manifest={schema:'BLUE_CLOSEBET_MINUTE_PILOT_V1',scope:{codes:CODES,days:DAYS,market:'J',max_get:MAX_GET},mode,generated_at:new Date().toISOString(),token_issuance:0,orders:0,db_writes:0,status:'OFFLINE_DRY_RUN'};
  try{
    if(mode==='capture'){
      requireOK(process.env.CONFIRM_FIXED_SCOPE==='true','CONFIRMATION_REQUIRED');
      const {obtainExistingToken}=await import('./stockhunter-r9-kis-bridge.mjs');
      const token=await obtainExistingToken(process.env);
      requireOK(typeof token==='string'&&token.length>0,'TOKEN_UNAVAILABLE');
      const get=async(url,tr_id)=>{
        requireOK(calls<MAX_GET,'REQUEST_BUDGET_STOP');calls+=1;
        if(calls>1)await new Promise(r=>setTimeout(r,1000));
        try{
          const response=await fetch(url,{method:'GET',redirect:'error',headers:{authorization:'Bearer '+token,appkey:process.env.KIS_APP_KEY.trim(),appsecret:process.env.KIS_APP_SECRET.trim(),tr_id,custtype:'P',accept:'application/json'},signal:AbortSignal.timeout(25000)});
          requireOK(response.ok,response.status===429?'RATE_LIMIT_STOP':response.status===401||response.status===403?'AUTH_STOP':'HTTP_STOP');
          const bytes=Buffer.from(await response.arrayBuffer());requireOK(bytes.length<=2_000_000,'OVERSIZE_STOP');
          return {body:JSON.parse(bytes.toString('utf8')),sha256:hash(bytes)};
        }catch(e){throw new SafeError(e instanceof SafeError?e.code:'HTTP_OR_JSON_STOP');}
      };
      Object.assign(manifest,await runCapture({get,output}));
      manifest.status=manifest.reports.every(r=>r.status==='PRICE_VOLUME_RECONCILED')?'ALL_RECONCILED':'HOLD_UNVERIFIED_SESSION';
      if(manifest.status!=='ALL_RECONCILED')process.exitCode=2;
    }else requireOK(mode==='dry_run','INVALID_MODE');
  }catch(e){manifest.status='CAPTURE_STOPPED';manifest.error=e instanceof SafeError?e.code:'TOKEN_OR_CAPTURE_UNAVAILABLE';process.exitCode=1;}
  manifest.get_calls=calls;await writeFile(output+'/report.json',JSON.stringify(manifest,null,2));console.log('BLUE_MINUTE_PILOT',manifest.status,'GET calls:',calls);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
