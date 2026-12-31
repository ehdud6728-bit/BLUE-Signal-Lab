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

import {DatabaseSync} from 'node:sqlite';
import {blueStateFilterSql} from '../worker/src/g80-overlay.ts';
import {blueStateMatches,BLUE_STATE_MODES} from '../web/src/blue-state-filter.ts';
test('G129 independent blue states: boundaries, recent first support, recross',()=>{
 const make=(closes,lowAt=[])=>closes.map((c,i)=>({c,blue:100,l:lowAt.includes(i)?99:c-0.5,h:Math.max(c+0.5,100)}));
 const b=make([99,99,99,99,99,99,99,99,99,99,101]);
 assert.ok(blueStateMatches(b,'breakout'));assert.ok(!blueStateMatches(b,'recross'));assert.ok(!blueStateMatches(b,'support'));
 const a=make([99,99,99,99,99,99,101,102,102,102,101],[10]);
 assert.ok(blueStateMatches(a,'first_support'));assert.ok(blueStateMatches(a,'support'));assert.ok(blueStateMatches(a,'above'));
 assert.ok(!blueStateMatches(make(a.map(x=>x.c),[8,10]),'first_support'));
 assert.ok(blueStateMatches(make([101,101,101,101,101,101,101,99,99,100,101]),'recross'));
 assert.ok(blueStateMatches(make([101,101,101,101,101,101,101,101,101,100,99]),'breakdown'));
 assert.ok(!blueStateMatches(b.slice(1),'breakout'));
});
test('G129 SQL and TypeScript agree on 11-bar paths, exact identity and pagination',()=>{
 const db=new DatabaseSync(':memory:');
 try{
 db.exec('CREATE TABLE blue_g80_overlay_v1(trade_day TEXT,code TEXT,close_price INTEGER,candidate INTEGER,payload_json TEXT); CREATE TABLE verified(day TEXT,code TEXT,close_price INTEGER)');
 const rows=[];
 let seed=42;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const ins=db.prepare('INSERT INTO blue_g80_overlay_v1 VALUES (?,?,?,?,?)'),base=db.prepare('INSERT INTO verified VALUES (?,?,?)');
 for(let i=0;i<350;i++){
  const code=String(i).padStart(6,'0'),day='2026-12-11',bars=Array.from({length:11},(_,j)=>{
   const c=99+Math.floor(rnd()*3),blue=100;return {t:'2026-12-'+String(j+1).padStart(2,'0'),c,blue,l:Math.min(c,100)-(rnd()<.5?1:0),h:Math.max(c,100)+1};
  }),close=bars.at(-1).c,candidate=i%17===0;
  ins.run(day,code,close,Number(candidate),JSON.stringify({day,code,close,bars,candidate}));base.run(day,code,close);
  rows.push({code,bars,candidate});
 }
 // A malformed payload and mismatched close must never count.
 ins.run('2026-12-11','999999',101,0,'{');base.run('2026-12-11','999999',101);
 ins.run('2026-12-11','999998',101,0,JSON.stringify({day:'2026-12-11',code:'999998',close:101,bars:rows[0].bars}));base.run('2026-12-11','999998',102);
 for(const mode of BLUE_STATE_MODES.filter(x=>x!=='0')){
  const sql=blueStateFilterSql(mode),expected=rows.filter(r=>mode==='1'?r.candidate:blueStateMatches(r.bars,mode)).map(r=>r.code);
  const actual=db.prepare('SELECT code FROM verified WHERE '+sql+' ORDER BY code').all().map(x=>x.code);
  assert.deepEqual(actual,expected,mode);
  assert.deepEqual(db.prepare('SELECT code FROM verified WHERE '+sql+' ORDER BY code LIMIT 3 OFFSET 2').all().map(x=>x.code),expected.slice(2,5),mode);
 }
 }finally{db.close();}
});

// G139 static integration contracts; actual browser interaction requires deployed smoke test.
import {readFileSync as readG139Source} from 'node:fs';
test('G139 shared workspace preserves independent routes and legacy G79 modes',()=>{
 const read=(name)=>readG139Source(new URL('../web/src/'+name,import.meta.url),'utf8');
 const main=read('main.tsx'),ema=read('Ema112Research.tsx'),water=read('WatermelonStateResearch.tsx');
 assert.ok(main.includes('g139-search-kinds'));
 assert.ok(main.includes("if(searchKindRef.current!=='technical')return;"));
 assert.ok(main.includes('independentMode?<section'));
 assert.ok(main.includes("commonFilters={renderCommonFilters()}"));
 assert.ok(main.includes("['0','breakout','first_support','recross']"));
 assert.ok(main.includes('BLUE_STATE_MODES.filter'));
 for(const source of [ema,water]){
  assert.ok(source.includes('sharedAmount'));
  assert.ok(source.includes('lastTrigger.current!==searchTrigger'));
  assert.ok(source.includes('!integrated&&<label'));
  assert.ok(source.includes('ctrl.abort()'));
 }
 assert.ok(ema.includes('/api/research/ema112?'));
 assert.ok(water.includes('/api/research/watermelon-state?'));
 assert.ok(water.includes("blueOnly?'lower_red':'upper_green'"));
});

import {toggleKind,collectUnion,mergeUnion,decodeUnionPage,unionRequest,BATCH} from '../web/src/search-union.ts';
const uday='2026-12-10',uopt={day:uday,amount:0,kinds:['technical','blue','watermelon','ema112'],signals:[],logic:'any',emaRange:'20',rising:false,blueState:'on',waterColor:'upper_green',waterState:'on'};
const urow=(i,k)=>({code:String(i).padStart(6,'0'),name:'n'+i,day:uday,close:100,amount:i*100000000,sources:[k],signals:k==='technical'?['BB20']:[],extras:{}});
const ureader=(alter)=>async(k,p)=>{const indices=k==='technical'?Array.from({length:105},(_,i)=>i+1):k==='blue'?[1,106]:k==='watermelon'?[106,107]:[105,108];const v={total:indices.length,proof:(k==='technical'?'a':'b').repeat(64),observed:1700,eligible:k==='technical'?null:1600,items:indices.slice((p-1)*BATCH,p*BATCH).map(i=>urow(i,k))};return alter?alter(v,k,p):v;};
test('G140 multi toggle and full union across pages, preserves original signals',async()=>{
 assert.deepEqual(toggleKind(['technical'],'blue'),['technical','blue']);assert.deepEqual(toggleKind(['technical','blue'],'technical'),['blue']);assert.deepEqual(toggleKind(['blue'],'blue'),['blue']);
 const result=await collectUnion(uopt,ureader(),new AbortController().signal);assert.equal(result.rows.length,108);assert.equal(result.counts.technical,105);assert.deepEqual(result.rows.find(r=>r.code==='000106').sources,['blue','watermelon']);assert.deepEqual(result.rows.find(r=>r.code==='000105').sources,['technical','ema112']);assert.deepEqual(result.rows.find(r=>r.code==='000105').signals,['BB20']);assert.equal(result.rows[0].code,'000108');
 assert.match(unionRequest(uopt,'blue',1),/color=lower_red/);assert.match(unionRequest(uopt,'technical',2),/union_proof=1/);
});
test('G140 refuses changed receipts, duplicate page rows, missing source or conflicting stock prices',async()=>{
 const run=alter=>collectUnion(uopt,ureader(alter),new AbortController().signal);
 await assert.rejects(run((v,k,p)=>k==='technical'&&p===2?{...v,proof:'c'.repeat(64)}:v));
 await assert.rejects(run((v,k,p)=>k==='technical'&&p===2?{...v,items:[urow(1,k),...v.items.slice(1)]}:v));
 await assert.rejects(run((v,k)=>{if(k==='watermelon')throw Error('missing');return v;}));
 await assert.rejects(run((v,k)=>k==='blue'?{...v,proof:'d'.repeat(64)}:v));
 assert.throws(()=>mergeUnion([[urow(1,'technical')],[{...urow(1,'blue'),close:101}]]));
});
test('G140 validates receipt and missing-vs-empty technical response',()=>{
 const v={storage:'TURSO',page:1,limit:BATCH,total:0,items:[],mode:'single',start:uday,end:uday,data_status:'AVAILABLE',basic:true,q:'',sort:'recent',union_source_sha256:'a'.repeat(64),daily_counts:[{day:uday,observed_stocks:1700,matched_stocks:0}]};
 assert.equal(decodeUnionPage(v,uopt,'technical',1).total,0);assert.throws(()=>decodeUnionPage({...v,data_status:'NOT_IMPORTED',daily_counts:[]},uopt,'technical',1));assert.throws(()=>decodeUnionPage({...v,union_source_sha256:null},uopt,'technical',1));
});

