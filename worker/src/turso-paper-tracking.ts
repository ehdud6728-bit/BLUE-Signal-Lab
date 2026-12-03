import {createClient} from '@libsql/client/web';
import {validateRoster} from './turso-tracking-registry.ts';
import {scores,summarize,VERSION,COST} from '../../tools/turso/paper-tracking-core.mjs';
type Env={TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string};
const hash=async(raw:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))).map(x=>x.toString(16).padStart(2,'0')).join('');
export async function paperTracking(env:Env,owner:string,params:URLSearchParams,factory=createClient){
 if(!/^[a-f0-9]{64}$/.test(owner))return {status:401,body:{error:'ACCESS_REQUIRED'}};
 if([...params.keys()].some(k=>k!=='code')||params.getAll('code').length>1||params.has('code')&&!/^\d{6}$/.test(params.get('code')!))return {status:400,body:{error:'INVALID_PAPER_QUERY'}};
 const url=env.TURSO_DATABASE_URL??'',authToken=env.TURSO_AUTH_TOKEN??'';
 if(!/^(https|libsql):\/\//.test(url)||!authToken)throw Error('PAPER_DB');
 const db=factory({url,authToken,intMode:'string'});
 try{
  const exists=async(t:string)=>(await db.execute({sql:"SELECT name FROM sqlite_master WHERE type='table' AND name=?",args:[t]})).rows.length>0;
  const none={status:'NOT_AVAILABLE',version:VERSION,items:[],summary:summarize([]),cost:COST};
  if(!await exists('blue_tracking_roster_v1'))return {status:200,body:none};
  const reg=(await db.execute({sql:'SELECT roster_json FROM blue_tracking_roster_v1 WHERE owner=? ORDER BY revision DESC LIMIT 1',args:[owner]})).rows[0];
  const roster=reg?validateRoster(JSON.parse(String(reg.roster_json))):[],requested=params.get('code');
  if(requested&&!roster.some(x=>x.code===requested))return {status:403,body:{error:'NOT_REGISTERED'}};
  const codes=roster.filter(x=>!requested||x.code===requested).map(x=>x.code);
  if(!codes.length||!await exists('blue_ai_paper_events_v1'))return {status:200,body:{...none,registered:codes.length}};
  const rows=(await db.execute({sql:'SELECT e.code,e.seq,e.payload_json,e.payload_sha256 FROM blue_ai_paper_events_v1 e JOIN (SELECT code,MAX(seq) seq FROM blue_ai_paper_events_v1 WHERE code IN ('+codes.map(()=>'?').join(',')+') GROUP BY code) l ON l.code=e.code AND l.seq=e.seq',args:codes})).rows;
  const states=[];
  for(const r of rows){
   const raw=String(r.payload_json);if(raw.length>100000||await hash(raw)!==r.payload_sha256)throw Error('PAPER_HASH');
   const p=JSON.parse(raw),s=p.state;
   if(p.version!==VERSION||s?.version!==VERSION||s.code!==r.code||!codes.includes(s.code)||!['WATCH','OPEN','CLOSED','REVIEW'].includes(s.status)||states.some(v=>v.code===s.code))throw Error('PAPER_SCHEMA');
   states.push(s);
  }
  const items=states.map(s=>({code:s.code,status:s.status,first:s.first,last:s.last,entry:s.entry,exit:s.exit,remaining:s.remaining,pending:s.pending,lastDecision:s.lastDecision,review:s.review,decisions:s.decisions,scores:scores(s)}));
  let history:unknown[]=[];
  if(requested&&states.length){
   const rs=(await db.execute({sql:'SELECT payload_json,payload_sha256 FROM blue_ai_paper_events_v1 WHERE code=? ORDER BY seq DESC LIMIT 24',args:[requested]})).rows;
   for(const r of rs){
    const raw=String(r.payload_json);if(raw.length>100000||await hash(raw)!==r.payload_sha256)throw Error('PAPER_HASH');const p=JSON.parse(raw);
    if(p.version!==VERSION||p.state?.code!==requested)throw Error('PAPER_SCHEMA');
    if(p.event.type==='AI_DECISION')history.push({type:'AI_DECISION',at:p.recorded_at,decision:p.event.decision});
    else if(p.event.type==='OBSERVATIONS'){for(const x of p.event.observed??[])if(x.events?.length)history.push({type:'OBSERVATION',at:x.quote.at,price:x.quote.price,events:x.events});if(p.event.expired)history.push({type:'OBSERVATION',at:p.recorded_at,events:['EXPIRED_NO_OBSERVED_FILL']});}
   }
  }
  return {status:200,body:{status:'OK',version:VERSION,registered:codes.length,cost:COST,summary:summarize(states),items,history:history.sort((a:any,b:any)=>String(b.at).localeCompare(String(a.at)))}};
 }finally{db.close()}
}
