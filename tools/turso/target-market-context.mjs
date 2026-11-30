/** Read-only market context of fixed discovery cohorts. Separate +15% next-open benchmark. */
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadSnapshots} from './global-corrected-high15-replay.mjs';
import {validateEodRange} from './eod-range-import.mjs';
import {evaluate} from './price-structure-10-20.mjs';
import {summarizeDynamic,dynamicSelfTest} from './post-target-dynamic-exit.mjs';
import {packedGroup,publishResearchBundle,SCHEMA as CACHE_SCHEMA} from './target-research-reuse.mjs';
import {DAYS as sectorDays,classifications,aggregateDay,concentrationDay,concentrationContext,context as sectorContext} from './sector-turnover-context.mjs';
function need(x,m){if(!x)throw Error(m)}
function mean(a){return a.length?a.reduce((s,v)=>s+v,0)/a.length:null}
function median(a){const s=[...a].sort((x,y)=>x-y);return s.length?(s[(s.length-1)>>1]+s[s.length>>1])/2:null}
function marketDay(calendar,all,index,day,market){
 const i=calendar.indexOf(day),cur=all.get(day),prev=all.get(calendar[i-1]),ic=index[market],close=ic?.[day];
 const ratio=n=>{const v=ic?.[calendar[i-n]];return Number.isFinite(close)&&close>0&&Number.isFinite(v)&&v>0?100*(close/v-1):null};
 const r5=ratio(5),r10=ratio(10),r20=ratio(20),trend=r5===null||r10===null?'UNKNOWN':r5>0&&r10>0?'UP':r5<0&&r10<0?'DOWN':'MIXED';
 const rows=cur?[...cur.values()].filter(x=>x.market===market):[];
 let matched=0,up=0,down=0,flat=0;
 for(const b of rows){const a=prev?.get(b.code);if(!a||a.market!==market||Math.abs(b.open/a.close-1)>=.4)continue;matched++;if(b.close>a.close)up++;else if(b.close<a.close)down++;else flat++}
 const breadth=rows.length&&matched>=.9*rows.length?100*up/matched:null;
 const breadthState=breadth===null?'UNKNOWN':up/matched>=.55?'BROAD_UP':down/matched>=.55?'BROAD_DOWN':'MIXED';
 const total=d=>{const a=all.get(d);if(!a)return null;const b=[...a.values()].filter(x=>x.market===market);return b.length?b.reduce((s,x)=>s+BigInt(x.amount),0n):null};
 const a=total(day),prior=calendar.slice(Math.max(0,i-5),i).map(total);
 const turnover=a!==null&&prior.length===5&&prior.every(x=>x!==null&&x>0n)?5*Number(a)/Number(prior.reduce((s,v)=>s+v,0n)):null;
 return {day,market,index_close:close??null,index_ret5:r5,index_ret10:r10,index_ret20:r20,trend,eligible:rows.length,matched,up,down,flat,breadth_pct:breadth,breadth_state:breadthState,turnover_krw:a===null?null:String(a),turnover_ratio5:turnover,turnover_state:turnover===null?'UNKNOWN':turnover>=1.5?'GE_1_5':'LT_1_5'};
}
function targetCase(e,path,target){
 if(!path||path.length<2)return null;
 const p=path[0].open;need(Number.isSafeInteger(p)&&p>0,'BAD_ENTRY');
 const j=path.findIndex(b=>BigInt(b.high)*100n>=BigInt(p)*BigInt(100+target));
 if(j<0||j===path.length-1)return null;
 const exit=path[j+1].open,last=path.at(-1).close,post=path.slice(j+1),afterLow=Math.min(...post.map(b=>b.low));
 need(Number.isSafeInteger(exit)&&exit>0&&Number.isSafeInteger(afterLow)&&afterLow>0,'BAD_EXIT_RISK_PRICE');
 return {day:e.day,code:e.code,market:e.base.market,signalNames:e.signalNames,hit_day:path[j].day,benchmark_day:path[j+1].day,hit_offset:j+1,benchmark_pct:100*(exit/p-1),hold_pct:100*(last/p-1),delta:(last-exit)*100/p,after_low_pct:100*(afterLow/exit-1),after_down10:10n*BigInt(afterLow)<=9n*BigInt(exit),new_high:Math.max(...post.map(b=>b.high))>path[j].high};
}
function summarize(a){
 const dates=new Map(),stocks=new Map();
 for(const r of a){for(const [map,k] of [[dates,r.hit_day],[stocks,r.code]]){if(!map.has(k))map.set(k,[]);map.get(k).push(r.delta)}}
 const n=a.length,delta=a.map(r=>r.delta);
 return {n,hit_dates:dates.size,stocks:stocks.size,small_sample:dates.size<3||stocks.size<30,exit_mean:mean(a.map(r=>r.benchmark_pct)),hold_mean:mean(a.map(r=>r.hold_pct)),delta_mean:mean(delta),delta_median:median(delta),equal_hit_day_delta:mean([...dates.values()].map(mean)),equal_stock_delta:mean([...stocks.values()].map(mean)),hold_better:a.filter(r=>r.delta>0).length,exit_better:a.filter(r=>r.delta<0).length,equal:a.filter(r=>r.delta===0).length,hold_loss:a.filter(r=>r.hold_pct<0).length,after_exit_down10:a.filter(r=>r.after_down10===true).length,new_high:a.filter(r=>r.new_high).length};
}
function partitions(rows,contexts,sectorAt=()=>null){
 const get=(d,m)=>contexts.get(d+'|'+m);
 const f={discovery_trend:r=>get(r.day,r.market)?.trend??'UNKNOWN',target_trend:r=>get(r.hit_day,r.market)?.trend??'UNKNOWN',target_breadth:r=>get(r.hit_day,r.market)?.breadth_state??'UNKNOWN',target_turnover:r=>get(r.hit_day,r.market)?.turnover_state??'UNKNOWN',trend_transition:r=>{const a=get(r.day,r.market)?.trend,b=get(r.hit_day,r.market)?.trend;return !a||!b||a==='UNKNOWN'||b==='UNKNOWN'?'UNKNOWN':a+'>'+b},target_trend_breadth:r=>{const a=get(r.hit_day,r.market);return !a||a.trend==='UNKNOWN'||a.breadth_state==='UNKNOWN'?'UNKNOWN':a.trend+'|'+a.breadth_state}};
 Object.assign(f,{
 target_industry_turnover:r=>sectorAt(r.hit_day,r.code,r.market)?.expansion??'UNKNOWN',
 target_industry_top3:r=>sectorAt(r.hit_day,r.code,r.market)?.top3??'UNKNOWN',
 target_industry_rest_breadth:r=>sectorAt(r.hit_day,r.code,r.market)?.rest??'UNKNOWN',
 market_industry_cross:r=>{const a=get(r.hit_day,r.market)?.trend,b=sectorAt(r.hit_day,r.code,r.market)?.expansion;return !a||a==='UNKNOWN'||!b||b==='UNKNOWN'?'UNKNOWN':a+'|'+b}
 });
 return Object.entries(f).map(([feature,fn])=>{const m=new Map();for(const r of rows){const k=fn(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)}const groups=[...m].map(([value,a])=>({value,...summarize(a)}));need(groups.reduce((s,g)=>s+g.n,0)===rows.length,'MARKET_PARTITION');return {feature,groups}});
}
function selfTest(){
 let n=0;const t=x=>{need(x,'MARKET_TEST');n++};const c=Array.from({length:25},(_,i)=>'d'+i);
 const a=new Map(c.map((d,i)=>[d,new Map([['A',{day:d,code:'A',market:'KOSPI',open:100+i,close:100+i,amount:100}],['B',{day:d,code:'B',market:'KOSPI',open:100+i,close:100+i,amount:200}]])]));
 const ind={KOSPI:Object.fromEntries(c.map((d,i)=>[d,100+i]))},q=marketDay(c,a,ind,'d20','KOSPI');
 t(q.trend==='UP'&&q.breadth_pct===100&&q.turnover_ratio5===1);t(Math.abs(q.index_ret20-20)<1e-9);const f=new Map(a);f.set('d21',new Map());t(JSON.stringify(marketDay(c,f,ind,'d20','KOSPI'))===JSON.stringify(q));t(marketDay(c,new Map(),ind,'d20','KOSPI').breadth_state==='UNKNOWN');
 const e={day:'d0',code:'A',base:{market:'KOSPI'},signalNames:['BB20_LOWER']},p=[{day:'d1',open:100,high:115,low:95,close:114},{day:'d2',open:110,high:120,low:98,close:105}],z=targetCase(e,p,15);
 t(z.hit_day==='d1'&&z.benchmark_day==='d2'&&z.delta===-5&&z.new_high);t(targetCase(e,[{...p[0],high:114},p[1]],15)===null);t(targetCase(e,p,20)===null);t(summarize([z]).exit_better===1);t(z.after_down10===true);const edge=targetCase(e,[p[0],{...p[1],low:99}],15),above=targetCase(e,[p[0],{...p[1],low:100}],15);t(edge.after_down10===true&&above.after_down10===false);t(summarize([edge,above]).after_exit_down10===1);t(partitions([z],new Map()).every(x=>x.groups[0].value==='UNKNOWN'&&x.groups[0].n===1));return n;
}
const root='output/early-nov-gc',cutoff='2026-11-27';
const EARLY=['2026-11-02','2026-11-03','2026-11-04','2026-11-05','2026-11-06','2026-11-09','2026-11-10','2026-11-11','2026-11-12','2026-11-13'];
const LATE=['2026-11-16','2026-11-17','2026-11-18','2026-11-19','2026-11-20','2026-11-23','2026-11-24','2026-11-25','2026-11-26'];
const lateHashes=['07d98a8c245a35bd3a42acf2cfc024cd034c0d04d6cbb4412f44b77208199638','edcdab5a9efea880a6e4a72e5a5a389b623fb6f102fd1e9d019349c61e58fdd5','28c08172bbcb310f78734f9ceadf2d2b14c1caa3a991197e31006c36bea0ea36','701fb7e654b0626837c1fb3e445a3659c4b6ea37fed97725529c761100cb1b6e','a8df91af4f2f417ae6b60341a152e87c5d6e19b8191e15fb6cf804eeeaa81961','c5352fc46018e8902a3a48bcf7a23c70e2c2965754e4b320b595a38eb771338f','8175568df7fc79136552632a14ea3ff656354a7234968c68d5e1014fb8749d02','066d05465da8696371ef166b553457bccd8ef049f9440d7dd268017a690e44be','649374b6d016937b3c791509dc9473f33a1b1501282bcdf0bfd21eff66c81912'];
const sha=x=>createHash('sha256').update(x).digest('hex'),read=async p=>JSON.parse(await readFile(p,'utf8'));
async function loadSector(all){
 const files=[['output/turnover/classification/source.json','aba6c30280ab4f8aa580388ba91efc0073e66ca502438b8d6610ff02e577c170'],['output/turnover/context/market-context.json','cc40c9fb40b08c6831662638dc69f74364e888f94ab6a74210c0478f7771e134']];
 try{
  const sources=[];for(const [file,digest] of files){const b=await readFile(file);need(sha(b)===digest,'SECTOR_SOURCE_HASH');sources.push(JSON.parse(b))}
  const mapping=classifications(sources),daily=[],concentration=[];let prev=[],prevDay=null;
  for(const day of sectorDays){
   need(all.has(day),'SECTOR_EOD_MISSING');
   const records=[...all.get(day).values()].map(b=>({...b,trade_day:day,amount:String(b.amount),close:String(b.close)}));
   const agg=aggregateDay(day,records,mapping);daily.push(...agg);concentration.push(...concentrationDay(day,records,mapping,prev,prevDay,agg));prev=records;prevDay=day;
  }
  const k=(...a)=>JSON.stringify(a),turn=sectorContext(daily),con=concentrationContext(concentration,turn);
  const dm=new Map(daily.map(a=>[k(a.day,a.market),a])),cm=new Map(concentration.map(a=>[k(a.day,a.market,a.industry),a])),tm=new Map(turn.map(a=>[k(a.day,a.market,a.industry),a]));
  const lookup=(day,code,market)=>{
   const c=mapping.get(k(day,code)),b=all.get(day)?.get(code),d=dm.get(k(day,market));
   if(!c||!b||!c.industry||c.market!==market||b.market!==market||c.close!==b.close||d?.status!=='USABLE')return null;
   const a=cm.get(k(day,market,c.industry)),t=tm.get(k(day,market,c.industry));
   return {industry:c.industry,expansion:t?.status==='DESCRIPTIVE_ONLY'?t.concentration:'UNKNOWN',top3:a?.concentration_status==='DESCRIPTIVE_ONLY'?(a.top3_majority?'GE_50':'LT_50'):'UNKNOWN',rest:a?.rest_broad_up===true?'BROAD_UP':a?.rest_broad_up===false?'OTHER':'UNKNOWN'};
  };
  return {lookup,proof:{status:'AVAILABLE_DESCRIPTIVE_ONLY',source_hashes:files.map(x=>x[1]),dates:sectorDays,market_days:daily.length,usable:daily.filter(x=>x.status==='USABLE').length,turnover_context:turn.length,usable_turnover:turn.filter(x=>x.status==='DESCRIPTIVE_ONLY').length,concentration_context:con.length,limits:'Only exact-day classification, 11/09–26; prior5 turnover only 11/16–26; earlier or missing dates UNKNOWN. Historical membership not independently certified.'}};
 }catch(e){return {lookup:()=>null,proof:{status:'UNAVAILABLE',reason:e?.code==='ENOENT'?'SOURCE_MISSING':'SOURCE_OR_JOIN_VALIDATION_FAILED'}}}
}
async function main(){
 const plan=await read(join(root,'calendar.json')),calendar=plan.calendar,proofDays=plan.proof_days;
 need(plan.cutoff===cutoff&&calendar.at(-1)===cutoff&&calendar.every((d,i)=>!i||d>calendar[i-1])&&JSON.stringify(proofDays)===JSON.stringify(calendar.slice(calendar.indexOf(EARLY[0])-20)),'MARKET_CALENDAR');
 const indexBytes=await readFile(join(root,'index-closes.json')),index=JSON.parse(indexBytes);
 for(const m of ['KOSPI','KOSDAQ'])need(JSON.stringify(Object.keys(index[m]))===JSON.stringify(calendar.filter(d=>d>='2026-09-01'))&&Object.values(index[m]).every(x=>Number.isFinite(x)&&x>0),'MARKET_INDEX_COVERAGE');
 const earlyProof=await read(join(root,'prior-early','report.json'));
 need(earlyProof.schema==='BLUE_EARLY_NOV_STOCH_GC_V1'&&earlyProof.cutoff===cutoff&&earlyProof.cohort===2099&&JSON.stringify(earlyProof.discovery_days)===JSON.stringify(EARLY),'MARKET_PRIOR_REPORT');
 const all=new Map(),coverage=[];
 for(const day of proofDays){
  const dir=day>='2026-10-12'?join('output/global-preflight/private-eod',day):join(root,'extra-eod',day);
  const m=await read(join(dir,'manifest.json')),bytes=await readFile(join(dir,'daily.jsonl')),q=validateEodRange(m,bytes);
  need(q.dates.length===1&&q.dates[0]===day,'MARKET_EOD_DAY');
  const by=new Map();for(const r of q.grouped.get(day)){
   const b={day,code:r.code,market:r.market};for(const k of ['open','high','low','close','amount']){b[k]=Number(r[k]);need(Number.isSafeInteger(b[k])&&b[k]>0,'MARKET_EOD_VALUE')}
   need(!by.has(b.code),'MARKET_DUPLICATE');by.set(b.code,b);
  }all.set(day,by);coverage.push({day,rows:by.size,sha256:m.data_sha256});
 }
 const at=(d,c)=>all.get(d)?.get(c),contexts=new Map();
 for(const d of calendar.filter(d=>d>=EARLY[0]))for(const m of ['KOSPI','KOSDAQ'])contexts.set(d+'|'+m,marketDay(calendar,all,index,d,m));
 const sector=await loadSector(all);
 const rows=[],sources=[],dynamicRows=[],cacheGroups=[];
 for(const [period,days,expected] of [['EARLY',EARLY,2099],['LATE',LATE,1676]]){
  const snaps=await loadSnapshots(root,days),events=[];
  for(const [day,s] of snaps){
   const hash=period==='EARLY'?earlyProof.day_sources.find(x=>x.day===day)?.payload_sha256:lateHashes[days.indexOf(day)];
   need(s.manifest.payload_sha256===hash&&s.manifest.observed_stocks===all.get(day).size&&JSON.stringify(s.audit.source_sha256_by_year)===JSON.stringify(earlyProof.source_hashes),'MARKET_FROZEN_COHORT');
   sources.push({day,period,payload_sha256:hash,n:s.rows.length});
   for(const r of s.rows){const base=at(day,r.code);need(base&&base.close===r.close_price,'MARKET_SIGNAL_EOD');events.push({day,code:r.code,base,signalNames:r.signal_names.split(',')})}
  }
  need(events.length===expected&&new Set(events.map(e=>e.day+'|'+e.code)).size===expected,'MARKET_COHORT_COUNT');
  for(const h of [5,10]){
   const completed=[];let unavailable=0;
   for(const e of events){
    const r=evaluate(e,calendar,at,h,'NEXT_OPEN');
    if(!r.complete){unavailable++;continue}
    const path=calendar.slice(calendar.indexOf(e.day)+1,calendar.indexOf(e.day)+1+h).map(d=>at(d,e.code));
    need(path.length===h&&path.every(Boolean)&&path[0].open===r.entry&&path.at(-1).close===r.exit,'MARKET_PATH_PARITY');
    const j=path.findIndex(b=>BigInt(b.high)*100n>=BigInt(r.entry)*115n);
    need(r.first[15]===(j<0?null:j+1),'MARKET_HIT_PARITY');completed.push({e,path,j});
   }
   const expectedComplete=period==='EARLY'?earlyProof.rows.find(r=>r.entry==='NEXT_OPEN'&&r.horizon===h).overall.complete:h===5?798:0;
   need(completed.length===expectedComplete,'MARKET_COMPLETE_PARITY');
   const hits=completed.filter(x=>x.j>=0),expectedHits=period==='EARLY'?earlyProof.rows.find(r=>r.entry==='NEXT_OPEN'&&r.horizon===h).overall.targets[15].hits:h===5?89:0;
   need(hits.length===expectedHits,'MARKET_HIT_COUNT_PARITY');
   const a=completed.map(x=>targetCase(x.e,x.path,15)).filter(Boolean);
   need(a.length===hits.filter(x=>x.j<h-1).length,'MARKET_NEXT_OPEN_COUNT');
   const patterns=[...new Set(events.flatMap(x=>x.signalNames))].sort();
   const scopes=[['ALL',a],...['KOSPI','KOSDAQ'].map(m=>[m,a.filter(r=>r.market===m)]),...patterns.map(p=>[p,a.filter(r=>r.signalNames.includes(p))])];
   rows.push({period,horizon:h,complete:completed.length,incomplete:unavailable,hit15:hits.length,hit_on_last_day_excluded:hits.length-a.length,baseline:summarize(a),scopes:scopes.map(([scope,g])=>({scope,baseline:summarize(g),features:partitions(g,contexts,sector.lookup)}))});
   const cases=hits.filter(x=>x.j<h-1),marketAt=(d,m)=>contexts.get(d+'|'+m);
   const dyn=summarizeDynamic(cases,calendar,at,marketAt,sector.lookup),all=dyn.find(x=>x.scope==='ALL').policies,im=all.find(x=>x.id==='IMMEDIATE'),hold=all.find(x=>x.id==='HOLD'),base=summarize(a);
   need(im.n===base.n&&hold.n===base.n&&im.loss===a.filter(x=>x.benchmark_pct<0).length&&hold.loss===base.hold_loss&&hold.down10_while_held===base.after_exit_down10&&hold.better_immediate===base.hold_better&&hold.worse_immediate===base.exit_better,'DYNAMIC_BASELINE_COUNT');
   if(base.n)need(Math.abs(im.mean-base.exit_mean)<1e-9&&Math.abs(hold.mean-base.hold_mean)<1e-9&&Math.abs(hold.delta_vs_immediate_mean-base.delta_mean)<1e-9,'DYNAMIC_BASELINE_RETURN');
   dynamicRows.push({period,horizon:h,sample:'ALL_COMPARABLE_TARGET_HITS',scopes:dyn});
   cacheGroups.push(packedGroup(period,h,'ALL_COMPARABLE_TARGET_HITS',cases,calendar,at,sector.lookup,all));
   if(period==='EARLY'){
    const common=cases.filter(x=>x.j<4&&evaluate(x.e,calendar,at,10,'NEXT_OPEN').complete);
    need(common.length===338,'DYNAMIC_COMMON_BASELINE');
    const commonDyn=summarizeDynamic(common,calendar,at,marketAt,sector.lookup);
    dynamicRows.push({period,horizon:h,sample:'EARLY_COMMON_HIT_D1_D4_MATURE_H10',scopes:commonDyn});
    cacheGroups.push(packedGroup(period,h,'EARLY_COMMON_HIT_D1_D4_MATURE_H10',common,calendar,at,sector.lookup,commonDyn.find(x=>x.scope==='ALL').policies));
   }
  }
 }
 const report={schema:'BLUE_TARGET_MARKET_CONTEXT_V1',cutoff,entry:'NEXT_OPEN',target:15,benchmark:'FIRST_15PCT_HIGH_HIT_THEN_NEXT_SESSION_OPEN',primary_horizon:10,secondary_horizon:5,source:'PINNED_CORRECTED_REPLAY_NOT_ACTUAL_DISCOVERIES',index_source:'KRX_INDEX_1001_2001_VIA_PYKRX',index_sha256:sha(indexBytes),calendar_sha256:sha(JSON.stringify(calendar)),coverage,sources,market_days:[...contexts.values()],sector_proof:sector.proof,rows,writes:0,limitations:['Separate explicit benchmark; prior local observe trigger and exact benchmark are unavailable, so do not pool or claim parity with prior exit CSV.','Market features at discovery or target session close only; next open is hypothetical exit, no execution or intraday ordering. Gross turnover is not net inflow.','Market breadth uses eligible matched EOD universe with >=90% same market continuity. Index close data retrieved once via KRX, not independently verified against another price source.','Trend: both 5d and 10d positive/negative, otherwise mixed. Breadth 55%, turnover 1.5x prior five days exploratory. No threshold tuning, no recommendations. Industry is exact-date descriptive context only; earlier dates missing; foreign flows and VIX not included.','Same observed dates and overlapping stocks, not independent holdout. Late 10-day incomplete.']};
 await mkdir(join(root,'market-public'),{recursive:true});await writeFile(join(root,'market-public','report.json'),JSON.stringify(report,null,2)+'\n');
 const dynamic={schema:'BLUE_POST_TARGET_DYNAMIC_EXIT_V1',cutoff,entry:'NEXT_OPEN',target:15,benchmark:'FIRST_15PCT_HIGH_HIT_THEN_NEXT_SESSION_OPEN',source:'SAME_FIXED_RECONSTRUCTED_DISCOVERY_COHORTS',calendar_sha256:report.calendar_sha256,index_sha256:report.index_sha256,coverage,sources,sector_proof:sector.proof,rows:dynamicRows,writes:0,limitations:['Fixed exploratory policies; not selected, tuned, or independently validated. H5/H10 are discovery-relative, not days after hit.','Only decisions after hit-day close, beginning next session close; execute subsequent open. Fixed terminal close, no fees or real fills. Unknown decision: continue until known trigger or terminal close. No lookahead: coverage subset is retrospective diagnostic only.','MA5/MA10 use exact verified prior sessions, exclude 40% open gap history; close below MA, not necessarily crossing. Target low strictly broken at close. Market conjunction: below MA5 plus broad-down and relative underperformance since hit close. Sector conjunction: below MA5 plus same industry expansion at hit becoming OTHER.','HALF_HOLD and HALF_MA5: 50% at first post-hit open; remaining exposure held or exited at signal. Risk uses weighted intraday low of still-held shares and realized proceeds relative to first post-hit open; exclude exit-day range after open exit.','No intraday triggers, no assumptions of stop fills, no position-size selection, repeated events and overlapping periods not independent. Industry coverage limited; late H10 immature.']};
 await writeFile(join(root,'market-public','dynamic.json'),JSON.stringify(dynamic,null,2)+'\n');
 await publishResearchBundle({schema:CACHE_SCHEMA,cutoff,calendar,calendar_sha256:report.calendar_sha256,index_sha256:report.index_sha256,coverage,sources,sector_proof:sector.proof,market_days:report.market_days,groups:cacheGroups});
 console.log('BLUE_DYNAMIC_EXIT_RESULT',JSON.stringify({rows:dynamicRows.map(r=>({period:r.period,h:r.horizon,sample:r.sample,policies:r.scopes.find(s=>s.scope==='ALL').policies.map(p=>({id:p.id,n:p.n,mean:p.mean,delta:p.delta_vs_immediate_mean,median:p.delta_vs_immediate_median,down10:p.down10_while_held,signals:p.signal_exits,unknown:p.unknown_cases}))})),writes:0}));
 console.log('BLUE_TARGET_MARKET_RESULT',JSON.stringify({rows:rows.map(r=>({period:r.period,h:r.horizon,complete:r.complete,hits:r.hit15,excluded:r.hit_on_last_day_excluded,baseline:r.baseline})),market_days:contexts.size,sector:sector.proof,writes:0}));
}
export {marketDay,loadSector,EARLY,LATE,lateHashes};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
if(process.argv.includes('--test')){console.log('BLUE_TARGET_MARKET_TESTS',selfTest());console.log('BLUE_DYNAMIC_EXIT_TESTS',dynamicSelfTest());}
else main().catch(e=>{console.error('BLUE_TARGET_MARKET_FAILED',/^[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED');process.exitCode=1});

}
