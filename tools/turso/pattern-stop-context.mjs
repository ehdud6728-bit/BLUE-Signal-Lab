/** Export compact, derived per-event outcomes only, after authenticated prior replay.
 * No DB writes, no new scanner, no orders/reentry, no raw provider payload.
 */
import {riskPath,simulate,POLICIES} from './fixed-risk-reward.mjs';
import {closeExit} from './stop-line-context-audit.mjs';
const need=(x,m)=>{if(!x)throw Error(m)},pct=(p,e)=>100*(p/e-1),near=(a,b)=>Math.abs(a-b)<1e-8;
const MAP={BB20:'BB20_UPPER',BB30:'BB30_UPPER',BB40:'BB40_UPPER',BB20_LOWER:'BB20_LOWER',BB30_LOWER:'BB30_LOWER',BB30_LOWER_RECLAIM:'BB30_LOWER',BB40_LOWER:'BB40_LOWER',BB20_ALT:'BB20_UPPER_ALT',BB30_ALT:'BB30_UPPER_ALT',BB40_ALT:'BB40_UPPER_ALT',BB20_LOWER_ALT:'BB20_LOWER_ALT',BB30_LOWER_ALT:'BB30_LOWER_ALT',BB40_LOWER_ALT:'BB40_LOWER_ALT',ENV20:'ENV20_MID',ENV40:'ENV40_MID',ENV20_LOWER_TOUCH:'ENV20_LOWER_20PCT'};
const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const key=x=>x.day+'|'+x.code;
const fixed=POLICIES.find(x=>x.id==='S5_TIME'),fixed2=POLICIES.find(x=>x.id==='S5_R2');
const METHODS=['SIGNAL_LOW','CONFIRMED_PIVOT_LOW_2_2','RISING_TWO_PIVOT_SUPPORT','AMOUNT_BULL10_LOW','AMOUNT_BULL10_OPEN','AMOUNT_BULL10_BODY_MID','MA5','MA10','MA20','ENV20_LOWER','ATR14_2_5'];
export function storedCandidates(record,names,close){
 const ex=record.extras,unknown=Object.fromEntries(names.map(n=>[n,{state:'UNKNOWN_STORED_LINE'}]));
 if(ex?.diagnostic_status!=='R08_RESEARCH_EOD'||ex.valid_line_status!=='RESEARCH_UNVERIFIED'||typeof ex.valid_line_candidates_json!=='string')return unknown;
 let lines;try{lines=JSON.parse(ex.valid_line_candidates_json)}catch{return unknown}
 if(!Array.isArray(lines)||lines.length>30||lines.some(x=>!x||typeof x!=='object'||!names.includes(x.signal)))return unknown;
 for(const n of names){
  const matches=lines.filter(x=>x.signal===n);if(matches.length!==1||!Object.hasOwn(MAP,n))continue;
  const x=matches[0],p=x.price,g=x.gap_from_close_pct;
  if(x.line_key!==MAP[n]||!positive(p)||p<=.005||!Number.isFinite(g)||x.status!==(n==='ENV20_LOWER_TOUCH'?'LOWER_TOUCH_RESEARCH':'BODY_CROSS_RESEARCH'))continue;
  // Price was rounded to cents, gap to three decimal points; allow only that rounding interval.
  if(g<pct(close,p+.005)-.000501||g>pct(close,p-.005)+.000501)continue;
  unknown[n]={state:'STORED_CANDIDATE',price:p,line_key:x.line_key,gap:g,slope:Number.isFinite(x.slope_pct)?x.slope_pct:null};
 }
 return unknown;
}
function stopExit(path,stop,target=null,alt=false){
 const e=path[0].open;
 for(let i=0;i<path.length;i++){
  const b=path[i],s=b.low<=stop,t=target!==null&&b.high>=target;
  if(b.open<=stop)return {ret:pct(b.open,e),reason:'STOP_GAP',day:i+1};
  if(target!==null&&b.open>=target)return {ret:pct(target,e),reason:'TARGET',day:i+1};
  if(s||t){const use=t&&(!s||alt);return {ret:pct(use?target:stop,e),reason:use?'TARGET':'STOP',day:i+1,...(s&&t?{ambiguous:true}:{})}}
 }
 return {ret:pct(path.at(-1).close,e),reason:'TIME',day:path.length};
}
function outcome(x,l,path,h,verify=false){
 if(!l||!positive(l.price))return {state:l?.state??'UNKNOWN_LEVEL'};
 const p=l.price,e=path[0].open;
 if(p>=x.signal_close)return {state:'INVALID_SIGNAL_LEVEL',price:p};
 if(p>=e)return {state:'OPEN_AT_OR_BELOW_STOP',price:p};
 const risk=e-p,risk_pct=100*risk/e,t=e+2*risk;
 const time=stopExit(path,p),r2=stopExit(path,p,t),alt=stopExit(path,p,t,true),close=closeExit(path,p);
 if(verify){need(l.state==='OK'&&near(l.risk_pct,risk_pct)&&near(l.time.ret,time.ret)&&l.time.day===time.day&&l.time.reason===time.reason&&near(l.r2.ret,r2.ret)&&l.r2.day===r2.day&&l.r2.reason===r2.reason&&near(l.r2alt.ret,alt.ret),'PATTERN_STOP_H5_PARITY')}
 return {state:'OK',price:p,source_day:l.source_day??x.day,risk_pct,planned_R:x.resistance?(x.resistance.price-e)/risk:null,time,close,r2,r2alt:alt,stop_then15:time.reason.startsWith('STOP')&&path.slice(time.day).some(b=>b.high>=1.15*e)};
}
export function patternStopStudy(a,cal,at,stored){
 const rows=[],coverage={},checks={h5_path:0,h5_line:0};
 const count=(k)=>coverage[k]=(coverage[k]??0)+1;
 for(const x of a){
  const names=x.signals,origin=x.day<'2026-11-30'?'ORIGINAL':'RECENT',actual=stored.get(key(x));
  need(origin==='ORIGINAL'||actual,'PATTERN_STOP_STORED_SCOPE');
  for(const h of [5,10,20]){
   const p=riskPath(x.day,x.code,x.market,cal,at,h);
   const base={code:x.code,day:x.day,market:x.market,period:origin,signals:names,h};
   if(!p.path){if(h===5)need(x.reason===p.reason,'PATTERN_STOP_H5_MATURITY');count(origin+'|'+h+'|'+p.reason);rows.push({...base,state:p.reason});continue}
   need(!x.reason&&p.entry===x.entry,'PATTERN_STOP_ENTRY');
   if(h===5){need(near(p.close,x.hold)&&near(p.max,x.mfe)&&near(p.min,x.mae),'PATTERN_STOP_H5_PATH');checks.h5_path++}
   const f=simulate(p.path,fixed),f2=simulate(p.path,fixed2);
   if(h===5)need(near(f.return_pct,x.stop5)&&near(f2.return_pct,x.rr5),'PATTERN_STOP_FIXED_PARITY');
   const levels={};
   for(const m of METHODS){
    const l=x.lines[m];need(l,'PATTERN_STOP_METHOD');
    levels[m]=l.state==='OK'?outcome(x,l,p.path,h,h===5):{state:l.state,price:l.price??null};
    if(h===5&&l.state==='OK')checks.h5_line++;
   }
   const archived={};
   for(const n of names){
    const l=actual?.[n];
    archived[n]=l?.state==='STORED_CANDIDATE'?{...outcome(x,l,p.path,h),line_key:l.line_key,gap:l.gap,slope:l.slope,source:'R08_STORED_RESEARCH_UNVERIFIED'}:{state:origin==='ORIGINAL'?'ORIGINAL_REPLAY_LINE_NOT_EXPORTED':'UNKNOWN_STORED_LINE'};
   }
   count(origin+'|'+h+'|OK');
   rows.push({...base,state:'OK',entry:p.entry,signal_close:x.signal_close,resistance:x.resistance,hold:p.close,mfe:p.max,mae:p.min,hit15:p.hit15,down10:p.down10,fixed5:f.return_pct,fixed5_r2:f2.return_pct,fixed5_close:closeExit(p.path,p.entry*.95).ret,levels,archived});
  }
 }
 need(rows.length===3*a.length&&checks.h5_path===a.filter(x=>!x.reason).length,'PATTERN_STOP_COVERAGE');
 return {status:'PATTERN_STOP_CONTEXT_DERIVED_ONLY',primary:'Same-event risk bands and actual stored line candidates; H5 primary, H10/H20 coverage dependent',rows,coverage,checks,limits_context:['Original frozen replay has no exported exact scanner line price; only recent archived source candidates use R08 stored prices. R08 status RESEARCH_UNVERIFIED, not certified support or original proprietary line. No inference for missing.','H5 authenticated prior replay parity; H10/H20 only complete audited paths through 2026-12-11. No D60 possible. Entry next open, actual risk computed at opening price; hypothetical execution not proven.','Gross returns; deduct 0.3pp or 0.5pp in analysis. Fixed stop price, gap at open, target gap conservatively at target, both touched stop first and target-first sensitivity. Close breach next open; final breach closes at horizon. No tick or liquidity execution proof.','No raw market-wide OHLC, only derived per-event outcomes, no DB writes or selection. Repeated stocks, overlapping events, short periods, no independent source/corporate-action/OOS certification.']};
}
export function patternStopTests(){
 const ex={diagnostic_status:'R08_RESEARCH_EOD',valid_line_status:'RESEARCH_UNVERIFIED',valid_line_candidates_json:JSON.stringify([{signal:'BB20_LOWER',line_key:'BB20_LOWER',price:95,gap_from_close_pct:5.263,slope_pct:-1,status:'BODY_CROSS_RESEARCH'}])};
 need(storedCandidates({extras:ex},['BB20_LOWER'],100).BB20_LOWER.state==='STORED_CANDIDATE','PATTERN_TEST_STORED');
 need(storedCandidates({extras:{...ex,valid_line_status:'OTHER'}},['BB20_LOWER'],100).BB20_LOWER.state==='UNKNOWN_STORED_LINE','PATTERN_TEST_STATUS');
 need(storedCandidates({extras:ex},['BB20_LOWER'],110).BB20_LOWER.state==='UNKNOWN_STORED_LINE','PATTERN_TEST_GAP');
 const a=[{open:100,high:112,low:94,close:108}];
 need(stopExit(a,95,110).reason==='STOP'&&stopExit(a,95,110,true).reason==='TARGET','PATTERN_TEST_ORDER');
 need(stopExit([{open:90,high:95,low:88,close:94}],95).reason==='STOP_GAP','PATTERN_TEST_GAP_STOP');
 need(outcome({signal_close:100,resistance:null},{price:101},a,1).state==='INVALID_SIGNAL_LEVEL','PATTERN_TEST_INVALID');
 need(outcome({signal_close:105,resistance:null},{price:101},a,1).state==='OPEN_AT_OR_BELOW_STOP','PATTERN_TEST_OPEN');
 const cal=Array.from({length:21},(_,i)=>new Date(Date.UTC(2026,10,30+i)).toISOString().slice(0,10));
 const at=d=>({day:d,market:'KOSPI',open:100,high:105,low:96,close:d===cal[0]?100:101});
 const ret=pct(101,100),line={state:'OK',price:95,source_day:cal[0],risk_pct:5,time:{ret,day:5,reason:'TIME'},r2:{ret,day:5,reason:'TIME'},r2alt:{ret,day:5,reason:'TIME'}};
 const x={day:cal[0],code:'000001',market:'KOSPI',signals:['BB20_LOWER'],entry:100,signal_close:100,resistance:null,hold:ret,mfe:pct(105,100),mae:pct(96,100),stop5:ret,rr5:ret,lines:Object.fromEntries(METHODS.map(m=>[m,m==='SIGNAL_LOW'?line:{state:'UNKNOWN_LEVEL'}]))};
 const stored=new Map([[key(x),storedCandidates({extras:ex},x.signals,100)]]);
 const full=patternStopStudy([x],cal,at,stored);
 need(full.rows.length===3&&full.rows.every(r=>r.state==='OK'&&r.archived.BB20_LOWER.state==='OK')&&full.checks.h5_line===1,'PATTERN_TEST_FULL');
 const short=patternStopStudy([x],cal.slice(0,6),at,stored);
 need(short.rows[0].state==='OK'&&short.rows.slice(1).every(r=>r.state==='HORIZON_NOT_MATURE'),'PATTERN_TEST_CUTOFF');
 need(patternStopStudy([x],cal,at,new Map([[key(x),{}]])).rows[0].archived.BB20_LOWER.state==='UNKNOWN_STORED_LINE','PATTERN_TEST_UNKNOWN');
 return 10;
}
