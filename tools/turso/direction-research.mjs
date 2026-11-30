/** Discovery-time features, all 3,775 frozen events, NOT target-hit-only. */
import {createHash,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadSnapshots} from './global-corrected-high15-replay.mjs';
import {validateEodRange} from './eod-range-import.mjs';
import {marketDay,loadSector,EARLY,LATE,lateHashes} from './target-market-context.mjs';
import {evaluate,classifyHistory,stochastic} from './price-structure-10-20.mjs';
import {compare} from './discovery-high15-conditional.mjs';
const root='output/early-nov-gc',dir='output/direction',schema='BLUE_DIRECTION_DISCOVERY_INPUT_V1',cutoff='2026-11-27';
const families=['MA','PRICE','TECH_AMOUNT','CONTEXT_FLOW'],horizons=[3,5,10,20],lengths=[5,10,20,40,60,112,224],offsets=[0,5,10,20];
const need=(x,m)=>{if(!x)throw Error(m)},sha=x=>createHash('sha256').update(x).digest('hex'),read=async p=>JSON.parse(await readFile(p,'utf8'));
const num=x=>typeof x==='number'&&Number.isFinite(x),mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null,pct=(a,b)=>100*(a/b-1),yn=x=>x?'YES':'NO';
const med=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?(s[(s.length-1)>>1]+s[s.length>>1])/2:null};
const band=(x,edges)=>!num(x)?'UNKNOWN':String(edges.findIndex(v=>x<v)===-1?edges.length:edges.findIndex(v=>x<v));
const sign=x=>!num(x)?'UNKNOWN':x>0?'UP':x<0?'DOWN':'FLAT';
const feature=(g,k,x,edges)=>{g[k]={v:edges?band(x,edges):x??'UNKNOWN',raw:edges&&num(x)?x:null}};
const signEdges=[-5,-2,-.5,.5,2,5],distanceEdges=[-20,-10,-5,-2,0,2,5,10,20],ratioEdges=[.5,1,1.5,2,3,5,10];
const outcome=r=>r.first[15]!==null?'TARGET_MET_'+(r.exit>r.entry?'PROFIT':r.exit<r.entry?'LOSS':'FLAT'):'TARGET_MISSED_'+(r.exit>r.entry?'PROFIT':r.exit<r.entry?'LOSS':'FLAT');
const labels=['TARGET_MET_PROFIT','TARGET_MET_LOSS','TARGET_MET_FLAT','TARGET_MISSED_PROFIT','TARGET_MISSED_LOSS','TARGET_MISSED_FLAT'];
function getKey(){const hex=process.env.BLUE_RESEARCH_CACHE_KEY;need(typeof hex==='string'&&/^[a-fA-F0-9]{64}$/.test(hex),'DIRECTION_KEY_REQUIRED');return Buffer.from(hex,'hex')}
function seal(b,key){const bytes=Buffer.from(JSON.stringify(b)),digest=sha(bytes),iv=randomBytes(12);need(bytes.length<=128*1024*1024,'DIRECTION_SIZE');const c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(schema+'|'+digest));const enc=Buffer.concat([c.update(gzipSync(bytes)),c.final()]);return {schema,digest,iv:iv.toString('hex'),tag:c.getAuthTag().toString('hex'),ciphertext:enc.toString('base64')}}
function open(x,key){need(x.schema===schema&&/^[a-f0-9]{64}$/.test(x.digest)&&/^[a-f0-9]{24}$/.test(x.iv)&&/^[a-f0-9]{32}$/.test(x.tag)&&typeof x.ciphertext==='string'&&x.ciphertext.length<180*1024*1024,'DIRECTION_ENVELOPE');const c=createDecipheriv('aes-256-gcm',key,Buffer.from(x.iv,'hex'));c.setAAD(Buffer.from(schema+'|'+x.digest));c.setAuthTag(Buffer.from(x.tag,'hex'));const raw=gunzipSync(Buffer.concat([c.update(Buffer.from(x.ciphertext,'base64')),c.final()]),{maxOutputLength:128*1024*1024});need(sha(raw)===x.digest,'DIRECTION_DIGEST');return JSON.parse(raw.toString('utf8'))}
function maFeatures(row,calendar,at,start,base,long){
 const f={},mas={};const short={};
 for(const n of [5,10,20,40,60]){
  mas[n]={};
  for(const o of offsets){const size=Math.max(21,n+o),q=short[size]??(short[size]=classifyHistory(row.chart,row.trade_day,calendar,row.code,at,size,start));
   if(q.bars){const end=q.bars.length-o;mas[n][o]=mean(q.bars.slice(end-n,end).map(b=>b.c))}
  }
 }
 for(const n of [112,224])mas[n]=long?.values?.[n]??{};
 for(const n of lengths){
  const v=mas[n][0];feature(f,'price_vs_ma'+n,num(v)?pct(base.close,v):null,distanceEdges);
  for(const o of [5,10,20])feature(f,'ma'+n+'_slope_'+o,num(v)&&num(mas[n][o])?pct(v,mas[n][o]):null,signEdges);
  const a=mas[n][0],b=mas[n][5],c=mas[n][10];
  feature(f,'ma'+n+'_slope_change_5',num(a)&&num(b)&&num(c)?pct(a,b)-pct(b,c):null,signEdges);
  feature(f,'ma'+n+'_slope_transition',num(a)&&num(b)&&num(c)?sign(b-c)+'>'+sign(a-b):'UNKNOWN');
  const prev=at(calendar[calendar.indexOf(row.trade_day)-1],row.code);
  // Cross is not inferred from a 5-day average. Only use exact previous-day MA if available.
  if(n<=60){const q=classifyHistory(row.chart,row.trade_day,calendar,row.code,at,Math.max(21,n+1),start);const maPrev=q.bars?mean(q.bars.slice(-n-1,-1).map(b=>b.c)):null;feature(f,'ma'+n+'_close_cross',num(maPrev)&&num(v)&&prev?prev.close<=maPrev&&base.close>v?'UP':prev.close>=maPrev&&base.close<v?'DOWN':'NONE':'UNKNOWN')}
 }
 for(let i=0;i<lengths.length-1;i++){const a=lengths[i],b=lengths[i+1],x=mas[a][0],y=mas[b][0],p=mas[a][5],q=mas[b][5];feature(f,'ma'+a+'_'+b+'_gap',num(x)&&num(y)?pct(x,y):null,distanceEdges);feature(f,'ma'+a+'_'+b+'_gap_change5',num(x)&&num(y)&&num(p)&&num(q)?Math.abs(pct(x,y))-Math.abs(pct(p,q)):null,signEdges)}
 for(const [k,ns] of [['short',[5,10,20]],['middle',[20,40,60]],['long',[60,112,224]],['all',lengths]]){
  const now=ns.map(n=>mas[n][0]),prev=ns.map(n=>mas[n][5]);
  const array=a=>a.every(num)?a.every((x,i)=>!i||a[i-1]>x)?'BULL':a.every((x,i)=>!i||a[i-1]<x)?'BEAR':'MIXED':'UNKNOWN';
  const spread=a=>a.every(num)?pct(Math.max(...a),Math.min(...a)):null;
  const inversions=now.every(num)?now.reduce((s,x,i)=>s+now.slice(i+1).filter(y=>x<y).length,0):null;
  feature(f,k+'_array',array(now));feature(f,k+'_array_transition_5',array(now)==='UNKNOWN'||array(prev)==='UNKNOWN'?'UNKNOWN':array(prev)+'>'+array(now));
  feature(f,k+'_inverted_pairs',inversions===null?'UNKNOWN':String(inversions));
  feature(f,k+'_spread',spread(now),[1,2,5,10,20,40]);feature(f,k+'_spread_change5',num(spread(now))&&num(spread(prev))?spread(now)-spread(prev):null,signEdges);
 }
 feature(f,'short_reversal_in_long_bear',f.long_array.v==='UNKNOWN'||f.short_array.v==='UNKNOWN'||f.short_array_transition_5.v==='UNKNOWN'?'UNKNOWN':yn(f.long_array.v==='BEAR'&&f.short_array_transition_5.v.startsWith('BEAR>')&&f.short_array.v!=='BEAR'));
 return f;
}
function exactPrior(e,calendar,at,n){const i=calendar.indexOf(e.day);if(i<n-1)return null;const a=calendar.slice(i-n+1,i+1).map(d=>at(d,e.code));return a.every((x,j)=>x&&x.market===e.base.market&&(!j||Math.abs(x.open/a[j-1].close-1)<.4))?a:null}
function priceFeatures(e,row,calendar,at,start){
 const f={},b=e.base,span=b.high-b.low;
 feature(f,'candle_body_pct',pct(b.close,b.open),signEdges);
 feature(f,'close_in_range',span?100*(b.close-b.low)/span:null,[20,40,60,80]);
 feature(f,'upper_wick_pct',span?100*(b.high-Math.max(b.open,b.close))/span:null,[10,25,50,75]);
 feature(f,'lower_wick_pct',span?100*(Math.min(b.open,b.close)-b.low)/span:null,[10,25,50,75]);
 for(const n of [5,10,20,40,60]){
  const q=classifyHistory(row.chart,e.day,calendar,e.code,at,Math.max(21,n+1),start),a=q.bars?.slice(-n-1,-1);
  const hi=a?Math.max(...a.map(x=>x.h)):null,lo=a?Math.min(...a.map(x=>x.l)):null;
  feature(f,'prior'+n+'_high_distance',num(hi)?pct(b.close,hi):null,distanceEdges);
  feature(f,'prior'+n+'_low_distance',num(lo)?pct(b.close,lo):null,distanceEdges);
  feature(f,'prior'+n+'_return_to_signal',a?pct(b.close,a[0].c):null,distanceEdges);
  feature(f,'prior'+n+'_range_position',num(hi)&&hi>lo?100*(b.close-lo)/(hi-lo):null,[0,20,40,60,80,100]);
  feature(f,'prior'+n+'_range_width',num(hi)?pct(hi,lo):null,[5,10,20,40,80]);
 }
 const a=exactPrior(e,calendar,at,11),p=a?.slice(0,-1),r=p?.slice(-5),o=p?.slice(0,5),hi=x=>Math.max(...x.map(b=>b.high)),lo=x=>Math.min(...x.map(b=>b.low)),width=x=>mean(x.map(b=>(b.high-b.low)/b.close));
 feature(f,'prior_high_low_structure',p?hi(r)>hi(o)&&lo(r)>lo(o)?'HIGHER_HIGH_LOW':hi(r)<hi(o)&&lo(r)<lo(o)?'LOWER_HIGH_LOW':'MIXED':'UNKNOWN');
 feature(f,'range5_vs_previous5',p&&width(o)>0?width(r)/width(o):null,[.5,.7,1,1.5,2]);
 const d=row.supply_distance_pct;
 feature(f,'stored_supply_distance',num(d)?d:null,[0,3,5,8,10,20]);
 feature(f,'stored_supply_status',row.extras?.supply_profile_status??'UNKNOWN');
 return f;
}
function technicalAmount(e,row,calendar,at,start){
 const f={},a=exactPrior(e,calendar,at,21);
 const avg=x=>mean(x.map(b=>b.amount));
 feature(f,'amount_ratio20',a?e.base.amount/avg(a.slice(0,-1)):null,ratioEdges);
 for(const n of [3,5,10]){
  const p=exactPrior(e,calendar,at,2*n+1)?.slice(0,-1);
  feature(f,'prior'+n+'_amount_vs_previous',p?avg(p.slice(-n))/avg(p.slice(0,n)):null,ratioEdges);
  feature(f,'current_amount_vs_prior'+n,a?e.base.amount/avg(a.slice(-n-1,-1)):null,ratioEdges);
 }
 feature(f,'amount_rising_3',a?yn(a.at(-4).amount<a.at(-3).amount&&a.at(-3).amount<a.at(-2).amount):'UNKNOWN');
 const q=classifyHistory(row.chart,e.day,calendar,e.code,at,61,start);
 for(const [n,k,d] of [[12,5,5],[20,12,12],[14,3,3]]){const s=q.bars?stochastic(q.bars,n,k,d):null;feature(f,'stoch_'+n+'_'+k+'_'+d+'_gc',s?yn(s.gc):'UNKNOWN');feature(f,'stoch_'+n+'_'+k+'_'+d+'_k',s?.k??null,[20,50,80])}
 const x=q.bars?.at(-1),y=q.bars?.at(-2);
 feature(f,'stored_rsi',num(x?.r)?x.r:null,[30,40,50,60,70]);
 feature(f,'stored_rsi_gc',num(x?.r)&&num(x?.rs)&&num(y?.r)&&num(y?.rs)?yn(y.r<=y.rs&&x.r>x.rs):'UNKNOWN');
 feature(f,'stored_macd_gc',num(x?.m)&&num(x?.ms)&&num(y?.m)&&num(y?.ms)?yn(y.m<=y.ms&&x.m>x.ms):'UNKNOWN');
 return f;
}
function contextFeatures(e,calendar,at,contexts,sectorAt){
 const f={},m=e.base.market,c=contexts.get(e.day+'|'+m),s=sectorAt(e.day,e.code,m);
 for(const k of ['trend','breadth_state','turnover_state'])feature(f,'market_'+k,c?.[k]??'UNKNOWN');
 for(const n of [5,10,20]){
  const a=exactPrior(e,calendar,at,n+1),r=c?.['index_ret'+n];
  feature(f,'relative_market_'+n,a&&num(r)?pct(e.base.close,a[0].close)-r:null,signEdges);
 }
 for(const k of ['expansion','top3','rest'])feature(f,'industry_'+k,s?.[k]??'UNKNOWN');
 return f;
}
async function prepare(){
 const plan=await read(join(root,'calendar.json')),calendar=plan.calendar,proof=plan.proof_days;
 need(plan.cutoff===cutoff&&calendar.at(-1)===cutoff&&calendar.every((d,i)=>!i||d>calendar[i-1])&&JSON.stringify(proof)===JSON.stringify(calendar.slice(calendar.indexOf(EARLY[0])-20)),'DIRECTION_CALENDAR');
 const indexBytes=await readFile(join(root,'index-closes.json')),index=JSON.parse(indexBytes);
 for(const m of ['KOSPI','KOSDAQ'])need(JSON.stringify(Object.keys(index[m]))===JSON.stringify(calendar.filter(d=>d>='2026-09-01'))&&Object.values(index[m]).every(x=>num(x)&&x>0),'DIRECTION_INDEX');
 const prev=await read(join(root,'prior-early','report.json')),long=await read(join(root,'direction-long.json'));
 need(prev.schema==='BLUE_EARLY_NOV_STOCH_GC_V1'&&prev.cohort===2099&&prev.cutoff===cutoff&&JSON.stringify(prev.discovery_days)===JSON.stringify(EARLY)&&long.schema==='BLUE_DIRECTION_LONG_MA_V1'&&Object.keys(long.rows).length===3775,'DIRECTION_PRIOR');
 const all=new Map(),coverage=[],universe={};
 for(const day of proof){
  const p=day>='2026-10-12'?join('output/global-preflight/private-eod',day):join(root,'extra-eod',day);
  const m=await read(join(p,'manifest.json')),q=validateEodRange(m,await readFile(join(p,'daily.jsonl')));
  need(q.dates.length===1&&q.dates[0]===day,'DIRECTION_EOD');
  const by=new Map();for(const r of q.grouped.get(day)){const b={day,code:r.code,market:r.market};for(const k of ['open','high','low','close','amount']){b[k]=Number(r[k]);need(Number.isSafeInteger(b[k])&&b[k]>0,'DIRECTION_EOD_VALUE')}by.set(b.code,b)}
  all.set(day,by);coverage.push({day,n:by.size,sha256:m.data_sha256});
  // Only the authenticated encrypted input contains eligible ticker IDs.
  universe[day]=[...by.keys()];
 }
 const at=(d,c)=>all.get(d)?.get(c),contexts=new Map();
 for(const d of [...EARLY,...LATE])for(const m of ['KOSPI','KOSDAQ'])contexts.set(d+'|'+m,marketDay(calendar,all,index,d,m));
 const sector=await loadSector(all),events=[],sources=[];
 for(const [period,days,count] of [['EARLY',EARLY,2099],['LATE',LATE,1676]]){
  const snaps=await loadSnapshots(root,days),part=[];
  for(const [day,s] of snaps){
   const hash=period==='EARLY'?prev.day_sources.find(x=>x.day===day)?.payload_sha256:lateHashes[days.indexOf(day)];
   need(s.manifest.payload_sha256===hash&&s.manifest.observed_stocks===all.get(day).size&&JSON.stringify(s.audit.source_sha256_by_year)===JSON.stringify(prev.source_hashes),'DIRECTION_FROZEN_SOURCE');
   sources.push({day,period,n:s.rows.length,payload_sha256:hash});
   for(const row of s.rows){
    const base=at(day,row.code),key=day+'|'+row.code;need(base&&base.close===row.close_price&&long.rows[key],'DIRECTION_DISCOVERY_PARITY');
    const e={day,code:row.code,base,signalNames:row.signal_names.split(',')},result={};
    for(const h of horizons){const r=evaluate(e,calendar,at,h,'NEXT_OPEN');
     if(!r.complete){result[h]={complete:false,reason:r.reason};continue}
     const path=calendar.slice(calendar.indexOf(day)+1,calendar.indexOf(day)+1+h).map(d=>at(d,row.code)),j=path.findIndex(b=>100n*BigInt(b.high)>=115n*BigInt(r.entry));
     need(path.length===h&&r.entry===path[0].open&&r.exit===path.at(-1).close&&r.first[15]===(j<0?null:j+1),'DIRECTION_PATH_PARITY');
     result[h]={complete:true,return_pct:r.return_pct,max_pct:r.max_pct,min_pct:r.min_pct,label:outcome(r),hit15:j>=0,down10:path.some(b=>100n*BigInt(b.low)<=90n*BigInt(r.entry)),first15:r.first[15],firstDown10:r.risk.downside_first[10]};
    }
    const prior=exactPrior(e,calendar,at,20);
    part.push({period,day,code:e.code,market:base.market,signalNames:e.signalNames,results:result,amounts:prior?.map(b=>b.amount)??null,features:{MA:maFeatures(row,calendar,at,proof[0],base,long.rows[key]),PRICE:priceFeatures(e,row,calendar,at,proof[0]),TECH_AMOUNT:technicalAmount(e,row,calendar,at,proof[0]),CONTEXT_FLOW:contextFeatures(e,calendar,at,contexts,sector.lookup)}});
   }
  }
  need(part.length===count&&new Set(part.map(x=>x.day+'|'+x.code)).size===count,'DIRECTION_COHORT');
  for(const h of [5,10]){const completed=part.filter(x=>x.results[h].complete),hits=completed.filter(x=>x.results[h].hit15);
   const baseline=period==='EARLY'?prev.rows.find(r=>r.entry==='NEXT_OPEN'&&r.horizon===h).overall:null;
   need(completed.length===(baseline?.complete??(h===5?798:0))&&hits.length===(baseline?.targets[15].hits??(h===5?89:0)),'DIRECTION_BASELINE');
  }
  events.push(...part);
 }
 const bundle={schema,cutoff,calendar:proof,calendar_sha256:sha(JSON.stringify(calendar)),index_sha256:sha(indexBytes),coverage,sources,sector_proof:sector.proof,long_coverage:long.coverage,events,universe};
 const key=getKey();try{const env=seal(bundle,key);await mkdir(dir,{recursive:true});await writeFile(join(dir,'input.sealed.json'),JSON.stringify(env));console.log('BLUE_DIRECTION_INPUT',JSON.stringify({digest:env.digest,events:events.length,long:long.coverage,writes:0}))}finally{key.fill(0)}
}
function validate(b){need(b?.schema===schema&&b.cutoff===cutoff&&b.events?.length===3775&&b.sources?.length===19&&b.coverage?.length===40&&b.calendar?.length===40&&new Set(b.events.map(e=>e.day+'|'+e.code)).size===3775,'DIRECTION_INPUT_SCHEMA');need(b.events.filter(e=>e.period==='EARLY').length===2099,'DIRECTION_INPUT_COHORT');return b}
export async function bundle(){const key=getKey();try{return validate(open(await read(join(dir,'input.sealed.json')),key))}finally{key.fill(0)}}
function stats(a,h){
 const r=a.map(x=>x.results[h]),n=r.length,rate=k=>n?100*k/n:null,hit=r.filter(x=>x.hit15).length,down=r.filter(x=>x.down10).length,profit=r.filter(x=>x.return_pct>0).length,loss=r.filter(x=>x.return_pct<0).length;
 const dist=Object.fromEntries(labels.map(k=>[k,r.filter(x=>x.label===k).length]));
 need(Object.values(dist).reduce((x,y)=>x+y,0)===n,'DIRECTION_LABEL_PARTITION');
 return {n,stocks:new Set(a.map(x=>x.code)).size,dates:new Set(a.map(x=>x.day)).size,hit15:hit,hit15_pct:rate(hit),down10:down,down10_pct:rate(down),both:r.filter(x=>x.hit15&&x.down10).length,profit,loss,loss_pct:rate(loss),mean:mean(r.map(x=>x.return_pct)),median:med(r.map(x=>x.return_pct)),mean_peak:mean(r.map(x=>x.max_pct)),mean_low:mean(r.map(x=>x.min_pct)),down_first:r.filter(x=>x.hit15&&x.down10&&x.firstDown10<x.first15).length,hit_first:r.filter(x=>x.hit15&&x.down10&&x.first15<x.firstDown10).length,same_session:r.filter(x=>x.hit15&&x.down10&&x.first15===x.firstDown10).length,outcomes:dist}
}
function analyzeFeature(a,h,family,k){
 const get=e=>e.features[family][k]??{v:'UNKNOWN',raw:null},known=a.filter(e=>get(e).v!=='UNKNOWN'),by=new Map();
 for(const e of known){const v=get(e).v;if(!by.has(v))by.set(v,[]);by.get(v).push(e)}
 const direct=labels.map(label=>{const rows=a.filter(e=>e.results[h].label===label),krows=rows.filter(e=>get(e).v!=='UNKNOWN'),nums=krows.map(e=>get(e).raw).filter(num);return {label,n:rows.length,known:krows.length,raw_n:nums.length,raw_mean:mean(nums),raw_median:med(nums)}});
 const good=known.filter(e=>e.results[h].label==='TARGET_MET_PROFIT'),bad=known.filter(e=>e.results[h].label==='TARGET_MISSED_LOSS');
 const groups=[...by.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([value,g])=>{
  const yes=e=>get(e).v===value,other=known.filter(e=>!yes(e));
  const a1=g.filter(e=>e.results[h].label==='TARGET_MET_PROFIT').length,b1=g.filter(e=>e.results[h].label==='TARGET_MISSED_LOSS').length;
  const compareOutcome=field=>compare(known.map(e=>({...e,base:{market:e.market},result:{status:e.results[h][field]?'HIT':'MISS'}})),yes).overlap;
  const hit=compareOutcome('hit15'),down=compareOutcome('down10'),s=stats(g,h);
  return {value,...s,good_n:a1,bad_n:b1,good_feature_pct:good.length?100*a1/good.length:null,bad_feature_pct:bad.length?100*b1/bad.length:null,rest_n:other.length,hit_matched_pp:hit.difference_pp,down_matched_pp:down.difference_pp,matched_weight:hit.weight,small_sample:s.stocks<30||s.dates<3||new Set(other.map(e=>e.code)).size<30||hit.weight<30};
 });
 need(groups.reduce((n,g)=>n+g.n,0)===known.length,'DIRECTION_FEATURE_PARTITION');
 return {feature:k,known:known.length,unknown:a.length-known.length,outcome_feature_distribution:direct,groups};
}
export function buildReport(b,family){
 const rows=[],patterns=[...new Set(b.events.flatMap(e=>e.signalNames))].sort();
 for(const period of ['EARLY','LATE'])for(const h of horizons){const a=b.events.filter(e=>e.period===period&&e.results[h].complete);
  const keys=[...new Set(b.events.flatMap(e=>Object.keys(e.features[family])))].sort();
  for(const p of ['ALL',...patterns]){
   const g=p==='ALL'?a:a.filter(e=>e.signalNames.includes(p));if(p!=='ALL'&&!g.length)continue;
   rows.push({period,horizon:h,pattern:p,baseline:stats(g,h),features:g.length?keys.map(k=>analyzeFeature(g,h,family,k)):[]});
  }
 }
 return {schema:'BLUE_DIRECTION_FEATURE_REPORT_V1',family,cutoff:b.cutoff,source:'FROZEN_CORRECTED_REPLAY_NOT_LIVE_DISCOVERIES',source_events:b.events.length,sources:b.sources,coverage:b.coverage,calendar_sha256:b.calendar_sha256,index_sha256:b.index_sha256,long_coverage:b.long_coverage,sector_proof:b.sector_proof,flow_proof:b.flow_proof??null,rows,writes:0,limits:['Fixed exploratory bins, no tuning or promotion. Cohorts and overlapping stocks/dates not independent. NEXT_OPEN entry and H-th close, no fees or actual fills. Unknown remains unknown.','Features at discovery close only; same-day high/low order cannot be known. Good = target hit then positive terminal return; bad = target missed then negative terminal return; other four classes kept.','Bin codes 0..N follow ascending fixed edge definitions. Matching weights same day and market, not causal. Long 112/224-day features need pinned historical OHLC + exact KRX overlap + stored MA match; not independent vendor proof. Stored RSI/MACD and supply estimates explicitly tagged.'],bins:{slope:signEdges,distance:distanceEdges,amount_ratio:ratioEdges}};
}
async function runFamily(family){need(families.includes(family),'DIRECTION_FAMILY');const b=await bundle();
 if(family==='CONTEXT_FLOW'){const p=await read(join(dir,'flow-features.json'));need(p.schema==='BLUE_DIRECTION_FLOW_FEATURES_V1'&&p.source_digest===sha(JSON.stringify(b)),'DIRECTION_FLOW_JOIN');for(const e of b.events)Object.assign(e.features.CONTEXT_FLOW,p.features[e.day+'|'+e.code]??{});b.flow_proof=p.proof}
 const r=buildReport(b,family);await mkdir(join(dir,'public'),{recursive:true});await writeFile(join(dir,'public',family+'.json'),JSON.stringify(r));console.log('BLUE_DIRECTION_REPORT',JSON.stringify({family,rows:r.rows.length,features:r.rows.reduce((n,x)=>n+x.features.length,0),baselines:r.rows.filter(x=>x.pattern==='ALL').map(x=>({period:x.period,h:x.horizon,...x.baseline})),flow_proof:r.flow_proof,writes:0}))
}
async function flowPlan(){const b=await bundle();await writeFile(join(dir,'flow-plan.json'),JSON.stringify({schema:'BLUE_DIRECTION_FLOW_PLAN_V1',source_digest:sha(JSON.stringify(b)),calendar:b.calendar,universe:b.universe,events:b.events.map(e=>({day:e.day,code:e.code,amounts:e.amounts}))}))}
function selfTest(){let n=0;const t=x=>{need(x,'DIRECTION_TEST');n++};
 const r={entry:100,exit:101,first:{15:1}};t(outcome(r)==='TARGET_MET_PROFIT');t(outcome({...r,exit:90,first:{15:null}})==='TARGET_MISSED_LOSS');t(outcome({...r,exit:100})==='TARGET_MET_FLAT');
 const fixture={a:1},key=Buffer.alloc(32,7),e=seal(fixture,key);t(open(e,key).a===1);let bad=false;try{open({...e,tag:'00'.repeat(16)},key)}catch{bad=true}t(bad);
 t(band(null,[0])==='UNKNOWN'&&band(0,[0])==='1');const a=[{code:'A',day:'d1',market:'KOSPI',features:{MA:{f:{v:'1',raw:1}}},results:{5:{complete:true,label:'TARGET_MET_PROFIT',hit15:true,down10:true,return_pct:1,max_pct:15,min_pct:-10,first15:1,firstDown10:1}}},{code:'B',day:'d1',market:'KOSPI',features:{MA:{f:{v:'0',raw:0}}},results:{5:{complete:true,label:'TARGET_MISSED_LOSS',hit15:false,down10:true,return_pct:-1,max_pct:3,min_pct:-11,first15:null,firstDown10:1}}}];
 const s=stats(a,5);t(s.n===2&&s.same_session===1&&s.outcomes.TARGET_MET_PROFIT===1);const f=analyzeFeature(a,5,'MA','f');t(f.known===2&&f.groups.find(g=>g.value==='1').good_feature_pct===100&&f.groups.find(g=>g.value==='0').bad_feature_pct===100);t(f.groups.every(g=>g.small_sample));t(!JSON.stringify(f).includes('"code"'));
 const cal=Array.from({length:21},(_,i)=>'2026-01-'+String(i+1).padStart(2,'0')),bars=cal.map(t=>({t,o:100,h:101,l:99,c:100})),at=d=>({day:d,market:'KOSPI',open:100,high:101,low:99,close:100,amount:100}),row={code:'A',trade_day:cal.at(-1),chart:{asof:cal.at(-1),bars}},base=at(cal.at(-1));
 const x=maFeatures(row,cal,at,cal[0],base,null);t(x.price_vs_ma5.raw===0&&x.price_vs_ma224.v==='UNKNOWN'&&x.all_array.v==='UNKNOWN');
 t(exactPrior({day:cal.at(-1),code:'A',base},cal,at,21).length===21);
 console.log('BLUE_DIRECTION_TESTS',n)}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){(async()=>{if(process.argv.includes('--test'))selfTest();else if(process.argv.includes('--prepare'))await prepare();else if(process.argv.includes('--flow-plan'))await flowPlan();else await runFamily(process.argv.find(x=>x.startsWith('--family='))?.slice(9))})().catch(e=>{console.error('BLUE_DIRECTION_FAILED',/^[A-Z_0-9]+$/.test(e.message)?e.message:'SANITIZED');process.exitCode=1})}
