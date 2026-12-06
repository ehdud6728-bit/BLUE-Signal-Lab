/**
 * FVG KOSPI100 2025: fixed-universe KIS daily OHLCV capture.
 * RESEARCH ONLY. Existing encrypted BLUE KIS token SELECT only; no tokenP,
 * no Turso/D1 writes, no order endpoints, no production data changes.
 */
import {createHash} from 'node:crypto';
import {mkdir, writeFile, readFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const UNIVERSE_PATH = new URL('../../research/fvg_kospi100_2025/universe.json', import.meta.url);
const UNIVERSE_BYTES = readFileSync(UNIVERSE_PATH);
const UNIVERSE = JSON.parse(UNIVERSE_BYTES.toString('utf8'));
export const CODES = Object.freeze(UNIVERSE.codes);
export const START = '20240902';
export const END = '20260227';
export const SIGNAL_START = '20250102';
export const SIGNAL_END = '20251231';
export const ENDPOINT = '/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice';
export const ORIGIN = 'https://openapi.koreainvestment.com:9443';
export const MAX_PAGES_PER_TICKER = 5;
export const MAX_API_GETS = CODES.length * MAX_PAGES_PER_TICKER;
const MAX_RESPONSE_BYTES = 2_000_000;
const PAUSE_MS = 1750;
const TR_ID = 'FHKST03010100';
const FID_ORG_ADJ_PRC = '1';
const FIELDS = ['open','high','low','close','volume','amount'];
const CSV_FIELDS = ['date','code','status','open','high','low','close','volume','amount',
  'provider_open','provider_high','provider_low','provider_close'];
const EXPECTED_CODES_SHA256 = 'ebd466baeaeed77a7094b011e9dace49efbd56d7080dacedf973c13fb2a71ea2';
const SAFE_TOKEN_ERRORS = new Set([
  'EXISTING_TURSO_TOKEN_MISSING','EXISTING_TOKEN_METADATA_INVALID',
  'EXISTING_TURSO_TOKEN_EXPIRED','EXISTING_TOKEN_DECRYPT_UNAVAILABLE',
  'EXISTING_BLUE_SECRETS_MISSING','EXISTING_TURSO_TOKEN_READ_UNAVAILABLE',
]);

export class CaptureFailure extends Error {
  constructor(code) { super(code); this.name = 'CaptureFailure'; this.code = code; }
}
export const sha256 = value => createHash('sha256').update(value).digest('hex');
const sleep = ms => new Promise(done => setTimeout(done, ms));
const codePattern = /^[0-9A-Z]{6}$/;
const validDate = value => {
  if (typeof value !== 'string' || !/^20\d{6}$/.test(value)) return false;
  const iso = value.slice(0,4)+'-'+value.slice(4,6)+'-'+value.slice(6,8);
  const d = new Date(iso+'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10) === iso;
};
const isoDate = value => value.slice(0,4)+'-'+value.slice(4,6)+'-'+value.slice(6,8);
const compactDate = value => value.replaceAll('-','');
function dayBefore(value) {
  if (!validDate(value)) throw new CaptureFailure('KIS_DATE_INVALID');
  const d = new Date(isoDate(value)+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()-1);
  return d.toISOString().slice(0,10).replaceAll('-','');
}
function parseInteger(value, errorCode) {
  const raw = String(value ?? '');
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
    throw new CaptureFailure(errorCode);
  }
  return Number(raw);
}
function optionalPositiveInteger(value) {
  const raw = String(value ?? '');
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) <= 0) return null;
  return Number(raw);
}

if (UNIVERSE.schema !== 'BLUE_FVG_KOSPI100_2025_KIS_UNIVERSE_V1' ||
    UNIVERSE.source?.source_zip_sha256 !== '614e42bcb1b5e44137f40c2a0f2b597e81977028b1365302765edc245072a01a' ||
    UNIVERSE.source?.source_json_sha256 !== '9318495c9cc4c16a86b9d92dddea80113e031d289eac00846e7d8bbf9c511542' ||
    !Array.isArray(CODES) || CODES.length !== 107 ||
    CODES.some((code,i) => !codePattern.test(code) || (i>0 && CODES[i-1]>=code)) ||
    new Set(CODES).size !== 107 ||
    sha256(Buffer.from(JSON.stringify(CODES),'utf8')) !== EXPECTED_CODES_SHA256 ||
    UNIVERSE.codes_sha256 !== EXPECTED_CODES_SHA256) {
  throw new CaptureFailure('FROZEN_UNIVERSE_INVALID');
}