import {unionCardExtras} from '../web/src/search-union.ts';
test('G141 shared stock renderer used for both result modes, no second simple card',()=>{
 const main=readG139Source(new URL('../web/src/main.tsx',import.meta.url),'utf8'),union=readG139Source(new URL('../web/src/UnionResearch.tsx',import.meta.url),'utf8');
 assert.ok(main.includes('renderStockResults(visibleRows)'));assert.ok(main.includes('renderStockResults(items.map(unionCardRow),true)'));
 assert.ok(main.includes('const priceRows=independentMode?unionVisible:rows'));
 assert.equal((main.match(/className="stock-card" role="button"/g)||[]).length,1);
 assert.ok(union.includes('renderRows(visible)'));assert.ok(!union.includes('className="g140-union-card"'));
});
test('G141 union card extras retain original signals evidence and amount, no invented indicators',()=>{
 const r={...urow(1,'blue'),amount:123456789,extras:{}};const x=unionCardExtras(r);
 assert.equal(x.traded_amount_krw,123456789);assert.equal(x.rsi,undefined);assert.equal(x.g80_overlay_v1,undefined);
 const t={...urow(1,'technical'),extras:{rsi:55}};assert.equal(unionCardExtras(t).rsi,55);
});

test('G142 filter labels identify blue line and rotation, preserve original selection controls',()=>{
 const main=readG139Source(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 assert.ok(main.includes('파란점선 조건'));assert.ok(main.includes('파란점선 기타 조건'));assert.ok(main.includes('순환매 후보 유형'));assert.ok(main.includes("onClick={()=>changeWatermelon(v)}"));assert.ok(main.includes("onClick={()=>changeRotation(v)}"));assert.ok(main.includes("v!=='off'&&!rotationReady"));
});

import {filterUnionRow,triGroup,withUnionEvidence,emptyIndicators,decodeIndicators} from '../web/src/union-common-filters.ts';
const cf={gc:[],gcLogic:'any',tech:[],techLogic:'any',tip:false,blue:'0',rotation:'off',tomato:false,threshold:70,floor:4};
const indicator=(r,over={})=>({code:r.code,close:r.close,eligibility:'ELIGIBLE',history:260,values:{rsi:55,rsi_signal:50,macd_12_26_9:1,macd_signal_9:2,ma20:90,ma40:95,ma60:100},crosses:{rsi_gc:true,macd_gc:false},...over});
const ev=(r,over)=>({status:'READY',items:new Map([[r.code,indicator(r,over)]])});
test('G143 independent stock GC, OR/AND and unknown are distinct',()=>{
 const r=urow(9,'ema112'),f={...cf,gc:['rsi','macd']};
 assert.equal(filterUnionRow(r,f,ev(r),null,null),true);assert.equal(filterUnionRow(r,{...f,gcLogic:'all'},ev(r),null,null),false);
 assert.equal(filterUnionRow(r,{...cf,gc:['rsi']},emptyIndicators(),null,null),null);
 assert.equal(filterUnionRow(r,{...cf,gc:['rsi']},ev(r,{close:101}),null,null),null);
 assert.equal(filterUnionRow(r,{...cf,gc:['rsi']},ev(r,{eligibility:'SUSPICIOUS_GAP'}),null,null),null);
 assert.equal(filterUnionRow({...r,extras:{rsi_gc:false}},{...cf,gc:['rsi']},ev(r),null,null),null);
 assert.equal(triGroup([false,null],'any'),null);assert.equal(triGroup([false,null],'all'),false);
 assert.equal(filterUnionRow(r,{...cf,tech:['inverse']},ev(r),null,null),true);
 assert.equal(filterUnionRow(r,{...cf,tech:['ma224']},ev(r),null,null),null);
 const enriched=withUnionEvidence(r,ev(r),null);assert.equal(enriched.extras.rsi_gc,true);assert.deepEqual(enriched.signals,[]);assert.equal(enriched.extras.diagnostic_status,undefined);
});
import {parseResultPatterns,resultPatternMatches,RESULT_PATTERN_GROUPS} from '../web/src/result-pattern-filter.ts';
test('BB and ENV result filters keep distinct labels, intersect union before paging',()=>{
 const r={...urow(9,'technical'),signals:['BB20_LOWER','ENV20']};
 const other={...urow(10,'technical'),signals:['BB20_LOWER_ALT','BB30_LOWER_RECLAIM']};
 assert.equal(filterUnionRow(r,cf,emptyIndicators(),null,null),true);
 assert.equal(filterUnionRow(r,{...cf,resultPatterns:['BB20_LOWER']},emptyIndicators(),null,null),true);
 assert.equal(filterUnionRow(other,{...cf,resultPatterns:['BB20_LOWER']},emptyIndicators(),null,null),false);
 assert.equal(filterUnionRow(other,{...cf,resultPatterns:['BB30_LOWER']},emptyIndicators(),null,null),false);
 assert.equal(filterUnionRow(other,{...cf,resultPatterns:['BB30_LOWER_RECLAIM','ENV20']},emptyIndicators(),null,null),true);
 assert.equal(filterUnionRow(urow(11,'blue'),{...cf,resultPatterns:['BB20_LOWER']},emptyIndicators(),null,null),false);
 assert.equal(resultPatternMatches(['BB20XLOWER'],['BB20_LOWER']),false);
 assert.equal(parseResultPatterns('BB20_LOWER,BB30_LOWER')?.length,2);
 assert.equal(parseResultPatterns('BB20_LOWER,BB20_LOWER'),null);
 assert.equal(parseResultPatterns('BB20%'),null);
 assert.equal(RESULT_PATTERN_GROUPS.flatMap(g=>g.items).length,16);
});
test('G143 tomato evidence and rotation require exact day/price; unknown is not no-match',()=>{
 const r=urow(9,'blue'),t={...r,extras:{r159_pattern_n_10d:4,r159_pattern_up_10d:75}},m=new Map([[r.code,t]]);
 assert.equal(filterUnionRow(r,{...cf,tomato:true},emptyIndicators(),null,m),true);
 assert.equal(filterUnionRow(r,{...cf,tomato:true,floor:8},emptyIndicators(),null,m),null);
 assert.equal(filterUnionRow(r,{...cf,tomato:true,threshold:80},emptyIndicators(),null,m),false);
 assert.equal(filterUnionRow(r,{...cf,rotation:'leader'},emptyIndicators(),{meta:{status:'READY',day:r.day},rows:[]},null),null);
 assert.equal(filterUnionRow(r,{...cf,rotation:'leader'},emptyIndicators(),{meta:{status:'READY',day:r.day},rows:[{code:r.code,close:r.close,role:'leader'}]},null),true);
 assert.equal(withUnionEvidence(t,emptyIndicators(),null).extras.r159_pattern_up_10d,undefined);
 assert.match(unionRequest({...uopt,kinds:['technical'],patternFloor:4,evidenceOnly:true},'technical',1),/min_pattern_n=4/);
});
test('G143 common filtering occurs before page and same UI on both modes',async()=>{
 const all=await collectUnion(uopt,ureader(),new AbortController().signal);
 const last=all.rows.at(-1),known=new Map([[last.code,indicator(last)]]);
 assert.deepEqual(all.rows.filter(r=>filterUnionRow(r,{...cf,gc:['rsi']},{status:'READY',items:known},null,null)===true).map(r=>r.code),[last.code]);
 const main=readG139Source(new URL('../web/src/main.tsx',import.meta.url),'utf8'),union=readG139Source(new URL('../web/src/UnionResearch.tsx',import.meta.url),'utf8');
 assert.ok(main.includes('commonFilters={renderCommonFilters()}'));assert.ok(main.includes('{renderCommonFilters()}'));assert.ok(union.indexOf('filterUnionRow(row')<union.indexOf('filtered.slice('));
 assert.equal(decodeIndicators({storage:'TURSO',day:uday,status:'NOT_IMPORTED',items:[]},uday).status,'NOT_IMPORTED');
});

import {readUnionIndicators,indicatorDay} from '../worker/src/turso-union-indicators.ts';
import {createHash as g143Hash} from 'node:crypto';
import {allowedGatewayRequest as g143Allowed} from '../worker/src/gateway-policy.mjs';
test('G143 indicator reader rechecks full payload, exact universe, missing audit, and GET-only gateway',async()=>{
 const h=s=>g143Hash('sha256').update(s).digest('hex');
 const records=Array.from({length:1700},(_,i)=>({trade_day:uday,code:String(i+1).padStart(6,'0'),market:'KOSDAQ',close_price:100+i,history_bars:260,eligibility:'ELIGIBLE',indicators:{rsi:55,rsi_signal:50},crosses:{rsi_gc:true},signal_names:[]}));
 const raw=records.map(x=>JSON.stringify(x)),proof=h(raw.join('\n')+'\n'),audit={row_count:1700,matched_stocks:0,source_payload_sha256:proof,source_audit_sha256:'a'.repeat(64)};
 const fixture=(bad='',missing=false)=>({execute:async q=>{
  const sql=typeof q==='string'?q:q.sql;
  if(sql.includes('sqlite_master'))return {rows:[{},{}]};
  if(sql.includes('blue_indicators_audit_v1'))return {rows:missing?[]:[audit]};
  if(sql.includes('blue_eod_ingest_audit_v1'))return {rows:[{row_count:1700}]};
  if(sql.includes('blue_eod_daily_v1'))return {rows:records.map((r,i)=>({code:r.code,market:r.market,close:r.close_price+(bad==='price'&&i===0?1:0)}))};
  const cursor=q.args[1];
  return {rows:records.map((r,i)=>({code:r.code,close_price:r.close_price,record_json:bad==='hash'&&i===0?raw[i].replace('"rsi":55','"rsi":56'):raw[i],row_sha256:h(raw[i]),source_payload_sha256:proof})).filter(r=>r.code>cursor).slice(0,250)};
 }});
 const v=await readUnionIndicators(fixture(),uday);assert.equal(v.status,'READY');assert.equal(v.items.length,1700);assert.equal(v.items[0].crosses.rsi_gc,true);
 await assert.rejects(readUnionIndicators(fixture('price'),uday));await assert.rejects(readUnionIndicators(fixture('hash'),uday));assert.equal((await readUnionIndicators(fixture('',true),uday)).status,'NOT_IMPORTED');
 assert.equal(indicatorDay(new URLSearchParams('day='+uday)),uday);assert.throws(()=>indicatorDay(new URLSearchParams('day='+uday+'&extra=1')));
 const url='https://blue-signal-lab.ehdud6728.workers.dev/api/research/union-indicators';
 assert.equal(g143Allowed(new Request(url)),true);assert.equal(g143Allowed(new Request(url,{method:'POST'})),false);
});

import {g135Group,g135Matches,G135_GROUPS} from '../web/src/g135-combo-filter.ts';
import {tursoDiscoveryChart} from '../worker/src/turso-eod.ts';
test('G144 exact G135 groups use two separate upper onsets, lower red equals blue crossing',()=>{
 const row=(values)=>{
  const a=values.map(([c,b,g],i)=>({t:'2026-12-'+String(i+1).padStart(2,'0'),o:c,h:c+1,l:c-1,c,blue:b,green:g,legacy:b,active:c-1>g,ripe:c>b,short:false,narrow:false,doji:false,quiet:false}));
  return {...urow(1,'blue'),day:a.at(-1).t,close:a.at(-1).c,overlay:{day:a.at(-1).t,close:a.at(-1).c,bars:a}};
 };
 const both=row([...Array(10).fill([90,110,100]),[120,110,100]]);
 const water=row([...Array(10).fill([90,110,100]),[105,110,100]]);
 const blue=row([...Array(10).fill([90,100,110]),[105,100,110]]);
 const neither=row(Array(11).fill([90,110,100]));
 assert.equal(g135Group(both),'both');assert.equal(g135Group(water),'water_only');assert.equal(g135Group(blue),'blue_only');assert.equal(g135Group(neither),'neither');
 assert.equal(g135Matches(both,'water_only'),false);assert.equal(g135Matches({...both,overlay:undefined},'both'),null);
 assert.equal(g135Matches({...both,overlay:undefined},'all'),true);
 assert.equal(G135_GROUPS.find(x=>x.id==='both').n,4166);
 assert.ok(G135_GROUPS.every(x=>x.median<0));
});
test('G144 exact EOD chart, no future or synthetic bars, missing anchor and conflicting close fail closed',async()=>{
 const day='2026-12-10',code='340450';
 const row=(d,c=100)=>({day:d,code,market:'KOSDAQ',open:c,high:c+2,low:c-2,close:c,volume:123});
 const env={TURSO_DATABASE_URL:'https://example.invalid',TURSO_AUTH_TOKEN:'test'};
 const p=new URLSearchParams({day,code,close:'100'});
 const read=rows=>tursoDiscoveryChart(env,p,day,()=>({execute:async q=>{assert.deepEqual(q.args,[day,code]);assert.match(q.sql,/trade_day<=\?/);return {rows}},close(){}}));
 const good=await read([row(day),row('2026-12-09',98),row('2026-12-08',96)]);
 assert.equal(good.status,'READY');assert.equal(good.chart.asof,day);assert.deepEqual(good.chart.bars.map(x=>x.c),[96,98,100]);assert.ok(good.chart.bars.every(x=>x.r===null));assert.equal(good.stats,undefined);
 assert.equal((await read([row('2026-12-09')])).status,'NOT_AVAILABLE');
 assert.equal((await read([row(day),{day:'2026-12-09',code:null},row('2026-12-08')])).chart.bars.length,1);
 await assert.rejects(read([row(day,101)]));await assert.rejects(read([row(day),row('2026-12-11')]));
 const url='https://blue-signal-lab.ehdud6728.workers.dev/api/eod/discovery-chart';
 assert.equal(g143Allowed(new Request(url)),true);assert.equal(g143Allowed(new Request(url,{method:'POST'})),false);
});
test('G144 chart fallback is explicit missing-only and group filter precedes paging',()=>{
 const chart=readG139Source(new URL('../web/src/StockChart.tsx',import.meta.url),'utf8');
 const union=readG139Source(new URL('../web/src/UnionResearch.tsx',import.meta.url),'utf8');
 assert.ok(chart.includes("x.status==='NOT_STORED'"));assert.ok(chart.includes("y.chart?.bars?.at(-1)?.c!==discoveryClose"));assert.ok(chart.includes("g80DisplayBars(g80,day"));
 assert.ok(union.indexOf('g135Matches(row,combo)')<union.indexOf('filtered.slice('));
});


import {buildCloudPoints,cloudOrder,SEQUENCE_PRESETS} from '../web/src/cloud-sequence.ts';
import {sequenceTrigger,sequenceDecision,fetchSequenceEvidence} from '../web/src/cloud-sequence-filter.ts';
import {tursoCloudSequence} from '../worker/src/turso-eod.ts';
const g145Bars=(cross=96)=>{
 return Array.from({length:98},(_,i)=>{
  const c=i>=cross?110:100;
  return {t:new Date(Date.UTC(2026,7,1+i)).toISOString().slice(0,10),o:c,h:c+1,l:c-1,c};
 });
};
const g145Row=()=>{
 const bars=g145Bars().slice(-11).map((b,i)=>({...b,blue:105,green:90,legacy:105,active:b.l>90,ripe:b.c>105,short:false,narrow:false,doji:false,quiet:false}));
 // One last-bar event rather than an earlier cross.
 bars[9]={...bars[9],o:100,h:101,l:99,c:100,active:true,ripe:false};
 return {...urow(1,'blue'),code:'000001',day:bars.at(-1).t,close:110,overlay:{code:'000001',day:bars.at(-1).t,close:110,bars}};
};
test('G145 shift25 cloud uses only earlier 9/26/52 ranges; exact 1-20 prior and same-day boundaries',()=>{
 const p=buildCloudPoints(g145Bars(96));
 assert.equal(p.length,22);assert.equal(p[0].upper,100);assert.equal(p.at(-1).upper,100);
 assert.equal(cloudOrder(p),'prior');
 assert.equal(cloudOrder(buildCloudPoints(g145Bars(97))),'same');
 assert.equal(cloudOrder(buildCloudPoints(g145Bars(77))),'prior');
 assert.equal(cloudOrder(buildCloudPoints(g145Bars(76))),'other');
 const a=g145Bars(80);a[96]={...a[96],o:100,h:101,l:99,c:100};
 assert.equal(cloudOrder(buildCloudPoints(a)),'same');
 const changed=g145Bars(97);changed[97]={...changed[97],o:112,h:114,l:110,c:112};
 assert.deepEqual(buildCloudPoints(changed).map(x=>x.upper),buildCloudPoints(g145Bars(97)).map(x=>x.upper));
 const broken=g145Bars();broken[10]={...broken[10],o:200,h:201,l:199,c:200};
 assert.equal(buildCloudPoints(broken),null);
 assert.equal(buildCloudPoints(g145Bars().slice(1)),null);
 assert.ok(SEQUENCE_PRESETS.every(x=>x.median<0));
});
test('G145 exact G111 event and unknown evidence are distinct, not synthetic matches',()=>{
 const row=g145Row(),k=row.day+':'+row.code+':'+row.close;
 assert.equal(sequenceTrigger(row,'prior_blue'),true);
 assert.equal(sequenceTrigger(row,'prior_red'),true);
 assert.equal(sequenceDecision(row,'prior_blue',null),null);
 assert.equal(sequenceDecision(row,'prior_blue',new Map([[k,'prior']])),true);
 assert.equal(sequenceDecision(row,'same_blue',new Map([[k,'prior']])),false);
 assert.equal(sequenceDecision({...row,overlay:undefined},'prior_red',new Map([[k,'prior']])),null);
 assert.equal(sequenceDecision(row,'all',null),true);
});
test('G145 bounded exact-day history reader and missing/close conflict states',async()=>{
 const bars=g145Bars(97),day=bars.at(-1).t;
 const receipts=bars.slice().reverse().map(b=>({trade_day:b.t,row_count:1700,day_sha256:'a'.repeat(64)}));
 const rows=bars.map(b=>({trade_day:b.t,code:'000001',market:'KOSDAQ',open:b.o,high:b.h,low:b.l,close:b.c}));
 const env={TURSO_DATABASE_URL:'https://example.invalid',TURSO_AUTH_TOKEN:'test'};
 const q=new URLSearchParams({day,pairs:'000001:110'});
 const read=(data,ar=receipts)=>tursoCloudSequence(env,q,day,()=>({execute:async s=>s.sql.includes('ingest_audit')?{rows:ar}:{rows:data},close(){}}));
 const r=await read(rows);assert.equal(r.status,'READY');assert.equal(r.items.length,1);assert.equal(cloudOrder(r.items[0].points),'same');
 assert.equal((await read(rows.slice(1))).items[0].points,null);
 assert.equal((await read(rows.map((x,i)=>i===97?{...x,close:109}:x))).items[0].points,null);
 assert.equal((await read(rows,receipts.slice(1))).status,'NOT_AVAILABLE');
 await assert.rejects(read([...rows,rows[0]]));
 const url='https://blue-signal-lab.ehdud6728.workers.dev/api/eod/cloud-sequence';
 assert.equal(g143Allowed(new Request(url)),true);assert.equal(g143Allowed(new Request(url,{method:'POST'})),false);
});
test('G145 source integration is opt-in, full-result before paging, and identity-bound',()=>{
 const union=readG139Source(new URL('../web/src/UnionResearch.tsx',import.meta.url),'utf8');
 assert.ok(union.includes("useState<SequenceMode>('all')"));
 assert.ok(union.indexOf('sequenceDecision(row,sequence,sequenceEvidence)')<union.indexOf('filtered.slice('));
 assert.ok(union.includes('seqRead?.source===result&&seqRead?.mode===sequence'));
 assert.ok(union.includes("setWaterColor('upper_red')"));
});


import {w03Lines,w03Evaluate,w03Matches,W03_PRESETS} from '../web/src/w03-research.ts';
import {w03Filter,w03MetricsValid,mapW03Four} from '../web/src/w03-source.ts';
import {readW03,w03Query} from '../worker/src/turso-w03.ts';
const g147Day=i=>new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10);
const g147Bar=(i,c=100)=>({t:g147Day(i),o:c,h:c+1,l:c-1,c,v:100,amount:100});
test('G147 causal W03 first support, strict gate consumption and frozen feature boundaries',()=>{
 const bars=Array.from({length:227},(_,i)=>g147Bar(i,99));
 bars[224]={...g147Bar(224,110),o:99,l:99};bars[225]={...g147Bar(225,112),l:105};bars[226]={...g147Bar(226,108),l:99,amount:200};
 const line={blue:bars.map(()=>100),old:bars.map(()=>100),green:bars.map(()=>90)};
 const m=w03Evaluate(bars,line);
 assert.deepEqual(m.lanes,['new','old']);assert.equal(m.anchorNew,bars[224].t);assert.equal(m.relativeAmount,2);assert.equal(m.gap,0);assert.ok(w03Matches(m,'base'));
 assert.equal(w03Matches({...m,rise61:15},'lowrise'),true);assert.equal(w03Matches({...m,rise61:30},'lowrise'),false);
 assert.equal(w03Matches({...m,priceRatio:.8,timeRatio:1.2},'symmetry'),true);assert.equal(w03Matches({...m,priceRatio:1.20001,timeRatio:1},'symmetry'),false);
 assert.equal(w03Matches({...m,priceRatio:null},'price'),false);
 bars[225]={...bars[225],l:99};line.green[225]=100;
 assert.deepEqual(w03Evaluate(bars,line).lanes,[]);
 assert.ok(W03_PRESETS.every(x=>x.n>0));
 const stable=Array.from({length:225},(_,i)=>g147Bar(i));
 const stableLines=w03Lines(stable);assert.equal(stableLines.blue.at(-1),100);assert.equal(stableLines.old.at(-1),100);assert.equal(stableLines.green.at(-1),100);
 const invalid=stable.slice();invalid[40]={...g147Bar(40,150)};assert.equal(w03Lines(invalid),null);
});
test('G147 W03 common filter preserves true/false/unknown and merge evidence',()=>{
 const r=urow(1,'blue'),m={lanes:['new'],anchorNew:'2026-12-09',anchorOld:null,gap:.5,relativeAmount:1.5,rise61:20,timeRatio:1,priceRatio:1,shape:'NOT_STRICT'};
 assert.equal(w03MetricsValid(m,r.day),true);assert.equal(w03MetricsValid({...m,anchorNew:r.day},r.day),false);
 const a={observed:1700,eligible:1,seeds:1,unknown:new Set(),rejected:new Set(),eligibleAnchors:new Map([[r.code,r.close]]),proof:'a'.repeat(64),historyProof:null};
 assert.equal(w03Filter(r,'all',null),true);assert.equal(w03Filter(r,'base',null),null);assert.equal(w03Filter(r,'base',a),false);
 a.unknown.add(r.code);assert.equal(w03Filter(r,'base',a),null);
 a.unknown.clear();assert.equal(w03Filter({...r,close:r.close+1},'base',a),null);
 const merged=mergeUnion([[r],[{...r,sources:['w03'],w03:m}]]);assert.equal(merged.length,1);assert.deepEqual(merged[0].sources,['blue','w03']);assert.equal(w03Filter(merged[0],'lowrise',a),true);
 assert.equal(unionCardExtras(merged[0]).g147_w03_observation,m);
});
test('G147 W03 authenticated reader uses full audited history and distinguishes missing from nonmatch',async()=>{
 const bars=Array.from({length:225},(_,i)=>g147Bar(i)),day=bars.at(-1).t,code='000001',source='a'.repeat(64),lines=w03Lines(bars);
 const overlay={code,day,history_start:bars[0].t,close:100,candidate:false,bars:bars.slice(-11).map((b,i)=>({...b,blue:lines.blue[214+i],legacy:lines.old[214+i],green:lines.green[214+i],active:false,ripe:false,short:false,narrow:false,doji:false,quiet:false}))};
 const raw=JSON.stringify(overlay),h=g143Hash('sha256').update(raw).digest('hex'),proof=g143Hash('sha256').update(JSON.stringify([[code,h]])).digest('hex');
 const current={code,close_price:100,row_sha256:h,payload_json:raw,eod_code:code,name:'test',market:'KOSDAQ',open:100,high:101,low:99,close:100,volume:100,amount:100,payload_code:code,payload_day:day,anchor_day:day,anchor_close:100,blue:100,legacy:100};
 const audit={row_count:1,observed:1700,overlay_sha256:proof,source_day_sha256:source};
 const history=bars.map(b=>({code,market:'KOSDAQ',trade_day:b.t,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v,amount:b.amount}));
 const client=(bad='')=>({execute:async q=>{
  const sql=typeof q==='string'?q:q.sql;
  if(sql.includes('sqlite_master'))return {rows:sql.includes('blue_symbol_directory_v1')?[]:[{},{}]};
  if(sql.includes('AS actual'))return {rows:[{trade_day:day,row_count:1,candidate_count:0,observed:1700,source_day_sha256:source,version:'G80_OVERLAY_V1',eod_count:1700,day_sha256:source,actual:1,hits:0}]};
  if(sql.includes('SELECT row_count,observed,overlay_sha256'))return {rows:[audit]};
  if(sql.includes('COUNT(*) AS n FROM blue_eod_daily_v1'))return {rows:[{n:1700}]};
  if(sql.includes('blue_g80_overlay_v1 o LEFT JOIN'))return {rows:[current]};
  if(sql.includes('SELECT trade_day,row_count,day_sha256'))return {rows:bars.map(b=>({trade_day:b.t,row_count:1700,day_sha256:source}))};
  if(sql.includes('SELECT code,market,trade_day'))return {rows:bad==='missing'?history.slice(1):history};
  throw Error('unexpected '+sql);
 },close(){}});
 const seed=await readW03(client(),new URLSearchParams({day,phase:'seed',min_amount_eok:'0'}),day);assert.deepEqual(seed.items,[{code,close:100}]);assert.deepEqual(seed.eligible_anchors,[[code,100]]);
 const p=new URLSearchParams({day,phase:'check',min_amount_eok:'0',proof,pairs:code+':100'});
 assert.equal((await readW03(client(),p,day)).items[0].verdict,'NO_MATCH');
 assert.equal((await readW03(client('missing'),p,day)).items[0].verdict,'UNKNOWN');
 await assert.rejects(readW03(client(),new URLSearchParams({...Object.fromEntries(p),proof:'b'.repeat(64)}),day));
 assert.throws(()=>w03Query(new URLSearchParams({...Object.fromEntries(p),pairs:code+':100,'+code+':100'}),day));
 const url='https://blue-signal-lab.ehdud6728.workers.dev/api/research/w03';assert.equal(g143Allowed(new Request(url)),true);assert.equal(g143Allowed(new Request(url,{method:'POST'})),false);
});
test('G147 research filter applies before paging and existing four-type query is opt-in',()=>{
 const main=readG139Source(new URL('../web/src/main.tsx',import.meta.url),'utf8'),union=readG139Source(new URL('../web/src/UnionResearch.tsx',import.meta.url),'utf8');
 assert.ok(main.includes('searchKinds.length===SEARCH_KINDS.length'));assert.ok(main.includes('w03Card(r)'));assert.ok(union.indexOf('w03Filter(row,w03Preset,w03Audit)')<union.indexOf('filtered.slice('));assert.ok(union.includes('엄격 G106 눌림목 충족 0/'));
});


