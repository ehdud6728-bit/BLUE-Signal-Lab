import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {
  CODES,START,END,MAX_API_GETS,MAX_PAGES_PER_TICKER,CaptureFailure,
  pageUrl,parsePage,requestPage,collectTicker,executeExport,sha256,
} from './fvg-kospi100-kis-ohlcv-2025.mjs';

const sig='a'.repeat(64);
const ENV={KIS_APP_KEY:'mock-app-key',KIS_APP_SECRET:'mock-app-secret',
  TURSO_DATABASE_URL:'libsql://placeholder',TURSO_AUTH_TOKEN:'mock-db-token',
  CONFIRM_FIXED_SCOPE:'true',GITHUB_SHA:'b'.repeat(40),GITHUB_RUN_ID:'47700000000'};
const NOW=new Date('2026-12-05T13:00:00Z');
const pause=async()=>{};
const fixture=(code,date,volume=1000)=>({
  date,code,status:volume>0?'TRADED':'NO_TRADE',
  open:volume>0?1000:null,high:volume>0?1030:null,
  low:volume>0?990:null,close:volume>0?1010:null,
  volume,amount:volume>0?1_010_000:null,
  provider_open:1000,provider_high:1030,provider_low:990,provider_close:1010,
});
const raw=(date='20251230',volume='1000')=>({
  stck_bsop_date:date,stck_oprc:'1000',stck_hgpr:'1030',
  stck_lwpr:'990',stck_clpr:'1010',acml_vol:volume,
  acml_tr_pbmn:volume==='0'?'0':'1010000',
});
async function withDir(fn) {
  const dir=await mkdtemp(join(tmpdir(),'blue-fvg-kis-'));
  try {await fn(dir);} finally {await rm(dir,{recursive:true,force:true});}
}
function businessDates(end,count) {
  const out=[];
  const d=new Date(end+'T00:00:00Z');
  while(out.length<count) {
    const day=d.getUTCDay();
    if(day!==0&&day!==6) out.push(d.toISOString().slice(0,10));
    d.setUTCDate(d.getUTCDate()-1);
  }
  return out.reverse();
}

test('frozen annual KOSPI100 union is 107 sorted unique codes, including alphanumeric issue code',()=>{
  assert.equal(CODES.length,107);
  assert.equal(new Set(CODES).size,107);
  assert.deepEqual([...CODES],[...CODES].sort());
  assert.ok(CODES.includes('0126Z0'));
  assert.equal(MAX_PAGES_PER_TICKER,5);
  assert.equal(MAX_API_GETS,535);
  assert.equal(START,'20240902');
  assert.equal(END,'20260227');
});

test('request is fixed to KRX daily original/unadjusted series and the frozen universe',()=>{
  const url=new URL(pageUrl(CODES[0],END));
  assert.equal(url.pathname,'/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice');
  assert.equal(url.searchParams.get('FID_COND_MRKT_DIV_CODE'),'J');
  assert.equal(url.searchParams.get('FID_INPUT_ISCD'),CODES[0]);
  assert.equal(url.searchParams.get('FID_INPUT_DATE_1'),START);
  assert.equal(url.searchParams.get('FID_INPUT_DATE_2'),END);
  assert.equal(url.searchParams.get('FID_PERIOD_DIV_CODE'),'D');
  assert.equal(url.searchParams.get('FID_ORG_ADJ_PRC'),'1');
  assert.throws(()=>pageUrl('999999',END),/KIS_REQUEST_OUTSIDE_FROZEN_SCOPE/);
  assert.throws(()=>pageUrl(CODES[0],'20260228'),/KIS_REQUEST_OUTSIDE_FROZEN_SCOPE/);
});

test('valid KIS daily OHLCV parses as traded original bars',()=>{
  const rows=parsePage({rt_cd:'0',output2:[raw()]},CODES[0],END);
  assert.equal(rows.length,1);
  assert.deepEqual(
    {date:rows[0].date,code:rows[0].code,status:rows[0].status,
      open:rows[0].open,high:rows[0].high,low:rows[0].low,
      close:rows[0].close,volume:rows[0].volume,amount:rows[0].amount},
    {date:'2025-12-30',code:CODES[0],status:'TRADED',
      open:1000,high:1030,low:990,close:1010,volume:1000,amount:1010000},
  );
});

test('zero-volume rows preserve provider values but expose no usable OHLC',()=>{
  const row=parsePage({rt_cd:'0',output2:[raw('20251030','0')]},CODES[0],END)[0];
  assert.equal(row.status,'NO_TRADE');
  assert.equal(row.volume,0);
  assert.equal(row.open,null);
  assert.equal(row.high,null);
  assert.equal(row.low,null);
  assert.equal(row.close,null);
  assert.equal(row.provider_close,1010);
});

