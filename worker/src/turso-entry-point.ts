import {createClient} from '@libsql/client/web';
import {G80Missing,requireG80Scope} from './g80-overlay.ts';
import {g80MatchingBars} from '../../web/src/g80-mini-overlay.ts';
import {ENTRY_VERSION,classifyEntry,prependEntryBars,type EntryBar,type EntryItem,type EntryView} from '../../web/src/entry-point-search.ts';
import {fillResearchNames} from './research-display-names.ts';
import {sameFollowPrice,type FollowBar,type FollowSlot} from '../../web/src/entry-point-search.ts';
import {watermelonFlags} from '../../web/src/watermelon-state.ts';
type Client=Pick<ReturnType<typeof createClient>,'execute'>;
type Config={TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string};
const check=(v:unknown,m:string)=>{if(!v)throw Error(m)};
const sha=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
const validDay=(d:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
export class InvalidEntryQuery extends Error{constructor(){super('INVALID_ENTRY_QUERY')}}
export function entryQuery(p:URLSearchParams){const d=p.get('day');if([...p.keys()].some(k=>k!=='day')||p.getAll('day').length>1||(d!==null&&!validDay(d)))throw new InvalidEntryQuery();return d}
const field=(i:number,k:string)=>"json_extract(o.payload_json,'$.bars["+i+"]."+k+"')";
async function scope(c:Client,day:string){
 await requireG80Scope(c,[day]);
 const p=await c.execute({sql:'SELECT row_count,observed,overlay_sha256 FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',args:[day]});
 const a=p.rows[0],eligible=Number(a?.row_count),observed=Number(a?.observed);
 check(p.rows.length===1&&Number.isInteger(eligible)&&eligible>=0&&eligible<=observed&&Number.isInteger(observed)&&observed>=1700&&observed<=10000,'ENTRY_SCOPE');
 const r=await c.execute({sql:'SELECT code,row_sha256 FROM blue_g80_overlay_v1 WHERE trade_day=? ORDER BY code LIMIT 10001',args:[day]});
 const pairs=r.rows.map(x=>[String(x.code),String(x.row_sha256)]);
 check(pairs.length===eligible&&pairs.every((x,i)=>/^[0-9A-Z]{6}$/.test(x[0])&&/^[a-f0-9]{64}$/.test(x[1])&&(!i||x[0]>pairs[i-1][0]))&&await sha(JSON.stringify(pairs))===String(a.overlay_sha256),'ENTRY_MANIFEST');
 return {eligible,observed,hash:String(a.overlay_sha256),manifest:new Map(pairs.map(x=>[x[0],x[1]]))};
}
type Proof=Awaited<ReturnType<typeof scope>>;
async function rawBars(c:Client,day:string,codes:string[],proof:Proof,sessions:string[]){
 const out=new Map<string,EntryBar[]>();
 for(let off=0;off<codes.length;off+=80){
  const batch=codes.slice(off,off+80);
  const r=await c.execute({sql:'SELECT o.code,o.close_price,o.candidate,o.payload_json,o.row_sha256,e.open,e.high,e.low,e.close,e.volume FROM blue_g80_overlay_v1 o JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day AND e.code=o.code WHERE o.trade_day=? AND o.code IN ('+batch.map(()=>'?').join(',')+')',args:[day,...batch]});
  for(const x of r.rows){
   const code=String(x.code),raw=String(x.payload_json),hash=proof.manifest.get(code);
   check(batch.includes(code)&&!out.has(code)&&hash&&hash===x.row_sha256&&await sha(raw)===hash,'ENTRY_PAYLOAD_HASH');
   const p=JSON.parse(raw),bars=p.bars as EntryBar[],last=bars?.at(-1);
   check(p.code===code&&p.day===day&&p.close===Number(x.close_price)&&Number(p.candidate)===Number(x.candidate)&&Array.isArray(bars)&&g80MatchingBars(p,day,Number(x.close_price),bars).length===11&&last&&last.o===Number(x.open)&&last.h===Number(x.high)&&last.l===Number(x.low)&&last.c===Number(x.close)&&last.v===Number(x.volume)&&bars.every(b=>Number.isSafeInteger(b.v)&&b.v>=0),'ENTRY_PAYLOAD');
   const end=sessions.indexOf(day),expected=end<10?[]:sessions.slice(end-10,end+1);
   if(expected.length===11&&bars.every((b,i)=>b.t===expected[i]))out.set(code,bars);
  }
 }
 return out;
}
/** Existing archived research signal ledger is informational, never an entry gate. */
async function existingLedger(c:Client,day:string,observed:number):Promise<Map<string,string[]>|null>{
 try{
  const a=await c.execute({sql:'SELECT row_count,observed_stocks,signal_events,source_payload_sha256 FROM blue_research_signal_audit_v1 WHERE trade_day=?',args:[day]});
  const p=a.rows[0];if(a.rows.length!==1||Number(p.observed_stocks)!==observed||!/^[a-f0-9]{64}$/.test(String(p.source_payload_sha256)))return null;
  const r=await c.execute({sql:'SELECT s.code,s.signal_names,s.source_payload_sha256,e.open,e.high,e.low,e.close FROM blue_research_signals_v1 s LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=s.trade_day AND e.code=s.code WHERE s.trade_day=? ORDER BY s.code LIMIT 10001',args:[day]});
  if(r.rows.length!==Number(p.row_count)||r.rows.length>10000)return null;
  const m=new Map<string,string[]>();let count=0;
  for(const x of r.rows){
   const code=String(x.code),names=String(x.signal_names).split(','),ohlc=['open','high','low','close'].map(k=>Number(x[k]));
   if(!/^[0-9A-Z]{6}$/.test(code)||m.has(code)||x.source_payload_sha256!==p.source_payload_sha256||names.length<1||names.length>30||names.some(n=>!/^[A-Z0-9_]{2,60}$/.test(n))||names.join(',')!==[...new Set(names)].sort().join(',')||ohlc.some(n=>!Number.isSafeInteger(n)||n<=0)||ohlc[2]>Math.min(ohlc[0],ohlc[3])||ohlc[1]<Math.max(ohlc[0],ohlc[3]))return null;
   m.set(code,names);count+=names.length;
  }
  return count===Number(p.signal_events)?m:null;
 }catch{return null}
}
/** Read future bars separately from the frozen D0 decision. Audited EOD rows
 * remain visible without G80; unavailable indicators are null, never extrapolated. */
async function attachFollow(c:Client,items:EntryItem[],day:string,sessions:string[]){
 const days=sessions.slice(sessions.indexOf(day)+1,sessions.indexOf(day)+16);
 for(const item of items)item.follow=days.map((d,i)=>({day:d,offset:i+1,bar:null}));
 if(!items.length||!days.length)return days;
 const marks=days.map(()=>'?').join(',');
 const audits=await c.execute({sql:`SELECT a.trade_day,a.row_count,a.source,a.day_sha256,(SELECT COUNT(*) FROM blue_eod_daily_v1 e WHERE e.trade_day=a.trade_day) AS actual FROM blue_eod_ingest_audit_v1 a WHERE a.trade_day IN (${marks})`,args:days});
 const verified=new Set(audits.rows.filter(x=>Number(x.row_count)>=1700&&Number(x.row_count)<=10000&&Number(x.row_count)===Number(x.actual)&&String(x.source).startsWith('KRX_')&&/^[a-f0-9]{64}$/.test(String(x.day_sha256))).map(x=>String(x.trade_day)));
 const by=new Map(items.map(r=>[r.code,r]));
 for(let i=0;i<items.length;i+=80){
  const batch=items.slice(i,i+80),codes=batch.map(r=>r.code);
  const result=await c.execute({sql:`SELECT trade_day,code,market,open,high,low,close,volume FROM blue_eod_daily_v1 WHERE trade_day IN (${marks}) AND code IN (${codes.map(()=>'?').join(',')})`,args:[...days,...codes]});
  const seen=new Set<string>();
  for(const x of result.rows){
   const d=String(x.trade_day),code=String(x.code),r=by.get(code),slot=r?.follow?.find(s=>s.day===d);
   if(!r||!slot||!verified.has(d)||x.market!==r.market)continue;
   const k=code+':'+d;check(!seen.has(k),'ENTRY_FOLLOW_DUP');seen.add(k);
   const b:FollowBar={t:d,o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close),v:Number(x.volume),blue:null,green:null};
   if(![b.o,b.h,b.l,b.c].every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isSafeInteger(b.v)||b.v<0||b.l>Math.min(b.o,b.c)||b.h<Math.max(b.o,b.c))continue;
   slot.bar=b;
  }
 }
 // Two bounded archive anchors cover D+1..15 when available. EOD-only bars
 // are retained if G80 coverage is absent or the archive proof disagrees.
 let available:string[]=[];
 try{const r=await c.execute({sql:`SELECT trade_day FROM blue_g80_overlay_audit_v1 WHERE trade_day IN (${marks}) ORDER BY trade_day`,args:days});available=r.rows.map(x=>String(x.trade_day))}catch{return days}
 const anchors=[days.slice(0,10).filter(d=>available.includes(d)).at(-1),days.slice(10).filter(d=>available.includes(d)).at(-1)].filter((d):d is string=>!!d);
 for(const anchor of anchors){
  try{
   const proof=await scope(c,anchor),windows=await rawBars(c,anchor,items.filter(r=>proof.manifest.has(r.code)).map(r=>r.code),proof,sessions);
   for(const r of items){
    const w=windows.get(r.code);if(!w)continue;
    // Check every overlapping known price; D0 and prior bars may not be rewritten.
    const earlier=new Map(r.bars.map(b=>[b.t,b]));
    let conflict=false;
    for(const b of w){
     const old=earlier.get(b.t), f=r.follow!.find(s=>s.day===b.t)?.bar;
     if(old&&(!sameFollowPrice(old,b)||!prependEntryBars([old],[b])))conflict=true;
     if(f&&(!sameFollowPrice(f,b)||(f.blue!==null&&(Math.abs(f.blue-b.blue)>Math.max(1e-7,Math.abs(b.blue)*1e-9)||Math.abs(f.green!-b.green)>Math.max(1e-7,Math.abs(b.green)*1e-9)))))conflict=true;
    }
    if(conflict)continue;
    for(const b of w){const f=r.follow!.find(s=>s.day===b.t)?.bar;if(f){f.blue=b.blue;f.green=b.green}}
   }
  }catch{/* optional G80 display; no replacement or synthesized line */}
 }
 return days;
}
export async function readEntryPoint(c:Client,p:URLSearchParams):Promise<EntryView>{
 const requested=entryQuery(p);
 const dates=await c.execute('SELECT trade_day FROM blue_eod_ingest_audit_v1 ORDER BY trade_day DESC LIMIT 62');
 const sessions=dates.rows.map(x=>String(x.trade_day)).reverse(),latestEod=sessions.at(-1);
 check(latestEod&&sessions.every((d,i)=>validDay(d)&&(!i||d>sessions[i-1])),'ENTRY_DATES');
 const available=await c.execute('SELECT trade_day FROM blue_g80_overlay_audit_v1 ORDER BY trade_day DESC LIMIT 1');
 const newest=String(available.rows[0]?.trade_day??'');
 const day=requested??newest;
 if(!sessions.includes(day))throw new G80Missing();
 const proof=await scope(c,day);
 const eod=await c.execute({sql:'SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?',args:[day]});
 check(Number(eod.rows[0]?.n)===proof.observed,'ENTRY_EOD_COUNT');
 const projection=await c.execute({sql:`SELECT o.code,o.row_sha256,o.close_price,e.name,e.market,e.close,e.amount,
 ${field(9,'c')} AS pc,${field(9,'blue')} AS pb,${field(10,'c')} AS cc,${field(10,'blue')} AS cb,${field(10,'l')} AS low,
 ${field(10,'t')} AS anchor,json_extract(o.payload_json,'$.code') AS payload_code,json_array_length(o.payload_json,'$.bars') AS n
 FROM blue_g80_overlay_v1 o LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day AND e.code=o.code WHERE o.trade_day=? ORDER BY o.code LIMIT 10001`,args:[day]});
 check(projection.rows.length===proof.eligible,'ENTRY_PROJECTION_COUNT');
 const seen=new Set<string>();
 const candidates=projection.rows.filter(x=>{
  const code=String(x.code);
  check(!seen.has(code)&&proof.manifest.get(code)===x.row_sha256&&x.payload_code===code&&x.anchor===day&&Number(x.n)===11&&Number(x.close)===Number(x.close_price)&&Number(x.cc)===Number(x.close)&&['KOSPI','KOSDAQ'].includes(String(x.market))&&['pc','pb','cc','cb','low'].every(k=>x[k]!==null&&Number.isFinite(Number(x[k]))&&Number(x[k])>0)&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>=0,'ENTRY_PROJECTION');
  seen.add(code);
  return (Number(x.pc)<=Number(x.pb)&&Number(x.cc)>Number(x.cb))||(Number(x.pc)>=Number(x.pb)&&Number(x.low)<=Number(x.cb));
 });
 const codes=candidates.map(x=>String(x.code)),by=await rawBars(c,day,codes,proof,sessions);
 // At most four archived windows per response; a computational bound, not a trading rule.
 let archiveWindows=0;
 for(let step=0;step<4;step++){
  const pending=[...by].filter(([,b])=>classifyEntry(b)?.state==='UNKNOWN_HISTORY');
  if(!pending.length)break;
  const anchor=pending[0][1][0].t;
  if(pending.some(([,b])=>b[0].t!==anchor))break;
  let prior:Proof;try{prior=await scope(c,anchor)}catch(e){if(e instanceof G80Missing)break;throw e}
  const older=await rawBars(c,anchor,pending.map(([code])=>code).filter(code=>prior.manifest.has(code)),prior,sessions);
  let extended=0;for(const [code,b] of pending){const old=older.get(code);if(!old)continue;const joined=prependEntryBars(old,b);if(joined){by.set(code,joined);extended++}}
  if(!extended)break;archiveWindows++;
 }
 const ledger=await existingLedger(c,day,proof.observed);
 const items:EntryItem[]=[];let unresolved=0;
 for(const x of candidates){
  const code=String(x.code),bars=by.get(code);
  if(!bars){unresolved++;continue}
  const b=bars.at(-1)!;
  check(b.c===Number(x.cc)&&b.blue===Number(x.cb)&&b.l===Number(x.low)&&bars.at(-2)!.c===Number(x.pc)&&bars.at(-2)!.blue===Number(x.pb),'ENTRY_PROJECTION_PARITY');
  const event=classifyEntry(bars);check(event,'ENTRY_EVENT_PARITY');if(!event)continue;
  if(event.state==='UNKNOWN_HISTORY')unresolved++;
  items.push({...event,code,name:String(x.name||code),market:String(x.market),close:b.c,amount:Number(x.amount),blue:b.blue,green:b.green,watermelon:watermelonFlags([b.c,b.blue,b.green]),bars:bars.slice(-21),history:event.state==='UNKNOWN_HISTORY'?'UNKNOWN':'OBSERVED',existingPattern:ledger===null?null:ledger.has(code),existingSignals:ledger?.get(code)??[]});
 }
 for(let i=0;i<items.length;i+=80){
  const chunk=items.slice(i,i+80),names=await fillResearchNames(c,chunk);
  for(const r of chunk){const n=names.get(r.code);r.nameAsOf=n?.asof??(r.name!==r.code?day:null);if(n)r.name=n.name}
 }
 const followDays=await attachFollow(c,items,day,sessions);
 items.sort((a,b)=>b.amount-a.amount||a.code.localeCompare(b.code));
 return {version:ENTRY_VERSION,day,latestEod:latestEod!,eligible:proof.eligible,observed:proof.observed,overlay_sha256:proof.hash,items,unresolved,archiveWindows,followDays,cloud:'UNVERIFIED'};
}
export async function tursoEntryPoint(env:Config,p:URLSearchParams){
 entryQuery(p);if(!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN)throw Error('ENTRY_NOT_CONFIGURED');
 const c=createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{return await readEntryPoint(c,p)}finally{c.close()}
}