import {w03FailureCode,W03_HISTORY_PAGE,w03SeedPossible} from '../worker/src/turso-w03.ts';
test('G148 W03 history keyset actually executes in SQLite across multiple pages, without changing results',async()=>{
 const bars=Array.from({length:825},(_,i)=>g147Bar(i)),day=bars.at(-1).t,code='000001',source='a'.repeat(64),lines=w03Lines(bars);
 const overlay={code,day,history_start:bars[0].t,close:100,candidate:false,bars:bars.slice(-11).map((b,i)=>({...b,blue:lines.blue[bars.length-11+i],legacy:lines.old[bars.length-11+i],green:lines.green[bars.length-11+i],active:false,ripe:false,short:false,narrow:false,doji:false,quiet:false}))};
 const raw=JSON.stringify(overlay),h=g143Hash('sha256').update(raw).digest('hex'),proof=g143Hash('sha256').update(JSON.stringify([[code,h]])).digest('hex');
 const current={code,close_price:100,row_sha256:h,payload_json:raw,eod_code:code,name:'test',market:'KOSDAQ',open:100,high:101,low:99,close:100,volume:100,amount:100,payload_code:code,payload_day:day,anchor_day:day,anchor_close:100,blue:100,legacy:100};
 const audit={row_count:1,observed:1700,overlay_sha256:proof,source_day_sha256:source};
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('CREATE TABLE blue_eod_daily_v1(code TEXT,market TEXT,trade_day TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,volume INTEGER,amount INTEGER,PRIMARY KEY(trade_day,code))');
  const put=db.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?,?,?)');
  for(const b of bars)put.run(code,'KOSDAQ',b.t,b.o,b.h,b.l,b.c,b.v,b.amount);
  const receiptRows=bars.map(b=>({trade_day:b.t,row_count:1700,day_sha256:source}));
  let pages=[];
  const client={execute:async q=>{
   const sql=typeof q==='string'?q:q.sql;
   if(sql.includes('sqlite_master'))return {rows:sql.includes('blue_symbol_directory_v1')?[]:[{},{}]};
   if(sql.includes('AS actual'))return {rows:[{trade_day:day,row_count:1,candidate_count:0,observed:1700,source_day_sha256:source,version:'G80_OVERLAY_V1',eod_count:1700,day_sha256:source,actual:1,hits:0}]};
   if(sql.includes('SELECT row_count,observed,overlay_sha256'))return {rows:[audit]};
   if(sql.includes('COUNT(*) AS n FROM blue_eod_daily_v1'))return {rows:[{n:1700}]};
   if(sql.includes('blue_g80_overlay_v1 o LEFT JOIN'))return {rows:[current]};
   if(sql.includes('SELECT trade_day,row_count,day_sha256'))return {rows:receiptRows};
   if(sql.includes('SELECT code,market,trade_day')){const plan=db.prepare('EXPLAIN QUERY PLAN '+sql).all(...q.args).map(x=>x.detail).join(' ');assert.match(plan,/trade_day=\? AND code=\?/);const rows=db.prepare(sql).all(...q.args);pages.push(rows.length);return {rows};}
   throw Error('unexpected '+sql);
  },close(){}};
  const p=new URLSearchParams({day,phase:'check',min_amount_eok:'0',proof,pairs:code+':100'});
  assert.equal((await readW03(client,p,day)).items[0].verdict,'NO_MATCH');
  assert.deepEqual(pages,[W03_HISTORY_PAGE,W03_HISTORY_PAGE,25]);
  receiptRows[1].row_count=1600;
  assert.equal((await readW03(client,p,day)).items[0].reason,'HISTORY_AUDIT_INCOMPLETE');
  receiptRows[1].row_count=1700;
  db.prepare('DELETE FROM blue_eod_daily_v1 WHERE trade_day=?').run(bars[401].t);
  assert.equal((await readW03(client,p,day)).items[0].verdict,'UNKNOWN');
 }finally{db.close()}
});
test('G148 safe failure diagnostics and explicit W03 exclusion, never silently show partial results',()=>{
 assert.equal(w03FailureCode(Error('G147_HISTORY_AUDIT')),'G147_HISTORY_AUDIT');
 assert.equal(w03FailureCode(Error('secret database connection string')),'W03_STORAGE_READ_FAILED');
 const main=readG139Source(new URL('../web/src/main.tsx',import.meta.url),'utf8'),union=readG139Source(new URL('../web/src/UnionResearch.tsx',import.meta.url),'utf8');
 assert.ok(main.includes('검색 유형 선택'));assert.ok(main.includes('전체 선택 (5개)'));assert.ok(main.includes("searchKinds.filter(k=>k!=='w03')"));
 assert.ok(union.includes('W03 제외하고 검색 조건 변경'));assert.ok(union.includes('미완료 결과는 표시하지 않습니다.'));
});


