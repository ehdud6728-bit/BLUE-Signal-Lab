/** Forward-only, one normalized virtual trade per symbol. No broker orders. */
export const VERSION='BLUE_AI_PAPER_V1';
export const COST=.0015; // illustrative all-in per side, NOT verified fee/tax/slippage
export const FRESH_MS=20*60_000;
export const ACTIONS=['WAIT','ENTER','HOLD','SELL_HALF','EXIT','STOP'];
const DAY=/^20\d{2}-\d{2}-\d{2}$/;
const check=(v,m)=>{if(!v)throw Error(m)};
const money=n=>Number.isSafeInteger(n)&&n>0;
const stamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
export function session(at){
 const d=new Date(at+9*3600_000),day=d.toISOString().slice(0,10),m=d.getUTCHours()*60+d.getUTCMinutes();
 return {day,regular:d.getUTCDay()>0&&d.getUTCDay()<6&&m>=540&&m<920,close:Date.parse(day+'T06:20:00Z')};
}
export function validObservation(q,now){
 return !!q&&/^\d{6}$/.test(q.code)&&DAY.test(q.day)&&stamp(q.at)&&Date.parse(q.at)<=now&&session(Date.parse(q.at)).regular&&session(Date.parse(q.at)).day===q.day&&money(q.price)&&Number.isSafeInteger(q.volume)&&q.volume>=0;
}
export function quoteRow(r,now){
 try{
  const p=JSON.parse(String(r.payload_json)),q={code:String(r.code),day:String(r.trade_date),at:String(r.received_at_utc),price:p.price,volume:p.accumulated_volume};
  if(!validObservation(q,now)||now-Date.parse(q.at)>FRESH_MS||q.day!==session(now).day||p.code!==q.code||p.trade_date_kst!==q.day||p.received_at_utc!==q.at||r.market!=='J'||p.market!=='J'||p.phase!=='KRX_REGULAR'||p.source!=='KIS_REST_INQUIRE_PRICE'||p.research_only!==true||p.reported_trade_date!=null&&p.reported_trade_date!==q.day.replaceAll('-','')||!['KIS_REPORTED_TRADE_DATE','COLLECTOR_KST_REGULAR_SESSION'].includes(p.provisional_date_basis)||p.provisional_status!=='IN_PROGRESS'||![p.open,p.high,p.low].every(money)||p.high<Math.max(p.open,p.low,p.price)||p.low>Math.min(p.open,p.high,p.price)||!DAY.test(p.eod_asof)||p.eod_asof>=q.day)return null;
  return {...q,open:p.open,high:p.high,low:p.low,reference:p.eod_asof,date_basis:p.provisional_date_basis,raw:p};
 }catch{return null}
}
export function historyRow(r,now){
 const q={code:String(r.code),day:String(r.trade_date),at:String(r.received_at_utc),price:Number(r.price),volume:Number(r.volume)};
 return r.market==='J'&&r.phase==='KRX_REGULAR'&&validObservation(q,now)?q:null;
}
export function initial(code){
 return {version:VERSION,code,status:'WATCH',first:null,last:null,entry:null,exit:null,remaining:0,grossCash:0,netCash:0,peakEquity:1,mdd:0,pending:null,lastDecision:null,firstHigh:null,firstLow:null,postExitHigh:null,postExitLow:null,review:null,decisions:0};
}
const netFactor=x=>x*(1-COST)/(1+COST);
export function scores(s){
 const invalid=s.review&&s.status!=='CLOSED',marked=invalid?null:s.exit?.price??s.last?.price,ratio=s.entry&&marked?marked/s.entry.price:null;
 const gross=ratio===null?null:100*(s.grossCash+s.remaining*ratio-1);
 const net=ratio===null?null:100*(s.netCash+s.remaining*netFactor(ratio)-1);
 return {gross,net,entryHold:ratio===null?null:100*(netFactor(ratio)-1),firstHold:s.first&&marked?100*(netFactor(marked/s.first.price)-1):null,mdd:s.entry&&!invalid?100*s.mdd:null,postExitHigh:s.exit&&!s.review&&s.postExitHigh!==null?100*(s.postExitHigh/s.exit.price-1):null,postExitLow:s.exit&&!s.review&&s.postExitLow!==null?100*(s.postExitLow/s.exit.price-1):null};
}
const copy=s=>JSON.parse(JSON.stringify(s));
export function observe(old,q,now){
 check(validObservation(q,now)&&q.code===old.code,'PAPER_BAD_OBSERVATION');
 if(old.last&&Date.parse(q.at)<=Date.parse(old.last.at))return null;
 const s=copy(old),events=[];
 // Adjacent observed-price jump is a conservative integrity hold, not a stop rule.
 if(s.last&&Math.abs(q.price/s.last.price-1)>=.4&&!s.review){s.review=s.status==='CLOSED'?'POST_EXIT_PRICE_DISCONTINUITY':'PRICE_DISCONTINUITY_REVIEW';s.pending=null;if(s.status!=='CLOSED')s.status='REVIEW';events.push('PRICE_DISCONTINUITY_REVIEW')}
 s.last=q;
 if(s.review)return {state:s,events};
 if(!s.first)s.first=q;
 s.firstHigh=Math.max(s.firstHigh??q.price,q.price);s.firstLow=Math.min(s.firstLow??q.price,q.price);
 const p=s.pending;
 if(p&&Date.parse(q.at)>Date.parse(p.issued_at)){
  if(q.day!==p.day||Date.parse(q.at)>Date.parse(p.expires_at)){s.pending=null;events.push('EXPIRED_NO_OBSERVED_FILL')}
  else{
   if(p.action==='ENTER'){check(!s.entry&&s.status==='WATCH','PAPER_STATE');s.entry=q;s.status='OPEN';s.remaining=1;events.push('ENTRY_PROXY')}
   else{
    check(s.status==='OPEN'&&s.entry&&s.remaining>0,'PAPER_STATE');
    const qty=p.action==='SELL_HALF'?.5:s.remaining;
    check(qty<=s.remaining,'PAPER_SIZE');
    const ratio=q.price/s.entry.price;s.grossCash+=qty*ratio;s.netCash+=qty*netFactor(ratio);s.remaining-=qty;
    if(s.remaining===0){s.exit={...q,reason:p.action};s.status='CLOSED';s.postExitHigh=q.price;s.postExitLow=q.price}
    events.push(p.action==='STOP'?'STOP_PROXY':p.action==='SELL_HALF'?'PARTIAL_PROXY':'EXIT_PROXY');
   }
   s.pending=null;
  }
 }
 if(s.status==='OPEN'||events.some(x=>['STOP_PROXY','EXIT_PROXY'].includes(x))){
  const eq=s.netCash+s.remaining*netFactor(q.price/s.entry.price);
  s.peakEquity=Math.max(s.peakEquity,eq);s.mdd=Math.min(s.mdd,eq/s.peakEquity-1);
 }
 if(s.status==='CLOSED'){s.postExitHigh=Math.max(s.postExitHigh??q.price,q.price);s.postExitLow=Math.min(s.postExitLow??q.price,q.price)}
 return {state:s,events};
}
export function expire(old,now){
 if(!old.pending||now<=Date.parse(old.pending.expires_at))return null;
 const s=copy(old);s.pending=null;return {state:s,events:['EXPIRED_NO_OBSERVED_FILL']};
}
export function allowed(s){
 return s.review||s.pending||s.status==='CLOSED'?[]:s.status==='OPEN'?['HOLD',...(s.remaining===1?['SELL_HALF']:[]),'EXIT','STOP']:['WAIT','ENTER'];
}
export function validateDecision(x,s,refs){
 check(x&&Object.keys(x).length===4&&x.code===s.code&&allowed(s).includes(x.action)&&typeof x.reason==='string'&&x.reason.trim().length>0&&x.reason.length<=280&&!/[\u0000-\u001f<>]/.test(x.reason)&&Array.isArray(x.refs)&&x.refs.length>=1&&x.refs.length<=6&&new Set(x.refs).size===x.refs.length&&x.refs.every(k=>refs.includes(k)),'PAPER_BAD_AI_DECISION');
 return {code:x.code,action:x.action,reason:x.reason.trim(),refs:x.refs};
}
export function decide(old,d,slot,issued,model,refs){
 const s=copy(old);const now=Date.parse(issued),q=s.last;
 check(slot.code===s.code&&['BASIC','PRECISE'].includes(slot.kind)&&stamp(slot.window_end)&&q&&validObservation(q,now)&&session(now).regular&&q.day===session(now).day&&now-Date.parse(q.at)<=FRESH_MS&&Date.parse(q.at)>=Date.parse(slot.window_end)&&(!s.lastDecision||Date.parse(slot.window_end)>Date.parse(s.lastDecision.window_end)),'PAPER_STALE_OR_DUPLICATE');
 const decision=validateDecision(d,s,refs);
 s.lastDecision={...decision,issued_at:issued,reference_at:q.at,reference_price:q.price,window_end:slot.window_end,kind:slot.kind,model};s.decisions++;
 if(!['WAIT','HOLD'].includes(d.action))s.pending={action:d.action,day:q.day,issued_at:issued,expires_at:new Date(Math.min(now+FRESH_MS,session(now).close)).toISOString()};
 return s;
}
export function summarize(states){
 const done=states.filter(s=>s.status==='CLOSED').map(scores),a=done.map(x=>x.net).sort((a,b)=>a-b),gain=a.filter(x=>x>0),loss=a.filter(x=>x<0),sum=v=>v.reduce((s,x)=>s+x,0),mean=v=>v.length?sum(v)/v.length:null;
 const watch=states.filter(s=>s.status==='WATCH'&&s.first&&s.last&&!s.review).map(s=>scores(s).firstHold).filter(x=>x!==null);
 return {watchMarked:watch.length,watchMean:mean(watch),watchPositive:watch.filter(x=>x>0).length,watchNegative:watch.filter(x=>x<0).length,tracked:states.length,watch:states.filter(s=>s.status==='WATCH').length,open:states.filter(s=>s.status==='OPEN').length,closed:a.length,review:states.filter(s=>s.review!==null).length,pending:states.filter(s=>s.pending).length,winRate:a.length?100*gain.length/a.length:null,mean:mean(a),median:a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:null,payoff:gain.length&&loss.length?mean(gain)/-mean(loss):null,pf:loss.length?sum(gain)/-sum(loss):null,meanEntryHold:mean(done.map(x=>x.entryHold)),meanFirstHold:mean(done.map(x=>x.firstHold)),meanPairedDelta:mean(done.map(x=>x.net-x.entryHold))};
}
