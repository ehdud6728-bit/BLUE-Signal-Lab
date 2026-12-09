import test from 'node:test';
import assert from 'node:assert/strict';
import {g80MatchingBars,g80Prior} from '../web/src/g80-mini-overlay.ts';
import {requireG80Scope,G80_FILTER_SQL} from '../worker/src/g80-overlay.ts';
const bars=Array.from({length:11},(_,i)=>({t:'2026-12-'+String(i+1).padStart(2,'0'),o:100,h:103,l:99,c:101,blue:100,green:98,legacy:110,active:true,ripe:true,short:false,narrow:true,doji:false,quiet:false}));
const p={day:bars.at(-1).t,close:101,bars};
test('only verified matching candle dates draw; no future fabrication',()=>{assert.equal(g80MatchingBars(p,p.day,101,bars.slice(-4)).length,4);assert.deepEqual(g80MatchingBars(p,p.day,101,[{...bars.at(-1),c:100}]),[]);assert.deepEqual(g80MatchingBars(p,'2026-12-12',101,bars),[]);assert.deepEqual(g80MatchingBars({...p,bars:bars.map(b=>({...b,active:false}))},p.day,101,bars),[])});
test('filter applies to full verified day/code/price before pagination',()=>{assert.match(G80_FILTER_SQL,/o\.trade_day=verified\.day/);assert.match(G80_FILTER_SQL,/o\.code=verified\.code/);assert.match(G80_FILTER_SQL,/o\.close_price=verified\.close_price/);assert.match(G80_FILTER_SQL,/o\.candidate=1/)});
test('missing date fails closed, complete zero candidate is allowed',async()=>{const fixture={version:'G80_OVERLAY_V1',row_count:2106,actual:2106,candidate_count:0,hits:0,observed:2656,eod_count:2656,source_day_sha256:'abc',day_sha256:'abc'};let calls=0;const c={execute:async()=>({rows:++calls===1?[{},{}]:[fixture]})};await requireG80Scope(c,['2026-12-09']);calls=0;await assert.rejects(requireG80Scope(c,['2026-12-08','2026-12-09']),/G80_OVERLAY_NOT_COLLECTED/);calls=0;await assert.rejects(requireG80Scope({execute:async()=>({rows:++calls===1?[{},{}]:[{...fixture,actual:1}]})},['2026-12-09']),/G80_OVERLAY_NOT_COLLECTED/)});

import {validateOverlay,saveOverlay} from '../tools/turso/watermelon-overlay-import.mjs';
const a={eligible:1,observed:1,count:0,source:'KRX',source_day_sha256:'a'.repeat(64)};
const snap={day:p.day,audit:a,items:[]};
const x={code:'000001',day:p.day,history_start:'2024-01-02',close:101,candidate:false,bars:bars.map(b=>({...b,v:1000}))};
const overlay={version:'G80_OVERLAY_V1',day:p.day,audit:a,rows:[x]};
test('non-candidate chart persists independently of signal and candidate identity cannot be forged',()=>{
 assert.equal(validateOverlay(overlay,snap).length,1);
 assert.throws(()=>validateOverlay({...overlay,rows:[{...x,candidate:true}]},snap),/G80_OVERLAY_ROW/);
 assert.throws(()=>validateOverlay({...overlay,rows:[]},snap),/G80_OVERLAY_SCOPE/);
});
test('dry run validates EOD without writing and rejects price mismatch',async()=>{
 const mock=(close)=>({execute:async q=>({rows:q.sql.includes('ingest_audit')?[{row_count:1,source:'KRX',day_sha256:a.source_day_sha256}]:[{code:'000001',open:100,high:103,low:99,close,volume:1000}]})});
 assert.equal((await saveOverlay(mock(101),overlay,snap,'dry_run')).status,'G80_DRY_RUN_VERIFIED');
 await assert.rejects(saveOverlay(mock(100),overlay,snap,'dry_run'),/G80_EOD_ANCHOR_MISMATCH/);
});

import {observedCandleWindow} from '../web/src/observed-candles.ts';
test('G81 uses audited 11-bar overlay if the legacy mini chart only has the discovery bar',()=>{
 const prior=g80Prior(p,p.day,101,[bars.at(-1)]);
 assert.equal(prior.length,11);
 const plot=observedCandleWindow(p.day,101,p.day,prior,undefined);
 assert.equal(plot.before,9);
 assert.equal(g80MatchingBars(p,p.day,101,plot.candles).length,10);
 const conflict={...bars.at(-1),o:102};assert.deepEqual(g80Prior(p,p.day,101,[conflict]),[{t:conflict.t,o:102,h:103,l:99,c:101}]);
 assert.equal(g80Prior(p,p.day,100,[]).length,0);
});
