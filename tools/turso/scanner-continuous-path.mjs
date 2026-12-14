/** All existing discovery events, continuous observations through authenticated cutoff.
 * No trigger screen, no 5-day deadline, no strategy, no DB writes.
 */
const need=(x,m)=>{if(!x)throw Error(m)},near=(a,b)=>Math.abs(a-b)<1e-8;
const pct=(a,b)=>100*(a/b-1),key=x=>x.day+'|'+x.code;
const valid=b=>b&&[b.open,b.high,b.low,b.close].every(x=>Number.isSafeInteger(x)&&x>0)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close);
const same=(a,b,market)=>valid(a)&&valid(b)&&a.market===market&&b.market===market&&Math.abs(b.open/a.close-1)<.4;
export function observationState(a,n){
 if(a.length<n)return 'UNKNOWN';
 const v=a.slice(-n),r=pct(v.at(-1),v[0]),width=pct(Math.max(...v),Math.min(...v));
 const slope=v.reduce((s,p,j)=>s+(j-(n-1)/2)*Math.log(p),0);
 if(Math.abs(r)<=3+1e-10&&width<=10+1e-10)return 'SIDEWAYS';
 if(r>3+1e-10&&slope>0)return 'UP';
 if(r< -3-1e-10&&slope<0)return 'DOWN';
 return 'MIXED';
}
export function observePath(e,cal,at){
 const i=cal.indexOf(e.day),base=at(e.day,e.code);
 need(i>=0&&valid(base)&&base.market===e.market,'SCANNER_PATH_ANCHOR');
 let start=i;
 while(start>0&&i-start<223&&same(at(cal[start-1],e.code),at(cal[start],e.code),e.market))start--;
 const hist=cal.slice(start,i+1).map(d=>at(d,e.code).close);
 const initial=hist.length<5?'UNKNOWN':base.close*5>hist.slice(-5).reduce((s,v)=>s+v,0)?'ABOVE':base.close*5<hist.slice(-5).reduce((s,v)=>s+v,0)?'BELOW':'EQUAL';
 let last=null,firstRecovery=null,firstBelow=null,firstHeld3=null,firstSide=null,firstExit=null,streak=0,sideRun=0,maxSideRun=0,endReason='CUTOFF';
 const path=[],closes=[];
 let lastAbove=null,firstAbove112=null,firstAbove224=null,initial112=null,initial224=null;
 for(let j=i;j<cal.length;j++){
  const d=cal[j],b=at(d,e.code),t=j-i;
  if(t){
   if(!b){endReason='MISSING_BAR';break}
   if(b.market!==e.market){endReason='MARKET_CHANGED';break}
   if(!valid(b)){endReason='INVALID_BAR';break}
   if(Math.abs(b.open/last.close-1)>=.4){endReason='PRICE_DISCONTINUITY';break}
   hist.push(b.close);
  }
  closes.push(b.close);last=b;
  const ma=n=>hist.length>=n?hist.slice(-n).reduce((s,v)=>s+v,0)/n:null;
  const m=ma(5),above=m===null?null:b.close>m,st=observationState(closes,10),st20=observationState(closes,20);
  if(above!==null){
   if(!above&&firstBelow===null)firstBelow=t;
   if(t&&above&&lastAbove===false&&firstRecovery===null)firstRecovery=t;
   streak=above?streak+1:0;if(streak>=3&&firstHeld3===null)firstHeld3=t;
  }else streak=0;
  lastAbove=above;
  if(st==='SIDEWAYS'){if(firstSide===null)firstSide=t;sideRun++;maxSideRun=Math.max(maxSideRun,sideRun)}
  else{if(sideRun&&firstExit===null)firstExit={day:t,state:st};sideRun=0}
  const m112=ma(112),m224=ma(224);
  if(!t){initial112=m112===null?null:b.close>m112;initial224=m224===null?null:b.close>m224}
  if(initial112===false&&m112!==null&&b.close>m112&&firstAbove112===null)firstAbove112=t;
  if(initial224===false&&m224!==null&&b.close>m224&&firstAbove224===null)firstAbove224=t;
  path.push({d:t,date:d,open:b.open,high:b.high,low:b.low,close:b.close,ma5:m,above5:above,state10:st,state20:st20,ret:pct(b.close,base.close)});
 }
 return {code:e.code,day:e.day,market:e.market,period:e.day<'2026-11-30'?'ORIGINAL':'RECENT',signals:e.signalNames,signal_close:base.close,initial,firstRecovery,firstBelow,firstHeld3,firstSide,firstExit,maxSideRun,initial112,initial224,firstAbove112,firstAbove224,observed_days:path.length-1,endReason,path};
}
export function scannerPathStudy(events,cal,at,old){
 need(events.length===6638&&new Set(events.map(key)).size===events.length,'SCANNER_PATH_LEDGER');
 need(old.mode==='pattern_stop_context'&&old.events===6638&&old.writes===0&&old.cutoff===cal.at(-1),'SCANNER_PATH_PRIOR');
 const prev=new Map();
 for(const x of old.rows){const k=key(x)+'|'+x.h;need(!prev.has(k),'SCANNER_PATH_DUP');prev.set(k,x)}
 need(prev.size===events.length*3,'SCANNER_PATH_PRIOR_N');
 const checks={anchor:0,initial_ma5:0,paths:0,pending:0},rows=events.map(e=>{
  const x=observePath(e,cal,at);
  for(const h of [5,10,20]){
   const p=prev.get(key(e)+'|'+h);
   need(p&&p.market===e.market&&JSON.stringify(p.signals)===JSON.stringify(e.signalNames),'SCANNER_PATH_SIGNAL_PARITY');checks.anchor++;
   if(p.state==='OK'){
    need(x.observed_days>=h&&x.signal_close===p.signal_close,'SCANNER_PATH_MATURE_PARITY');
    const a=x.path.slice(1,h+1),entry=a[0].open;
    need(entry===p.entry&&near(pct(a.at(-1).close,entry),p.hold)&&near(pct(Math.max(...a.map(b=>b.high)),entry),p.mfe)&&near(pct(Math.min(...a.map(b=>b.low)),entry),p.mae),'SCANNER_PATH_PRICE_PARITY');
    checks.paths+=4;
    if(h===5&&p.levels.MA5?.price!=null){need(near(x.path[0].ma5,p.levels.MA5.price),'SCANNER_PATH_MA5_PARITY');checks.initial_ma5++}
   }else{need(x.observed_days<h,'SCANNER_PATH_PENDING_PARITY');checks.pending++}
  }
  return x;
 });
 return {status:'SCANNER_CONTINUOUS_PATH_OBSERVATION_ONLY',rows,checks,primary:'ALL existing discoveries; D0 through last contiguous authenticated daily bar; no recovery deadline',limits_context:['Original 3775 frozen corrected replay and recent 2863 archived EOD. Actual recorded discovery dates only; no assertion of live receipt for original replay. Cutoff fixed to authenticated 2026-12-11; no artificial D5 cap. Missing/discontinuity censors remaining path.','SMA5 recalculated daily from contiguous bars, equality not above. Unknown warmup stays null. First upward crossing after below/equal; initially above separate. 10/20 closing-window state proxy: abs endpoint return <=3% and close width <=10% sideways; directional >3% and matching fitted log slope; mixed otherwise. State recognition dates, not proprietary rules or causal conclusions.','112/224 require enough authenticated prior contiguous bars, not backfilled or inferred. Current frozen short source does not contain long MA warmup. No D60/120/240 actual outcomes yet.','Raw prices restricted to recorded discovered events and verified daily observations. Returns gross from discovery close, not executable trade P&L. Repeated exposures, same-source corporate action and independent vendor validation pending. No operational changes or trading rule.']};
}
export function scannerPathTests(){
 need(observationState([100,101,99,100,102,99,100,101,100,102],10)==='SIDEWAYS','SCANNER_TEST_SIDE');
 need(observationState(Array.from({length:10},(_,i)=>100+i),10)==='UP','SCANNER_TEST_UP');
 need(observationState(Array.from({length:10},(_,i)=>100-i),10)==='DOWN','SCANNER_TEST_DOWN');
 need(observationState([100,100],10)==='UNKNOWN','SCANNER_TEST_WARMUP');
 const cal=Array.from({length:20},(_,i)=>String(i).padStart(2,'0')),close=[105,104,103,102,101,100,99,98,97,96,95,94,93,92,100,101,102,103,104,105];
 const at=d=>{const c=close[cal.indexOf(d)];return {market:'KOSPI',open:c,high:c+1,low:c-1,close:c}};
 const e={day:'04',market:'KOSPI',code:'000001',signalNames:['BB20_LOWER']};
 const x=observePath(e,cal,at);need(x.initial==='BELOW'&&x.firstRecovery===10&&x.observed_days===15,'SCANNER_TEST_LATE');
 const cut=observePath(e,cal.slice(0,10),at);need(cut.firstRecovery===null&&cut.endReason==='CUTOFF','SCANNER_TEST_CENSOR');
 const gap=observePath(e,cal,d=>d==='08'?null:at(d));need(gap.observed_days===3&&gap.endReason==='MISSING_BAR','SCANNER_TEST_MISSING');
 const warm=observePath({...e,day:'00'},cal,at);need(warm.initial==='UNKNOWN'&&warm.path[0].ma5===null&&warm.path[4].ma5!==null,'SCANNER_TEST_UNKNOWN');
 return 8;
}
