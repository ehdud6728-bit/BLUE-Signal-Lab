import test from 'node:test';
import assert from 'node:assert/strict';
import {rotationWatch} from '../web/src/rotation-watch.ts';
const day='2026-12-29';
const row=(code,rs10,momentum,quadrant,other={})=>({code,name:code,status:'AVAILABLE',trend:{day,matched_sessions:26,rs10,momentum,quadrant,...other}});
test('existing daily leading and improving are separate, no arbitrary blended score',()=>{
 const rows=[row('A',10,1,'LEADING'),row('B',3,5,'LEADING'),row('C',-3,5,'IMPROVING'),row('D',-1,2,'IMPROVING'),row('E',1,-2,'WEAKENING'),row('F',2,-3,'WEAKENING')];
 const r=rotationWatch(rows,day);
 assert.deepEqual(r.leading.map(x=>x.code),['A','B']);
 assert.deepEqual(r.improving.map(x=>x.code),['C','D']);
 assert.deepEqual(r.weakening.map(x=>x.code),['F','E']);
});
test('date, missing history and inconsistent quadrant never produce a candidate',()=>{
 const rows=[row('A',3,2,'LEADING',{day:'2026-12-28'}),row('B',3,2,'LEADING',{matched_sessions:25}),row('C',-3,3,'LEADING'),{code:'D',name:'D',status:'MISSING',trend:null},row('E',-1,1,'IMPROVING')];
 const r=rotationWatch(rows,day);
 assert.deepEqual(r.leading,[]);
 assert.deepEqual(r.improving.map(x=>x.code),['E']);
 assert.equal(rotationWatch(rows,null).known,0);
});