test('bad dates, order, duplicate, OHLC, missing volume and provider rejection fail closed',()=>{
  assert.throws(()=>parsePage({rt_cd:'0',output2:[raw('20250931')]},CODES[0],END),/KIS_BAR_DATE_OR_ORDER_INVALID/);
  assert.throws(()=>parsePage({rt_cd:'0',output2:[raw('20251230'),raw('20251230')]},CODES[0],END),/KIS_BAR_DATE_OR_ORDER_INVALID/);
  const bad=raw();bad.stck_hgpr='900';
  assert.throws(()=>parsePage({rt_cd:'0',output2:[bad]},CODES[0],END),/KIS_BAR_OHLC_INVALID/);
  const noVolume=raw();delete noVolume.acml_vol;
  assert.throws(()=>parsePage({rt_cd:'0',output2:[noVolume]},CODES[0],END),/KIS_VOLUME_INVALID/);
  assert.throws(()=>parsePage({rt_cd:'9',msg_cd:'ERR'},CODES[0],END),/KIS_PROVIDER_REJECTED/);
  assert.throws(()=>parsePage({rt_cd:'1',msg_cd:'EGW00201'},CODES[0],END),/KIS_RATE_LIMIT_STOP_ALL/);
  assert.throws(()=>parsePage({rt_cd:'0',output2:Array.from({length:101},()=>raw())},CODES[0],END),/KIS_OVER_100_ROWS/);
});

test('KIS request uses GET only, raw flag 1, bounded body and response SHA',async()=>{
  const bytes=Buffer.from(JSON.stringify({rt_cd:'0',output2:[raw()]}));
  let calls=0;
  const result=await requestPage(CODES[0],END,ENV.KIS_APP_KEY,ENV.KIS_APP_SECRET,'fake-token',{
    fetchFn:async(url,options)=>{
      calls++;
      assert.equal(options.method,'GET');
      assert.equal(options.headers.tr_id,'FHKST03010100');
      assert.equal(options.headers.appkey,ENV.KIS_APP_KEY);
      assert.equal(new URL(url).searchParams.get('FID_ORG_ADJ_PRC'),'1');
      return {status:200,ok:true,arrayBuffer:async()=>bytes};
    },
  });
  assert.equal(calls,1);
  assert.equal(result.rows.length,1);
  assert.equal(result.responseSha256,sha256(bytes));
});

test('historical pagination moves date2 to day before previous page oldest, no duplicates',async()=>{
  const dates=businessDates('2026-02-27',230);
  const code=CODES[0];
  const getPage=async(c,end)=>{
    const page=dates.filter(d=>d.replaceAll('-','')<=end).slice(-100).reverse();
    return {rows:page.map(d=>fixture(c,d)),responseSha256:sig};
  };
  const got=await collectTicker(code,{key:'k',secret:'s',token:'t'},{getPage,pause});
  assert.equal(got.rows.length,230);
  assert.equal(got.pages.length,3);
  assert.equal(new Set(got.rows.map(x=>x.date)).size,230);
  assert.equal(got.rows[0].date,dates[0]);
  assert.equal(got.rows.at(-1).date,dates.at(-1));
  assert.equal(got.coverage.total_rows,230);
});

test('pagination rejects repeated date across pages and max-page truncation',async()=>{
  const code=CODES[0];
  let calls=0;
  const dates=businessDates('2026-02-27',150);
  await assert.rejects(collectTicker(code,{key:'k',secret:'s',token:'t'},{
    pause,getPage:async()=>{
      calls++;
      const page=calls===1?dates.slice(-100).reverse():dates.slice(0,51).reverse();
      return {rows:page.map(d=>fixture(code,d)),responseSha256:sig};
    },
  }),/KIS_PAGINATION_IDENTITY_INVALID/);
  assert.equal(calls,2);
});

test('dry run makes no token or KIS request',async()=>{
  await withDir(async dir=>{
    const result=await executeExport(dir,{},{
      tokenReader:()=>assert.fail('token read forbidden'),
      getPage:()=>assert.fail('KIS request forbidden'),
    });
    assert.equal(result.status,'DRY_RUN_NO_REMOTE_REQUESTS');
    assert.deepEqual(await readdir(dir),['FVG_KOSPI100_KIS_2025_RUN_SUMMARY.json']);
    assert.equal(result.turso_writes,0);
    assert.equal(result.kis_token_issuance_count,0);
  });
});

test('token_check reads existing token once and makes zero KIS GETs',async()=>{
  await withDir(async dir=>{
    let reads=0;
    const result=await executeExport(dir,ENV,{mode:'token_check',pause,
      tokenReader:async()=>{reads++;return 'fake-cached-token';},
      getPage:()=>assert.fail('KIS GET forbidden in token_check'),
    });
    assert.equal(result.status,'TOKEN_VALID_NO_KIS_REQUESTS');
    assert.equal(reads,1);
    assert.equal(result.kis_token_issuance_count,0);
    assert.equal(result.turso_writes,0);
    assert.deepEqual(await readdir(dir),['FVG_KOSPI100_KIS_2025_RUN_SUMMARY.json']);
    assert.ok(!(await readFile(join(dir,'FVG_KOSPI100_KIS_2025_RUN_SUMMARY.json'),'utf8')).includes('fake-cached-token'));
  });
});

