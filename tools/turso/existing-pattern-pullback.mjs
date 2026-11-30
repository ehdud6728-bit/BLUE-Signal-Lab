/** Existing scanner events only. Describe pullback/re-attempt paths; no new entry/exit policy. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {bundle} from './direction-research.mjs';
import {loadDays,priorFeatures} from './pre-discovery-path.mjs';
import {outcome} from './structural-stop-reentry.mjs';
const ROOT='output/direction',WINDOW=10,need=(x,m)=>{if(!x)throw Error(m)},num=x=>typeof x==='number'&&Number.isFinite(x),pct=(a,b)=>100*(a/b-1),mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null,median=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?(s[(s.length-1)>>1]+s[s.length>>1])/2:null},sign=x=>x>0?'UP':x<0?'DOWN':'FLAT';
const labels=['TARGET_MET_PROFIT','TARGET_MET_LOSS','TARGET_MET_FLAT','TARGET_MISSED_PROFIT','TARGET_MISSED_LOSS','TARGET_MISSED_FLAT'];
const band=(x,edges)=>String(edges.filter(v=>x>=v).length);
function segment(a){
 // Only completed closes before second search. Do not infer intraday high/low ordering.
 let peak=a[0].close,dd=0,peak_i=0,dd_peak=0,dd_low=0;
 for(let j=1;j<a.length;j++){
  if(a[j].close>peak){peak=a[j].close;peak_i=j}
  const d=pct(a[j].close,peak);if(d<dd){dd=d;dd_peak=peak_i;dd_low=j}
 }
 return {drawdown:dd,peak_i:dd_peak,trough_i:dd_low,first_to_peak:pct(a[dd_peak].close,a[0].close),trough_close:a[dd_low].close,peak_close:a[dd_peak].close};
}
function link(e,cal,at,events,observed,universe){
 const i=cal.indexOf(e.day),a=[at(e.day,e.code)];let saw=false,other=0;
 need(i>=0&&a[0],'PULLBACK_ANCHOR');
 for(let j=i+1;j<=i+WINDOW;j++){
  const d=cal[j],b=d?at(d,e.code):null;
  if(!d||!observed.has(d)||!universe[d]?.includes(e.code))return {status:'UNOBSERVED',saw,other};
  if(!b||b.market!==e.market||Math.abs(b.open/a.at(-1).close-1)>=.4)return {status:'INVALID_PATH',saw,other};
  const s=segment(a),next=events.get(d+'|'+e.code);
  if(s.drawdown<0){saw=true;if(next){
   return {status:'PAIRED',second:next,interval:j-i,intervening_signals:other,drawdown:s.drawdown,peak_day:cal[i+s.peak_i],trough_day:cal[i+s.trough_i],rise_before_pullback:s.first_to_peak,second_from_trough:pct(b.close,s.trough_close),second_from_peak:pct(b.close,s.peak_close),second_from_first:pct(b.close,a[0].close),second_vs_previous:pct(b.close,a.at(-1).close),second_low_vs_previous:pct(b.low,a.at(-1).low),amount_vs_first:b.amount/a[0].amount,amount_vs_pullback:b.amount/mean(a.slice(s.peak_i+1,s.trough_i+1).map(x=>x.amount)),relation:next.signalNames.some(x=>e.signalNames.includes(x))?'OVERLAP':'DIFFERENT',phase:b.close>s.trough_close?'ABOVE_PRIOR_TROUGH':b.close===s.trough_close?'AT_PRIOR_TROUGH':'BELOW_PRIOR_TROUGH'};
  }}
  if(next)other++;a.push(b);
 }
 return {status:saw||segment(a).drawdown<0?'NO_RESCAN_AFTER_PULLBACK':'NO_PULLBACK',saw:saw||segment(a).drawdown<0,other};
}
function stats(a,h){
 const rs=a.map(r=>r.second.results[h]),n=rs.length,rate=k=>n?100*k/n:null,hit=rs.filter(x=>x.hit15).length,down=rs.filter(x=>x.down10).length;
 return {n,stocks:new Set(a.map(r=>r.second.code)).size,dates:new Set(a.map(r=>r.second.day)).size,hit15:hit,hit15_pct:rate(hit),down10:down,down10_pct:rate(down),both:rs.filter(x=>x.hit15&&x.down10).length,mean:mean(rs.map(x=>x.return_pct)),median:median(rs.map(x=>x.return_pct)),outcomes:Object.fromEntries(labels.map(k=>[k,rs.filter(x=>x.label===k).length]))};
}
function values(r){
 const v={};
 const put=(k,x)=>{v[k]=num(x)?{raw:x,v:sign(x)}:typeof x==='string'&&x!=='UNKNOWN'?{raw:null,v:x}:{raw:null,v:'UNKNOWN'}};
 for(const k of ['interval','drawdown','rise_before_pullback','second_from_trough','second_from_peak','second_from_first','second_vs_previous','second_low_vs_previous','amount_vs_first','amount_vs_pullback'])put('PATH.'+k,r[k]);
 put('PATH.relation',r.relation);put('PATH.phase',r.phase);
 v['PATH.drawdown'].v=band(r.drawdown,[-20,-10,-5,-2,0]);
 v['PATH.rise_before_pullback'].v=band(r.rise_before_pullback,[0,2,5,10,20]);
 v['PATH.interval'].v=band(r.interval,[3,5,8]);
 for(const k of ['amount_vs_first','amount_vs_pullback'])v['PATH.'+k].v=band(r[k],[.5,1,1.5,2]);
 for(const [family,features] of Object.entries(r.second.features))for(const [key,x] of Object.entries(features)){
  const y=r.first.features[family]?.[key],k=family+'.'+key;
  v['SECOND.'+k]=x;
  if(!y||x.v==='UNKNOWN'||y.v==='UNKNOWN'){put('CHANGE.'+k,null);continue}
  if(num(x.raw)&&num(y.raw))put('CHANGE.'+k,x.raw-y.raw);
  else put('CHANGE.'+k,y.v+'>'+x.v);
 }
 return v;
}
function featureSummary(a,h,key){
 const known=a.filter(r=>r.v[key]?.v!=='UNKNOWN'&&r.v[key]?.v!==undefined);
 const good=known.filter(r=>r.second.results[h].label==='TARGET_MET_PROFIT'),bad=known.filter(r=>r.second.results[h].label==='TARGET_MISSED_LOSS');
 const bins=new Map();for(const r of known){const k=r.v[key].v;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(r)}
 const raw=group=>group.map(r=>r.v[key].raw).filter(num);
 return {key,known:known.length,unknown:a.length-known.length,known_baseline:stats(known,h),good_n:good.length,bad_n:bad.length,good_raw_n:raw(good).length,bad_raw_n:raw(bad).length,good_median:median(raw(good)),bad_median:median(raw(bad)),bins:[...bins].map(([value,g])=>({value,...stats(g,h),small_sample:new Set(g.map(r=>r.second.code)).size<30||new Set(g.map(r=>r.second.day)).size<3}))};
}
function cases(a,h,cal,at){
 const out=[];
 for(const relation of ['OVERLAP','DIFFERENT'])for(const label of labels){
  const group=a.filter(r=>r.relation===relation&&r.second.results[h].label===label).sort((a,b)=>a.second.results[h].return_pct-b.second.results[h].return_pct||a.second.day.localeCompare(b.second.day)||a.second.code.localeCompare(b.second.code));
  if(!group.length)continue;
  const r=group[Math.floor((group.length-1)/2)],e=r.second,i=cal.indexOf(r.first.day),j=cal.indexOf(e.day),{first,second,v,...path}=r;
  out.push({period:e.period,horizon:h,category:label,category_n:group.length,code:e.code,name:at(e.day,e.code).name||null,market:e.market,first_day:first.day,second_day:e.day,first_signals:first.signalNames,second_signals:e.signalNames,market_trend:e.features.CONTEXT_FLOW.market_trend.v,sequence:path,first_features:first.features,second_features:second.features,second_outcome:outcome(e,h,cal,at),price_path:cal.slice(Math.max(0,i-10),j+h+1).map(day=>{const b=at(day,e.code);return b?{day,open:b.open,high:b.high,low:b.low,close:b.close,amount:b.amount}:null})});
 }
 return out;
}
async function run(){
 const b=await bundle(),digest=createHash('sha256').update(JSON.stringify(b)).digest('hex'),all=await loadDays(b),cal=b.calendar,at=(d,c)=>all.get(d)?.get(c),events=new Map(b.events.map(e=>[e.day+'|'+e.code,e])),observed=new Set(b.sources.map(s=>s.day)),u=new Map(Object.entries(b.universe).map(([d,a])=>[d,new Set(a)]));
 const flow=JSON.parse(await readFile(join(ROOT,'flow-features.json'),'utf8'));
 need(flow.schema==='BLUE_DIRECTION_FLOW_FEATURES_V1'&&flow.source_digest===digest&&Object.keys(flow.features).length===b.events.length&&flow.proof.verified_days>0,'PULLBACK_FLOW_SOURCE');
 need(observed.size===19&&b.sources.every(s=>b.events.filter(e=>e.day===s.day).length===s.n),'PULLBACK_SCAN_SCOPE');
 for(const e of b.events){const f=flow.features[e.day+'|'+e.code];need(f&&'prior_flow_institution_buy_turn' in f,'PULLBACK_FLOW_MISSING');Object.assign(e.features.CONTEXT_FLOW,f);e.features.PRIOR_PATH=priorFeatures(e,cal,at,events,u,observed)}
 const counts={},pairs=new Map();let candidates=0;
 for(const e of b.events){
  const l=link(e,cal,at,events,observed,b.universe),k=e.period+'|'+l.status;counts[k]=(counts[k]??0)+1;
  if(l.status!=='PAIRED')continue;candidates++;
  const key=l.second.day+'|'+e.code,p=pairs.get(key);
  // One second-event outcome per day/code; most recent qualifying anchor, no outcome selection.
  if(!p||e.day>p.first.day)pairs.set(key,{first:e,...l});
 }
 const data=[...pairs.values()];for(const r of data)r.v=values(r);
 const rows=[],transition_rows=[],case_rows=[],coverage=[];
 for(const period of ['EARLY','LATE'])for(const h of [5,10]){
  const source=data.filter(r=>r.second.period===period),a=source.filter(r=>r.second.results[h].complete);
  for(const r of a)outcome(r.second,h,cal,at);
  coverage.push({period,horizon:h,paired:source.length,mature:a.length,unknown:source.length-a.length});
  if(!a.length)continue;
  case_rows.push(...cases(a,h,cal,at));
  const patterns=['ALL',...new Set(a.flatMap(r=>r.second.signalNames))].sort();
  for(const p of patterns)for(const relation of ['ALL','OVERLAP','DIFFERENT']){
   const g=a.filter(r=>(p==='ALL'||r.second.signalNames.includes(p))&&(relation==='ALL'||r.relation===relation));if(!g.length)continue;
   const keys=Object.keys(g[0].v).sort();
   rows.push({period,horizon:h,second_pattern:p,relation,baseline:stats(g,h),features:keys.map(k=>featureSummary(g,h,k))});
  }
  // Actual existing pattern transitions, including multi-signal overlap; not mutually exclusive.
  const m=new Map();
  for(const r of a)for(const p of new Set(r.first.signalNames))for(const q of new Set(r.second.signalNames)){
   const k=p+'|'+q;if(!m.has(k))m.set(k,[]);m.get(k).push(r);
  }
  for(const [k,g] of m)transition_rows.push({period,horizon:h,first_pattern:k.split('|')[0],second_pattern:k.split('|')[1],...stats(g,h)});
 }
 const report={schema:'BLUE_EXISTING_PATTERN_PULLBACK_V1',source_digest:digest,source_events:b.events.length,cutoff:b.cutoff,flow_proof:flow.proof,anchor_window:WINDOW,anchor_counts:counts,pair_candidates:candidates,unique_second_events:data.length,coverage,rows,transition_rows,cases:case_rows,writes:0,limits:['Existing corrected scanner replay only, not live discovery. Every frozen event can anchor. First later existing signal within 10 sessions after at least one strictly negative close-to-prior-peak drawdown observed before that later signal; no minimum tuned depth and no required second-day recovery. This is a descriptive pullback sequence definition, not new scanner rule. Continuous fall and rise-then-pullback distinguished by first-to-peak and second-from-trough fields, not assumed equivalent.','Stop at first unobserved scan, absent ticker, missing bar, market change or >=40% open discontinuity. No unobserved scan treated as negative. Multiple anchors linking to same second event deduplicated by latest qualifying first day without outcome selection. Anchor counts before deduplication. Same stocks/dates still correlated.','All second-signal features through its close; change second minus first raw values or categorical transition. Prior-path features exclude signal day. Flow cache authenticated; missing is UNKNOWN. No future data used to link; second NEXT_OPEN 5/10-day outcome verified independently from audited bars; +15 high and -10 low nonexclusive; six terminal classes.','All feature comparisons descriptive; multiple comparisons, small samples, no holdout. Second pattern and pair transitions may overlap. No new filters, no actual trades, no policy optimization, no production writes. No full-market non-signal comparator in this existing-pattern-only run. Names may be absent in audited source.']};
 await mkdir(join(ROOT,'public'),{recursive:true});await writeFile(join(ROOT,'public','EXISTING_PATTERN_PULLBACK.json'),JSON.stringify(report));
 console.log('BLUE_EXISTING_PATTERN_PULLBACK',JSON.stringify({events:b.events.length,candidates,unique_pairs:data.length,coverage,rows:rows.length,transitions:transition_rows.length,cases:case_rows.length,writes:0}));
}
function test(){
 const cal=['a','b','c','d','e'],e={day:'a',code:'A',market:'KOSPI',signalNames:['ENV20']},f={...e,day:'d'},g={...e,day:'b'};
 const bars=[100,110,95,101,120].map(c=>({close:c,open:c,high:c+1,low:c-1,amount:100,market:'KOSPI'})),at=d=>bars[cal.indexOf(d)],ev=new Map([['a|A',e],['b|A',g],['d|A',f]]),obs=new Set(cal),u=Object.fromEntries(cal.map(d=>[d,['A']]));
 const x=link(e,cal,at,ev,obs,u);need(x.status==='PAIRED'&&x.second.day==='d'&&x.relation==='OVERLAP'&&x.intervening_signals===1&&x.peak_day==='b'&&x.trough_day==='c'&&x.drawdown<0,'PULLBACK_TEST_LINK');
 need(link(e,cal,at,ev,new Set(['a','b','d','e']),u).status==='UNOBSERVED','PULLBACK_TEST_UNKNOWN');
 need(segment(bars.slice(0,2)).drawdown===0,'PULLBACK_TEST_NO_DROP');
 const y=link(e,cal,at,new Map([['b|A',g],['d|A',{...f,signalNames:['BB20']}]]),obs,u);need(y.relation==='DIFFERENT','PULLBACK_TEST_RELATION');
 need(segment(bars.slice(0,3)).peak_i===1&&segment(bars.slice(0,3)).trough_i===2,'PULLBACK_TEST_ORDER');
 console.log('BLUE_EXISTING_PATTERN_PULLBACK_TESTS 5');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)(async()=>{if(process.argv.includes('--test'))test();else await run()})().catch(e=>{console.error('BLUE_EXISTING_PATTERN_PULLBACK_FAILED',JSON.stringify({kind:e.name,reason:/^[A-Z_0-9]+$/.test(e.message)?e.message:'SANITIZED',frames:String(e.stack??'').split('\n').map(l=>l.match(/(?:existing-pattern-pullback|structural-stop-reentry|pre-discovery-path|direction-research)\.mjs:\d+:\d+/)?.[0]).filter(Boolean).slice(0,6)}));process.exitCode=1});
