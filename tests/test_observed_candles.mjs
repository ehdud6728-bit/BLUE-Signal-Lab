import test from 'node:test';
import assert from 'node:assert/strict';
import {archivedDiscoveryCandles,observedCandleWindow} from '../web/src/observed-candles.ts';
const dates=Array.from({length:25},(_,i)=>new Date(Date.UTC(2026,10,1+i)).toISOString().slice(0,10));
const bars=dates.map((t,i)=>({t,o:100+i,h:104+i,l:98+i,c:101+i}));
const day=dates[10],base=bars[10].c,today=dates.at(-1);
const prior=archivedDiscoveryCandles(bars.slice(0,11),day,base);
const path=(n,missing=[])=>({basis:'AUDITED_STORED_SESSIONS',days:dates.slice(10,11+n),bars:bars.slice(10,11+n).filter((_,i)=>!missing.includes(i))});
test('short early history fills toward ten real candles; mature path retains three prior and ten after',()=>{
 assert.equal(prior.length,11);
 for(const [n,before,total] of [[0,9,10],[1,8,10],[3,6,10],[6,3,10],[10,3,14]]){
  const p=observedCandleWindow(day,base,today,prior,path(n));
  assert.equal(p.before,before);assert.equal(p.after,n);assert.equal(p.candles.length,total);
  assert.equal(p.candles.find(b=>b.offset===0).c,base);
  assert.equal(p.candles.at(-1).offset,n);
  assert.ok(p.candles.every((b,i)=>!i||b.x-p.candles[i-1].x===21));
 }
});
test('partial candles and missing audited dates are never fabricated or stretched',()=>{
 const p=observedCandleWindow(day,base,today,prior.slice(-2),path(4,[2]));
 assert.equal(p.before,1);assert.equal(p.after,3);assert.equal(p.missing,1);
 assert.deepEqual(p.candles.map(b=>b.offset),[-1,0,1,3,4]);
 assert.equal(p.candles[3].x-p.candles[2].x,42);
 assert.equal(observedCandleWindow(day,base,today,prior.slice(-1),null).candles.length,1);
});
test('reject future, duplicate, wrong anchor and sparse observation payloads',()=>{
 assert.equal(archivedDiscoveryCandles(bars,day,base).length,0);
 assert.equal(archivedDiscoveryCandles(prior,day,base+1).length,0);
 assert.equal(observedCandleWindow(day,base,today,[],{latest_price:120}),null);
 assert.equal(observedCandleWindow(day,base,day,[],path(2)),null);
 assert.equal(observedCandleWindow(day,base,today,[],{...path(2),bars:[bars[10],bars[10]]}),null);
 assert.equal(observedCandleWindow(day,base+1,today,[],path(2)),null);
 const conflict=path(2);conflict.bars[0]={...conflict.bars[0],o:base};
 assert.equal(observedCandleWindow(day,base,today,prior,conflict).before,0);
});
test('large price discontinuity stops the optional candle path without synthesizing later prices',()=>{
 const p=path(3);p.bars[2]={...p.bars[2],o:200,h:205,l:199,c:202};
 assert.equal(observedCandleWindow(day,base,today,prior,p).after,1);
});

test('sparse later ten-session window stays inside the plot without compressing missing days',()=>{
 const p=observedCandleWindow(day,base,today,prior,path(10,[1,2,3,4,5,6,7,8,9]));
 assert.equal(p.before,3);assert.equal(p.after,1);assert.equal(p.missing,9);
 assert.equal(p.candles.at(-1).offset,10);assert.ok(p.candles.at(-1).x<310);
});


