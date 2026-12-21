import {createClient} from '@libsql/client/web';
import {selectedCase,publishedCase} from '../../web/src/ai-case-selection.ts';
import {verifyCaseGroup,hashOK} from './private-ai-case-contract.mjs';
import {privateCaseDisplayNames} from './private-case-display-names.ts';
import {readHistoricalFollowup} from './private-ai-followup.ts';
type Env={TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string};
type DB=Pick<ReturnType<typeof createClient>,'execute'|'close'>;
type Factory=(opts:{url:string;authToken:string;intMode:'string'})=>DB;
export class InvalidAiCaseQuery extends Error{constructor(){super('INVALID_AI_CASE_QUERY');}}
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
export async function privateAiCases(env:Env,q:URLSearchParams,factory:Factory=createClient){
 const sel=selectedCase(q),p=q.get('page')??'1';
 if(!sel||q.getAll('page').length>1||!/^\d{1,4}$/.test(p)||Number(p)<1)throw new InvalidAiCaseQuery();
 const expected=publishedCase(sel)!;
 const url=env.TURSO_DATABASE_URL?.trim()||'',authToken=env.TURSO_AUTH_TOKEN?.trim()||'';
 if(!/^(https|libsql):\/\//.test(url)||!authToken)throw Error('AI_CASE_DB_NOT_CONFIGURED');
 const db=factory({url,authToken,intMode:'string'});
 try{
  const tables=await db.execute({sql:"SELECT name FROM sqlite_master WHERE type='table' AND name='blue_private_ai_short_cases_v1'",args:[]});
  if(!tables.rows.length)return {status:'NOT_CAPTURED',selection:sel,expected:expected.sample};
  const found=await db.execute({sql:'SELECT payload_json,payload_sha256,source_sha256,snapshot_sha256 FROM blue_private_ai_short_cases_v1 WHERE asof=? AND group_name=? AND pattern=? AND horizon=?',args:[sel.asof,sel.group,sel.pattern,sel.horizon]});
  if(!found.rows.length)return {status:'NOT_CAPTURED',selection:sel,expected:expected.sample};
  if(found.rows.length!==1)throw Error('AI_CASE_DUPLICATE');
  const r=found.rows[0],raw=String(r.payload_json),hash=String(r.payload_sha256);
  if(raw.length>2*1024*1024||!hashOK(hash)||!hashOK(r.source_sha256)||!hashOK(r.snapshot_sha256)||await digest(raw)!==hash)throw Error('AI_CASE_HASH');
  const b=JSON.parse(raw);
  if(b.schema!=='BLUE_PRIVATE_SHORT_CASES_V1'||b.asof!==sel.asof||b.group?.group!==sel.group||b.group?.pattern!==sel.pattern||b.group?.horizon!==sel.horizon)throw Error('AI_CASE_SCOPE');
  const g=verifyCaseGroup(b.group,b.asof,b.window_start),v=g.published;
  if(v.sample_count!==expected.sample||v.distinct_signal_dates!==expected.dates||v.positive_return_probability_pct!==expected.up||v.mean_return_pct!==expected.mean||v.median_return_pct!==expected.median)throw Error('AI_CASE_PUBLISHED_PARITY');
  if(expected.rec&&Object.entries(expected.rec).some(([k,value])=>v[k]!==value))throw Error('AI_CASE_RECOMMENDATION_PARITY');
  const page=Number(p),size=20,total=g.rows.length;
  if(page>Math.ceil(total/size))throw new InvalidAiCaseQuery();
  const rows=await privateCaseDisplayNames(db,g.rows.slice((page-1)*size,page*size));
  // Opt-in, best effort, same request. Never alter a published case or suppress it on an optional read failure.
  let followup=new Map();
  if(q.get('include_followup')==='1'&&q.getAll('include_followup').length===1){
   try{followup=await readHistoricalFollowup(db,rows,sel.horizon);}catch{/* Original archived results remain available. */}
  }
  const displayed=rows.map(row=>{const f=followup.get(row.code+':'+row.day);return f?{...row,followup:f}:row;});
  return {status:'READY',selection:sel,snapshot:hash,source_sha256:String(r.source_sha256),snapshot_sha256:String(r.snapshot_sha256),window_start:b.window_start,total,page,page_size:size,rows:displayed};
 }finally{db.close();}
}
