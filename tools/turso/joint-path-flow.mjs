/** Fixed joint hypotheses; common-known cohorts, no parameter optimization. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {bundle} from './direction-research.mjs';
import {priorFeatures,loadDays} from './pre-discovery-path.mjs';
import {compare} from './discovery-high15-conditional.mjs';
const ROOT='output/direction',flowPath=()=>join(ROOT,'flow-features.json'),reportPath=()=>join(ROOT,'public','JOINT_PATH_FLOW.json'),need=(v,m)=>{if(!v)throw Error(m)},num=v=>typeof v==='number'&&Number.isFinite(v);
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b.length?(b[(b.length-1)>>1]+b[b.length>>1])/2:null};
const rate=(n,d)=>d?100*n/d:null;
const raw=(family,key,op)=>e=>{const x=e.features[family]?.[key]?.raw;return num(x)?op(x):null};
const cat=(family,key,op)=>e=>{const x=e.features[family]?.[key]?.v;return typeof x==='string'&&x!=='UNKNOWN'?op(x):null};
const eq=(f,k,v)=>cat(f,k,x=>x===v);
const PR='PRIOR_PATH',MA='MA',FL='CONTEXT_FLOW',TA='TECH_AMOUNT',P='PRICE';
const atoms={
 prior_drawdown:raw(PR,'pre20_first_open_to_last_close',x=>x<=-10),
 prior_higher_low:cat(PR,'pre10_high_low_transition',x=>x.endsWith('|UP')),
 prior_lower_high_low:eq(PR,'pre10_high_low_transition','DOWN|DOWN'),
 prior_range_contract:raw(PR,'pre10_half_range_ratio',x=>x<1),
 prior_amount_return:raw(PR,'pre5_half_amount_ratio',x=>x>=1.5&&x<2),
 prior_ma_converge:raw(PR,'pre_ma5_10_gap_change5',x=>x<0),
 prior_ma_bear:eq(PR,'pre_short_array','BEAR'),
 prior_foreign_turn:eq(FL,'prior_flow_foreign_total_buy_turn','YES'),
 prior_institution_turn:eq(FL,'prior_flow_institution_buy_turn','YES'),
 prior_institution_eases:eq(FL,'prior_flow_institution_selling_eases','YES'),
 prior_individual_four:eq(FL,'prior_flow_individual_5_positive_days','4'),
 prior_foreign_buy:eq(FL,'prior_flow_foreign_total_5_direction','BUY'),
 prior_institution_buy:eq(FL,'prior_flow_institution_5_direction','BUY'),
 prior_institution_sell:eq(FL,'prior_flow_institution_5_direction','SELL'),
 signal_institution_buy:eq(FL,'flow_institution_1_direction','BUY'),
 signal_ma224_rising:raw(MA,'ma224_slope_20',x=>x>0),
 signal_ma20_extended:raw(MA,'price_vs_ma20',x=>x>=20),
 signal_long_bear:eq(MA,'long_array','BEAR'),
 signal_stoch_gc:eq(TA,'stoch_12_5_5_gc','YES'),
 signal_amount_growth:raw(TA,'amount_ratio20',x=>x>=1.5),
 signal_low_range:raw(P,'prior10_range_position',x=>x<0)
};
// Fixed exploratory thresholds. These are hypotheses, not optimized or validated trading rules.
const rules=[
 ['DRAWDOWN_HIGHER_LOW',['prior_drawdown','prior_higher_low']],
 ['DRAWDOWN_AMOUNT_RETURN',['prior_drawdown','prior_amount_return']],
 ['BEAR_CONVERGENCE',['prior_ma_bear','prior_ma_converge']],
 ['CONVERGENCE_INSTITUTION_TURN',['prior_ma_converge','prior_institution_turn']],
 ['CONTRACTION_FOREIGN_TURN',['prior_range_contract','prior_foreign_turn']],
 ['LOW_RANGE_INDIVIDUAL_FOUR',['signal_low_range','prior_individual_four']],
 ['MA224_FOREIGN_BUY',['signal_ma224_rising','prior_foreign_buy']],
 ['LOWER_HIGHS_INSTITUTION_SELL',['prior_lower_high_low','prior_institution_sell']],
 ['LONG_BEAR_LOWER_LOWS',['signal_long_bear','prior_lower_high_low']],
 ['EXTENDED_INSTITUTION_SELL',['signal_ma20_extended','prior_institution_sell']],
 ['AMOUNT_RETURN_SIGNAL_GC',['prior_amount_return','signal_stoch_gc']],
 ['DRAWDOWN_CONVERGENCE_TURN',['prior_drawdown','prior_ma_converge','prior_institution_turn']],
 ['DRAWDOWN_AMOUNT_INSTITUTION',['prior_drawdown','prior_amount_return','signal_institution_buy']],
 ['RANGE_CONTRACT_EASING_GC',['prior_range_contract','prior_institution_eases','signal_stoch_gc']],
 ['AMOUNT_GROWTH_JOINT_BUY',['signal_amount_growth','prior_foreign_buy','prior_institution_buy']]
];
function stats(rows,h){
 const r=rows.map(e=>e.results[h]),n=r.length,hit=r.filter(x=>x.hit15).length,down=r.filter(x=>x.down10).length,win=r.filter(x=>x.return_pct>0).length,loss=r.filter(x=>x.return_pct<0).length;
 return {n,stocks:new Set(rows.map(e=>e.code)).size,dates:new Set(rows.map(e=>e.day)).size,hit15:hit,hit15_pct:rate(hit,n),down10:down,down10_pct:rate(down,n),profit:win,loss,profit_pct:rate(win,n),mean:mean(r.map(x=>x.return_pct)),median:median(r.map(x=>x.return_pct)),both:r.filter(x=>x.hit15&&x.down10).length};
}
function contrast(a,b,h){
 const aa=stats(a,h),bb=stats(b,h),ids=new Set(a.map(e=>e.day+'|'+e.code));
 need(!b.some(e=>ids.has(e.day+'|'+e.code)),'JOINT_OVERLAP');
 const match=field=>compare([...a,...b].map(e=>({...e,base:{market:e.market},result:{status:e.results[h][field]?'HIT':'MISS'}})),e=>ids.has(e.day+'|'+e.code)).overlap;
 const hit=match('hit15'),down=match('down10');
 return {a:aa,b:bb,hit_matched_pp:hit.difference_pp,down_matched_pp:down.difference_pp,matched_weight:hit.weight,small_sample:aa.stocks<30||bb.stocks<30||aa.dates<3||bb.dates<3||hit.weight<30};
}
export function analyze(rows,h,parts){
 const known=[],unknown_by_atom=Object.fromEntries(parts.map(p=>[p,0]));
 for(const e of rows){const values=parts.map(p=>atoms[p](e));values.forEach((v,i)=>{if(v===null)unknown_by_atom[parts[i]]++});if(values.every(v=>typeof v==='boolean'))known.push({e,mask:values.map(v=>v?'1':'0').join('')})}
 const n=parts.length,full='1'.repeat(n),groups=[];
 for(let i=0;i<2**n;i++){const mask=i.toString(2).padStart(n,'0');groups.push({mask,...stats(known.filter(x=>x.mask===mask).map(x=>x.e),h)})}
 need(groups.reduce((s,g)=>s+g.n,0)===known.length,'JOINT_PARTITION');
 const yes=known.filter(x=>x.mask===full).map(x=>x.e),rest=known.filter(x=>x.mask!==full).map(x=>x.e);
 const incremental=parts.map((p,i)=>({added_atom:p,...contrast(yes,known.filter(x=>x.mask===full.slice(0,i)+'0'+full.slice(i+1)).map(x=>x.e),h)}));
 const singles=parts.map((p,i)=>({atom:p,...contrast(known.filter(x=>x.mask[i]==='1').map(x=>x.e),known.filter(x=>x.mask[i]==='0').map(x=>x.e),h)}));
 return {parts,known:known.length,unknown:rows.length-known.length,unknown_by_atom,known_baseline:stats(known.map(x=>x.e),h),groups,all_vs_rest:contrast(yes,rest,h),incremental,singles};
}
let stage='START';
async function run(){
 stage='AUTHENTICATE_AND_READ_FLOW';
 const b=await bundle(),digest=createHash('sha256').update(JSON.stringify(b)).digest('hex'),p=JSON.parse(await readFile(flowPath(),'utf8'));
 need(p.schema==='BLUE_DIRECTION_FLOW_FEATURES_V1'&&p.source_digest===digest&&Object.keys(p.features).length===b.events.length&&p.proof.verified_days>0,'JOINT_FLOW_SOURCE');
 stage='VERIFY_PRICE_PATH';
 const all=await loadDays(b),at=(d,c)=>all.get(d)?.get(c),events=new Map(b.events.map(e=>[e.day+'|'+e.code,e])),observed=new Set(b.sources.map(s=>s.day)),universe=new Map(Object.entries(b.universe).map(([d,a])=>[d,new Set(a)]));
 stage='JOIN_FEATURES';
 for(const e of b.events){const f=p.features[e.day+'|'+e.code];need(f&&'prior_flow_institution_buy_turn' in f,'JOINT_FLOW_MISSING');Object.assign(e.features.CONTEXT_FLOW,f);e.features[PR]=priorFeatures(e,b.calendar,at,events,universe,observed)}
 stage='AGGREGATE';
 const out=[],patterns=['ALL',...new Set(b.events.flatMap(e=>e.signalNames))];
 for(const period of ['EARLY','LATE'])for(const h of [3,5,10,20]){
  const a=b.events.filter(e=>e.period===period&&e.results[h].complete);
  for(const pattern of patterns){const g=pattern==='ALL'?a:a.filter(e=>e.signalNames.includes(pattern));if(!g.length)continue;
   out.push({period,horizon:h,pattern,baseline:stats(g,h),rules:rules.map(([id,parts])=>({id,...analyze(g,h,parts)}))});
  }
 }
 stage='WRITE_REPORT';
 const report={schema:'BLUE_JOINT_PATH_FLOW_V1',source_digest:digest,cutoff:b.cutoff,source_events:b.events.length,flow_proof:p.proof,definitions:rules,rows:out,writes:0,limits:['Exploratory fixed hypotheses based on previous discovery results; no independent holdout.','Prior fields use D-1 or earlier; signal fields use D close; entry next open. All comparisons use same known feature subset; unknown not false.','Single and joint comparisons are descriptive and overlap in stocks/dates; same date-market matched differences not causal.','Positive hit rate and negative downside rate can coexist; terminal mean/median are not actual trading returns.','No promotion, production DB writes, or automated recommendations.']};
 await mkdir(join(ROOT,'public'),{recursive:true});await writeFile(reportPath(),JSON.stringify(report));
 console.log('BLUE_JOINT_PATH_FLOW',JSON.stringify({events:b.events.length,rows:out.length,rules:rules.length,flow_days:p.proof.verified_days,fill:p.proof.fill,writes:0}));
}
function test(){
 const make=(i,a,b)=>({day:'2026-11-02',code:String(i),market:'KOSPI',features:{PRIOR_PATH:{pre20_first_open_to_last_close:{raw:a},pre10_high_low_transition:{v:b}}},results:{5:{complete:true,hit15:i===1,down10:i===2,return_pct:i===1?10:-1}}});
 const rows=[make(1,-15,'DOWN|UP'),make(2,-15,'DOWN|DOWN'),make(3,-1,'UP|UP'),make(4,null,'UP|UP')];
 const x=analyze(rows,5,['prior_drawdown','prior_higher_low']);
 need(x.known===3&&x.unknown===1&&x.groups.find(g=>g.mask==='11').n===1,'JOINT_TEST');
 need(x.incremental[0].b.n===1&&x.incremental[1].b.n===1&&x.all_vs_rest.a.hit15===1,'JOINT_INCREMENTAL');
 need(x.all_vs_rest.hit_matched_pp===100&&x.all_vs_rest.small_sample,'JOINT_MATCH');
 need(x.singles[0].a.n===2&&x.singles[0].b.n===1,'JOINT_COMMON_KNOWN');
 need(!JSON.stringify(x).includes('"code"'),'JOINT_PRIVATE');
 const shaped=rows.map((e,i)=>({...e,features:{PRIOR_PATH:e.features.PRIOR_PATH,MA:{ma224_slope_20:{raw:i-2},long_array:{v:i%2?'BEAR':'MIXED'}},PRICE:{prior10_range_position:{raw:i-2}},TECH_AMOUNT:{amount_ratio20:{raw:i},stoch_12_5_5_gc:{v:i%2?'YES':'NO'}},CONTEXT_FLOW:{prior_flow_institution_buy_turn:{v:i%2?'YES':'NO'},prior_flow_foreign_total_5_direction:{v:'UNKNOWN'},prior_flow_individual_5_positive_days:{v:'4'}}}}));
 for(const [id,parts] of rules){need(parts.every(p=>typeof atoms[p]==='function'),'JOINT_RULE_ATOM');const report=analyze(shaped,5,parts);need(report.known+report.unknown===shaped.length&&report.groups.length===2**parts.length&&report.groups.reduce((n,g)=>n+g.n,0)===report.known,'JOINT_RULE_PARTITION');}
 need(flowPath()==='output/direction/flow-features.json'&&reportPath()==='output/direction/public/JOINT_PATH_FLOW.json','JOINT_PATH_TEST');
 console.log('BLUE_JOINT_PATH_FLOW_TESTS 21');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){(async()=>{if(process.argv.includes('--test'))test();else await run()})().catch(e=>{console.error('BLUE_JOINT_PATH_FLOW_FAILED',JSON.stringify({stage,kind:['Error','TypeError','ReferenceError','RangeError','SyntaxError'].includes(e.name)?e.name:'Other',reason:/^[A-Z_0-9]+$/.test(e.message)?e.message:'SANITIZED',frames:String(e.stack??'').split('\n').slice(1).map(l=>l.match(/(joint-path-flow|pre-discovery-path|direction-research|discovery-high15-conditional|eod-range-import)\.mjs:(\d+):(\d+)/)?.[0]).filter(Boolean).slice(0,8)}));process.exitCode=1})}