export function pageUrl(code, end) {
  if (!CODES.includes(code) || !validDate(end) || end < START || end > END) {
    throw new CaptureFailure('KIS_REQUEST_OUTSIDE_FROZEN_SCOPE');
  }
  const params = new URLSearchParams({
    FID_COND_MRKT_DIV_CODE:'J',
    FID_INPUT_ISCD:code,
    FID_INPUT_DATE_1:START,
    FID_INPUT_DATE_2:end,
    FID_PERIOD_DIV_CODE:'D',
    FID_ORG_ADJ_PRC:FID_ORG_ADJ_PRC,
  });
  return ORIGIN+ENDPOINT+'?'+params.toString();
}

export function parsePage(body, code, requestedEnd) {
  if (body?.msg_cd === 'EGW00201') throw new CaptureFailure('KIS_RATE_LIMIT_STOP_ALL');
  if (String(body?.rt_cd) !== '0' || !Array.isArray(body?.output2)) {
    throw new CaptureFailure('KIS_PROVIDER_REJECTED');
  }
  const sourceRows = body.output2;
  if (sourceRows.length > 100) throw new CaptureFailure('KIS_OVER_100_ROWS');
  const rows = [];
  let previous = null;
  for (const item of sourceRows) {
    if (!item || typeof item !== 'object') throw new CaptureFailure('KIS_BAR_INVALID');
    const stamp = String(item.stck_bsop_date ?? '');
    if (!validDate(stamp) || stamp < START || stamp > requestedEnd || stamp > END ||
        (previous !== null && stamp >= previous)) {
      throw new CaptureFailure('KIS_BAR_DATE_OR_ORDER_INVALID');
    }
    previous = stamp;
    const volume = parseInteger(item.acml_vol,'KIS_VOLUME_INVALID');
    const amount = parseInteger(item.acml_tr_pbmn,'KIS_AMOUNT_INVALID');
    const provider = {
      open:optionalPositiveInteger(item.stck_oprc),
      high:optionalPositiveInteger(item.stck_hgpr),
      low:optionalPositiveInteger(item.stck_lwpr),
      close:optionalPositiveInteger(item.stck_clpr),
    };
    if (volume === 0) {
      rows.push({
        date:isoDate(stamp),code,status:'NO_TRADE',
        open:null,high:null,low:null,close:null,volume:0,amount:null,
        provider_open:provider.open,provider_high:provider.high,
        provider_low:provider.low,provider_close:provider.close,
      });
      continue;
    }
    if (Object.values(provider).some(v => v === null) ||
        provider.high < Math.max(provider.open,provider.low,provider.close) ||
        provider.low > Math.min(provider.open,provider.high,provider.close)) {
      throw new CaptureFailure('KIS_BAR_OHLC_INVALID');
    }
    rows.push({
      date:isoDate(stamp),code,status:'TRADED',
      open:provider.open,high:provider.high,low:provider.low,close:provider.close,
      volume,amount,
      provider_open:provider.open,provider_high:provider.high,
      provider_low:provider.low,provider_close:provider.close,
    });
  }
  return rows;
}

