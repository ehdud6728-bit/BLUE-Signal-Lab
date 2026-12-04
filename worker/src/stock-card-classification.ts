/** Bounded, read-only enrichment of the returned page. Missing metadata must
 * never change the search result, ranking or count. No future classification.
 */
type DB={execute:(statement:{sql:string;args:string[]})=>Promise<{rows:Record<string,unknown>[]} >};
type Input={code:string;name?:unknown;day?:string;close_price?:number;extras:Record<string,unknown>};
const CODE=/^[0-9A-Z]{6}$/,DAY=/^20\d{2}-\d{2}-\d{2}$/;
const label=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=100&&!/[\u0000-\u001f]/.test(v);
async function attachKrxClassification(db:DB,items:Input[],referenceDay?:string){
 if(!items.length)return;
 // Do not trust upstream custom extras as an official classification.
 for(const r of items)delete r.extras.stock_card_classification;
 try{
  const table=await db.execute({sql:"SELECT name FROM sqlite_master WHERE type='table' AND name='blue_stock_card_classification_v1'",args:[]});
  if(!table.rows.length)return;
  const requested=[...new Map(items.flatMap(r=>{
   const day=referenceDay??r.day;
   return day&&DAY.test(day)&&CODE.test(r.code)?[[day+':'+r.code,{day,code:r.code}] as const]:[];
  })).values()];
  const found=new Map<string,{asof:string;row:any;coverage:any}>();
  for(let i=0;i<requested.length;i+=40){
   const batch=requested.slice(i,i+40);
   const result=await db.execute({sql:`WITH requested(day,code) AS (VALUES ${batch.map(()=>'(?,?)').join(',')})
    SELECT r.day AS requested_day,r.code,s.trade_day AS asof,
      json_extract(s.payload_json,'$.rows."'||r.code||'"') AS row_json,
      json_extract(s.payload_json,'$.theme_coverage') AS coverage_json
    FROM requested r JOIN blue_stock_card_classification_v1 s ON s.trade_day=(
      SELECT MAX(trade_day) FROM blue_stock_card_classification_v1
      WHERE trade_day<=r.day AND trade_day>=date(r.day,'-7 days'))
    JOIN blue_eod_ingest_audit_v1 a ON a.trade_day=s.trade_day
    WHERE json_extract(s.payload_json,'$.schema')='BLUE_STOCK_CARD_CLASSIFICATION_V1'
      AND json_extract(s.payload_json,'$.day')=s.trade_day
      AND json_extract(s.payload_json,'$.eod_sha256')=a.day_sha256
      AND json_extract(s.payload_json,'$.industry_source')='KRX_VIA_PYKRX_1_2_9'
      AND json_extract(s.payload_json,'$.theme_status')='REQUESTED_DATE_MEMBERS_UNVERIFIED'`,
      args:batch.flatMap(x=>[x.day,x.code])});
   for(const r of result.rows){
    if(typeof r.row_json!=='string'||typeof r.coverage_json!=='string'||typeof r.asof!=='string'||typeof r.requested_day!=='string'||typeof r.code!=='string')continue;
    const row=JSON.parse(r.row_json),coverage=JSON.parse(r.coverage_json);
    if(!DAY.test(r.asof)||r.asof>r.requested_day||!row||!['KOSPI','KOSDAQ'].includes(row.market)||!label(row.name)||
      !(row.industry===null||label(row.industry))||!Number.isSafeInteger(row.close)||row.close<=0||
      !Array.isArray(row.themes)||row.themes.length>40||!row.themes.every((t:any)=>t&&label(t.label)&&label(t.index))||
      !coverage||!Number.isSafeInteger(coverage.available)||!Number.isSafeInteger(coverage.total)||coverage.available<1||coverage.total<coverage.available||coverage.total>100)continue;
    found.set(r.requested_day+':'+r.code,{asof:r.asof,row,coverage});
   }
  }
  for(const item of items){
   const d=referenceDay??item.day,x=found.get(d+':'+item.code);
   if(!x)continue;
   if(typeof item.name==='string'&&item.name.trim()&&item.name!==item.code&&item.name.trim()!==x.row.name)continue;
   if(typeof item.extras.market==='string'&&['KOSPI','KOSDAQ'].includes(item.extras.market)&&item.extras.market!==x.row.market)continue;
   if(!referenceDay&&d===x.asof&&typeof item.close_price==='number'&&item.close_price!==x.row.close)continue;
   item.extras.stock_card_classification={asof:x.asof,market:x.row.market,industry:x.row.industry,themes:x.row.themes,theme_coverage:x.coverage,source:'KRX_DATED_REFERENCE'};
  }
 }catch{/* Metadata unavailable: keep the entire unmodified search result. */}
}

