/** Absolute nominal price research: no new filters, writes or orders. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {bundle} from './direction-research.mjs';
import {loadDays} from './pre-discovery-path.mjs';
import {outcome,history} from './structural-stop-reentry.mjs';
const ROOT='output/direction/public';
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b.length?(b[(b.length-1)>>1]+b[b.length>>1])/2:null};
const priceBand=x=>x<=1000?'LE1000':x<=3000?'1000_3000':x<=5000?'3000_5000':x<=10000?'5000_10000':x<=30000?'10000_30000':x<=100000?'30000_100000':'GT100000';
const amountBand=x=>x===null?'UNKNOWN':x<1e8?'LT1EOK':x<5e8?'1_5EOK':x<1e9?'5_10EOK':x<5e9?'10_50EOK':x<2e10?'50_200EOK':'GE200EOK';
const volBand=x=>x===null?'UNKNOWN':x<10?'LT10':x<20?'10_20':x<40?'20_40':'GE40';
const pct=(a,b)=>100*(a/b-1);
function stats(a){
 const n=a.length, count=f=>a.filter(f).length, rate=k=>n?100*k/n:null;
 const hit=count(x=>x.result.hit15),down=count(x=>x.result.down10),profit=count(x=>x.result.return_pct>0);
 return {n,stocks:new Set(a.map(x=>x.code)).size,dates:new Set(a.map(x=>x.day)).size,hit15:hit,hit15_pct:rate(hit),down10:down,down10_pct:rate(down),profit,profit_pct:rate(profit),mean:mean(a.map(x=>x.result.return_pct)),median:median(a.map(x=>x.result.return_pct)),median_amount_eok:median(a.map(x=>x.amount/1e8)),median_prior_amount_eok:median(a.filter(x=>x.priorAmount!==null).map(x=>x.priorAmount/1e8))};
}
function match(a,fields){
 const map=new Map();let unknown=0;
 for(const x of a){if(fields.some(f=>x[f]===null||x[f]==='UNKNOWN')){unknown++;continue}const k=JSON.stringify(fields.map(f=>x[f]));if(!map.has(k))map.set(k,[[],[]]);map.get(k)[x.low?0:1].push(x)}
 const strata=[];let total=0,delta=0,hit=0,down=0;
 for(const [key,[l,r]] of map){if(!l.length||!r.length)continue;const weight=Math.min(l.length,r.length),ls=stats(l),rs=stats(r);total+=weight;delta+=weight*(ls.mean-rs.mean);hit+=weight*(ls.hit15_pct-rs.hit15_pct);down+=weight*(ls.down10_pct-rs.down10_pct);strata.push({key:JSON.parse(key),weight,low:ls,high:rs})}
 return {fields,unknown,strata_count:strata.length,weight:total,low_n:strata.reduce((n,x)=>n+x.low.n,0),high_n:strata.reduce((n,x)=>n+x.high.n,0),mean_delta_low_minus_high:total?delta/total:null,hit15_delta_pp:total?hit/total:null,down10_delta_pp:total?down/total:null,strata};
}
function group(a,field){const map=new Map();for(const x of a){const k=x[field];if(!map.has(k))map.set(k,[]);map.get(k).push(x)}return [...map.entries()].map(([value,x])=>({value,...stats(x)}))}
function test(){
 assert.equal(priceBand(10000),'5000_10000');assert.equal(priceBand(10001),'10000_30000');
 assert.equal(amountBand(null),'UNKNOWN');assert.equal(volBand(null),'UNKNOWN');
 const x={day:'d',code:'a',market:'KOSPI',low:true,amount:100,priorAmount:100,liquidity:'x',volatility:'y',result:{return_pct:1,hit15:true,down10:false}},y={...x,code:'b',low:false,result:{return_pct:3,hit15:false,down10:true}};
 assert.equal(stats([x,y]).mean,2);assert.equal(stats([x,y]).hit15_pct,50);assert.equal(match([x,y],['day','market','liquidity','volatility']).mean_delta_low_minus_high,-2);
 assert.equal(match([x,{...y,liquidity:'UNKNOWN'}],['liquidity']).weight,0);assert.equal(match([x,{...y,day:'e'}],['day']).weight,0);
 assert.equal(stats([]).mean,null);console.log('BLUE_PRICE_BAND_TESTS 10');
}
async function run(){
 const b=await bundle(),all=await loadDays(b),at=(d,c)=>all.get(d)?.get(c),cal=b.calendar;
 assert.equal(new Set(b.events.map(e=>e.day+'|'+e.code)).size,b.events.length);
 const input=b.events.map(e=>{
  const v=at(e.day,e.code),i=cal.indexOf(e.day);assert(v&&v.market===e.market&&i>=0);
  const p=history(e,cal,at,i-1,20),pa=p?mean(p.map(x=>x.amount)):null,vol=p?pct(Math.max(...p.map(x=>x.high)),Math.min(...p.map(x=>x.low))):null;
  return {...e,close:v.close,amount:v.amount,priorAmount:pa,priorRange:vol,low:v.close<=10000,band:priceBand(v.close),liquidity:amountBand(pa),signalLiquidity:amountBand(v.amount),volatility:volBand(vol),binary:v.close<=10000?'LE10000':'GT10000'};
 });
 let parity=0;const rows=[],coverage=[];
 for(const period of ['EARLY','LATE'])for(const h of [3,5,10,20]){
  const source=input.filter(e=>e.period===period),a=source.filter(e=>e.results[h]?.complete).map(e=>{outcome(e,h,cal,at);parity++;return {...e,result:e.results[h]}});
  coverage.push({period,horizon:h,total:source.length,mature:a.length,unknown:source.length-a.length,low_total:source.filter(x=>x.low).length,low_mature:a.filter(x=>x.low).length});
  if(!a.length)continue;
  const patterns=['ALL',...new Set(a.flatMap(e=>e.signalNames))];
  for(const pattern of patterns){
   const g=a.filter(e=>pattern==='ALL'||e.signalNames.includes(pattern));
   const cross={};for(const f of ['liquidity','signalLiquidity','volatility'])cross[f]=[...new Set(g.map(e=>e[f]))].map(value=>({value,groups:group(g.filter(e=>e[f]===value),'binary')}));
   rows.push({period,horizon:h,pattern,baseline:stats(g),binary:group(g,'binary'),price_bands:group(g,'band'),cross,
    matched:[match(g,['day','market']),match(g,['day','market','liquidity']),match(g,['day','market','liquidity','volatility']),match(g,['code'])]});
  }
 }
 // Aggregates only, no raw private data published. Group by existing signal memberships, not new search rules.
 const report={schema:'BLUE_PRICE_BAND_AUDIT_V1',source_events:b.events.length,source_digest:createHash('sha256').update(JSON.stringify(b)).digest('hex'),cutoff:b.cutoff,coverage,parity,rows,writes:0,limits:['Nominal unadjusted price at signal-day close, <=10000 includes exactly 10000. Existing reconstructed scanner events, not live discoveries. Same-day duplicate signals counted once in ALL, individual patterns overlap.','Mature next-open to H close; no execution costs. Same-market/date/preceding 20-session mean amount and range matching is exploratory, not causal. Missing or discontinuous prior history UNKNOWN. No market-cap or spread adjustment.','Within-code comparisons only where price groups overlap, different dates/market conditions may remain. No new filter, no optimization or deployment. Independent validation needed.']};
 await mkdir(ROOT,{recursive:true});await writeFile(ROOT+'/PRICE_BAND.json',JSON.stringify(report));console.log('BLUE_PRICE_BAND_AUDIT',JSON.stringify({events:b.events.length,parity,coverage,rows:rows.length,writes:0}));
}
if(process.argv.includes('--test'))test();else run().catch(e=>{console.error('BLUE_PRICE_BAND_FAILED',e.name,e.code??'');process.exitCode=1});