export async function requestPage(code, end, key, secret, token, {fetchFn=fetch}={}) {
  let response, bytes, body;
  try {
    response = await fetchFn(pageUrl(code,end),{
      method:'GET',
      headers:{
        authorization:'Bearer '+token,appkey:key,appsecret:secret,
        tr_id:TR_ID,custtype:'P',accept:'application/json',
      },
      signal:AbortSignal.timeout(25_000),
    });
    if (response.status === 429) throw new CaptureFailure('KIS_RATE_LIMIT_STOP_ALL');
    if (response.status === 401 || response.status === 403) {
      throw new CaptureFailure('KIS_PERMISSION_DENIED_STOP_ALL');
    }
    if (!response.ok) throw new CaptureFailure('KIS_HTTP_UNAVAILABLE');
    bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_RESPONSE_BYTES) throw new CaptureFailure('KIS_RESPONSE_OVERSIZE');
    body = JSON.parse(bytes.toString('utf8'));
  } catch (err) {
    if (err instanceof CaptureFailure) throw err;
    throw new CaptureFailure('KIS_NETWORK_OR_JSON_UNAVAILABLE');
  }
  if (body?.msg_cd === 'EGW00201') throw new CaptureFailure('KIS_RATE_LIMIT_STOP_ALL');
  return {rows:parsePage(body,code,end),responseSha256:sha256(bytes)};
}

export async function collectTicker(code, {key,secret,token}, {
  getPage=requestPage,pause=sleep,gate=null,
}={}) {
  if (!CODES.includes(code)) throw new CaptureFailure('UNSELECTED_TICKER');
  let end = END;
  let complete = false;
  const pages = [], rows = [], seen = new Set();
  for (let page=1; page<=MAX_PAGES_PER_TICKER; page++) {
    const result = gate
      ? await gate(code,end,key,secret,token)
      : await getPage(code,end,key,secret,token);
    if (!Array.isArray(result.rows) || result.rows.length > 100 ||
        !/^[a-f0-9]{64}$/.test(result.responseSha256 ?? '')) {
      throw new CaptureFailure('KIS_PAGE_EVIDENCE_INVALID');
    }
    pages.push({request_end:end,returned_rows:result.rows.length,
      response_sha256:result.responseSha256});
    for (const row of result.rows) {
      const stamp = compactDate(row.date);
      if (row.code !== code || !validDate(stamp) || stamp < START || stamp > end ||
          seen.has(stamp)) throw new CaptureFailure('KIS_PAGINATION_IDENTITY_INVALID');
      seen.add(stamp);
      rows.push(row);
    }
    if (result.rows.length < 100) { complete=true; break; }
    const oldest = compactDate(result.rows[result.rows.length-1].date);
    if (oldest === START) { complete=true; break; }
    end = dayBefore(oldest);
    if (end < START) { complete=true; break; }
    if (page === MAX_PAGES_PER_TICKER) {
      throw new CaptureFailure('KIS_MAX_PAGE_LIMIT_REACHED');
    }
    if (!gate) await pause(PAUSE_MS);
  }
  if (!complete) throw new CaptureFailure('KIS_PAGINATION_INCOMPLETE');
  rows.sort((a,b)=>a.date.localeCompare(b.date));
  const traded = rows.filter(r=>r.status==='TRADED');
  const pre = traded.filter(r=>compactDate(r.date)<SIGNAL_START).length;
  const post = traded.filter(r=>compactDate(r.date)>SIGNAL_END).length;
  return {
    rows,pages,
    coverage:{
      first_date:rows[0]?.date??null,last_date:rows.at(-1)?.date??null,
      total_rows:rows.length,traded_rows:traded.length,
      no_trade_rows:rows.length-traded.length,
      pre_signal_traded_bars:pre,post_signal_traded_bars:post,
      meets_60_pre_signal_bars:pre>=60,meets_20_post_signal_bars:post>=20,
      first_requested_date_proven:false,
    },
  };
}

async function existingBlueToken(env, options={}) {
  let obtainExistingToken;
  try {
    ({obtainExistingToken}=await import('./stockhunter-r9-kis-bridge.mjs'));
  } catch {
    throw new CaptureFailure('EXISTING_TOKEN_READER_UNAVAILABLE');
  }
  try {
    return await obtainExistingToken(env,options);
  } catch (err) {
    if (SAFE_TOKEN_ERRORS.has(err?.code)) throw new CaptureFailure(err.code);
    throw new CaptureFailure('EXISTING_TOKEN_READER_UNAVAILABLE');
  }
}

