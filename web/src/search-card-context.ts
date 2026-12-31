import {validatedContext,contextSeed} from './mini-chart-context.ts';
import {makeMiniCloudSeed} from './mini-ichimoku.ts';
import {archivedDiscoveryCandles} from './observed-candles.ts';
import {readSupplyContactObservation} from './supply-contact-observation.ts';
import type {PriceCompare} from './price-compare';
type Card={code:string;day:string;close_price:number|null;extras?:Record<string,unknown>;provisional?:boolean};
const supplyKeys=['supply_strength_method','supply_profile_status','supply_zone_low','supply_zone_high','supply_reference_price','supply_volume_est_shares','supply_strength_relative_pct','supply_strength_grade'];
const known=new Set(['CONTACT','NO_CONTACT','NO_CONCENTRATION']);
/** Supplemental display evidence only. Never changes source rows, signal names, filters or rank. */
export function searchCardContext(row:Card,data:PriceCompare|undefined){
 const e={...row.extras};
 if(typeof row.close_price!=='number'||!Number.isFinite(row.close_price)||row.close_price<=0||row.provisional||data?.code!==row.code||data.day!==row.day)return e;
 const ctx=validatedContext(data.chart_context_v1,row.day,row.close_price);if(!ctx)return e;
 const x=ctx.card_context_v1;
 const raw=x?.day===row.day&&x.close===row.close_price&&x.extras&&typeof x.extras==='object'?x.extras:null;
 const existing=readSupplyContactObservation(e.supply_contact_observation_v1,row.day,row.close_price);
 const recovered=readSupplyContactObservation(raw?.supply_contact_observation_v1,row.day,row.close_price);
 if(recovered&&(!existing||!known.has(existing.status))&&existing?.status!=='PRICE_BASIS_REVIEW')e.supply_contact_observation_v1=recovered;
 if(raw){
  if(!e.stock_card_classification&&raw.stock_card_classification)e.stock_card_classification=raw.stock_card_classification;
  if(!e.stock_etf_theme_reference&&raw.stock_etf_theme_reference)e.stock_etf_theme_reference=raw.stock_etf_theme_reference;
  if(!e.market&&raw.market)e.market=raw.market;
  if(existing?.status!=='PRICE_BASIS_REVIEW'&&recovered?.status!=='PRICE_BASIS_REVIEW'&&raw.supply_strength_method==='DAILY_HL_UNIFORM_120_V2'&&['READY','NO_UPPER_CONCENTRATION'].includes(String(raw.supply_profile_status))&&(e.supply_strength_method!=='DAILY_HL_UNIFORM_120_V2'||!['READY','NO_UPPER_CONCENTRATION'].includes(String(e.supply_profile_status))))for(const k of supplyKeys){delete e[k];if(raw[k]!==undefined)e[k]=raw[k];}
 }
 if(!e.observed_cloud_seed_v1&&existing?.status!=='PRICE_BASIS_REVIEW'&&recovered?.status!=='PRICE_BASIS_REVIEW'){
  const bars=contextSeed(ctx),seed=raw?.observed_cloud_seed_v1??makeMiniCloudSeed(bars,row.day,row.close_price);
  const prior=raw?.observed_discovery_candles_v1??archivedDiscoveryCandles(bars,row.day,row.close_price);
  if(seed&&Array.isArray(prior)&&prior.length){e.observed_cloud_seed_v1=seed;if(!Array.isArray(e.observed_discovery_candles_v1)||!e.observed_discovery_candles_v1.length)e.observed_discovery_candles_v1=prior;}
 }
 return e;
}
