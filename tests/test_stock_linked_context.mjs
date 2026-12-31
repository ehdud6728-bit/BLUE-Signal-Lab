import test from 'node:test';
import assert from 'node:assert/strict';
import {signalGeometry,linkedFlowContext} from '../web/src/stock-linked-context.ts';
import {makeMiniCloudSeed,miniCloudPoints} from '../web/src/mini-ichimoku.ts';
import {parseFlowReference} from '../web/src/stock-flow-reference.ts';
import {parseSectorFlow} from '../web/src/sector-flow-reference.ts';
import {parseSectorPrice} from '../web/src/sector-price-reference.ts';
import {STOCK_FLOW_REFERENCE} from '../web/src/stock-flow-data.ts';
import {SECTOR_FLOW_REFERENCE} from '../web/src/sector-flow-data.ts';
import {SECTOR_PRICE_REFERENCE} from '../web/src/sector-price-data.ts';
const bars=Array.from({length:82},(_,i)=>({t:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),o:100+i,h:110+i,l:95+i,c:100+i}));
const day=bars.at(-1).t,base=bars.at(-1).c;
const fixture=()=>({observed_discovery_candles_v1:bars.slice(-11),observed_cloud_seed_v1:makeMiniCloudSeed(bars,day,base),supply_strength_method:'DAILY_HL_UNIFORM_120_V2',supply_profile_status:'READY',supply_zone_low:180,supply_zone_high:183,supply_reference_price:181.5,supply_volume_est_shares:1000,supply_strength_relative_pct:80,supply_strength_grade:'강'});
test('geometry matches existing stored cloud computation, supply upper and joint distance',()=>{
 const e=fixture(),g=signalGeometry(e,day,base,true),p=miniCloudPoints(e.observed_cloud_seed_v1,[{...bars.at(-1),offset:0}],day,base)[0];
 assert.equal(g.cloud.upper,p.upper);assert.equal(g.cloud.lower,p.lower);assert.equal(g.supply.shares,1000);assert.equal(g.joint.upper,183);assert.equal(g.joint.overlap,false);
 assert.equal(g.joint.distancePct,100*(183/base-1));
});
test('overlap and edge contact differ',()=>{
 const e=fixture();const c=signalGeometry(e,day,base,true).cloud;
 // Raise the cloud in prior history without changing anchor, obtain overlapping upper band.
 const modified=bars.map((b,i)=>i<70?{...b,o:b.o+200,h:b.h+200,l:b.l+200,c:b.c+200}:b);
 // A large discontinuity is intentionally rejected instead of trusting this seed.
 assert.equal(signalGeometry({...e,observed_cloud_seed_v1:makeMiniCloudSeed(modified,day,base),observed_discovery_candles_v1:modified.slice(-11)},day,base,true).cloud,null);
 // Use flat prior high/low with range crossing the valid supply zone.
 const flat=bars.map(b=>({...b,o:181,h:190,l:170,c:181}));
 const q={...e,observed_cloud_seed_v1:makeMiniCloudSeed(flat,day,base),observed_discovery_candles_v1:flat.slice(-11)};
 assert.equal(signalGeometry(q,day,base,true).joint.overlap,false);
 const wide=flat.map(b=>({...b,h:202,l:170}));
 const w={...e,observed_cloud_seed_v1:makeMiniCloudSeed(wide,day,base),observed_discovery_candles_v1:wide.slice(-11)};
 // Equal upper/lower spans form a zero-width cloud, not positive overlap.
 assert.equal(signalGeometry(w,day,base,true).joint.overlap,false);
 const raised=bars.map((b,i)=>i<70?{...b,o:b.o+40,h:b.h+40,l:b.l+40,c:b.c+40}:b);
 const merged={...e,observed_cloud_seed_v1:makeMiniCloudSeed(raised,day,base),observed_discovery_candles_v1:raised.slice(-11)};
 assert.equal(signalGeometry(merged,day,base,true).joint.overlap,true);
 assert.ok(c);
});
test('cloud requires exact anchor, day and baseline; no fallback',()=>{
 for(const mutate of [e=>e.observed_discovery_candles_v1.at(-1).c++,e=>e.observed_discovery_candles_v1.at(-2).c++,e=>e.observed_cloud_seed_v1.day='2026-01-01',e=>e.observed_cloud_seed_v1.shift=26]){
  const e=structuredClone(fixture());mutate(e);assert.equal(signalGeometry(e,day,base,true).cloud,null);
 }
 assert.equal(signalGeometry(fixture(),day,base+1,true).cloud,null);
 assert.equal(signalGeometry(fixture(),day,base,false).cloud,null);
});
test('bad profile, no concentration and unknown remain distinct',()=>{
 for(const mutate of [e=>e.supply_zone_high='',e=>e.supply_volume_est_shares=null,e=>e.supply_strength_relative_pct=101,e=>e.supply_strength_method='OTHER',e=>e.supply_reference_price=base]){
  const e=fixture();mutate(e);assert.equal(signalGeometry(e,day,base,true).supply,null);
 }
 assert.equal(signalGeometry({...fixture(),supply_profile_status:'NO_UPPER_CONCENTRATION'},day,base,true).supplyState,'NO_UPPER_CONCENTRATION');
 assert.equal(signalGeometry({},day,base,true).supplyState,'UNKNOWN');
 assert.equal(signalGeometry(fixture(),day,base,false).supply,null);
});
const stock=parseFlowReference(STOCK_FLOW_REFERENCE),sector=parseSectorFlow(SECTOR_FLOW_REFERENCE),price=parseSectorPrice(SECTOR_PRICE_REFERENCE,sector);
test('published refs validate, sector group matches exact day and market',()=>{
 assert.ok(stock);assert.ok(sector);assert.ok(price);
 const m=sector.markets[0],g=m.windows.find(w=>w.horizon===5).groups.find(g=>g.industry!==null);
 const c={market:m.market,industry:g.industry,asof:sector.day};
 const r=linkedFlowContext(sector.day,'005930',true,c,stock,sector,price);
 assert.equal(r.group,g);assert.equal(r.industryPrice.industry,g.industry);
 assert.equal(linkedFlowContext(sector.day,'005930',false,c,stock,sector,price).group,null);
 assert.equal(linkedFlowContext('2026-01-01','005930',true,c,stock,sector,price).group,null);
 assert.equal(linkedFlowContext(sector.day,'005930',true,{...c,asof:'2026-01-01'},stock,sector,price).group,null);
 assert.equal(linkedFlowContext(sector.day,'005930',true,{...c,industry:'arbitrary theme'},stock,sector,price).group,null);
 assert.equal(linkedFlowContext(sector.day,'005930',true,c,stock,sector,{...price,flowRun:999999}).industryPrice,null);
});
test('individual only verified positive exact day and market, missing never zero',()=>{
 const m=stock.markets[0],g=m.groups.find(g=>g.poolRows.length),row=g.poolRows[0],c={market:m.market,industry:null,asof:stock.day};
 const e=linkedFlowContext(stock.day,row.code,true,c,stock,sector,price);
 assert.ok(e.individual.any);
 const wrong={...c,market:m.market==='KOSPI'?'KOSDAQ':'KOSPI'};
 assert.equal(linkedFlowContext(stock.day,row.code,true,wrong,stock,sector,price).individual.any,false);
 assert.equal(linkedFlowContext(stock.day,row.code,false,c,stock,sector,price).individual,null);
 assert.equal(linkedFlowContext('2026-01-01',row.code,true,c,stock,sector,price).individual,null);
 assert.equal(linkedFlowContext(stock.day,'ZZZZZZ',true,c,stock,sector,price).individual.any,false);
});

