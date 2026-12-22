import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RESEARCH_NAV,researchGroupFor,researchGroupTarget} from '../web/src/research-navigation.ts';
test('all nine original destinations and forward observation retained exactly once and reachable',()=>{
 const tabs=RESEARCH_NAV.flatMap(g=>g.items.map(x=>x.tab));
 assert.deepEqual([...tabs].sort(),['center','combined','highreturn','market','overview','p2forward','profit','radar','ranking','recommend']);
 assert.equal(RESEARCH_NAV.length,4);
 for(const g of RESEARCH_NAV)for(const x of g.items){assert.equal(researchGroupFor(x.tab).id,g.id);assert.equal(researchGroupTarget(g.id,x.tab),x.tab)}
 assert.equal(researchGroupTarget('patterns','center'),'recommend');assert.equal(researchGroupTarget('market','profit'),'market');
 assert.equal(researchGroupTarget('management','radar'),'overview');assert.equal(researchGroupTarget('bad','ranking'),'ranking');
});
test('summary prioritizes published results; existing evidence panels and all ranking rows remain reachable',()=>{
 const s=readFileSync(new URL('../web/src/ResearchCenter.tsx',import.meta.url),'utf8'),r=readFileSync(new URL('../web/src/RecentPatternRanking.tsx',import.meta.url),'utf8'),nav=readFileSync(new URL('../web/src/ResearchNavigation.tsx',import.meta.url),'utf8');
 assert.ok(s.indexOf('핵심 상승 관찰 조건')<s.indexOf('<RhythmForwardResearch/>'));
 for(const x of ['<RhythmForwardResearch/>','<ForwardMarketResearch/>','<ForwardSymbolLookup/>','<PrivateResearchCases/>'])assert.equal(s.split(x).length,2);
 assert.match(r,/filtered\.slice\(0,limit\)/);assert.match(r,/setLimit\(v=>v\+12\)/);assert.match(nav,/aria-pressed/);
});