test('G149 necessary D0 seed gate retains both first-support lanes and numeric boundaries',()=>{
 const v={low:99,high:105,close:103,previousClose:102,blue:100,old:100.5,green:95,previousBlue:100,previousOld:100};
 assert.equal(w03SeedPossible(v),true);
 assert.equal(w03SeedPossible({...v,low:101,high:105}),false);
 assert.equal(w03SeedPossible({...v,previousClose:99}),false);
 assert.equal(w03SeedPossible({...v,green:99.01}),false);
 assert.equal(w03SeedPossible({...v,blue:98,previousBlue:104}),true);
 assert.equal(w03SeedPossible({...v,low:100+1e-8,old:99.5,green:95}),true);
 assert.equal(w03SeedPossible({...v,close:99.5,blue:100,old:100.5}),false);
});
test('G149 four lanes bound concurrency, preserve input order, and reject on interruption',async()=>{
 let active=0,peak=0,done=0;
 const out=await mapW03Four(Array.from({length:13},(_,i)=>i),new AbortController().signal,async i=>{
  active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,2+(13-i)%4));active--;return i*2;
 },(n,t)=>{assert.equal(t,13);done=n});
 assert.equal(peak,4);assert.equal(done,13);assert.deepEqual(out,Array.from({length:13},(_,i)=>i*2));
 await assert.rejects(mapW03Four([1,2,3,4,5],new AbortController().signal,async i=>{if(i===2)throw Error('failed');return i},()=>{}),/failed/);
 const c=new AbortController();c.abort();await assert.rejects(mapW03Four([1],c.signal,async()=>1,()=>{}));
});
test('G149 W03 outage is shown as incomplete, not zero or all-source success',()=>{
 const src=readG139Source(new URL('../web/src/search-union.ts',import.meta.url),'utf8');
 const ui=readG139Source(new URL('../web/src/UnionResearch.tsx',import.meta.url),'utf8');
 assert.ok(src.includes('if(signal.aborted||!core)throw e'));
 assert.ok(src.includes('w03Failure:ctrl.signal.aborted'));
 assert.ok(ui.includes('W03 미완료'));assert.ok(ui.includes('W03는 0건으로 간주하지 않으며'));assert.ok(ui.includes("result.counts[k]===undefined?'미완료'"));
});