test('date labels share the exact first, discovery and last actual candle centers',()=>{
 for(const [before,n,missing] of [[1,0,[]],[1,1,[]],[2,3,[2]],[11,0,[]],[11,10,[]],[11,10,[2,3,4,5,6,7,8,9,10]]]){
  const p=observedCandleWindow(day,base,today,prior.slice(-before),path(n,missing));
  const expected=p.candles.filter((b,i)=>i===0||b.offset===0||i===p.candles.length-1);
  assert.deepEqual(p.dateLabels.map(({day,x,discovery})=>({day,x,discovery})),expected.map(b=>({day:b.t,x:b.x,discovery:b.offset===0})));
  assert.equal(new Set(p.dateLabels.map(l=>l.day)).size,p.dateLabels.length);
  assert.equal(p.dateLabels.filter(l=>l.discovery).length,1);
  assert.ok(p.dateLabels.every(l=>l.x>=20&&l.x<=300));
  for(let i=0;i<p.dateLabels.length;i++)for(let j=i+1;j<p.dateLabels.length;j++)if(p.dateLabels[j].x-p.dateLabels[i].x<38)assert.notEqual(p.dateLabels[i].row,p.dateLabels[j].row);
 }
});
test('rendered date labels consume the shared candle coordinates rather than fixed viewport edges',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../web/src/ObservedPriceMiniChart.tsx',import.meta.url),'utf8');
 assert.match(source,/plot\.dateLabels\.map\(label=>/);
 assert.match(source,/<text x=\{label\.x\} y=\{label\.row===0\?126\+extra:138\+extra\} textAnchor="middle"/);
 assert.doesNotMatch(source,/plot\.(firstDay|lastDay)\.slice/);
});

test('latest stored observation is separated from fixed audited candles, with genuine provisional OHLC only',()=>{
 const qday=dates[15],at=qday+'T02:30:00Z',q={day,latest_day:qday,latest_price:125,latest_source:'KIS_TURSO_SNAPSHOT',latest_at:at,latest_market:'J'};
 const old=observedCandleWindow(day,base,today,prior,path(4));
 const p=observedCandleWindow(day,base,today,prior,path(4),q);
 assert.equal(p.candles.length,old.candles.length);assert.equal(p.marker.price,125);assert.equal(p.marker.provisional,null);assert.equal(p.marker.detached,true);
 assert.ok(p.marker.x>p.candles.at(-1).x&&p.marker.x<p.viewWidth);assert.ok(p.marker.y>=17&&p.marker.y<=100);
 const raw={t:qday,o:120,h:127,l:115,c:125,at,market:'J',basis:'KIS_SAVED_OHLC_PROVISIONAL'};
 assert.equal(observedCandleWindow(day,base,today,prior,path(4),{...q,latest_plot:raw}).marker.provisional.o,120);
 assert.equal(observedCandleWindow(day,base,today,prior,path(4),{...q,latest_plot:{...raw,c:124}}).marker.provisional,null);
 assert.equal(observedCandleWindow(day,base,today,prior,path(4),{...q,latest_at:'2026-01-01T01:00:00Z'}).marker,null);
 const same={day,latest_day:dates[14],latest_price:bars[14].c,latest_source:'KRX_VERIFIED_EOD_CLOSE'};
 const e=observedCandleWindow(day,base,today,prior,path(4),same);assert.equal(e.marker.detached,false);assert.equal(e.marker.x,e.candles.at(-1).x);
 const long=observedCandleWindow(day,base,today,prior,path(10),{...q,latest_day:dates[24],latest_at:dates[24]+'T02:30:00Z'});
 assert.equal(long.after,10);assert.ok(long.marker.x>long.candles.at(-1).x&&long.marker.x<long.viewWidth);
});

test('repeat window merges a single selected anchor and earlier/later matches without changing baseline or ordinary path',()=>{
 const days=dates.slice(0,25),hits=[0,10,24].map(i=>({day:days[i],price:bars[i].c,signals:['BB20']}));
 const repeat={basis:'AUDITED_REPEAT_SESSIONS',start:days[0],end:days.at(-1),days,bars,hits};
 const ordinary=observedCandleWindow(day,base,today,prior,path(10));
 const p=observedCandleWindow(day,base,today,prior,path(10),undefined,repeat);
 assert.equal(p.candles.length,25);assert.equal(p.repeatHits.length,3);assert.equal(p.repeatHits[1].selected,true);assert.equal(p.repeatHits[1].x,p.discoveryX);assert.equal(p.candles.find(b=>b.t===day).c,base);assert.ok(p.bodyWidth<9);
 assert.ok(p.candles.every((b,i)=>!i||p.candles[i-1].x<b.x));
 assert.equal(observedCandleWindow(day,base,today,prior,path(10),undefined,{...repeat,hits:[hits[1]]}).candles.length,ordinary.candles.length);
 assert.equal(observedCandleWindow(day,base,today,prior,path(10),undefined,{...repeat,hits:[hits[0],{...hits[1],price:999}]}).repeatHits.length,0);
 const missing=observedCandleWindow(day,base,today,prior,path(10),undefined,{...repeat,bars:bars.filter((_,i)=>i!==12)});
 assert.equal(missing.missing,1);assert.equal(missing.candles.length,24);
 assert.ok(missing.candles.find(b=>b.t===days[13]).x-missing.candles.find(b=>b.t===days[11]).x>missing.candles[1].x-missing.candles[0].x);
});

