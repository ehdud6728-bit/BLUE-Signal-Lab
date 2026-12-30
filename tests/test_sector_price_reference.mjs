import test from 'node:test';
import assert from 'node:assert/strict';
import {SECTOR_FLOW_REFERENCE} from '../web/src/sector-flow-data.ts';
import {SECTOR_PRICE_REFERENCE} from '../web/src/sector-price-data.ts';
import {parseSectorFlow} from '../web/src/sector-flow-reference.ts';
import {parseSectorPrice,sectorPriceWindow,sectorPriceGroup} from '../web/src/sector-price-reference.ts';
test('price receipt joins exact frozen flow and reproduces observed contrast',()=>{
 const f=parseSectorFlow(SECTOR_FLOW_REFERENCE);assert.ok(f);
 const p=parseSectorPrice(SECTOR_PRICE_REFERENCE,f);assert.ok(p);
 const w=sectorPriceWindow(p,'KOSPI',1);assert.ok(w);
 const g=sectorPriceGroup(w,'전기·전자');assert.ok(g);
 assert.ok(g.relativeMedian>0&&g.institution.net<0&&g.foreign_total.net<0);
 assert.ok(sectorPriceGroup(sectorPriceWindow(p,'KOSDAQ',1),'전기·전자').relativeMedian<0);
 assert.equal(sectorPriceWindow(p,'NO',1),null);
});
test('wrong receipt/date/count/industry and missing flow are withheld',()=>{
 const f=parseSectorFlow(SECTOR_FLOW_REFERENCE);
 assert.equal(parseSectorPrice(SECTOR_PRICE_REFERENCE,null),null);
 for(const mut of [v=>v.flowRun++,v=>v.sectorSha256='0'.repeat(64),v=>v.day='2026-12-30',v=>v.markets[0].windows[0].groups[0].priceKnown=9999,v=>v.markets[0].windows[0].groups[0].industry='fake',v=>v.markets[0].windows[0].groups[0].institution.buy=9999,v=>v.markets[0].windows[0].start='2026-12-20']){
  const v=structuredClone(SECTOR_PRICE_REFERENCE);mut(v);assert.equal(parseSectorPrice(v,f),null);
 }
});