import {buildW03Snapshot,saveW03Snapshot,seed as g150Seed} from '../tools/turso/w03-snapshot-import.mjs';
import {readW03Snapshot,W03SnapshotMissing,w03SnapshotDay} from '../worker/src/turso-w03-snapshot.ts';
import {decodeW03Snapshot} from '../web/src/w03-source.ts';
test('G150 materialization uses complete source history even when Turso lacks earlier EOD; dry run and immutable readback',async()=>{
 const bars=Array.from({length:225},(_,i)=>g147Bar(i));bars.at(-1).l=100;
 const code='000001',source='a'.repeat(64),lines=w03Lines(bars);
 // Use real calendar-like ordered source labels and fixed archive start.
 for(let i=0;i<bars.length;i++){bars[i].t=new Date(Date.UTC(2024,0,i+2)).toISOString().slice(0,10);bars[i].market='KOSDAQ';}
 const d=bars.at(-1).t;
 const o={code,day:d,close:100,history_start:bars[0].t,candidate:false,bars:bars.slice(-11).map((b,i)=>({t:b.t,o:b.o,h:b.h,l:b.l,c:b.c,v:b.v,blue:lines.blue[214+i],green:lines.green[214+i],legacy:lines.old[214+i],active:false,ripe:false,short:false,narrow:false,doji:false,quiet:false}))};
 const a={day:d,observed:1700,eligible:1,source:'KRX_TEST',source_day_sha256:source,source_sha256_by_year:{2024:source}};
 const snapshot={day:d,audit:a,items:[]},overlay={version:'G80_OVERLAY_V1',day:d,audit:a,rows:[o]};
 const input={version:'G150_W03_INPUT_V1',day:d,source_day_sha256:source,source_sha256_by_year:a.source_sha256_by_year,calendar:bars.map(b=>b.t),segments:[{code,bars}]};
 const digest=g143Hash('sha256').update(JSON.stringify([[code,g143Hash('sha256').update(JSON.stringify(o)).digest('hex')]])).digest('hex');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,name TEXT,market TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,volume INTEGER,amount INTEGER,PRIMARY KEY(trade_day,code)); CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,source TEXT,day_sha256 TEXT); CREATE TABLE blue_g80_overlay_v1(trade_day TEXT,code TEXT,candidate INTEGER); CREATE TABLE blue_g80_overlay_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,candidate_count INTEGER,observed INTEGER,source_day_sha256 TEXT,overlay_sha256 TEXT,version TEXT)');
  db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?,?,?)').run(d,1700,a.source,source);
  db.prepare('INSERT INTO blue_g80_overlay_v1 VALUES(?,?,?)').run(d,code,0);
  db.prepare('INSERT INTO blue_g80_overlay_audit_v1 VALUES(?,?,?,?,?,?,?)').run(d,1,0,1700,source,digest,'G80_OVERLAY_V1');
  const put=db.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?,?,?,?)');
  for(let i=1;i<=1700;i++)put.run(d,String(i).padStart(6,'0'),'test','KOSDAQ',100,101,100,100,100,100);
  const c={execute:async q=>{const sql=typeof q==='string'?q:q.sql,args=typeof q==='string'?[]:q.args||[];const st=db.prepare(sql);if(/^SELECT/i.test(sql))return {rows:st.all(...args)};st.run(...args);return {rows:[]};},close(){}};
  assert.equal(g150Seed(o),true);
  const p=await buildW03Snapshot(c,input,overlay,snapshot);assert.equal(p.items.length,1);assert.equal(p.items[0].verdict,'NO_MATCH');assert.equal(p.overlay_sha256,digest);
  const dry=await saveW03Snapshot(c,p,'dry_run');assert.equal(dry.status,'G150_DRY_RUN_VERIFIED');
  await assert.rejects(readW03Snapshot(c,d),W03SnapshotMissing);
  const missing=await buildW03Snapshot(c,{...input,segments:[{code,bars:bars.slice(1)}]},overlay,snapshot);assert.equal(missing.items[0].reason,'HISTORY_INCOMPLETE');
  await assert.rejects(saveW03Snapshot(c,missing,'apply'),/ALL_UNKNOWN/);
  await assert.rejects(buildW03Snapshot(c,{...input,segments:[]},overlay,snapshot),/INPUT_CANDIDATE_SCOPE/);
  const stored=await saveW03Snapshot(c,p,'apply');assert.equal(stored.status,'G150_STORED_VERIFIED');
  assert.equal((await saveW03Snapshot(c,p,'apply')).sha,stored.sha);
  const v=await readW03Snapshot(c,d);assert.equal(v.proof,stored.sha);assert.equal(decodeW03Snapshot(v,{...uopt,day:d,amount:0}).audit.rejected.size,1);
  assert.equal(decodeW03Snapshot(v,{...uopt,day:d,amount:1}).audit.seeds,0);
  await assert.rejects(saveW03Snapshot(c,{...p,input_sha256:'b'.repeat(64)},'apply'),/IMMUTABLE_CONFLICT/);
  db.prepare('UPDATE blue_w03_snapshot_v1 SET payload_json=? WHERE trade_day=?').run('{}',d);
  await assert.rejects(readW03Snapshot(c,d),/PAYLOAD_HASH/);
 }finally{db.close()}
});
test('G150 stored API is exact-day, GET-only and browser does not recompute history',()=>{
 assert.equal(w03SnapshotDay(new URLSearchParams({day:'2026-12-11'}),'2026-12-12'),'2026-12-11');
 assert.throws(()=>w03SnapshotDay(new URLSearchParams({day:'2026-12-13'}),'2026-12-12'));
 const url='https://blue-signal-lab.ehdud6728.workers.dev/api/research/w03-snapshot';
 assert.equal(g143Allowed(new Request(url)),true);assert.equal(g143Allowed(new Request(url,{method:'POST'})),false);
 const src=readG139Source(new URL('../web/src/w03-source.ts',import.meta.url),'utf8');
 assert.ok(src.includes("api+'/api/research/w03-snapshot?'"));assert.ok(!src.includes("phase:'check'"));
});


