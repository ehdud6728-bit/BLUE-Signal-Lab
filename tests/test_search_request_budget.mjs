import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SearchDraftGate,RecentReadCache,priceReadKey} from '../web/src/search-request-budget.ts';
const source=(name)=>readFileSync(new URL('../web/src/'+name,import.meta.url),'utf8');
test('five draft edits and background pagination perform zero searches; one deliberate apply locks double taps',()=>{
 const gate=new SearchDraftGate();let requests=0;
 const background=()=>{if(gate.permits())requests++};
 for(let i=0;i<5;i++){gate.mark();background()}
 assert.equal(requests,0);
 assert.equal(gate.pending(),true);
 assert.equal(gate.beginApply(),true);
 assert.equal(gate.beginApply(),false);
 if(gate.permits(true)){requests++;gate.clear()}
 assert.equal(requests,1);assert.equal(gate.pending(),false);
 gate.endApply();assert.equal(gate.beginApply(),true);gate.endApply();
});
test('failed apply can be retried; invalidating scope clears the draft',()=>{
 const gate=new SearchDraftGate();
 gate.mark();assert.equal(gate.beginApply(),true);
 gate.clear();gate.mark();gate.endApply();
 assert.equal(gate.permits(),false);assert.equal(gate.beginApply(),true);
 gate.endApply();gate.clear();assert.equal(gate.permits(),true);
});
test('only identical price provenance and refresh revision can hit a short completed-read cache',()=>{
 const c=new RecentReadCache(60000,2),r={code:'005930',day:'2026-12-18',close_price:100};
 const key=priceReadKey('turso',0,r);c.put(key,'verified',1000);
 assert.equal(c.get(key,60999),'verified');
 for(const k of [priceReadKey('d1',0,r),priceReadKey('turso',1,r),priceReadKey('turso',0,{...r,day:'2026-12-17'}),priceReadKey('turso',0,{...r,close_price:101})])assert.equal(c.get(k,2000),undefined);
 assert.equal(c.get(key,61000),undefined);
 c.put(key,'a',1000);c.put('b','b',1000);c.put('c','c',1000);
 assert.equal(c.get(key,1000),undefined);
 c.delete('b');assert.equal(c.get('b',1000),undefined);
});
test('normal filter handlers stage state, and one apply retains complete server search/pagination',()=>{
 const s=source('main.tsx');
 for(const [a,b] of [['const changeGc=','const changeTech='],['const changeTech=','const changeResearchTip='],['const changeResearchTip=','const changeWatermelon='],['const changeWatermelon=','const rotationReady='],['const changeRotation=','const clearUnionCommonFilters='],['const changeResultPatterns=','const renderCommonFilters=']]){
  const handler=s.slice(s.indexOf(a),s.indexOf(b));
  assert.match(handler,/markFilterDraft\(\)/);assert.doesNotMatch(handler,/\bsearch\(/);
 }
 assert.match(s,/draftGate\.current\.permits\(applyDraft\)/);
 assert.match(s,/draftGate\.current\.beginApply\(\)/);
 assert.match(s,/await search\(1,scroll,gcFields,gcLogic,undefined,undefined,techFields,techLogic,/);
 assert.match(s,/u\.searchParams\.set\('page',String\(p\)\)/);
 assert.match(s,/u\.searchParams\.set\('min_amount_eok',String\(queryAmountEok\)\)/);
 assert.match(s,/disabled=\{busy\|\|filtersDirty\|\|page===1\}/);
 assert.match(s,/missingRows\.length\?readPrices\(missingRows/);
});
test('market reads no longer depend on search busy transitions; union expensive filters are staged',()=>{
 const m=source('SearchMarketStrength.tsx'),u=source('UnionResearch.tsx');
 assert.match(m,/\[api,active,revision,today\]/);
 assert.doesNotMatch(m,/\[api,active,busy/);
 assert.match(u,/\[api,day,query,onRotationMeta,period\]/);
 assert.match(u,/const filters=\{\.\.\.draftFilters,\.\.\.appliedTomato\}/);
 assert.match(u,/onClick=\{\(\)=>setAppliedTomato\(tomatoSelection\)\}/);
 assert.match(u,/onClick=\{\(\)=>setDraftSequence\(x.id\)\}/);
});
