import test from 'node:test';
import assert from 'node:assert/strict';
import {g80MatchingBars} from '../web/src/g80-mini-overlay.ts';
import {requireG80Scope,G80_FILTER_SQL} from '../worker/src/g80-overlay.ts';
const bars=Array.from({length:11},(_,i)=>({t:'2026-12-'+String(i+1).padStart(2,'0'),o:100,h:103,l:99,c:101,blue:100,green:98,legacy:110,active:true,ripe:true,short:false,narrow:true,doji:false,quiet:false}));
const p={day:bars.at(-1).t,close:101,bars};
test('only verified matching candle dates draw; no future fabrication',()=>{assert.equal(g80MatchingBars(p,p.day,101,bars.slice(-4)).length,4);assert.deepEqual(g80MatchingBars(p,p.day,101,[{...bars.at(-1),c:100}]),[]);assert.deepEqual(g80MatchingBars(p,'2026-12-12',101,bars),[]);assert.deepEqual(g80MatchingBars({...p,bars:bars.map(b=>({...b,active:false}))},p.day,101,bars),[])});
test('filter applies to full verified day/code/price before pagination',()=>{assert.match(G80_FILTER_SQL,/o\.trade_day=verified\.day/);assert.match(G80_FILTER_SQL,/o\.code=verified\.code/);assert.match(G80_FILTER_SQL,/o\.close_price=verified\.close_price/);assert.match(G80_FILTER_SQL,/o\.candidate=1/)});
test('missing date fails closed, complete zero candidate is allowed',async()=>{const fixture={version:'G80_OVERLAY_V1',row_count:2106,actual:2106,candidate_count:0,hits:0,observed:2656,eod_count:2656,source_day_sha256:'abc',day_sha256:'abc'};let calls=0;const c={execute:async()=>({rows:++calls===1?[{},{}]:[fixture]})};await requireG80Scope(c,['2026-12-09']);calls=0;await assert.rejects(requireG80Scope(c,['2026-12-08','2026-12-09']),/G80_OVERLAY_NOT_COLLECTED/);calls=0;await assert.rejects(requireG80Scope({execute:async()=>({rows:++calls===1?[{},{}]:[{...fixture,actual:1}]})},['2026-12-09']),/G80_OVERLAY_NOT_COLLECTED/)});