import {readMiniContexts} from '../worker/src/mini-chart-context.ts';
import {g80DisplayBars} from '../web/src/g80-mini-overlay.ts';
test('G151 actual SQLite chart context reads bounded prior dates and reuses verified 11-bar G80 windows',async()=>{
 const bars=Array.from({length:120},(_,i)=>({t:new Date(Date.UTC(2026,6,1+i)).toISOString().slice(0,10),o:1000+i,h:1002+i,l:998+i,c:1000+i}));
 const code='009680',other='000001',day=bars[105].t,day2=bars[100].t,source='a'.repeat(64);
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER,day_sha256 TEXT); CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,market TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,volume INTEGER,PRIMARY KEY(trade_day,code)); CREATE TABLE blue_g80_overlay_v1(trade_day TEXT,code TEXT,close_price INTEGER,candidate INTEGER,payload_json TEXT,row_sha256 TEXT,PRIMARY KEY(trade_day,code)); CREATE TABLE blue_g80_overlay_audit_v1(trade_day TEXT PRIMARY KEY,version TEXT,source_day_sha256 TEXT,observed INTEGER)');
  const aud=db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?,?)'),put=db.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?,?)'),oa=db.prepare('INSERT INTO blue_g80_overlay_audit_v1 VALUES(?,?,?,?)'),op=db.prepare('INSERT INTO blue_g80_overlay_v1 VALUES(?,?,?,?,?,?)');
  for(const b of bars){aud.run(b.t,1700,source);put.run(b.t,code,'KOSPI',b.o,b.h,b.l,b.c,100);if(b.t!==bars[97].t)put.run(b.t,other,'KOSDAQ',b.o,b.h,b.l,b.c,100);}
  const make=i=>({code,day:bars[i].t,close:bars[i].c,candidate:false,bars:bars.slice(i-10,i+1).map(b=>({...b,blue:b.c+1,legacy:b.c+2,green:b.l-1,active:true,ripe:false,short:false,narrow:false,doji:false,quiet:false}))});
  for(const i of [85,95,105,114]){const o=make(i),raw=JSON.stringify(o);oa.run(o.day,'G80_OVERLAY_V1',source,1700);op.run(o.day,code,o.close,0,raw,g143Hash('sha256').update(raw).digest('hex'));}
  let reads=0;
  const c={execute:async q=>{reads++;const sql=typeof q==='string'?q:q.sql,args=typeof q==='string'?[]:q.args;
   if(sql.includes('WITH wanted(code,anchor)')&&sql.includes('LEFT JOIN blue_eod_daily_v1'))assert.match(db.prepare('EXPLAIN QUERY PLAN '+sql).all(...args).map(x=>x.detail).join(' '),/trade_day=\? AND code=\?/);
   return {rows:db.prepare(sql).all(...args)};
  }};
  const r=await readMiniContexts(c,[{code,day},{code:other,day},{code,day:day2}],bars[114].t);
  assert.equal(r.size,3);assert.equal(reads,6);
  const x=r.get(code+':'+day);assert.equal(x.days.length,106);assert.equal(x.bars.length,106);assert.equal(x.days.at(-1),day);assert.equal(x.g80_windows.length,4);
  assert.equal(r.get(other+':'+day).bars.length,105);assert.equal(r.get(code+':'+day2).days.at(-1),day2);
  const visible=bars.slice(85,115);
  assert.equal(g80DisplayBars(make(105),day,bars[105].c,visible,x.g80_windows).length,30);
  const conflict=make(95);conflict.bars.at(-1).blue+=2;
  assert.equal(g80DisplayBars(make(105),day,bars[105].c,visible,[conflict]).length,11);
  assert.equal(make(105).bars.length,11);
 }finally{db.close()}
});

