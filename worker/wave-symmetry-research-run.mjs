import {createClient} from '@libsql/client/web';
import assert from 'node:assert/strict';
import {requireG80Scope} from './src/g80-overlay.ts';
import {g80MatchingBars} from '../web/src/g80-mini-overlay.ts';
import {DAYS,priorObservation,nextState,summarize} from './wave-symmetry-research.mjs';
if(!process.env.TURSO_DATABASE_URL||!process.env.TURSO_AUTH_TOKEN)throw Error('WAVE_SECRET_MISSING');
const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});let queries=0;
const ro={execute:async q=>{const sql=typeof q==='string'?q:q.sql;assert(/^SELECT\s/i.test(sql.trim())&&!/;|\b(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|REPLACE)\b/i.test(sql));queries++;return db.execute(q)}};
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
const chunks=(a,n)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,(i+1)*n));
async function scope(day){
 await requireG80Scope(ro,[day]);
 const a=await ro.execute({sql:'SELECT row_count,observed,overlay_sha256 FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',args:[day]});
 const p=a.rows[0];assert(a.rows.length===1);
 const r=await ro.execute({sql:'SELECT code,row_sha256 FROM blue_g80_overlay_v1 WHERE trade_day=? ORDER BY code LIMIT 10001',args:[day]});
 const pairs=r.rows.map(x=>[String(x.code),String(x.row_sha256)]);assert(pairs.length===Number(p.row_count)&&pairs.every((x,i)=>/^[0-9A-Z]{6}$/.test(x[0])&&/^[a-f0-9]{64}$/.test(x[1])&&(!i||x[0]>pairs[i-1][0]))&&await sha(JSON.stringify(pairs))===String(p.overlay_sha256));
 return new Map(pairs);
}
async function windows(day,manifest,codes,sessions){
 const map=new Map(),k=sessions.indexOf(day),expected=sessions.slice(k-10,k+1);assert(expected.length===11);
 for(const c of chunks(codes,60)){
  const r=await ro.execute({sql:'SELECT o.code,o.close_price,o.candidate,o.payload_json,o.row_sha256,e.open,e.high,e.low,e.close,e.volume FROM blue_g80_overlay_v1 o JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day AND e.code=o.code WHERE o.trade_day=? AND o.code IN ('+c.map(()=>'?').join(',')+')',args:[day,...c]});
  assert.equal(r.rows.length,c.length);
  for(const x of r.rows){const code=String(x.code),raw=String(x.payload_json),hash=manifest.get(code);assert(c.includes(code)&&!map.has(code)&&hash===x.row_sha256&&await sha(raw)===hash);
   const p=JSON.parse(raw),b=p.bars,last=b?.at(-1);assert(p.code===code&&p.day===day&&p.close===Number(x.close_price)&&Number(p.candidate)===Number(x.candidate)&&Array.isArray(b)&&g80MatchingBars(p,day,Number(x.close_price),b).length===11&&last.o===Number(x.open)&&last.h===Number(x.high)&&last.l===Number(x.low)&&last.c===Number(x.close)&&last.v===Number(x.volume)&&b.every(a=>Number.isSafeInteger(a.v)&&a.v>=0));
   // Noncontiguous windows are excluded, not filled.
   map.set(code,b.every((a,i)=>a.t===expected[i])?b:null);
  }
 }
 return map;
}
try{
 const r=await ro.execute('SELECT trade_day FROM blue_eod_ingest_audit_v1 ORDER BY trade_day DESC LIMIT 62');const sessions=r.rows.map(x=>String(x.trade_day)).reverse();assert(sessions.every((x,i)=>!i||x>sessions[i-1]));
 let events=[];
 for(const [i,day] of DAYS.entries()){
  const k=sessions.indexOf(day),next=sessions[k+1];assert(k>=10&&next);const m=await scope(day),all=await windows(day,m,[...m.keys()],sessions);
  const found=[];let incomplete=0;
  for(const [code,b] of all){if(!b){incomplete++;continue}const f=priorObservation(b);if(f)found.push({...f,code,cohort:i<3?'A':'B',last:b.at(-1)})}
  const nm=await scope(next),after=await windows(next,nm,found.filter(x=>nm.has(x.code)).map(x=>x.code),sessions);
  for(const x of found){const b=after.get(x.code);const {last,...e}=x;events.push({...e,nextDay:next,nextState:nextState(last,b?{previous:b.at(-2),current:b.at(-1)}:null)})}
  console.log(JSON.stringify({type:'SCOPE',day,next,manifest:m.size,noncontiguous:incomplete,candidates:found.length,nextAvailable:events.filter(e=>e.day===day&&e.nextState!==null).length}));
 }
 for(const e of events)console.log(JSON.stringify({type:'EVENT',...e}));
 console.log(JSON.stringify({type:'RESEARCH',queries,events:events.length,results:summarize(events)}));
}catch(e){console.error('WAVE_RESEARCH_FAILED',String(e?.message||'').match(/^(WAVE_[A-Z_]+|G80_OVERLAY_NOT_COLLECTED)$/)?.[0]||'SOURCE_OR_PARITY_ERROR');process.exitCode=1}finally{db.close()}