test('capture requires explicit fixed-scope confirmation before reading token',async()=>{
  await withDir(async dir=>{
    const result=await executeExport(dir,{...ENV,CONFIRM_FIXED_SCOPE:'false'},{mode:'capture',
      tokenReader:()=>assert.fail('token read forbidden'),
      getPage:()=>assert.fail('KIS request forbidden'),
    });
    assert.equal(result.error_code,'CAPTURE_SCOPE_NOT_CONFIRMED');
  });
});

test('capture visits all 107 frozen codes, writes hashed CSV/manifest, no secrets',async()=>{
  await withDir(async dir=>{
    let reads=0,calls=0;
    const result=await executeExport(dir,ENV,{mode:'capture',now:NOW,pause,
      tokenReader:async()=>{reads++;return 'fake-cached-token';},
      getPage:async(code)=>{calls++;return {rows:[fixture(code,'2025-12-30')],responseSha256:sig};},
    });
    assert.equal(result.status,'CAPTURE_COMPLETE_AUDIT_REQUIRED');
    assert.equal(reads,1);
    assert.equal(calls,107);
    assert.equal(result.captured_code_count,107);
    assert.equal(result.row_count,107);
    assert.equal(result.api_get_count,107);
    const csv=await readFile(join(dir,'FVG_KOSPI100_KIS_2025_RAW_OHLCV.csv'));
    assert.equal(csv.toString('utf8').split('\n')[0],
      'date,code,status,open,high,low,close,volume,amount,provider_open,provider_high,provider_low,provider_close');
    assert.equal(result.csv_sha256,createHash('sha256').update(csv).digest('hex'));
    const manifest=JSON.parse(await readFile(join(dir,'FVG_KOSPI100_KIS_2025_SOURCE_MANIFEST.json')));
    assert.equal(manifest.fid_org_adj_prc,'1');
    assert.equal(manifest.universe_count,107);
    assert.equal(manifest.turso_writes,0);
    assert.equal(manifest.orders_placed,0);
    assert.equal(JSON.stringify(result).includes('fake-cached-token'),false);
    assert.equal(JSON.stringify(result).includes(ENV.KIS_APP_SECRET),false);
  });
});

test('single-symbol source rejection is recorded and the next code is still attempted',async()=>{
  await withDir(async dir=>{
    let calls=0;
    const result=await executeExport(dir,ENV,{mode:'capture',now:NOW,pause,
      tokenReader:async()=> 'fake-cached-token',
      getPage:async(code)=>{
        calls++;
        if(code===CODES[0]) throw new CaptureFailure('KIS_PROVIDER_REJECTED');
        return {rows:[fixture(code,'2025-12-30')],responseSha256:sig};
      },
    });
    assert.equal(calls,107);
    assert.equal(result.status,'CAPTURE_COMPLETE_PARTIAL_REVIEW_REQUIRED');
    assert.equal(result.captured_code_count,106);
    assert.equal(result.unavailable_code_count,1);
    assert.equal(result.row_count,106);
  });
});

test('429 stops the entire capture and no partial price artifact is emitted',async()=>{
  await withDir(async dir=>{
    const result=await executeExport(dir,ENV,{mode:'capture',now:NOW,pause,
      tokenReader:async()=> 'fake-cached-token',
      getPage:async()=>{throw new CaptureFailure('KIS_RATE_LIMIT_STOP_ALL');},
    });
    assert.equal(result.status,'SOURCE_UNAVAILABLE_FAIL_CLOSED');
    assert.equal(result.error_code,'KIS_RATE_LIMIT_STOP_ALL');
    assert.deepEqual(await readdir(dir),['FVG_KOSPI100_KIS_2025_RUN_SUMMARY.json']);
  });
});

// Dates on either boundary are inside the signal window, not warm-up/follow-up.
test('coverage counts only actual traded bars strictly outside signal window',async()=>{
  const code=CODES[0];
  const rows=[fixture(code,'2024-12-27'),fixture(code,'2024-12-30',0),
    fixture(code,'2025-01-02'),fixture(code,'2025-12-30'),fixture(code,'2025-12-31'),
    fixture(code,'2026-01-02'),fixture(code,'2026-01-05',0)].reverse();
  const got=await collectTicker(code,{key:'k',secret:'s',token:'t'},{pause,
    getPage:async()=>({rows,responseSha256:sig})});
  assert.equal(got.coverage.pre_signal_traded_bars,1);
  assert.equal(got.coverage.post_signal_traded_bars,1);
  assert.equal(got.coverage.meets_60_pre_signal_bars,false);
  assert.equal(got.coverage.meets_20_post_signal_bars,false);
});
