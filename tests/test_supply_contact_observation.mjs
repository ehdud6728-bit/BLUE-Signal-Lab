import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSupplyContactObservation,readSupplyContactObservation} from '../web/src/supply-contact-observation.ts';
import {dailySupplyProfile} from '../web/src/supply-profile.ts';
import {mergeMiniCloud} from '../web/src/mini-ichimoku.ts';
const fixture=()=>{
 const b=Array.from({length:141},(_,i)=>({t:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:i<120?110:100,h:i<120?112:101,l:i<120?108:99,c:i<120?110:100,v:100}));
 const z=dailySupplyProfile(b.slice(0,121)).reference;
 b[124]={...b[124],h:z.high+1,v:700};
 b[128]={...b[128],h:z.high+1,v:400};
 return {b,z,day:b.at(-1).t,price:b.at(-1).c};
};
test('past zone frozen before contact; observed repeated candles, volume and support',()=>{
 const {b,z,day,price}=fixture(),r=makeSupplyContactObservation(b,day,price);
 assert.equal(r.status,'CONTACT');assert.equal(r.zone.high,z.high);assert.equal(r.zone.volume,z.volume_shares);
 assert.equal(r.contact.count,2);assert.equal(r.contact.day,b[124].t);assert.equal(r.contact.lastDay,b[128].t);assert.equal(r.contact.ratio,7);
 assert.equal(r.contact.highVolume,true);assert.equal(r.contact.post.defended,true);assert.equal(r.above,false);
 assert.deepEqual(readSupplyContactObservation(r,day,price),r);
 const changed=structuredClone(b);changed[124].v=1700;
 const r2=makeSupplyContactObservation(changed,day,price);assert.deepEqual(r2.zone,r.zone);
 assert.ok(r2.allocationMultiple>r.allocationMultiple);
});
test('no contact and gap are not accumulation; discovery-day contact is observable but not follow-up',()=>{
 const {b,z,day,price}=fixture();
 for(const i of [124,128])b[i]={...b[i],h:101,v:100};
 let r=makeSupplyContactObservation(b,day,price);assert.equal(r.status,'NO_CONTACT');
 b[140]={...b[140],h:z.high+1,v:500};r=makeSupplyContactObservation(b,day,price);
 assert.equal(r.status,'CONTACT');assert.equal(r.contact.day,day);assert.equal(r.contact.post,null);
 b[140]={...b[140],o:z.high+1,l:z.high+1,c:z.high+1,h:z.high+2};r=makeSupplyContactObservation(b,day,b[140].c);
 assert.equal(r.status,'NO_CONTACT');assert.equal(r.gapCount,1);assert.equal(r.above,true);
});
test('fail closed on missing volume, short history, wrong date, discontinuity or flagged action',()=>{
 const {b,day,price}=fixture();
 assert.equal(makeSupplyContactObservation(b.slice(1),day,price).status,'HISTORY_SHORT');
 assert.equal(makeSupplyContactObservation(b,day,price,true).status,'PRICE_BASIS_REVIEW');
 let c=structuredClone(b);delete c[1].v;assert.equal(makeSupplyContactObservation(c,day,price).status,'OHLCV_INVALID');
 assert.equal(makeSupplyContactObservation(b,day,price+1).status,'ANCHOR_MISMATCH');
 c=structuredClone(b);c[1].h=1000;assert.equal(makeSupplyContactObservation(c,day,price).status,'PRICE_DISCONTINUITY');
 const r=makeSupplyContactObservation(b,day,price);
 assert.equal(readSupplyContactObservation(r,day,price+1),null);
 assert.equal(readSupplyContactObservation({...r,contact:{...r.contact,ratio:-2}},day,price),null);
});
test('cloud merge preserves verified points, extends only on agreement, rejects mismatch/no overlap',()=>{
 const p=(offset,upper=110)=>({day:('2026-01-0'+(offset+4)),offset,upper,lower:100});
 const a=[p(-2),p(-1),p(0)],b=[p(0),p(1),p(2)];
 assert.deepEqual(mergeMiniCloud(a,b).points.map(x=>x.offset),[-2,-1,0,1,2]);
 assert.deepEqual(mergeMiniCloud(a,[p(0,111),p(1)]),{points:a,agrees:false});
 assert.deepEqual(mergeMiniCloud(a,[p(1)]),{points:a,agrees:false});
 assert.deepEqual(mergeMiniCloud([],b),{points:b,agrees:true});
});
