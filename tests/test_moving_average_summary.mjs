import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {movingAverageSummary,formatMAGap} from '../web/src/moving-average-summary.ts';
test('medium up alignment, long inverse and price sorted from high to low',()=>{
 const s=movingAverageSummary(100,{ma20:95,ma40:90,ma60:85,ma112:105,ma224:110});
 assert.equal(s.mid,'정배열');assert.equal(s.long,'역배열');assert.equal(s.all,'혼합');
 assert.deepEqual(s.groups.flatMap(g=>g.labels.map(x=>x.label)),['224','112','주가','20','40','60']);
 assert.ok(Math.abs(s.lines[0].gap-100*(100/95-1))<1e-9);
});
test('full alignment and equal values',()=>{
 assert.equal(movingAverageSummary(200,{ma20:150,ma40:130,ma60:120,ma112:100,ma224:90}).all,'정배열');
 const s=movingAverageSummary(100,{ma20:80,ma40:90,ma60:100,ma112:110,ma224:120});
 assert.equal(s.all,'역배열');assert.equal(s.groups.find(g=>g.value===100).labels.length,2);assert.equal(s.lines[2].gap,0);
 assert.equal(movingAverageSummary(100,{ma20:95,ma40:95,ma60:90}).mid,'혼합');
});
test('missing and invalid values are unknown, never zero or guessed',()=>{
 const s=movingAverageSummary(100,{ma20:'95.5',ma40:null,ma60:true,ma112:' ',ma224:Infinity});
 assert.equal(s.known,1);assert.equal(s.mid,'미확인');assert.equal(s.long,'미확인');assert.equal(s.all,'미확인');
 assert.equal(s.lines[1].gap,null);assert.equal(movingAverageSummary(null,{ma20:95}).lines[0].gap,null);
 assert.equal(movingAverageSummary(100,{ma20:[],ma40:{},ma60:-1,ma112:'0',ma224:'abc'}).known,0);
});
test('gap display keeps sign and tiny differences',()=>{
 assert.equal(formatMAGap(null),'—');assert.equal(formatMAGap(0),'0.0%');assert.equal(formatMAGap(.01),'+<0.1%');
 assert.equal(formatMAGap(-.01),'−<0.1%');assert.equal(formatMAGap(2.45),'+2.5%');
});
test('both cards consume discovery price, not refreshed quote',()=>{
 const s=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 assert.equal(s.split('<MovingAverageSummary price={r.close_price} extras={r.extras} provisional={r.provisional}/>').length-1,2);
});
