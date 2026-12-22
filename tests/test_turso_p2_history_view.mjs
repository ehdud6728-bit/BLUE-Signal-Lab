import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {buildCases,v3Seed,assemble,publish,TABLE,validateManifest} from '../tools/turso/env20-p2-history.mjs';
import {tursoP2HistoryView} from '../worker/src/turso-p2-history-view.ts';
import {InvalidP2View} from '../worker/src/turso-p2-forward-view.ts';
const m=JSON.parse(readFileSync(new URL('../research/p2-history-manifest.json',import.meta.url)));
const sha=x=>createHash('sha256').update(x).digest('hex'),env={TURSO_DATABASE_URL:'https://fixture.invalid',TURSO_AUTH_TOKEN:'fixture'};
const series=[10000,10400,11000,10500,10400,10700,11200,11100,11400,11200,11000,10800,10900,11000,11100,10900];
function data(l=m.recent){
 const day=l.days[0],ix=l.calendar.indexOf(day),prices=new Map(),verified=new Map(l.calendar.map(d=>[d,{}])),seeds=[];
 for(let n=1;n<=l.target_count;n++){
  const code=String(n).padStart(6,'0');
  for(const [i,d] of l.calendar.entries()){
   const close=series[i-ix]??10000;
   prices.set(d+'|'+code,{day:d,code,market:'KOSPI',open:close,high:close+100,low:close-100,close,amount:i===ix?750:1000,volume:100});
  }
  const s=v3Seed({day,code,name:'합성 '+code},l.calendar,prices,verified);assert.ok(s);seeds.push(s);
 }
 return {seeds,prices,verified};
}
const archive=()=>{const {seeds,prices,verified}=data();return assemble('recent',m.recent,seeds,buildCases(seeds,m.recent.calendar,prices,verified,m.recent.end))};
function dbFixture(){
 const sql=new DatabaseSync(':memory:'),calls=[];
 const exec=async({sql:s,args=[]})=>{calls.push(s);const st=sql.prepare(s);if(/^SELECT/i.test(s))return {rows:st.all(...args)};st.run(...args);return {rows:[]}};
 const factory=()=>({execute:async(a)=>{assert.match(a.sql,/^SELECT/i);return exec(a)},close(){}});
 return {sql,calls,db:{execute:exec},factory};
}
test('historical decision is taken at P2+2 prefix and no future candle is used for that decision',()=>{
 const {seeds,prices,verified}=data(),cal=m.recent.calendar,day=m.recent.days[0],i=cal.indexOf(day);
 const early=buildCases(seeds,cal,prices,verified,cal[i+5]);
 const late=buildCases(seeds,cal,prices,verified,cal[i+15]);
 assert.equal(early[0].decision,'CONFIRM');assert.equal(late[0].decision,'CONFIRM');assert.deepEqual(early[0].decision_features,late[0].decision_features);
 assert.equal(late[0].bars.length,16);assert.equal(late[0].outcomes.length,2);
 assert.equal(late[0].outcomes.find(o=>o.horizon==='P2_PLUS5').entry_day,cal[i+6]);
 assert.ok(Math.abs(late[0].outcomes.find(o=>o.horizon==='P2_PLUS5').ret-100*(11400/11200-1))<1e-8);
});
test('missing path preserves verified prefix and does not invent future results',()=>{
 const {seeds,prices,verified}=data(),cal=m.recent.calendar,i=cal.indexOf(seeds[0].day);
 prices.delete(cal[i+7]+'|'+seeds[0].code);
 const rows=buildCases(seeds,cal,prices,verified,cal[i+15]);
 const row=rows.find(r=>r.code===seeds[0].code);assert.equal(row.group,'UNKNOWN');assert.equal(row.bars.length,7);assert.equal(row.decision,'CONFIRM');assert.equal(row.outcomes[0].status,'UNKNOWN_SOURCE_OR_PATH');
});
test('history table is separate, same payload retry safe, no writes from reader and no forward rows',async()=>{
 const f=dbFixture();try{
  assert.deepEqual(await tursoP2HistoryView(env,new URLSearchParams('scope=history'),f.factory),{status:'HISTORY_NOT_READY',lanes:[]});
  const p=archive();await publish(f.db,p);await publish(f.db,p);f.calls.length=0;
  const r=await tursoP2HistoryView(env,new URLSearchParams('scope=history'),f.factory);
  assert.equal(r.status,'HISTORY_READY');assert.equal(r.lanes.length,1);assert.equal(r.lanes[0].total,11);assert.equal(r.lanes[0].rows[0].bars.length,16);
  assert.ok(f.calls.length<=5);assert.ok(f.calls.every(s=>/^SELECT/i.test(s)));assert.ok(f.calls.every(s=>!s.includes('blue_env20_p2_forward_v1')));
  await assert.rejects(publish(f.db,{...p,from:'2026-11-29'}),/HISTORY_PUBLISH_CONFLICT/);
  await assert.rejects(tursoP2HistoryView(env,new URLSearchParams('scope=history&page=1'),f.factory),InvalidP2View);
 }finally{f.sql.close()}
});
test('tampered hash, wrong source membership, or future bar is blocked',async()=>{
 const f=dbFixture();try{
  const p=archive();await publish(f.db,p);
  for(const bad of [{...p,member_sha256:'0'.repeat(64)},{...p,source_path_sha256:'0'.repeat(64)},{...p,rows:p.rows.map((r,i)=>i? r:{...r,bars:r.bars.map((b,j)=>j?b:{...b,day:'2027-01-01'})})}]){
   const raw=JSON.stringify(bad);f.sql.prepare('UPDATE '+TABLE+' SET payload_json=?,payload_sha256=?').run(raw,sha(raw));await assert.rejects(tursoP2HistoryView(env,new URLSearchParams('scope=history'),f.factory),/P2_HISTORY_ALL_INVALID/);
  }
  f.sql.prepare('UPDATE '+TABLE+' SET payload_sha256=?').run('a'.repeat(64));await assert.rejects(tursoP2HistoryView(env,new URLSearchParams('scope=history'),f.factory),/P2_HISTORY_ALL_INVALID/);
 }finally{f.sql.close()}
});

test('locked actual manifest hashes are valid; short digest rejected',()=>{validateManifest(m);assert.throws(()=>validateManifest({...m,v3:{...m.v3,preview_payload_sha256:'a'.repeat(58)}}),/HISTORY_MANIFEST_DATES/)});
