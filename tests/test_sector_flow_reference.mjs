import test from 'node:test';
import assert from 'node:assert/strict';
import {SECTOR_FLOW_REFERENCE} from '../web/src/sector-flow-data.ts';
import {parseSectorFlow,sectorFlowGroups} from '../web/src/sector-flow-reference.ts';
test('audited receipt and explicit unknown bucket',()=>{
 const r=parseSectorFlow(SECTOR_FLOW_REFERENCE);assert.ok(r);
 const x=sectorFlowGroups(r,'KOSPI',5,'institution','net');
 assert.equal(x.groups[0].industry,'전기·전자');
 assert.equal(x.groups[0].institution.top.name,'삼성전자');
 assert.ok(x.groups[0].institution.paired.d0<0);
 assert.ok(x.groups[0].institution.paired.prior4>0);
 assert.ok(x.unclassified&&x.unclassified.industry===null);
 assert.equal(sectorFlowGroups(r,'NO',5,'institution','net').groups.length,0);
});
test('reject missing, invalid counts and stale timestamp',()=>{
 for(const mutate of [v=>v.markets[0].windows[0].groups[0].institution.known=999999,v=>v.observedAt=v.day+'T09:00:00+09:00',v=>v.markets[0].windows[0].groups[0].institution.topShare=2,v=>v.markets[0].windows[0].groups[0].institution.paired={known:1,d0:1,prior4:2}]){
  const v=structuredClone(SECTOR_FLOW_REFERENCE);mutate(v);assert.equal(parseSectorFlow(v),null);
 }
});
