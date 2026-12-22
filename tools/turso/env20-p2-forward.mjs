/** Frozen prospective observation, separate Turso research ledger. No D1, ranking, scanner, order or API changes. */
import {createHash,randomBytes,createCipheriv,publicEncrypt,constants,createPublicKey} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export const VERSION='ENV20_P2_FORWARD_V1_20261222',START='2026-12-22',TABLE='blue_env20_p2_forward_v1';
const PATTERN='ENV20_LOWER_TOUCH',HASH=/^[a-f0-9]{64}$/,CODE=/^[0-9A-Z]{6}$/;
const sha=x=>createHash('sha256').update(x).digest('hex'),hash=x=>sha(JSON.stringify(x)),need=(x,m)=>{if(!x)throw Error(m)};
const q=(db,sql,args=[])=>db.execute({sql,args});
const num=x=>x===null||x===undefined||x===''?null:Number(x),pos=x=>Number.isSafeInteger(x)&&x>0;
const day=x=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const kst=n=>new Date(n.getTime()+9*3600000).toISOString(),pct=(a,b)=>100*(a/b-1),ph=a=>a.map(()=>'?').join(',');
const med=a=>{let z=[...a].sort((x,y)=>x-y),n=z.length;return n?(z[(n-1)>>1]+z[n>>1])/2:null};
const key=(d,c)=>d+'|'+c;
const clean=b=>({day:String(b.trade_day),code:String(b.code),market:String(b.market),open:num(b.open),high:num(b.high),low:num(b.low),close:num(b.close),volume:num(b.volume),amount:num(b.amount)});
const valid=b=>b&&day(b.day)&&CODE.test(b.code)&&['KOSPI','KOSDAQ'].includes(b.market)&&[b.open,b.high,b.low,b.close].every(pos)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close);
const contiguous=bars=>bars.every(valid)&&bars.every((b,i)=>!i||(b.market===bars[0].market&&5*Math.abs(b.open-bars[i-1].close)<2*bars[i-1].close));
const capSchema=b=>b?.version===VERSION&&day(b.day)&&typeof b.captured_at==='string'&&kst(new Date(b.captured_at)).slice(0,10)===b.day&&Array.isArray(b.discoveries)&&Array.isArray(b.observations)&&Array.isArray(b.outcomes);
export function calendarCheck(cal,target){
 need(cal?.source==='KRX_KOSPI_KOSDAQ_INDEX_CALENDAR'&&cal.cutoff===target&&Array.isArray(cal.sessions)&&cal.sessions.length>=41,'P2_CALENDAR_PROOF');
 const s=cal.sessions;need(s.at(-1)===target&&s.every((d,i)=>day(d)&&(!i||d>s[i-1])),'P2_CALENDAR_ORDER');return s;
}
export async function targetDay(db,mode,now=new Date()){
 const t=kst(now),today=t.slice(0,10),hh=t.slice(11,16);
 if(mode==='capture'){
  if(today<START||hh<'16:00')return null;
  const rr=(await q(db,'SELECT trade_day FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',[today])).rows;
  return rr.length===1?today:null;
 }
 need(mode==='preview','P2_MODE');
 const r=(await q(db,'SELECT trade_day FROM blue_eod_ingest_audit_v1 WHERE trade_day '+(hh<'16:00'?'<':'<=')+' ? ORDER BY trade_day DESC LIMIT 1',[today])).rows;
 return r.length===1&&day(String(r[0].trade_day))?String(r[0].trade_day):null;
}
export async function receipts(db,days){
 const a=(await q(db,'SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day BETWEEN ? AND ? ORDER BY trade_day',[days[0],days.at(-1)])).rows;
 const set=new Set(days);need(a.every(r=>set.has(String(r.trade_day))),'P2_EOD_CALENDAR_MISMATCH');
 const counts=(await q(db,'SELECT trade_day,COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day BETWEEN ? AND ? GROUP BY trade_day',[days[0],days.at(-1)])).rows;
 need(counts.every(r=>set.has(String(r.trade_day))),'P2_PRICE_CALENDAR_MISMATCH');
 const cm=new Map(counts.map(r=>[String(r.trade_day),num(r.n)])),out=new Map();
 for(const r of a){const d=String(r.trade_day),n=num(r.row_count);need(!out.has(d),'P2_DUP_RECEIPT');
 if(pos(n)&&n>=1700&&n<=10000&&cm.get(d)===n&&String(r.source).startsWith('KRX_')&&HASH.test(String(r.day_sha256)))out.set(d,{n,hash:String(r.day_sha256)});}
 return out;
}
export async function signals(db,days,verified){
 const a=(await q(db,'SELECT trade_day,row_count,observed_stocks,signal_events,source_payload_sha256 FROM blue_research_signal_audit_v1 WHERE trade_day BETWEEN ? AND ? ORDER BY trade_day',[days[0],days.at(-1)])).rows;
 const am=new Map();for(const r of a){const d=String(r.trade_day),n=num(r.row_count),events=num(r.signal_events),v=verified.get(d);
  if(!v||v.n!==num(r.observed_stocks)||!Number.isSafeInteger(n)||n<0||n>v.n||!Number.isSafeInteger(events)||events<n||events>30*n||!HASH.test(String(r.source_payload_sha256)))continue;
  need(!am.has(d),'P2_DUP_SIGNAL_AUDIT');am.set(d,{n,events,hash:String(r.source_payload_sha256),rows:[]});
 }
 const rows=(await q(db,'SELECT s.trade_day,s.code,s.signal_names,s.source_payload_sha256,e.name FROM blue_research_signals_v1 s JOIN blue_eod_daily_v1 e ON s.trade_day=e.trade_day AND s.code=e.code WHERE s.trade_day BETWEEN ? AND ? ORDER BY s.trade_day,s.code LIMIT 30001',[days[0],days.at(-1)])).rows;
 need(rows.length<=30000,'P2_SIGNAL_BOUND');
 for(const r of rows){const d=String(r.trade_day),a=am.get(d);if(!a)continue;
  const c=String(r.code),names=String(r.signal_names).split(',');need(CODE.test(c)&&String(r.source_payload_sha256)===a.hash&&names.length<=30&&names.every(x=>/^[A-Z0-9_]{2,60}$/.test(x))&&names.join(',')===[...new Set(names)].sort().join(','),'P2_SIGNAL_PROOF');
  a.rows.push({day:d,code:c,name:String(r.name??''),names});
 }
 const seeds=[];for(const [d,v] of am){need(v.rows.length===v.n&&new Set(v.rows.map(r=>r.code)).size===v.n&&v.rows.reduce((n,r)=>n+r.names.length,0)===v.events,'P2_SIGNAL_COUNT');
 for(const r of v.rows)if(r.names.includes(PATTERN))seeds.push({day:d,code:r.code,name:r.name,signal_hash:v.hash});}
 return {seeds,audited:[...am.keys()].sort()};
}
export async function readPrices(db,days,codes){
 const map=new Map();need(codes.length<=1000,'P2_CODE_BOUND');
 for(let i=0;i<codes.length;i+=40){const cs=codes.slice(i,i+40);
  const r=(await q(db,'SELECT trade_day,code,market,open,high,low,close,volume,amount FROM blue_eod_daily_v1 WHERE trade_day IN ('+ph(days)+') AND code IN ('+ph(cs)+') ORDER BY code,trade_day LIMIT '+(days.length*cs.length+1),[...days,...cs])).rows;
  need(r.length<=days.length*cs.length,'P2_PRICE_BOUND');for(const z of r){const b=clean(z),k=key(b.day,b.code);need(days.includes(b.day)&&cs.includes(b.code)&&!map.has(k),'P2_PRICE_KEY');map.set(k,b);}
 }return map;
}
export const window=(d,c,cal,prices,verified,lo,hi)=>{const i=cal.indexOf(d);if(i+lo<0||i+hi>=cal.length)return null;const ds=cal.slice(i+lo,i+hi+1);const bars=ds.map(t=>verified.has(t)?prices.get(key(t,c)):undefined);return contiguous(bars)?bars:null;};
export function classifyDiscovery(r,cal,prices,verified){
 const b=window(r.day,r.code,cal,prices,verified,-20,0);
 if(!b||b.some(z=>!Number.isSafeInteger(z.amount)||z.amount<0))return {...r,status:'UNKNOWN_HISTORY'};
 const total=b.slice(0,20).reduce((s,z)=>s+BigInt(z.amount),0n),a=BigInt(b.at(-1).amount);
 if(total<=0n)return {...r,status:'UNKNOWN_AMOUNT'};
 const inBand=40n*a>=total&&20n*a<total;
 return {...r,status:inBand?'TARGET':'OUTSIDE_BAND',market:b.at(-1).market,d0_close:b.at(-1).close,d0_low:b.at(-1).low,amount_numerator:String(20n*a),amount_denominator:String(total),history_hash:hash(b)};
}
// Strict original path. No future values used at each as-of. Int comparisons avoid float boundaries.
export function pathState(b){
 const n=b.length-1,c=b.map(z=>z.close);let first=null;
 for(let j=1;j<=Math.min(5,n);j++)if(BigInt(c[j])*100n>=BigInt(c[0])*103n){first=j;break;}
 if(first===null)return {stage:n>=5?'NO_FIRST_WAVE':'WAIT_FIRST_WAVE'};
 let pk=first,l=null;for(let j=first+1;j<=Math.min(10,n);j++){if(c[j]>c[pk])pk=j;else if(BigInt(c[j])*100n<=BigInt(c[pk])*97n){l=j;break;}}
 if(l===null)return {stage:n>=10?'NO_P2':'WAIT_P2',first,peak:pk};
 const k=n-l;
 return {stage:k===0?'P2':k===1?'P2_1':k===2?'P2_2':k<=5?'POST_P2':'FOLLOWUP',first,peak:pk,p2:l,p2_day:b[l].day,peak_close:b[pk].close,first_wave_pct:pct(c[pk],c[0]),dip_pct:pct(c[l],c[pk]),lag:k};
}
export function observe(r,target,cal,prices,verified){
 const j=cal.indexOf(target)-cal.indexOf(r.day);
 const base={day:r.day,code:r.code,name:r.name,market:r.market,asof:target,offset:j};
 const h=window(r.day,r.code,cal,prices,verified,-20,0);
 if(!h||hash(h)!==r.history_hash)return {...base,stage:'SOURCE_CHANGED_OR_MISSING'};
 const b=window(r.day,r.code,cal,prices,verified,0,j);if(!b)return {...base,stage:'PATH_UNKNOWN'};
 const s=pathState(b),o={...base,...s,path_hash:hash(b)};
 if(s.p2===undefined)return o;
 const l=s.p2,a=b[l],prev=b[l-1],hist=h.slice(0,-1).concat(b);const p=20+l;
 const past=hist.slice(p-20,p),pr=hist.slice(p-21,p-1);
 need(past.length===20&&pr.length===20,'P2_TR_WINDOW');
 const tr=med(past.map((x,i)=>Math.max(x.high-x.low,Math.abs(x.high-pr[i].close),Math.abs(x.low-pr[i].close))/pr[i].close));
 const bv=past.every(z=>pos(z.volume))?med(past.map(z=>z.volume)):null;
 const bear=tr>0?Math.max(a.open-a.close,0)/prev.close/tr:null;
 o.features={bear_tr20:bear,large_bear:bear===null?null:bear>=1,vol_contract:bv!==null&&pos(a.volume)?a.volume<=bv:null,p2_body_pct:100*(a.close-a.open)/prev.close};
 if(s.lag===1){o.features.higher_low1=b[l+1].low>=a.low;o.already_reclaimed=b[l+1].close>s.peak_close;}
 if(s.lag===2){
  const t=b[l+1],u=b[l+2],f=o.features;
  o.already_reclaimed=[t,u].some(z=>z.close>s.peak_close);
  Object.assign(f,{higher_low1:t.low>=a.low,above_high2:u.close>t.high,above_p2_close2:u.close>a.close,recover_p2_open2:a.open>a.close?u.close>=a.open:null,hold_p2_low2:Math.min(t.low,u.low)>=a.low,hold_d0_low2:Math.min(t.low,u.low)>=b[0].low,p2_low_above_d0_low:a.low>=b[0].low,no_close_below_d0_low2:Math.min(a.close,t.close,u.close)>=b[0].low,vol_recovery:pos(u.volume)&&pos(a.volume)?u.volume>a.volume:null});
  f.confirm_support=f.above_high2&&f.hold_d0_low2;f.confirm_small_body=!f.above_high2?false:f.large_bear===null?null:!f.large_bear;f.confirm_volume=!f.above_high2?false:f.vol_recovery;
  o.decision=o.already_reclaimed?'ALREADY_RECLAIMED':f.above_high2?'CONFIRM':'NO_CONFIRM';
 }
 return o;
}
function validateCapture(obj,stored){
 need(capSchema(obj)&&obj.day===stored.day&&hash(obj)===String(stored.payload_sha256),'P2_LEDGER_HASH');
 need(obj.discoveries.every(r=>r.day===obj.day&&CODE.test(r.code)&&['TARGET','OUTSIDE_BAND','UNKNOWN_HISTORY','UNKNOWN_AMOUNT'].includes(r.status)&&(!['TARGET','OUTSIDE_BAND'].includes(r.status)||HASH.test(r.history_hash))), 'P2_LEDGER_DISCOVERY');
 need(new Set(obj.discoveries.map(r=>r.code)).size===obj.discoveries.length,'P2_LEDGER_DISCOVERY_DUP');
 need(obj.observations.every(r=>r.asof===obj.day&&r.day<=obj.day&&CODE.test(r.code)),'P2_LEDGER_OBSERVATION');
 return obj;
}
async function oldCaptures(db,from,target){
 const t=(await q(db,"SELECT name FROM sqlite_master WHERE type='table' AND name=?",[TABLE])).rows;if(!t.length)return [];
 const res=(await q(db,'SELECT day,payload_json,payload_sha256 FROM '+TABLE+' WHERE day BETWEEN ? AND ? ORDER BY day',[from,target])).rows;
 return res.map(r=>validateCapture(JSON.parse(String(r.payload_json)),r));
}
const outcomeKey=o=>[o.day,o.code,o.decision_day,o.horizon].join('|');
function track(prev,target,cal,prices,verified,discoveries){
 const done=new Set(prev.flatMap(d=>d.outcomes).map(outcomeKey)),out=[];
 for(const cap of prev)for(const dec of cap.observations.filter(x=>['CONFIRM','NO_CONFIRM'].includes(x.decision))){
  const ix=cal.indexOf(dec.day),ci=cal.indexOf(dec.asof),ti=cal.indexOf(target);if(ix<0||ci<0)continue;
  const seed=discoveries.find(x=>x.day===dec.day&&x.code===dec.code);if(!seed)continue;
  for(const [h,end] of [['P2_PLUS5',ix+dec.p2+5],['D0_PLUS15',ix+15]]){
   if(end>ti||end<=ci)continue;
   const o={day:dec.day,code:dec.code,decision_day:dec.asof,horizon:h,end:cal[end],observed:target,decision:dec.decision,features:dec.features};
   if(done.has(outcomeKey(o)))continue;
   const hist=window(seed.day,seed.code,cal,prices,verified,-20,0),b=window(dec.day,dec.code,cal,prices,verified,0,end-ix);
   if(!hist||hash(hist)!==seed.history_hash||!b||hash(b.slice(0,ci-ix+1))!==dec.path_hash){out.push({...o,status:'UNKNOWN_SOURCE_OR_PATH'});continue;}
   const future=b.slice(ci-ix+1),entry=future[0].open;
   out.push({...o,status:'COMPLETE',entry_day:future[0].day,entry,end_close:future.at(-1).close,ret:pct(future.at(-1).close,entry),mfe:pct(Math.max(...future.map(x=>x.high)),entry),mae:pct(Math.min(...future.map(x=>x.low)),entry),reclaim_by_p2_5:b.slice(dec.p2+3,dec.p2+6).some(x=>x.close>dec.peak_close),decision_hash:hash(dec)});
  }
 }return out;
}
export async function run(db,{mode,target,calendar,now=new Date()}){
 need(['preview','capture'].includes(mode),'P2_MODE');const sessions=calendarCheck(calendar,target),dates=sessions.slice(-41),current=dates.at(-1),from=dates.at(-21);
 if(mode==='capture')need(current>=START&&kst(now).slice(0,10)===current&&kst(now).slice(11,16)>='16:00','P2_CAPTURE_CLOCK');
 const verified=await receipts(db,dates);need(verified.has(current),'P2_CURRENT_EOD_AUDIT');
 const prev=mode==='capture'?await oldCaptures(db,from,current):[];
 const existing=prev.find(c=>c.day===current);
 if(existing){need(existing.eod_hash===verified.get(current).hash,'P2_SAME_DAY_SOURCE_CHANGED');return {payload:existing,prior:prev.filter(x=>x.day!==current),retained:true,mode};}
 const source=await signals(db,mode==='capture'?[current]:dates.slice(-16),verified);
 need(source.audited.includes(current),'P2_CURRENT_SIGNAL_AUDIT');
 const earlier=prev.flatMap(d=>d.discoveries.filter(r=>r.status==='TARGET'));
 const codes=[...new Set([...source.seeds.map(r=>r.code),...earlier.map(r=>r.code)])].sort();
 const prices=await readPrices(db,dates,codes);
 const discoveries=source.seeds.map(r=>classifyDiscovery(r,sessions,prices,verified)).sort((a,b)=>a.day.localeCompare(b.day)||a.code.localeCompare(b.code));
 const targets=(mode==='capture'?[...earlier,...discoveries.filter(r=>r.status==='TARGET')]:discoveries.filter(r=>r.status==='TARGET')).sort((a,b)=>a.day.localeCompare(b.day)||a.code.localeCompare(b.code));
 const observations=targets.filter(r=>sessions.indexOf(current)-sessions.indexOf(r.day)<=15).map(r=>observe(r,current,sessions,prices,verified)),seen=new Set();
 for(const r of observations){if(r.p2_day){const k=key(r.p2_day,r.code);if(seen.has(k)&&r.decision){r.original_decision=r.decision;r.decision='DUPLICATE_OPPORTUNITY';}seen.add(k);}}
 const outcomes=mode==='capture'?track(prev,current,sessions,prices,verified,targets):[];
 const payload={version:VERSION,day:current,captured_at:now.toISOString(),mode,eod_hash:verified.get(current).hash,calendar_hash:hash(sessions),audited_signal_days:source.audited,verified_eod_days:[...verified.keys()].sort(),discoveries,observations,outcomes};
 // Raw candle evidence is encrypted only for owner preview. Never emitted in public aggregate.
 if(mode==='preview')payload.preview_charts=targets.map(r=>({day:r.day,code:r.code,bars:window(r.day,r.code,sessions,prices,verified,-20,sessions.indexOf(current)-sessions.indexOf(r.day))}));
 if(mode==='capture'){
  need(capSchema(payload)&&discoveries.every(r=>r.day===current),'P2_CAPTURE_SCHEMA');
  const raw=JSON.stringify(payload),h=sha(raw);await q(db,'CREATE TABLE IF NOT EXISTS '+TABLE+'(day TEXT PRIMARY KEY,payload_json TEXT NOT NULL,payload_sha256 TEXT NOT NULL,captured_at TEXT NOT NULL)');
  await q(db,'INSERT INTO '+TABLE+' VALUES(?,?,?,?) ON CONFLICT DO NOTHING',[current,raw,h,payload.captured_at]);
  const got=(await q(db,'SELECT payload_json,payload_sha256,captured_at FROM '+TABLE+' WHERE day=?',[current])).rows;
  need(got.length===1&&String(got[0].payload_json)===raw&&String(got[0].payload_sha256)===h&&String(got[0].captured_at)===payload.captured_at,'P2_CAPTURE_CONFLICT');
 }
 return {payload,prior:prev,retained:false,mode};
}
const counts=(rows,k)=>Object.fromEntries([...new Set(rows.map(r=>r[k]??'NONE'))].sort().map(v=>[v,rows.filter(r=>(r[k]??'NONE')===v).length]));
const metrics=(rows,k)=>{const a=rows.map(r=>r[k]);return {mean:a.length?a.reduce((n,x)=>n+x,0)/a.length:null,median:med(a)};};
function cohortSummary(payloads){
 const dec=payloads.flatMap(p=>p.observations.filter(x=>['CONFIRM','NO_CONFIRM'].includes(x.decision)));
 const all=payloads.flatMap(p=>p.outcomes);
 return Object.fromEntries(['CONFIRM','NO_CONFIRM'].map(g=>[g,Object.fromEntries(['P2_PLUS5','D0_PLUS15'].map(h=>{
 const c=dec.filter(x=>x.decision===g), keys=new Set(c.map(x=>[x.day,x.code,x.asof].join('|'))),rows=all.filter(x=>x.decision===g&&x.horizon===h&&keys.has([x.day,x.code,x.decision_day].join('|'))), ok=rows.filter(x=>x.status==='COMPLETE');
 return [h,{decisions_in_window:c.length,decision_dates:new Set(c.map(x=>x.asof)).size,complete:ok.length,unknown:rows.length-ok.length,return_pct:metrics(ok,'ret'),mfe_pct:metrics(ok,'mfe'),mae_pct:metrics(ok,'mae'),positive:ok.filter(x=>x.ret>0).length,tail_le_minus10:ok.filter(x=>x.mae<=-10).length,reclaimed:ok.filter(x=>x.reclaim_by_p2_5).length}];
 }))]));
}
export function summary(result){
 const p=result.payload,current=p.discoveries.filter(r=>r.day===p.day),eligible=p.observations.filter(x=>['CONFIRM','NO_CONFIRM'].includes(x.decision));
 return {version:VERSION,asof:p.day,observed_at:p.captured_at,mode:result.mode,retained:result.retained,record_sha256:hash(p),source_days:p.audited_signal_days.length,verified_eod_days:p.verified_eod_days.length,current_discoveries:counts(current,'status'),all_discoveries:counts(p.discoveries,'status'),stages:counts(p.observations,'stage'),decisions:counts(eligible,'decision'),all_decisions:counts(p.observations,'decision'),outcome_status:counts(p.outcomes,'status'),recent_capture_cohorts:result.mode==='capture'?cohortSummary([...(result.prior??[]),p]):null,prospective:result.mode==='capture',writes:result.mode==='capture'&&!result.retained?1:0};
}
export function seal(payload,pem){const pub=createPublicKey(pem);need(pub.asymmetricKeyType==='rsa'&&pub.asymmetricKeyDetails.modulusLength>=3072,'P2_RSA');const fingerprint=sha(pub.export({type:'spki',format:'der'}));const aes=randomBytes(32),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',aes,iv),schema='BLUE_P2_FORWARD_PREVIEW_V1';c.setAAD(Buffer.from(schema+'|'+fingerprint));const raw=Buffer.concat([c.update(JSON.stringify(payload)),c.final(),c.getAuthTag()]);
 return {schema,fingerprint,nonce:iv.toString('base64'),key:publicEncrypt({key:pub,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},aes).toString('base64'),ciphertext:raw.toString('base64')};}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let db;try{
 const {createClient}=await import('@libsql/client');db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
 const [cmd,mode,calPath,outDir,keyPath]=process.argv.slice(2);need(['preview','capture'].includes(mode),'P2_MODE');
 if(cmd==='target'){console.log(await targetDay(db,mode)??'NONE');}
 else{need(cmd==='run','P2_COMMAND');const cal=JSON.parse(await readFile(calPath,'utf8')),target=cal.cutoff;need(await targetDay(db,mode)===target,'P2_TARGET_CHANGED');
 const res=await run(db,{mode,target,calendar:cal});await mkdir(outDir,{recursive:true});const agg=summary(res);await writeFile(outDir+'/aggregate.json',JSON.stringify(agg,null,2));
 if(mode==='preview')await writeFile(outDir+'/preview-sealed.json',JSON.stringify(seal(res.payload,await readFile(keyPath))));
 console.log('BLUE_P2_FORWARD',JSON.stringify(agg));}
 }catch(e){console.error('BLUE_P2_FORWARD_FAILED',/^P2_[A-Z_]+$/.test(String(e?.message))?e.message:/^[A-Z0-9_]{1,50}$/.test(String(e?.code))?e.code:'UNCLASSIFIED');process.exitCode=1;}
 finally{db?.close();}
}