test('mini line geometry uses archived exact moving line, separates first open, support and failure',async()=>{
 const {makeMiniLineSeed,miniLineOverlays,candleShape}=await import('../web/src/mini-line-role.mjs');
 const ds=Array.from({length:100},(_,i)=>new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10));
 const tail=[
 {o:990,h:992,l:988,c:990},{o:990,h:1000,l:985,c:990},{o:990,h:1015,l:989,c:1010},
 {o:1010,h:1024,l:1009,c:1022},{o:1015,h:1016,l:1000,c:1015},{o:990,h:995,l:985,c:990},{o:1020,h:1025,l:1019,c:1024}
 ];
 const b=ds.map((t,i)=>({t,...(tail[i-93]||{o:1000,h:1002,l:998,c:1000})}));
 // Flat BB30 low line supports the reclaim signal; past resistance is real.
 const d=b[95].t,base=b[95].c,prior=b.slice(0,96),seed=makeMiniLineSeed(prior,d,base,['BB30_LOWER_RECLAIM'],{});
 const v=b.slice(93).map((x,i)=>({...x,offset:i-2}));
 const [q]=miniLineOverlays(seed,v,d,base);
 assert.equal(q.role,'RESISTANCE_BREAK');assert.equal(q.firstOpen.day,b[96].t);assert.equal(q.firstOpen.position,'FULL');
 assert.equal(q.supportDay,b[97].t);assert.equal(q.failedDay,b[98].t);assert.equal(q.lastState,'FAILED');
 assert.equal(q.points.find(x=>x.day===b[97].t).phase,'SUPPORT_FLIP');
 assert.equal(candleShape({o:1010,c:1010,h:1020,l:1005}),'DOJI');
 const short=miniLineOverlays(seed,v.slice(0,4),d,base)[0];assert.equal(short.supportDay,null);
 assert.deepEqual(q.points.slice(0,4),short.points);
 const missing=miniLineOverlays(seed,v.filter(x=>x.offset!==1),d,base)[0];assert.equal(missing.asof,d);assert.equal(missing.partial,true);
 assert.deepEqual(miniLineOverlays(seed,v.map(x=>x.offset===0?{...x,o:991}:x),d,base),[]);
 const p=observedCandleWindow(dates[10],bars[10].c,today,archivedDiscoveryCandles(bars.slice(0,11),dates[10],bars[10].c),path(2),undefined,undefined,[{day:dates[10],price:200}]);assert.equal(p.scaleMax,200);
});