function csvCell(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[,"\r\n]/.test(s) ? '"'+s.replaceAll('"','""')+'"' : s;
}
export function csvBytes(rows) {
  const lines=[CSV_FIELDS.join(',')];
  for (const row of rows) lines.push(CSV_FIELDS.map(field=>csvCell(row[field])).join(','));
  return Buffer.from(lines.join('\n')+'\n','utf8');
}

const baseSummary = (env,mode) => ({
  revision:'BLUE_FVG_KOSPI100_2025_KIS_OHLCV_RESEARCH_ONLY',
  status:'UNSTARTED',mode,
  universe_count:CODES.length,universe_codes_sha256:EXPECTED_CODES_SHA256,
  universe_source_zip_sha256:UNIVERSE.source.source_zip_sha256,
  request_start:START,request_end:END,
  signal_window:[SIGNAL_START,SIGNAL_END],
  endpoint:ENDPOINT,tr_id:TR_ID,fid_org_adj_prc:FID_ORG_ADJ_PRC,
  price_basis:'ORIGINAL_UNADJUSTED',
  max_pages_per_ticker:MAX_PAGES_PER_TICKER,max_api_gets:MAX_API_GETS,
  source_repo:'ehdud6728-bit/BLUE-Signal-Lab',
  source_commit:/^[0-9a-f]{40}$/.test(env.GITHUB_SHA??'')?env.GITHUB_SHA:null,
  source_run_id:/^\d+$/.test(env.GITHUB_RUN_ID??'')?env.GITHUB_RUN_ID:null,
  turso_select_count_max:1,turso_writes:0,d1_reads:0,d1_writes:0,
  kis_token_issuance_count:0,orders_placed:0,live_changed:false,
  raw_response_bodies_saved:false,credentials_exported:false,token_exported:false,
  point_in_time_adjustment_certified:false,independent_corporate_action_validation:false,
  writes:0,
});

export async function executeExport(outDir,env=process.env,{
  mode='dry_run',tokenReader=existingBlueToken,getPage=requestPage,pause=sleep,
  now=new Date(),codes=CODES,
}={}) {
  const summary=baseSummary(env,mode);
  await mkdir(outDir,{recursive:true});
  try {
    if (mode==='dry_run') {
      summary.status='DRY_RUN_NO_REMOTE_REQUESTS';
      return summary;
    }
    if (!['token_check','capture'].includes(mode) ||
        codes.length!==CODES.length || codes.some((code,i)=>code!==CODES[i])) {
      throw new CaptureFailure('UNAPPROVED_SCOPE');
    }
    if (mode==='capture' && env.CONFIRM_FIXED_SCOPE!=='true') {
      throw new CaptureFailure('CAPTURE_SCOPE_NOT_CONFIRMED');
    }
    const key=env.KIS_APP_KEY?.trim(),secret=env.KIS_APP_SECRET?.trim();
    if (!key||!secret||!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN) {
      throw new CaptureFailure('EXISTING_BLUE_SECRETS_MISSING');
    }
    const token=await tokenReader(env,{now});
    if (typeof token!=='string'||!token) throw new CaptureFailure('EXISTING_BLUE_TOKEN_INVALID');
    if (mode==='token_check') {
      summary.status='TOKEN_VALID_NO_KIS_REQUESTS';
      return summary;
    }
    const allRows=[],audit=[];
    let apiGets=0;
    const gate=async (code,end,k,s,t) => {
      if (apiGets>=MAX_API_GETS) throw new CaptureFailure('KIS_GLOBAL_GET_LIMIT_REACHED');
      if (apiGets>0) await pause(PAUSE_MS);
      apiGets++;
      return getPage(code,end,k,s,t);
    };
    for (let i=0;i<CODES.length;i++) {
      const code=CODES[i];
      try {
        const result=await collectTicker(code,{key,secret,token},{getPage,pause,gate});
        allRows.push(...result.rows);
        audit.push({code,status:result.rows.length?'CAPTURED':'NO_HISTORY',
          ...result.coverage,pages:result.pages});
        console.log('BLUE_FVG_KIS_TICKER '+(i+1)+'/'+CODES.length+
          ' code='+code+' bars='+result.rows.length+' status='+
          (result.rows.length?'CAPTURED':'NO_HISTORY'));
      } catch (err) {
        const reason=err instanceof CaptureFailure?err.code:'UNEXPECTED_TICKER_ERROR';
        if (reason==='KIS_RATE_LIMIT_STOP_ALL'||reason==='KIS_PERMISSION_DENIED_STOP_ALL'||
            reason==='KIS_GLOBAL_GET_LIMIT_REACHED') throw new CaptureFailure(reason);
        audit.push({code,status:'SOURCE_UNAVAILABLE',reason,bars:0,pages:[]});
        console.log('BLUE_FVG_KIS_TICKER '+(i+1)+'/'+CODES.length+
          ' code='+code+' status=SOURCE_UNAVAILABLE reason='+reason);
      }
    }
    allRows.sort((a,b)=>a.code.localeCompare(b.code)||a.date.localeCompare(b.date));
    const csv=csvBytes(allRows);
    const good=audit.filter(x=>x.status==='CAPTURED');
    const complete=good.length===CODES.length;
    const manifest={
      ...summary,
      status:complete?'CAPTURE_COMPLETE_AUDIT_REQUIRED':'CAPTURE_COMPLETE_PARTIAL_REVIEW_REQUIRED',
      captured_at_utc:now.toISOString(),
      requested_codes:CODES,
      attempted_code_count:audit.length,
      captured_code_count:good.length,
      unavailable_code_count:audit.filter(x=>x.status==='SOURCE_UNAVAILABLE').length,
      no_history_code_count:audit.filter(x=>x.status==='NO_HISTORY').length,
      row_count:allRows.length,
      traded_rows:allRows.filter(x=>x.status==='TRADED').length,
      no_trade_rows:allRows.filter(x=>x.status==='NO_TRADE').length,
      api_get_count:apiGets,
      csv_sha256:sha256(csv),
      audit,
      limitations:[
        'KIS is a second provider relative to the frozen KRX-via-pykrx source; it is not an independent exchange authority.',
        'The 107 codes are the union of daily 2025 KOSPI100 constituents, not 107 members on every date.',
        'The KRX membership source was requested-date historical membership and is not independently certified official effective-date membership.',
        'Only original unadjusted KIS bars are collected; adjusted series and corporate-action treatment are not certified.',
        'KIS close and volume can be compared with KRX V2; KRX V2 does not contain OHLC, so KIS open/high/low have no second-source parity in this capture.',
        'The date range includes warm-up and forward bars; no geopolitical exclusions are applied to raw collection.',
        'No FVG signal, trade outcome, recommendation, production DB write, scanner change, or trading-rule change is performed.',
      ],
    };
    await writeFile(resolve(outDir,'FVG_KOSPI100_KIS_2025_RAW_OHLCV.csv'),csv);
    await writeFile(resolve(outDir,'FVG_KOSPI100_KIS_2025_SOURCE_MANIFEST.json'),
      JSON.stringify(manifest,null,2)+'\n');
    Object.assign(summary,manifest);
    return summary;
  } catch (err) {
    summary.status='SOURCE_UNAVAILABLE_FAIL_CLOSED';
    summary.error_code=err instanceof CaptureFailure?err.code:
      SAFE_TOKEN_ERRORS.has(err?.code)?err.code:'UNEXPECTED_CAPTURE_ERROR';
    return summary;
  } finally {
    await writeFile(resolve(outDir,'FVG_KOSPI100_KIS_2025_RUN_SUMMARY.json'),
      JSON.stringify(summary,null,2)+'\n');
  }
}

async function main() {
  const mode=process.argv[2]??'dry_run';
  const outDir=process.argv[3]??'output/fvg_kospi100_kis_ohlcv_2025';
  const result=await executeExport(outDir,process.env,{mode});
  console.log('BLUE_FVG_KIS_OHLCV_STATUS='+result.status);
  if (result.error_code) console.log('BLUE_FVG_KIS_OHLCV_ERROR='+result.error_code);
  if (!['DRY_RUN_NO_REMOTE_REQUESTS','TOKEN_VALID_NO_KIS_REQUESTS',
        'CAPTURE_COMPLETE_AUDIT_REQUIRED','CAPTURE_COMPLETE_PARTIAL_REVIEW_REQUIRED'].includes(result.status)) {
    process.exitCode=2;
  }
}
if (process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) await main();
