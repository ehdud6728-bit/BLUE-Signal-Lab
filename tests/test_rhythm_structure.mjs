import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeRhythmStructure,validRhythmStructure,joinStructurePath,LINE_IDS} from '../web/src/rhythm-structure.mjs';
import {makeRhythmRecord,validRhythmRecord} from '../web/src/rhythm-observation.mjs';
const bars=Array.from({length:520},(_,i)=>{const c=10000+Math.floor(i/8)*8+[0,20,40,60,80,60,40,20][i%8];return {t:new Date(Date.UTC(2024,0,1+i)).toISOString().slice(0,10),o:c,h:c+35,l:c-35,c,v:1000,a:10000000}});
const make=b=>makeRhythmStructure(b,b.at(-1).t,b.at(-1).c);
test('exact SMA, shifted BB and R102 current cloud boundaries',()=>{
 const q=make(bars);assert.ok(validRhythmStructure(q,q.asof,q.baseline));assert.equal(q.levels.length,16);
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const get=n=>mean(bars.slice(-n).map(x=>x.c));
 for(const n of [5,10,40,50,60,112,224])assert.ok(Math.abs(q.levels.find(x=>x.id==='MA'+n).price-get(n))<1e-8);
 for(const n of [20,30,40]){const a=bars.slice(-26-n,-26).map(x=>x.c),m=mean(a),sd=Math.sqrt(mean(a.map(x=>(x-m)**2)));for(const [k,v] of [['LOW',m-2*sd],['HIGH',m+2*sd]])assert.ok(Math.abs(q.levels.find(x=>x.id==='BB'+n+'_'+k).price-v)<1e-8)}
 const long=[224,240,448,480].map(get);assert.equal(q.cloud.find(x=>x.id==='LONG').low,Math.min(...long));
 const mid=n=>{const a=bars.slice(-26-n,-26);return (Math.max(...a.map(x=>x.h))+Math.min(...a.map(x=>x.l)))/2};
 assert.equal(q.cloud.find(x=>x.id==='ICHIMOKU_CURRENT').high,Math.max((mid(9)+mid(26))/2,mid(52)));
});
test('unknown history and price source guard; no future data accepted',()=>{
 const b=bars.slice(-180).map(({a,...x})=>x),q=make(b);
 assert.ok(q.cloud.filter(x=>['LONG','ALL'].includes(x.id)).every(x=>x.position==='UNKNOWN'));
 assert.equal(q.momentum.amountRatio,null);assert.equal(q.momentum.volumeRatio,1);
 assert.equal(makeRhythmStructure(b,b[178].t,b[178].c),null);
 assert.equal(make([...b.slice(0,-1),b[178]]),null);
 assert.equal(make(b.slice(-20)),null);
 const r=makeRhythmRecord(b,q.asof,q.baseline,'2026-12-03T01:00:00Z','DISPLAY',false);
 assert.ok(validRhythmRecord(r,q.asof,q.baseline));assert.equal(r.structure,undefined);
});
test('repeated reaction is not a new episode and actual break/transition is recorded',()=>{
 const x=Array.from({length:90},(_,i)=>{let c=1000;if(i===85)c=1050;if(i===86)c=1000;if(i===87)c=950;if(i===88)c=950;if(i===89)c=950;return {t:new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10),o:c,h:c+5,l:c-5,c}});
 const q=make(x);assert.ok(validRhythmStructure(q,q.asof,q.baseline));assert.ok(q.events.every(e=>e.reactions.every(k=>LINE_IDS.includes(k))));
 // Construct a genuine support response to the 20-day mean and a later close below it.
 const b=x.slice(0,85);b.push({...x[85],o:1100,h:1105,l:1095,c:1100},{...x[86],o:1010,h:1030,l:990,c:1010},{...x[87],o:950,h:955,l:945,c:950});
 const before=make(b.slice(0,-1)),after=make(b);
 assert.ok(before.support.some(y=>y.id==='ENV20_MID'));assert.ok(!after.support.some(y=>y.id==='ENV20_MID'));
 assert.ok(after.events.some(e=>e.day===after.asof&&e.breaks.includes('ENV20_MID')));
});
test('basket connection preserves exact original and rejects gaps, mismatch and truncation',()=>{
 const archive=bars.slice(0,180),day=archive.at(-1).t,base=archive.at(-1).c,more=bars.slice(179,191);
 const p={status:'READY',scope:'structure',basis:'AUDITED_STORED_BARS_NOT_EXCHANGE_CALENDAR',day,asof:more.at(-1).t,truncated:false,bars:more};
 const saved=makeRhythmRecord(archive,day,base,'2026-12-03T01:00:00Z','AT_ADD'),frozen=JSON.stringify(saved);
 assert.ok(validRhythmRecord(saved,day,base));assert.ok(validRhythmStructure(saved.structure,day,base));
 assert.deepEqual(joinStructurePath(archive,day,base,p),make(bars.slice(0,191)));
 assert.equal(JSON.stringify(saved),frozen);
 assert.equal(joinStructurePath(archive,day,base,{...p,truncated:true}),null);
 assert.equal(joinStructurePath(archive,day,base,{...p,bars:[{...more[0],h:more[0].h+1},...more.slice(1)]}),null);
 assert.equal(joinStructurePath(archive,day,base,{...p,bars:[more[0],{...more[1],o:20000,c:20000,h:20001,l:19999},...more.slice(2)]}),null);
});