test('G126 cloud requires both spans, exact discovery identity, no gap bridge or post-discovery price input',async()=>{
 const {makeMiniCloudSeed,miniCloudPoints}=await import('../web/src/mini-ichimoku.ts');
 const bars=Array.from({length:110},(_,i)=>({t:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:100+i,h:102+i,l:98+i,c:100+i}));
 const t=95,d=bars[t].t,base=bars[t].c,visible=bars.slice(t-10,t+11).map((b,i)=>({...b,offset:i-10}));
 assert.equal(makeMiniCloudSeed(bars.slice(0,76),bars[75].t,bars[75].c),null);
 const first=makeMiniCloudSeed(bars.slice(0,77),bars[76].t,bars[76].c);
 assert.equal(miniCloudPoints(first,[{...bars[75],offset:-1},{...bars[76],offset:0}],bars[76].t,bars[76].c).length,1);
 const seed=makeMiniCloudSeed(bars.slice(0,t+1),d,base),points=miniCloudPoints(seed,visible,d,base);
 assert.equal(points.length,21);
 for(const p of points){const i=t+p.offset-25;assert.equal(p.spanA,(100+i-4+100+i-12.5)/2);assert.equal(p.spanB,100+i-25.5);assert.equal(p.upper,p.spanA);assert.equal(p.lower,p.spanB);}
 const changed=visible.map(b=>b.offset>0?{...b,o:b.o+1,h:b.h+1,l:b.l+1,c:b.c+1}:b);
 assert.deepEqual(miniCloudPoints(seed,changed,d,base),points);
 assert.equal(miniCloudPoints(seed,visible,d,base+1).length,0);
 assert.equal(miniCloudPoints(seed,visible.map(b=>b.offset===-2?{...b,c:b.c+1}:b),d,base).length,0);
 assert.equal(miniCloudPoints(seed,visible.filter(b=>b.offset!==2),d,base).at(-1).offset,1);
 const jump=visible.map(b=>b.offset===2?{...b,o:b.o*2,c:b.c*2,h:b.h*2,l:b.l*2}:b);
 assert.equal(miniCloudPoints(seed,jump,d,base).at(-1).offset,1);
 assert.equal(makeMiniCloudSeed(bars.slice(0,t+1).map((b,i)=>i===t?{...b,o:b.o*2,h:b.h*2}:b),d,base),null);
 assert.equal(miniCloudPoints({...seed,bars:seed.bars.slice(1).reverse()},visible,d,base).length,0);
 assert.equal(miniCloudPoints(seed,visible.map(b=>b.offset===0?{...b,o:b.o+1}:b),d,base).length,0);
});
test('G126 Omnisystem supplied archive fixture reproduces actual 25-shift cloud prices',async()=>{
 const {makeMiniCloudSeed,miniCloudPoints}=await import('../web/src/mini-ichimoku.ts');
 // User-supplied R1G62 six-symbol archive, 057540, 2024-10-22 through 2025-02-18.
 // Internal archive only: independent market and adjustment basis remain unverified.
 const packed=[["2024-10-22",818,822,780,800],["2024-10-23",790,800,780,797],["2024-10-24",797,830,780,780],["2024-10-25",784,784,746,753],["2024-10-28",749,759,749,759],["2024-10-29",758,762,745,753],["2024-10-30",751,764,740,749],["2024-10-31",745,765,735,757],["2024-11-01",765,802,750,794],["2024-11-04",825,826,779,787],["2024-11-05",786,795,775,778],["2024-11-06",781,795,765,779],["2024-11-07",777,782,750,757],["2024-11-08",760,774,750,755],["2024-11-11",755,759,728,733],["2024-11-12",733,735,699,699],["2024-11-13",699,701,663,663],["2024-11-14",663,677,661,667],["2024-11-15",660,733,653,730],["2024-11-18",792,930,751,757],["2024-11-19",750,766,726,745],["2024-11-20",728,752,728,730],["2024-11-21",731,748,704,714],["2024-11-22",714,722,687,695],["2024-11-25",702,719,698,719],["2024-11-26",718,719,703,707],["2024-11-27",707,717,700,710],["2024-11-28",711,715,703,708],["2024-11-29",708,711,697,700],["2024-12-02",695,701,677,677],["2024-12-03",671,691,671,687],["2024-12-04",676,769,666,699],["2024-12-05",699,759,699,731],["2024-12-06",727,737,707,731],["2024-12-09",741,741,681,712],["2024-12-10",694,765,694,748],["2024-12-11",779,830,753,830],["2024-12-12",878,924,802,802],["2024-12-13",806,838,788,834],["2024-12-16",846,910,831,834],["2024-12-17",826,833,811,828],["2024-12-18",824,838,820,838],["2024-12-19",825,846,820,832],["2024-12-20",832,839,780,789],["2024-12-23",789,796,772,776],["2024-12-24",776,789,768,768],["2024-12-26",768,780,735,735],["2024-12-27",727,743,715,725],["2024-12-30",724,745,700,735],["2025-01-02",726,771,726,766],["2025-01-03",766,793,756,790],["2025-01-06",790,795,781,783],["2025-01-07",783,793,777,780],["2025-01-08",780,792,774,791],["2025-01-09",791,795,771,775],["2025-01-10",776,793,766,785],["2025-01-13",785,790,771,784],["2025-01-14",788,800,776,800],["2025-01-15",799,804,783,789],["2025-01-16",782,800,782,793],["2025-01-17",797,802,790,797],["2025-01-20",793,808,789,800],["2025-01-21",791,799,777,782],["2025-01-22",782,788,770,775],["2025-01-23",775,779,753,767],["2025-01-24",763,770,755,759],["2025-01-31",759,761,730,745],["2025-02-03",738,738,697,704],["2025-02-04",708,722,708,715],["2025-02-05",721,727,716,725],["2025-02-06",729,753,722,746],["2025-02-07",746,760,729,753],["2025-02-10",751,766,749,763],["2025-02-11",763,766,741,741],["2025-02-12",750,754,744,752],["2025-02-13",756,770,755,766],["2025-02-14",770,770,756,759],["2025-02-17",753,765,751,756],["2025-02-18",760,764,754,759]];
 const bars=packed.map(([t,o,h,l,c])=>({t,o,h,l,c}));
 const seed=makeMiniCloudSeed(bars.slice(0,-1),'2025-02-17',756);
 const points=miniCloudPoints(seed,bars.slice(-3).map((b,i)=>({...b,offset:i-1})),'2025-02-17',756);
 assert.deepEqual(points.map(p=>[p.day,p.upper,p.lower]),[['2025-02-14',791.5,782.25],['2025-02-17',791.5,771.5],['2025-02-18',791.5,771.25]]);
});

