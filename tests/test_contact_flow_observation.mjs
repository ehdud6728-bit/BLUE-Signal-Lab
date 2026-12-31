import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseHistory,historyEvidence,parseManifest,parseDay,recentEvidence,flowLabel} from '../web/src/contact-flow-observation.ts';
const hist=JSON.parse(fs.readFileSync(new URL('../web/public/contact-flow/v68-history.json',import.meta.url)));
const map=parseHistory(hist);assert.equal(map.size,3149);
const r=hist.rows[0],t={code:r[0],market:r[1],date:r[2],close:r[3],asof:r[2],confirmed:true};
assert.deepEqual(historyEvidence(t,map).event,r.slice(6,10));assert.equal(historyEvidence(t,map).post,null);
assert.deepEqual(historyEvidence({...t,asof:r[10]},map).post,r.slice(11));
assert.equal(historyEvidence({...t,close:r[3]+1},map),null);assert.equal(historyEvidence({...t,confirmed:false},map),null);assert.equal(historyEvidence({...t,asof:'2024-01-01'},map),null);assert.equal(historyEvidence({...t,market:r[1]==='KOSDAQ'?'KOSPI':'KOSDAQ'},map),null);
const ds=Array.from({length:20},(_,i)=>'2026-12-'+String(i+1).padStart(2,'0'));
assert.deepEqual(parseManifest({schema:'BLUE_CONTACT_FLOW_MANIFEST_V1',requested:ds,days:ds}),ds);
const row=[t.code,t.market,100,200,100000,-1000,600,300,100];
const rows=[row,...['000001','000002','000003','000004'].map(c=>[c,t.market,100,200,100000,-1000,600,300,100])];
const fixture=(date)=>({schema:'BLUE_CONTACT_FLOW_DAY_V1',source:'KRX_VIA_PYKRX_1_2_9',date,rows,eligible:10,exactChecked:['000001','000002','000003','000004']});
const data=new Map(ds.slice(0,6).map(d=>[d,parseDay(fixture(d),d)]));
const q={...t,date:ds[0],asof:ds[5],close:100};
assert.deepEqual(recentEvidence(q,ds,data).post,[-5000,3000,1500,500]);assert.equal(recentEvidence({...q,asof:ds[4]},ds,data).post,null);
data.delete(ds[2]);assert.equal(recentEvidence(q,ds,data).post,null);assert.equal(recentEvidence({...q,close:101},ds,data),null);
assert.equal(parseDay({...fixture(ds[0]),rows:[...rows,rows[0]]},ds[0]),null);
assert.equal(flowLabel([-100,50,40,10]),'개인 매도·기관/외인 동반 매수');
console.log('V69 exact-date card reference: PASS');
// Run against the committed recent source if available; no network and no imputation.
const manifestPath=new URL('../web/public/contact-flow/manifest.json',import.meta.url);
if(fs.existsSync(manifestPath)){
 const doc=JSON.parse(fs.readFileSync(manifestPath)),calendar=parseManifest(doc);assert.ok(calendar);
 const maps=new Map();let rows=0;
 for(const date of doc.days){const d=JSON.parse(fs.readFileSync(new URL('../web/public/contact-flow/'+date+'.json',import.meta.url)));const m=parseDay(d,date);assert.ok(m,date);maps.set(date,m);rows+=m.size;}
 assert.ok(rows>0);
 if(doc.days.includes('2026-12-28')){
  const aim=maps.get('2026-12-28').get('0009K0');
  assert.ok(aim);assert.equal(aim[2],19020);
  const v=recentEvidence({code:aim[0],market:aim[1],asof:'2026-12-28',date:'2026-12-28',close:19020,confirmed:true},calendar,maps);
  assert.deepEqual(v.event,[-2687839075,832007310,2006322245,-150490480]);assert.equal(v.post,null);
 }
 console.log('V69 committed recent reference rows:',rows);
}
const {parseRemoteManifest}=await import('../web/src/contact-flow-observation.ts');
const extra=[...ds,'2026-12-21'];
const remote={schema:'BLUE_CONTACT_FLOW_MANIFEST_V1',requested:extra,days:ds,files:Object.fromEntries(ds.map(d=>[d,'a'.repeat(64)]))};
assert.deepEqual(parseRemoteManifest(remote).calendar,extra);
assert.equal(parseRemoteManifest({...remote,files:{}}),null);
assert.equal(parseRemoteManifest({...remote,requested:[...ds,ds[0]]}),null);
assert.equal(parseRemoteManifest({...remote,files:{...remote.files,[ds[0]]:'bad'}}),null);
console.log('V70 dynamic calendar / hash manifest: PASS');
