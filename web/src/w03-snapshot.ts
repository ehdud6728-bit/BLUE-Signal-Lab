/** G150 isolated immutable W03 snapshot. Existing G147 predicate is unchanged. */
import {w03Matches,type W03Metrics} from './w03-research.ts';
import {g80MatchingBars} from './g80-mini-overlay.ts';
export const W03_SNAPSHOT_VERSION='G150_W03_SNAPSHOT_V1';
export const w03Sha=(s:string)=>/^[a-f0-9]{64}$/.test(s);
const code=(s:unknown)=>typeof s==='string'&&/^[0-9A-Z]{6}$/.test(s);
const day=(s:unknown):s is string=>typeof s==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const n=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const count=(x:unknown):x is number=>n(x)&&Number.isSafeInteger(x)&&x>=0&&x<=10000;
const price=(x:unknown):x is number=>n(x)&&Number.isSafeInteger(x)&&x>0;
const amount=(x:unknown):x is number=>n(x)&&Number.isSafeInteger(x)&&x>=0;
export const w03Assert=(x:unknown,m:string)=>{if(!x)throw Error('G150_'+m)};
export function snapshotMetricsValid(m:any,d:string):m is W03Metrics{
 return !!m&&Array.isArray(m.lanes)&&m.lanes.length>=1&&m.lanes.length<=2&&new Set(m.lanes).size===m.lanes.length&&m.lanes.every((v:unknown)=>v==='new'||v==='old')&&
 (m.lanes.includes('new')?day(m.anchorNew)&&m.anchorNew<d:m.anchorNew===null)&&(m.lanes.includes('old')?day(m.anchorOld)&&m.anchorOld<d:m.anchorOld===null)&&
 n(m.gap)&&m.gap>=0&&m.gap<=1&&n(m.relativeAmount)&&m.relativeAmount>=1&&n(m.rise61)&&m.rise61>=0&&
 (m.timeRatio===null||n(m.timeRatio)&&m.timeRatio>0)&&(m.priceRatio===null||n(m.priceRatio))&&
 (m.lanes.includes('new')?['STRICT','NOT_STRICT'].includes(m.shape):m.shape==='OLD_ONLY')&&w03Matches(m,'base');
}
export type W03StoredItem={code:string;close:number;amount:number;history_sha256:string;verdict:'MATCH'|'NO_MATCH'|'UNKNOWN';reason?:string;name?:string;market?:string;blue?:number;ema?:number;g80_overlay?:any;metrics?:W03Metrics};
export type W03StoredSnapshot={version:string;day:string;observed:number;eligible:number;overlay_sha256:string;source_day_sha256:string;source_sha256_by_year:Record<string,string>;input_sha256:string;eligible_anchors:[string,number][];items:W03StoredItem[]};
export function validateW03Stored(v:any,expectedDay:string):W03StoredSnapshot{
 const ok=w03Assert;
 ok(v?.version===W03_SNAPSHOT_VERSION&&day(v.day)&&v.day===expectedDay&&count(v.observed)&&v.observed>=1700&&count(v.eligible)&&v.eligible<=v.observed&&typeof v.overlay_sha256==='string'&&w03Sha(v.overlay_sha256)&&typeof v.source_day_sha256==='string'&&w03Sha(v.source_day_sha256)&&typeof v.input_sha256==='string'&&w03Sha(v.input_sha256),'SCOPE');
 ok(v.source_sha256_by_year&&typeof v.source_sha256_by_year==='object'&&!Array.isArray(v.source_sha256_by_year)&&Object.keys(v.source_sha256_by_year).length>0&&Object.entries(v.source_sha256_by_year).every(([k,h])=>/^20\d{2}$/.test(k)&&typeof h==='string'&&w03Sha(h)),'SOURCE');
 ok(Array.isArray(v.eligible_anchors)&&v.eligible_anchors.length===v.eligible&&v.eligible_anchors.every((x:any,i:number)=>Array.isArray(x)&&x.length===2&&code(x[0])&&price(x[1])&&(!i||x[0]>v.eligible_anchors[i-1][0])),'ANCHORS');
 const anchors=new Map<string,number>(v.eligible_anchors);
 ok(Array.isArray(v.items)&&v.items.length<=v.eligible,'ITEMS');
 let last='';
 for(const x of v.items){
  ok(x&&code(x.code)&&x.code>last&&price(x.close)&&anchors.get(x.code)===x.close&&amount(x.amount)&&typeof x.history_sha256==='string'&&w03Sha(x.history_sha256)&&['MATCH','NO_MATCH','UNKNOWN'].includes(x.verdict),'ITEM');
  last=x.code;
  if(x.verdict==='UNKNOWN'){ok(['HISTORY_INCOMPLETE','HISTORY_INVALID','HISTORY_G80_CONFLICT','LINE_PARITY_FAILED'].includes(x.reason)&&x.metrics===undefined,'UNKNOWN');continue}
  if(x.verdict==='NO_MATCH'){ok(x.metrics===undefined&&x.reason===undefined,'NO_MATCH');continue}
  const raw=x.g80_overlay;
  ok(snapshotMetricsValid(x.metrics,v.day)&&typeof x.name==='string'&&['KOSPI','KOSDAQ'].includes(x.market)&&n(x.blue)&&n(x.ema)&&raw?.code===x.code&&Array.isArray(raw.bars)&&g80MatchingBars(raw,v.day,x.close,raw.bars).length===11&&raw.bars[10].green===x.ema&&raw.bars[10].blue===x.blue&&Math.abs(x.metrics.gap-Math.abs(x.blue/raw.bars[10].legacy-1)*100)<1e-7,'MATCH');
 }
 return v as W03StoredSnapshot;
}