test('G127 EMA224 uses archived full-history seed, rejects old records, mismatches and gaps',async()=>{
 const {makeMiniEmaSeed,miniEmaPoints}=await import('../web/src/mini-ema224.ts');
 let ema=100;
 const bars=Array.from({length:350},(_,i)=>{
  const c=100+i;ema=i?ema+2/225*(c-ema):c;
  return {t:new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10),o:c,h:c+1,l:c-1,c,...(i>=223?{ema224_v1:[ema,i+1]}:{})};
 });
 const i=340,d=bars[i].t,base=bars[i].c,raw=bars.slice(i-179,i+1),visible=bars.slice(i-10,i+6).map((b,j)=>({...b,offset:j-10}));
 const seed=makeMiniEmaSeed(raw,d,base),points=miniEmaPoints(seed,visible,d,base);
 assert.equal(points.length,16);
 for(const p of points){assert.equal(p.history,i+p.offset+1);assert.ok(Math.abs(p.price-bars[i+p.offset].ema224_v1[0])<1e-8);}
 assert.equal(makeMiniEmaSeed(raw.map(({ema224_v1,...b})=>b),d,base),null);
 assert.equal(makeMiniEmaSeed(raw.map((b,j)=>j===179?{...b,ema224_v1:[b.ema224_v1[0]+1,b.ema224_v1[1]]}:b),d,base),null);
 assert.equal(miniEmaPoints(seed,visible.map(b=>b.offset===0?{...b,o:b.o+1}:b),d,base).length,0);
 assert.equal(miniEmaPoints(seed,visible.filter(b=>b.offset!==2),d,base).at(-1).offset,1);
 assert.equal(miniEmaPoints(seed,visible,d,base+1).length,0);
 assert.equal(miniEmaPoints(seed,visible.map(b=>b.offset===2?{...b,o:b.o*2,h:b.h*2,l:b.l*2,c:b.c*2}:b),d,base).at(-1).offset,1);
});

test('G142 latest observation occupies the next visual slot, preserves actual missing slots and never adds fake OHLC',()=>{
 const qday=dates[15],q={day,latest_day:qday,latest_price:125,latest_source:'KIS_TURSO_SNAPSHOT',latest_at:qday+'T02:30:00Z',latest_market:'J'};
 const ordinary=observedCandleWindow(day,base,today,prior,path(4),q);
 assert.equal(ordinary.marker.x-ordinary.candles.at(-1).x,21);assert.equal(ordinary.marker.x-ordinary.boundary,10.5);assert.equal(ordinary.marker.detached,true);assert.equal(ordinary.marker.provisional,null);
 const missing=observedCandleWindow(day,base,today,prior,path(4,[4]),q);
 assert.equal(missing.missing,1);assert.equal(missing.marker.x-missing.candles.at(-1).x,42);
 const days=dates.slice(0,15),repeat={basis:'AUDITED_REPEAT_SESSIONS',start:days[0],end:days.at(-1),days,bars:bars.slice(0,15),hits:[0,10].map(i=>({day:dates[i],price:bars[i].c,signals:['BB20']}))};
 const p=observedCandleWindow(day,base,today,prior,path(4),q,repeat),step=p.candles[1].x-p.candles[0].x;
 assert.equal(p.candles.length,15);assert.ok(Math.abs(p.marker.x-p.candles.at(-1).x-step)<1e-9);assert.ok(p.marker.x<p.viewWidth);assert.equal(p.marker.detached,true);
});


