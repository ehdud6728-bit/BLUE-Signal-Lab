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
 assert.match(source,/<text x=\{label\.x\} y=\{label\.row===0\?126:138\} textAnchor="middle"/);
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