import {supplementalGeometry} from '../web/src/stock-linked-context.ts';
test('supplement distinguishes actual nearest boundary, clearing boundary and absorption unknown',()=>{
 const cloud={upper:110,lower:105,thicknessPct:4.65,upperDistance:10,position:'BELOW'};
 const supply={low:102,high:108,center:105,shares:1000,relative:80,grade:'강',centerDistance:5,upperDistance:8};
 const g={cloud,supply,supplyState:'READY',joint:{overlap:true,upper:110,distancePct:10}};
 const a=supplementalGeometry(g,100,true);
 assert.equal(a.next.label,'매물 하단');assert.equal(a.next.price,102);assert.equal(a.clearance.price,110);
 assert.ok(a.supplyText.includes('앞'));assert.ok(a.absorption.includes('미확인'));assert.equal(a.overlap,true);
 const b=supplementalGeometry({...g,supply:{...supply,low:98}},100,true);assert.equal(b.next.label,'구름 하단');assert.ok(b.supplyText.includes('내부'));
});
test('price already above cloud is not a new barrier; edge remains observational',()=>{
 const a={cloud:{upper:90,lower:80,thicknessPct:1,upperDistance:-10,position:'ABOVE'},supply:null,supplyState:'NO_UPPER_CONCENTRATION',joint:null};
 const v=supplementalGeometry(a,100,true);assert.equal(v.next,null);assert.ok(v.supplyText.includes('저항 없음은 아님'));
 const b=supplementalGeometry({...a,cloud:{...a.cloud,upper:100,position:'INSIDE_OR_EDGE'}},100,true);assert.equal(b.next.distancePct,0);
});
test('partial data stays partial, provisional and invalid base show no levels',()=>{
 const g=signalGeometry(fixture(),day,base,true);
 for(const x of [supplementalGeometry(g,base,false),supplementalGeometry(g,0,true)]){assert.equal(x.next,null);assert.equal(x.clearance,null);assert.equal(x.overlap,null);}
 const q=supplementalGeometry(signalGeometry({},day,base,true),base,true);assert.equal(q.next,null);assert.ok(q.supplyText.includes('미확인'));
 const z=supplementalGeometry({...g,cloud:null,joint:null},base,true);assert.ok(z.next);assert.equal(z.overlap,null);
});