import {validatedContext,contextComparison,displayComparisonLines} from '../web/src/mini-chart-context.ts';
const g151Dates=Array.from({length:130},(_,i)=>new Date(Date.UTC(2026,6,1+i)).toISOString().slice(0,10));
const g151Bars=g151Dates.map((t,i)=>({t,o:1000+i,h:1002+i,l:998+i,c:1000+i}));
const g151Day=g151Dates[105],g151Base=g151Bars[105].c,g151Today=g151Dates.at(-1);
const g151Context={basis:'AUDITED_CONTEXT_V1',day:g151Day,days:g151Dates.slice(0,106),bars:g151Bars.slice(0,106)};
const g151Path=n=>({basis:'AUDITED_STORED_SESSIONS',days:g151Dates.slice(105,106+n),bars:g151Bars.slice(105,106+n)});
test('G151 thirty stored sessions: 20+1+9, replace unavailable future slots with earlier bars',()=>{
 for(const n of [0,2,5,9,10]){
  const p=observedCandleWindow(g151Day,g151Base,g151Today,[],g151Path(n),undefined,undefined,[],g151Context);
  assert.equal(p.extended,true);assert.equal(p.candles.length,30);assert.equal(p.before,29-Math.min(n,9));assert.equal(p.after,Math.min(n,9));
  assert.equal(p.candles.find(b=>b.offset===0).c,g151Base);assert.equal(p.missing,0);
  assert.ok(p.bodyWidth<9);assert.ok(p.candles.every(b=>b.x>=0&&b.x<p.viewWidth));
 }
 const p=observedCandleWindow(g151Day,g151Base,g151Today,[],null,undefined,undefined,[],g151Context);
 assert.equal(p.before,29);assert.equal(p.candles.length,30);
});
test('G151 missing slots, exact anchor and conflicting archive remain distinct',()=>{
 const missing={...g151Context,bars:g151Context.bars.filter(b=>b.t!==g151Dates[100])};
 const p=observedCandleWindow(g151Day,g151Base,g151Today,[],g151Path(5),undefined,undefined,[],missing);
 assert.equal(p.extended,true);assert.equal(p.candles.length,29);assert.equal(p.missing,1);assert.ok(!p.candles.some(b=>b.offset===-5));
 assert.equal(validatedContext(g151Context,g151Day,g151Base+1),null);
 const invalid={...g151Context,days:[...g151Context.days,g151Today]};
 assert.equal(validatedContext(invalid,g151Day,g151Base),null);
 const prior=g151Bars.slice(95,106).map(b=>({...b}));prior[5].h+=1;
 assert.equal(observedCandleWindow(g151Day,g151Base,g151Today,prior,g151Path(5),undefined,undefined,[],g151Context).extended,false);
 assert.ok(contextComparison(missing,p.candles).every(x=>x.upper===null&&x.b20===null));
});
test('G151 shifted B20/B30 and 9/26/52 cloud use exact historical windows; later prices cannot alter earlier values',()=>{
 const first=g151Dates[76],p=displayComparisonLines(g151Bars,[first])[0];
 assert.ok(Math.abs(p.b20-(1040.5+2*Math.sqrt(399/12)))<1e-9);
 assert.ok(Math.abs(p.b30-(1035.5+2*Math.sqrt(899/12)))<1e-9);
 assert.equal(p.upper,1042.75);assert.equal(p.lower,1025.5);assert.equal(p.mid,1034.125);
 const changed=g151Bars.map((b,i)=>i>=77?{...b,o:b.o+50,h:b.h+50,l:b.l+50,c:b.c+50}:b);
 assert.deepEqual(displayComparisonLines(changed,[first]),[p]);
 const plot=observedCandleWindow(g151Day,g151Base,g151Today,[],g151Path(9),undefined,undefined,[],g151Context);
 const full=contextComparison(g151Context,plot.candles);assert.equal(full.length,30);assert.ok(full.every(b=>b.upper!==null&&b.b20!==null&&b.b30!==null));
});