const norm=(s:unknown)=>typeof s==='string'?s.normalize('NFKC').trim().replace(/\s+/g,'').toUpperCase():'';
const exactDay=(v:unknown):v is string=>typeof v==='string'&&DAY.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const hashHex=(x:ArrayBuffer)=>Array.from(new Uint8Array(x),v=>v.toString(16).padStart(2,'0')).join('');
/** Current ETF evidence is intentionally separate from dated scanner metadata.
 * Read one bounded snapshot per returned page, never perform provider calls. */
export async function attachEtfThemeReference(db:DB,items:Input[],now=new Date()){
 for(const r of items)delete r.extras.stock_etf_theme_reference;
 if(!items.length)return;
 try{
  const today=new Date(now.getTime()+32400000).toISOString().slice(0,10);
  const result=await db.execute({sql:`SELECT s.observed_at_utc,s.receipt_day,s.eod_day,s.payload_json,s.payload_sha256,a.day_sha256
   FROM blue_kis_etf_theme_reference_v1 s JOIN blue_eod_ingest_audit_v1 a ON a.trade_day=s.eod_day
   WHERE s.receipt_day<=? AND s.receipt_day>=date(?,'-7 days') AND s.observed_at_utc<=?
   ORDER BY s.observed_at_utc DESC LIMIT 1`,args:[today,today,now.toISOString()]});
  const r=result.rows[0];if(!r||typeof r.payload_json!=='string'||r.payload_json.length>300000||typeof r.payload_sha256!=='string'||hashHex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(r.payload_json)))!==r.payload_sha256)return;
  const p=JSON.parse(r.payload_json),at=Date.parse(p.observed_at_utc);
  if(p.schema!=='BLUE_KIS_ETF_THEME_REFERENCE_V1'||p.source!=='KIS_ETF_COMPONENT_STOCK_PRICE'||!exactDay(p.receipt_day)||!exactDay(p.eod_day)||p.receipt_day!==r.receipt_day||p.eod_day!==r.eod_day||p.observed_at_utc!==r.observed_at_utc||!Number.isFinite(at)||at>now.getTime()||new Date(at+32400000).toISOString().slice(0,10)!==p.receipt_day||p.eod_day>p.receipt_day||p.receipt_day>today||Date.parse(today)-Date.parse(p.receipt_day)>7*86400000||Date.parse(p.receipt_day)-Date.parse(p.eod_day)>7*86400000||p.eod_sha256!==r.day_sha256||!(/^[a-f0-9]{64}$/).test(p.eod_sha256)||!p.rows||typeof p.rows!=='object'||Array.isArray(p.rows)||Object.keys(p.rows).length>3000||!Array.isArray(p.funds)||p.funds.length>50)return;
  const funds=new Map<string,{code:string;name:string;theme:string|null}>();
  for(const x of p.funds){if(!x||!CODE.test(x.code)||!label(x.name)||!(x.theme===null||label(x.theme))||funds.has(x.code))return;funds.set(x.code,x);}
  for(const item of items){
   if(!CODE.test(item.code)||!Object.hasOwn(p.rows,item.code))continue;
   const x=p.rows[item.code],n=norm(item.name),market=item.extras.market;
   if(!x||!label(x.name)||!['KOSPI','KOSDAQ'].includes(x.market)||!Array.isArray(x.refs)||!x.refs.length||x.refs.length>50)continue;
   if(typeof market==='string'&&['KOSPI','KOSDAQ'].includes(market)&&market!==x.market)continue;
   // An old card with no verified name must not inherit a reused code's current identity.
   if(n&&n!==item.code){if(n!==norm(x.name))continue;}
   else if(!exactDay(item.day)||item.day<p.eod_day||market!==x.market)continue;
   const ids=new Set<string>();
   if(!x.refs.every((t:any)=>{const fund=funds.get(t?.fund_code);if(!fund||fund.theme===null||t.label!==fund.theme||t.fund_name!==fund.name||ids.has(t.fund_code))return false;ids.add(t.fund_code);return true;}))continue;
   item.extras.stock_etf_theme_reference={source:p.source,asof:p.receipt_day,observed_at_utc:p.observed_at_utc,eod_day:p.eod_day,name:x.name,market:x.market,refs:x.refs};
  }
 }catch{/* Optional reference unavailable; preserve KRX results. */}
}
export async function attachStockCardClassification(db:DB,items:Input[],referenceDay?:string){
 await attachKrxClassification(db,items,referenceDay);
 await attachEtfThemeReference(db,items);
}