test('G151 separate chart context route stays authenticated and GET-only',()=>{
 const url='https://blue-signal-lab.ehdud6728.workers.dev/api/eod/chart-context';
 assert.equal(g143Allowed(new Request(url)),true);
 assert.equal(g143Allowed(new Request(url,{method:'POST'})),false);
 const client=readG139Source(new URL('../web/src/price-compare.ts',import.meta.url),'utf8');
 assert.ok(client.includes("API+'/api/eod/chart-context'"));
 assert.ok(client.includes("const context=await fetchChartContext(batch,signal)"));assert.ok(client.includes("if(turso&&includeChartContext)contextBatches.push(batch)"));
});

import {unionPeriodDates,unionPeriodProbeDates,collectUnionPeriod} from '../web/src/search-union.ts';
import {unionFilterDecisions,unionActiveFilterLabels} from '../web/src/union-common-filters.ts';
test('period discovery preserves same code on distinct dates, missing dates and partial W03 coverage',async()=>{
 const days=['2026-11-02','2026-11-03','2026-11-05'],opts={...uopt,kinds:['technical','blue','w03']};
 const visited=[];
 const r=await collectUnionPeriod(opts,{start:'2026-11-02',end:'2026-11-06',storedDays:days},async o=>{
  visited.push(o.day);
  if(o.day===days[1]||!days.includes(o.day))throw Error('저장 원장 없음');
  return {rows:[{...urow(1,'technical'),day:o.day,close:o.day===days[0]?100:120}],counts:{technical:1,blue:0,...(o.day===days[0]?{w03:0}:{})},proofs:{},w03Audit:null,w03Failure:o.day===days[0]?null:'W03 미수집'};
 },new AbortController().signal);
 assert.deepEqual(visited,['2026-11-02','2026-11-03','2026-11-04','2026-11-05','2026-11-06']);assert.equal(r.rows.length,2);assert.equal(new Set(r.rows.map(x=>x.code)).size,1);
 assert.equal(new Set(r.rows.map(x=>x.day)).size,2);assert.equal(r.counts.technical,2);assert.equal(r.byDay.get(days[2]).counts.w03,undefined);
 assert.deepEqual(r.unlistedDays,['2026-11-04','2026-11-06']);assert.deepEqual(r.partialDays,[days[2]]);assert.deepEqual(r.failedDays.map(x=>x.day),['2026-11-03','2026-11-04','2026-11-06']);
});
test('period dates validate scope, cap and duplicate manifest dates',()=>{
 assert.throws(()=>unionPeriodDates({start:'2026-11-31',end:'2026-12-01',storedDays:[]}));
 assert.throws(()=>unionPeriodDates({start:'2026-01-01',end:'2026-04-01',storedDays:[]}),/62/);
 assert.throws(()=>unionPeriodDates({start:'2026-11-02',end:'2026-11-03',storedDays:['2026-11-02','2026-11-02']}));
 assert.deepEqual(unionPeriodDates({start:'2026-11-02',end:'2026-11-03',storedDays:[]}),{requestedDays:[],unlistedDays:['2026-11-02','2026-11-03']});
});
test('period rejects mismatched day rows and respects abort, filter evidence remains date scoped',async()=>{
 const p={start:'2026-11-02',end:'2026-11-02',storedDays:['2026-11-02']};
 const read=async()=>({rows:[{...urow(1,'technical'),day:'2026-11-03'}],counts:{technical:1},proofs:{},w03Audit:null,w03Failure:null});
 const result=await collectUnionPeriod(uopt,p,read,new AbortController().signal);
 assert.equal(result.rows.length,0);assert.equal(result.failedDays.length,1);
 const ctrl=new AbortController();ctrl.abort();await assert.rejects(collectUnionPeriod(uopt,p,read,ctrl.signal),/취소/);
 const main=readG139Source(new URL('../web/src/main.tsx',import.meta.url),'utf8'),ui=readG139Source(new URL('../web/src/UnionResearch.tsx',import.meta.url),'utf8');
 assert.ok(!main.includes('disabled={independentMode} onClick={()=>chooseMode(\'range\')}'));
 assert.ok(main.includes('period={unionPeriod}'));assert.ok(ui.includes('indByDay.get(row.day)'));assert.ok(ui.includes('tomato?.get(row.day)'));assert.ok(ui.includes('byDay.get(row.day)?.w03Audit'));assert.ok(ui.includes('fetchSequenceEvidence(api,d,part.rows'));
});