import {historicalMiniData} from '../web/src/historical-mini-chart.ts';
test('historical shared mini chart preserves full 20-session outcome without live marker or future data',()=>{
 const all=Array.from({length:130},(_,i)=>({day:new Date(Date.UTC(2026,6,1+i)).toISOString().slice(0,10),open:1000+i,high:1002+i,low:998+i,close:1000+i}));
 const start=105,h=20,period=all.slice(start,start+h+1),row={code:'000001',day:period[0].day,close:period[0].close,end_day:period.at(-1).day,end_close:period.at(-1).close,path:period};
 const mini=x=>({t:x.day,o:x.open,h:x.high,l:x.low,c:x.close});
 const ctx={basis:'AUDITED_CONTEXT_V1',day:row.day,days:all.slice(0,start+1).map(x=>x.day),bars:all.slice(0,start+1).map(mini)};
 const data=historicalMiniData(row,h,ctx);
 assert.ok(data?.chart_context_v1);assert.equal(data.latest_price,null);
 const plot=observedCandleWindow(row.day,row.close,row.end_day,undefined,data.mini_path,{...data,latest_day:row.end_day,latest_price:row.end_close,latest_source:'KRX_VERIFIED_EOD_CLOSE'},undefined,[],data.chart_context_v1,true);
 assert.equal(plot.before,9);assert.equal(plot.after,20);assert.equal(plot.candles.length,30);assert.equal(plot.lastDay,row.end_day);assert.equal(plot.marker,null);assert.ok(plot.candles.every(x=>x.x<=plot.viewWidth));
 const short=observedCandleWindow(row.day,row.close,row.end_day,undefined,data.mini_path,undefined,undefined,[],null,true);
 assert.equal(short.after,20);assert.equal(short.candles.length,21);assert.ok(short.candles.at(-1).x<short.viewWidth);
 assert.equal(historicalMiniData({...row,end_close:row.end_close+1},h),null);
 assert.equal(historicalMiniData({...row,path:null},h),null);
 assert.equal(historicalMiniData(row,5),null);
 const wrong={...ctx,bars:ctx.bars.map((b,i)=>i===start?{...b,o:b.o+1}:b)};
 assert.equal(historicalMiniData(row,h,wrong).chart_context_v1,null);
 const future={...ctx,days:[...ctx.days,all[start+1].day],bars:[...ctx.bars,mini(all[start+1])]};
 assert.equal(historicalMiniData(row,h,future).chart_context_v1,null);
});

