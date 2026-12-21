import test from 'node:test';
import assert from 'node:assert/strict';
import {wickContext,observeWickWave,wickOutcome,supportStructure} from '../web/src/post-peak-wick.ts';
import {wickQuery,readPostPeakWick,InvalidWickQuery} from '../worker/src/turso-post-peak-wick.ts';
import {w03Lines} from '../web/src/w03-research.ts';
import {allowedGatewayRequest,WEB_ORIGIN} from '../worker/src/gateway-policy.mjs';
const dayAt=i=>new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10);
const bar=(i,o,h,l,c,amount=100)=>({t:dayAt(i),o,h,l,c,amount,v:100});
test('mixed repeat, monetary turnover and missing data separately',()=>{
 const a=[bar(0,100,106,99,105),bar(1,100,106,99,105),bar(2,100,106,99,105)];
 const p=[bar(3,100,112,100,102,200),bar(4,100,102,88,102,200),bar(5,100,112,88,102,200),bar(6,100,105,100,105,50),bar(7,100,105,100,105,50)];
 const x=wickContext(a,p,true);assert.equal(x.count,3);assert.equal(x.repeat,true);assert.equal(x.up,2);assert.equal(x.down,2);assert.equal(x.amount_ratio,2);assert.equal(x.wick_amount_ratio,4);assert.equal(x.support_fail,true);
 assert.equal(wickContext(a,p.slice(0,4),true).repeat,null);
 assert.equal(wickContext(a,p,false).repeat,null);
 assert.equal(wickContext(a,p.map(b=>({...b,amount:0})),true).amount_ratio,null);
 assert.equal(wickContext(a,p.map((b,i)=>bar(i,100,112,100,102)),true).repeat,false);
});
test('first wave, only pre-signal bars, D0 amount irrelevant, earlier touch invalidates',()=>{
 const pre=Array.from({length:225},(_,i)=>bar(i,94,97,93,95));
 const b=[...pre,bar(225,101,107,101,105),bar(226,110,122,109,120),
   bar(227,110,118,104,111),bar(228,108,120,104,109),bar(229,109,119,102,108),
   bar(230,107,117,102,108),bar(231,106,115,102,107),bar(232,103,105,99,102)];
 const lines={blue:b.map(()=>100),green:b.map(()=>90),old:b.map(()=>99)};
 const r=observeWickWave(b,lines);assert.equal(r.status,'OBSERVED');assert.equal(r.context.repeat,true);assert.equal(r.context.n,5);assert.equal(r.cross_day,dayAt(225));assert.equal(r.peak_day,dayAt(226));
 const altered=b.map((v,i)=>i===232?{...v,amount:9999}:v);assert.deepEqual(observeWickWave(altered,lines),r);
 const touch=b.map((v,i)=>i===230?{...v,l:99}:v);assert.equal(observeWickWave(touch,lines).reason,'EARLIER_TOUCH_OR_BREAK');
 assert.equal(observeWickWave(b.slice(0,-1),{blue:lines.blue.slice(0,-1),green:lines.green.slice(0,-1),old:lines.old.slice(0,-1)}).status,'NOT_MATCH');
});
test('stored mature outcome separated; gaps censor instead of fill',()=>{
 const dates=Array.from({length:5},(_,i)=>dayAt(i+1));const rows=dates.map((d,i)=>bar(i+1,100,120,90,110));
 const r=wickOutcome(dates,rows,100);assert.equal(r.horizons[1].complete,true);assert.ok(Math.abs(r.horizons[1].ret-9.7)<1e-9);assert.equal(r.horizons[2].complete,false);
 assert.equal(wickOutcome(dates,rows.filter((_,i)=>i!==1),100).observed,1);
});
test('strict query and authenticated gateway GET only',()=>{
 const p=new URLSearchParams({day:'2026-12-02',code:'016580',close:'10740'});
 assert.equal(wickQuery(p,'2026-12-20').code,'016580');
 for(const s of ['day=2026-12-31&code=016580&close=10740','day=2026-12-02&code=016580&close=10740&code=016580','day=2026-12-02&code=016580&close=10740&x=2'])assert.throws(()=>wickQuery(new URLSearchParams(s),'2026-12-20'),InvalidWickQuery);
 assert.equal(allowedGatewayRequest(new Request(WEB_ORIGIN+'/api/research/post-peak-wick?'+p)),true);
 assert.equal(allowedGatewayRequest(new Request(WEB_ORIGIN+'/api/research/post-peak-wick',{method:'POST',headers:{Origin:WEB_ORIGIN}})),false);
});
test('one-symbol audited read: no writes, mismatch and missing history fail closed',async()=>{
 const data=Array.from({length:250},(_,i)=>bar(i,100+i%3,105+i%3,98+i%3,101+i%3,10000));
 const lines=w03Lines(data),day=data.at(-1).t,close=data.at(-1).c,code='000001',proof='a'.repeat(64),source='b'.repeat(64);
 const bars=data.slice(-11).map((b,i)=>{const j=data.length-11+i;return {...b,blue:lines.blue[j],green:lines.green[j],legacy:lines.old[j],active:b.l>lines.green[j],ripe:b.c>lines.blue[j],short:false,narrow:false,doji:false,quiet:false}});
 const raw=JSON.stringify({day,code,close,history_start:data[0].t,bars,candidate:1});
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join('');
 const anchor={close_price:close,close,market:'KOSPI',row_sha256:digest,payload_json:raw,overlay_sha256:proof,source_day_sha256:source,amount:10000};
 const audit=data.map(b=>({trade_day:b.t,row_count:2000,day_sha256:source}));
 const hist=data.map(b=>({code,market:'KOSPI',trade_day:b.t,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v,amount:b.amount}));
 let writes=0;const client=(missing=false,wrong=false)=>({execute:async input=>{
  const sql=typeof input==='string'?input:input.sql;
  if(!/^\s*SELECT/i.test(sql)){writes++;throw Error('WRITE')}
  if(sql.includes('sqlite_master'))return {rows:[{},{}]};
  if(sql.includes(' AS actual'))return {rows:[{version:'G80_OVERLAY_V1',row_count:1,actual:1,candidate_count:1,hits:1,observed:2000,eod_count:2000,source_day_sha256:source,day_sha256:source}]};
  if(sql.includes('o.close_price,o.row_sha256'))return {rows:[wrong?{...anchor,close:close+1}:anchor]};
  if(sql.includes('trade_day>=?'))return {rows:audit};
  if(sql.includes('trade_day IN'))return {rows:missing?hist.slice(1):hist};
  if(sql.includes('trade_day>?'))return {rows:[]};
  throw Error('unmapped '+sql);
 }});
 const p=new URLSearchParams({code,day,close:String(close)});
 const good=await readPostPeakWick(client(),p,day);assert.equal(good.status,'NOT_MATCH');assert.ok(good.proof.history_sha256);
 assert.equal((await readPostPeakWick(client(true),p,day)).reason,'HISTORY_INCOMPLETE');
 assert.equal((await readPostPeakWick(client(false,true),p,day)).reason,'ANCHOR_MISMATCH');
 assert.equal(writes,0);
});
test('verified suffix can prove visible first wave without guessing long history; unseen cross unknown',()=>{
 const b=[bar(0,94,97,93,95),bar(1,101,107,101,105),bar(2,110,122,109,120),
   bar(3,110,118,104,111),bar(4,108,120,104,109),bar(5,109,119,102,108),
   bar(6,107,117,102,108),bar(7,106,115,102,107),bar(8,103,105,99,102)];
 const lines={blue:b.map(()=>100),green:b.map(()=>90),old:b.map(()=>99)};
 assert.equal(observeWickWave(b,lines).reason,'HISTORY_INVALID');
 const r=observeWickWave(b,lines,true);assert.equal(r.status,'OBSERVED');assert.equal(r.context.repeat,true);
 assert.equal(observeWickWave(b.slice(1),{blue:lines.blue.slice(1),green:lines.green.slice(1),old:lines.old.slice(1)},true).reason,'CROSS_OUTSIDE_VERIFIED_SUFFIX');
});
import {verifiedWickSuffix} from '../worker/src/g80-wick-suffix.ts';
test('same-seed authenticated overlapping G80 receipts and audited amounts; conflicting windows not joined',async()=>{
 const data=Array.from({length:16},(_,i)=>bar(i,100,110,99,105,10000));
 const code='000001',source='b'.repeat(64),proof='a'.repeat(64);
 const receipts=[];
 for(let j=10;j<data.length;j++){
  const bars=data.slice(j-10,j+1).map(b=>({...b,blue:100,green:90,legacy:99,active:true,ripe:true,short:false,narrow:false,doji:false,quiet:false}));
  const raw=JSON.stringify({day:data[j].t,code,close:105,history_start:'2024-01-02',bars});
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join('');
  receipts.unshift({trade_day:data[j].t,close_price:105,payload_json:raw,row_sha256:digest,overlay_sha256:proof,source_day_sha256:source,day_sha256:source,row_count:2000,observed:2000,version:'G80_OVERLAY_V1'});
 }
 const hist=data.map(b=>({code,market:'KOSPI',trade_day:b.t,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v,amount:b.amount,row_count:2000,day_sha256:source}));
 const client=(rr,hh)=>({execute:async input=>{
  assert.match(input.sql,/^SELECT/);
  if(input.sql.includes('FROM blue_g80_overlay_v1'))return {rows:rr};
  assert.match(input.sql,/FROM blue_eod_daily_v1/);return {rows:hh};
 }});
 const anchor=receipts[0],o=JSON.parse(anchor.payload_json);
 const call=(rr,hh)=>verifiedWickSuffix(client(rr,hh),code,data.at(-1).t,'KOSPI',anchor,o);
 assert.equal((await call(receipts,hist)).bars.length,16);
 assert.equal((await call(receipts,hist.slice(3))).bars.length,13);
 const r=receipts.map(x=>({...x}));r[1].row_sha256='f'.repeat(64);
 assert.equal((await call(r,hist)).bars.length,11);
 assert.equal(await call(receipts,hist.slice(0,-1)),null);
});


