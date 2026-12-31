import type {createClient} from '@libsql/client/web';
import {makeSupplyContactObservation} from '../../web/src/supply-contact-observation.ts';
import {makeMiniCloudSeed} from '../../web/src/mini-ichimoku.ts';
import {archivedDiscoveryCandles} from '../../web/src/observed-candles.ts';
import {dailySupplyProfile} from '../../web/src/supply-profile.ts';
import {attachStockCardClassification} from './stock-card-classification.ts';
import {attachG80} from './g80-overlay.ts';
import {CONTEXT_PRIOR,validatedContext,type MiniChartContext} from '../../web/src/mini-chart-context.ts';
import {validMiniCandle} from '../../web/src/observed-candles.ts';
type Client=Pick<ReturnType<typeof createClient>,'execute'>;
type Pair={code:string;day:string};
const SUPPLY_PRIOR=141;
const key=(p:Pair)=>p.code+':'+p.day;
/** Optional bounded display read, no change to the signal or price return query. */
export async function readMiniContexts(c:Client,pairs:Pair[],today:string){
 const out=new Map<string,MiniChartContext>();
 if(!pairs.length||pairs.length>8)return out;
 const r=await c.execute({sql:`WITH wanted(code,anchor) AS (VALUES ${pairs.map(()=>'(?,?)').join(',')})
 SELECT w.code AS wanted_code,w.anchor,a.trade_day AS day,e.code,e.market,e.open,e.high,e.low,e.close,e.volume
 FROM wanted w JOIN blue_eod_ingest_audit_v1 a ON a.trade_day IN (
  SELECT trade_day FROM blue_eod_ingest_audit_v1 WHERE trade_day<=w.anchor AND row_count>=1700 ORDER BY trade_day DESC LIMIT ${SUPPLY_PRIOR})
 OR a.trade_day IN (SELECT trade_day FROM blue_eod_ingest_audit_v1 WHERE trade_day>w.anchor AND trade_day<=? AND row_count>=1700 ORDER BY trade_day ASC LIMIT 9)
 LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=a.trade_day AND e.code=w.code
 ORDER BY w.code,w.anchor,a.trade_day LIMIT ${(SUPPLY_PRIOR+9)*8+1}`,args:[...pairs.flatMap(p=>[p.code,p.day]),today]});
 if(r.rows.length>pairs.length*(SUPPLY_PRIOR+9))throw Error('G151_CONTEXT_RANGE');
 const keys=new Set(pairs.map(key));if(r.rows.some(x=>!keys.has(String(x.wanted_code)+':'+String(x.anchor))))throw Error('G151_CONTEXT_SCOPE');
 // Exact archived signal chart is the preferred discovery history for technical
 // cards; this bounded lookup also covers the fast/union paths without another browser call.
 const archived=new Map<string,{bars:unknown;excluded:boolean}>();
 try{
  const q=await c.execute({sql:`WITH wanted(code,anchor) AS (VALUES ${pairs.map(()=>'(?,?)').join(',')})
   SELECT w.code,w.anchor,s.record_json FROM wanted w JOIN blue_research_signals_v1 s ON s.trade_day=w.anchor AND s.code=w.code
   JOIN blue_research_signal_audit_v1 a ON a.trade_day=s.trade_day AND a.source_payload_sha256=s.source_payload_sha256`,args:pairs.flatMap(p=>[p.code,p.day])});
  if(q.rows.length<=pairs.length)for(const row of q.rows){
   const p=pairs.find(x=>x.code===row.code&&x.day===row.anchor);if(!p||archived.has(key(p)))continue;
   const r=JSON.parse(String(row.record_json));if(r.code!==p.code||r.trade_day!==p.day||r.chart?.asof!==p.day||!Array.isArray(r.chart.bars)||r.chart.bars.length>180)continue;
   const end=r.chart.bars.at(-1);if(end?.t!==p.day||end.c!==r.close_price)continue;
   archived.set(key(p),{bars:r.chart.bars,excluded:r.chart.price_adjusted===true||r.chart.corporate_action_status==='CORPORATE_ACTION_REVIEW_REQUIRED'});
  }
 }catch{/* Absence of signal archive is expected for independent searches. */}
 const classificationItems:{day:string;code:string;close_price:number;extras:Record<string,unknown>}[]=[];
 const evidence=new Map<string,{day:string;code:string;close_price:number;extras:Record<string,unknown>}>();
 const owners=new Map<string,string[]>();
 for(const p of pairs){
  const all=r.rows.filter(x=>x.wanted_code===p.code&&x.anchor===p.day),fullRows=all.filter(x=>String(x.day)<=p.day),rows=fullRows.slice(-CONTEXT_PRIOR),days=rows.map(x=>String(x.day));
  if(all.some((x,i)=>String(x.day)>today||i>0&&String(x.day)<=String(all[i-1].day)))continue;
  const last=rows.at(-1);if(last?.day!==p.day||last.code!==p.code||!['KOSPI','KOSDAQ'].includes(String(last.market)))continue;
  const bars=rows.flatMap(x=>{
   const b={t:String(x.day),o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close)};
   return x.code===p.code&&x.market===last.market&&[b.o,b.h,b.l,b.c].every(Number.isSafeInteger)&&validMiniCandle(b)?[b]:[];
  });
  const v=validatedContext({basis:'AUDITED_CONTEXT_V1',day:p.day,days,bars},p.day,Number(last.close));if(!v)continue;
  const raw=fullRows.map(x=>({t:String(x.day),o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close),v:x.code===p.code&&x.market===last.market&&x.volume!=null?Number(x.volume):0}));
  const a=archived.get(key(p));const ab=Array.isArray(a?.bars)?a.bars.at(-1):null;
  const useArchive=!!a&&ab?.t===p.day&&ab.o===Number(last.open)&&ab.h===Number(last.high)&&ab.l===Number(last.low)&&ab.c===Number(last.close);
  const source=useArchive?a!.bars:raw;
  const excluded=!!a?.excluded;
  const extra:Record<string,unknown>={market:String(last.market)};
  const obs=makeSupplyContactObservation(source,p.day,Number(last.close),excluded);
  extra.supply_contact_observation_v1=obs;
  const cloud=!excluded?makeMiniCloudSeed(source,p.day,Number(last.close)):null;
  const prior=archivedDiscoveryCandles(source,p.day,Number(last.close));if(cloud&&prior.length){extra.observed_cloud_seed_v1=cloud;extra.observed_discovery_candles_v1=prior;}
  if(['CONTACT','NO_CONTACT','NO_CONCENTRATION'].includes(obs.status)&&Array.isArray(source)){
   const profile=dailySupplyProfile(source);
   if(profile){const b=profile.reference;extra.supply_strength_method='DAILY_HL_UNIFORM_120_V2';extra.supply_profile_status=profile.status;if(b)Object.assign(extra,{supply_zone_low:b.low,supply_zone_high:b.high,supply_reference_price:b.price,supply_volume_est_shares:b.volume_shares,supply_strength_relative_pct:b.relative_pct,supply_strength_grade:b.grade});}
  }
  v.card_context_v1={day:p.day,close:Number(last.close),extras:extra};
  classificationItems.push({code:p.code,day:p.day,close_price:Number(last.close),extras:extra});
  out.set(key(p),v);
  // Three overlapping archived 11-bar windows cover the prior 30; one later
  // window extends through D+9. The original G80 snapshot is not altered.
  const by=new Map(bars.map(b=>[b.t,b]));
  const later=all.filter(x=>String(x.day)>p.day&&x.code===p.code&&x.market===last.market).map(x=>({t:String(x.day),o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close)})).filter(b=>validMiniCandle(b)&&[b.o,b.h,b.l,b.c].every(Number.isSafeInteger)).at(-1);
  const anchors=[by.get(p.day),by.get(days.at(-11)??''),by.get(days.at(-21)??''),later];
  for(const b of anchors){if(!b)continue;const id=p.code+':'+b.t;
   if(!evidence.has(id))evidence.set(id,{code:p.code,day:b.t,close_price:b.c,extras:{}});
   if(evidence.get(id)!.close_price!==b.c)continue;
   const list=owners.get(id)??[];list.push(key(p));owners.set(id,list);
  }
 }
 try{await attachStockCardClassification(c,classificationItems)}catch{/* Optional dated metadata. */}
 try{
  await attachG80(c,[...evidence.values()]);
  for(const [id,e] of evidence){if(e.extras.g80_overlay_status!=='READY')continue;for(const k of owners.get(id)??[]){const v=out.get(k);if(v)(v.g80_windows??=[]).push(e.extras.g80_overlay_v1)}}
 }catch{/* Optional research line history unavailable; real OHLC stays available. */}
 return out;
}