import {DatabaseSync} from 'node:sqlite';
import {readHistoricalFollowup} from '../worker/src/private-ai-followup.ts';
import {historicalDisplayBars} from '../web/src/historical-mini-chart.ts';
const followBars=Array.from({length:24},(_,i)=>({day:new Date(Date.UTC(2026,10,1+i)).toISOString().slice(0,10),open:100+i,high:105+i,low:98+i,close:102+i}));
const followCase=(h=5,code='000001',start=0)=>{const path=followBars.slice(start,start+h+1);return {code,market:'KOSPI',day:path[0].day,close:path[0].close,end_day:path.at(-1).day,end_close:path.at(-1).close,path}};
function followDb(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec('CREATE TABLE blue_eod_ingest_audit_v1(trade_day TEXT PRIMARY KEY,row_count INTEGER); CREATE TABLE blue_eod_daily_v1(trade_day TEXT,code TEXT,market TEXT,open INTEGER,high INTEGER,low INTEGER,close INTEGER,PRIMARY KEY(trade_day,code));');
 const insert=sql.prepare('INSERT INTO blue_eod_daily_v1 VALUES(?,?,?,?,?,?,?)'),audit=sql.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES(?,?)');
 for(const b of followBars){audit.run(b.day,2000);for(let i=1;i<=20;i++)insert.run(b.day,String(i).padStart(6,'0'),'KOSPI',b.open,b.high,b.low,b.close);}
 let calls=0,returns=0;const db={execute:async({sql:s,args})=>{calls++;const rows=sql.prepare(s).all(...args);returns=rows.length;return {rows}}};
 return {sql,db,calls:()=>calls,returns:()=>returns};
}
test('5-session case: one audited page read, D+15 cap, immutable study and actual historical rendering',async t=>{
 const x=followDb(t),rows=Array.from({length:20},(_,i)=>followCase(5,String(i+1).padStart(6,'0'))),first=rows[0],original=JSON.stringify(rows);
 const f=await readHistoricalFollowup(x.db,rows,5,followBars.at(-1).day);
 assert.equal(x.calls(),1);assert.equal(x.returns(),320);assert.equal(f.size,20);assert.equal(JSON.stringify(rows),original);
 const extension=f.get(first.code+':'+first.day);
 assert.deepEqual(extension.bars,followBars.slice(6,16));
 const row={...first,followup:extension};
 const bars=historicalDisplayBars(row,5),data=historicalMiniData(row,5);
 assert.deepEqual(bars,followBars.slice(0,16));assert.equal(row.end_close,followBars[5].close);assert.equal(row.path.length,6);
 const plot=observedCandleWindow(row.day,row.close,bars.at(-1).day,undefined,data.mini_path,{...data,latest_day:followBars[23].day,latest_price:999,latest_source:'KRX_VERIFIED_EOD_CLOSE'},undefined,[],null,true);
 assert.equal(plot.after,15);assert.equal(plot.candles.length,16);assert.equal(plot.lastDay,followBars[15].day);assert.equal(plot.marker,null);
 assert.ok(plot.candles.every(b=>b.x<plot.viewWidth));
});
test('partial followup ends at last available audited slot and never reads after cutoff',async t=>{
 const x=followDb(t),r=followCase(),key=r.code+':'+r.day;
 const a=await readHistoricalFollowup(x.db,[r],5,followBars[9].day);
 assert.deepEqual(a.get(key).bars,followBars.slice(6,10));
 x.sql.prepare('DELETE FROM blue_eod_daily_v1 WHERE code=? AND trade_day=?').run(r.code,followBars[8].day);
 const b=await readHistoricalFollowup(x.db,[r],5,followBars[23].day);
 assert.deepEqual(b.get(key).bars,followBars.slice(6,8)); // do not jump over missing symbol candle
 x.sql.prepare('UPDATE blue_eod_ingest_audit_v1 SET row_count=100 WHERE trade_day=?').run(followBars[7].day);
 assert.deepEqual((await readHistoricalFollowup(x.db,[r],5,followBars[23].day)).get(key).bars,followBars.slice(6,7)); // known insufficient audit cannot be skipped
});
test('reject altered study OHLC, shifted audit slots, invalid market, jump and unavailable path',async t=>{
 const x=followDb(t),r=followCase(),key=r.code+':'+r.day;
 x.sql.prepare('UPDATE blue_eod_daily_v1 SET high=high+1 WHERE code=? AND trade_day=?').run(r.code,followBars[2].day);
 assert.equal((await readHistoricalFollowup(x.db,[r],5,followBars[23].day)).size,0);
 x.sql.prepare('UPDATE blue_eod_daily_v1 SET high=high-1 WHERE code=? AND trade_day=?').run(r.code,followBars[2].day);
 x.sql.prepare('UPDATE blue_eod_ingest_audit_v1 SET row_count=100 WHERE trade_day=?').run(followBars[2].day);
 assert.equal((await readHistoricalFollowup(x.db,[r],5,followBars[23].day)).size,0);
 x.sql.prepare('UPDATE blue_eod_ingest_audit_v1 SET row_count=2000 WHERE trade_day=?').run(followBars[2].day);
 x.sql.prepare("UPDATE blue_eod_daily_v1 SET market='KOSDAQ' WHERE code=? AND trade_day=?").run(r.code,followBars[8].day);
 assert.deepEqual((await readHistoricalFollowup(x.db,[r],5,followBars[23].day)).get(key).bars,followBars.slice(6,8));
 x.sql.prepare("UPDATE blue_eod_daily_v1 SET market='KOSPI',open=500,high=510 WHERE code=? AND trade_day=?").run(r.code,followBars[8].day);
 assert.deepEqual((await readHistoricalFollowup(x.db,[r],5,followBars[23].day)).get(key).bars,followBars.slice(6,8));
 const before=x.calls();
 assert.equal((await readHistoricalFollowup(x.db,[{...r,path:null}],5)).size,0);
 assert.equal((await readHistoricalFollowup(x.db,[followCase(20)],20)).size,0);
 assert.equal(x.calls(),before);
});
test('frontend discards malformed, excessive or conflicting followup while preserving original historical chart',()=>{
 const row=followCase(),valid={basis:'AUDITED_POST_STUDY_V1',study_end_day:row.end_day,study_end_close:row.end_close,bars:followBars.slice(6,16)};
 for(const f of [null,{...valid,study_end_close:99},{...valid,bars:followBars.slice(6,17)},{...valid,bars:[row.path.at(-1),...valid.bars.slice(1)]},{...valid,bars:[{...valid.bars[0],open:900},...valid.bars.slice(1)]},{...valid,bars:[null]}]){
  assert.deepEqual(historicalDisplayBars({...row,followup:f},5),row.path);
 }
 assert.deepEqual(historicalDisplayBars({...followCase(20),followup:valid},20),followCase(20).path);
});