test('period probes all five weekdays even if EOD manifest is empty, exact daily candidate parity',async()=>{
 const days=['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11'];
 const p={start:days[0],end:days[4],storedDays:[]},opts={...uopt,kinds:['blue']};
 assert.deepEqual(unionPeriodProbeDates(p),{requestedDays:days,unlistedDays:days});
 const daily=async o=>({rows:[{...urow(1,'blue'),day:o.day}],counts:{blue:1},proofs:{},w03Audit:null,w03Failure:null});
 const r=await collectUnionPeriod(opts,p,daily,new AbortController().signal);
 assert.equal(r.rows.length,5);assert.equal(r.counts.blue,5);assert.equal(r.byDay.size,5);assert.equal(r.failedDays.length,0);
 assert.deepEqual(r.rows.map(x=>x.day).sort(),days);
 assert.deepEqual(unionPeriodProbeDates({start:'2026-12-05',end:'2026-12-07',storedDays:['2026-12-05']}),{requestedDays:['2026-12-05','2026-12-07'],unlistedDays:['2026-12-06','2026-12-07']});
});
test('207 source candidates remain present even when optional tomato filter returns 22 match, 38 no, 147 unknown',()=>{
 const rows=Array.from({length:207},(_,i)=>({...urow(i+1,'blue'),code:String(i+1).padStart(6,'0')}));
 const tomato=new Map(rows.slice(0,60).map((r,i)=>[r.code,{...r,extras:{r159_pattern_n_10d:4,r159_pattern_up_10d:i<22?75:50}}]));
 const filter={...cf,tomato:true,floor:4,threshold:70};
 const counts={yes:0,no:0,unknown:0};
 for(const r of rows){const decision=filterUnionRow(r,filter,emptyIndicators(),null,tomato);counts[decision===true?'yes':decision===false?'no':'unknown']++;assert.equal(unionFilterDecisions(r,filter,emptyIndicators(),null,tomato).find(x=>x.active).decision,decision);}
 assert.deepEqual(counts,{yes:22,no:38,unknown:147});
 assert.deepEqual(unionActiveFilterLabels(filter),['토마토 70% · 4건 이상']);
 assert.equal(rows.filter(r=>filterUnionRow(r,{...filter,tomato:false},emptyIndicators(),null,tomato)===true).length,207);
 const ui=readG139Source(new URL('../web/src/UnionResearch.tsx',import.meta.url),'utf8');
 assert.ok(ui.includes("view==='all'?classified.all"));assert.ok(ui.includes('추가 필터 전체 해제'));assert.ok(ui.includes('추가 필터별 판정 건수'));
});