test('structural support depth, duration, recovery, low vs close and short window',()=>{
 const a=[bar(0,100,105,96,100),bar(1,110,122,108,120)];
 const p=[bar(2,100,105,96,99),bar(3,99,100,97,98),bar(4,103,105,95,103),bar(5,98,99,94,95),bar(6,100,105,99,100)];
 const m=supportStructure(a,p,true);
 assert.equal(m.breakout_close,100);assert.equal(m.breakout_low,96);assert.equal(m.peak_close,120);
 assert.equal(m.depth_pct,5);assert.equal(m.intraday_depth_pct,6);assert.equal(m.below_count,3);assert.equal(m.longest_below,2);
 assert.equal(m.recovered,true);assert.equal(m.last_below,false);assert.equal(m.breakout_low_broken,true);assert.equal(m.giveback_pct,125);
 assert.equal(supportStructure(a,p.slice(0,4),true),null);assert.equal(supportStructure(a,p,false),null);
 const touch=supportStructure(a,Array.from({length:5},(_,i)=>bar(i+2,100,105,95,100)),true);
 assert.equal(touch.intraday_only,true);assert.equal(touch.depth_pct,0);assert.equal(touch.breakout_low_broken,false);
});
test('result-card observer is explicit read-only opt-in with no provisional branch and no rank/filter coupling',async()=>{
 const {readFileSync}=await import('node:fs');
 const main=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 const ui=readFileSync(new URL('../web/src/PostPeakWickObservation.tsx',import.meta.url),'utf8');
 assert.equal((main.match(/\{supportCard\(r\)\}/g)||[]).length,2);
 assert.ok(main.includes("patternBackend==='turso'&&!r.provisional&&typeof r.close_price==='number'&&Number.isSafeInteger(r.close_price)"));
 assert.ok(ui.includes('if(!request)return;'));assert.ok(ui.includes("credentials:'include',cache:'no-store'"));
 assert.ok(ui.includes("support.last_below?'종가 하회 유지':'종가 회복'"));assert.ok(ui.includes('조건 제외·손절 아님'));
});
