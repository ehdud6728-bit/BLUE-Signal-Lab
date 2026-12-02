/** Cloudflare cron is a scheduler backup, NEVER another token issuer.
 * Reuse the existing GitHub single-issuer workflow and its durable claim.
 */
import {createClient} from '@libsql/client/web';
import {vaultScope} from './core.mjs';
import {workerFetch,safeTransportFailure} from './request-budget.mjs';
const API='https://api.github.com/repos/ehdud6728-bit/BLUE-Signal-Lab/actions/workflows/blue_turso_kis_token_steward.yml';
const MIN=60000,HOUR=60*MIN,ACTIVE=['queued','in_progress','waiting','requested','pending'];
export function renewalGate(row,ledger,now){
 const t=now.getTime();
 if(!row)return 'MISSING_REQUIRES_MANUAL_REVIEW';
 const exp=Date.parse(String(row.expires_at_utc)),saved=Date.parse(String(row.saved_at_utc));
 if(!Number.isFinite(exp)||!Number.isFinite(saved)||saved>t||exp<=saved)return 'INVALID_METADATA';
 if(exp-t>HOUR)return 'VALID_NOT_DUE';
 if(t-saved<23*HOUR)return 'MIN_RENEW_INTERVAL';
 if(ledger){
  const at=Date.parse(String(ledger.last_attempt_at_utc)),day=new Date(t+9*HOUR).toISOString().slice(0,10);
  if(!Number.isFinite(at)||at>t||typeof ledger.last_attempt_day_kst!=='string')return 'INVALID_LEDGER';
  if(ledger.last_attempt_day_kst===day)return ledger.status==='ISSUE_FAILED'&&t-at>=30*MIN?'DUE_RETRY':'ALREADY_ATTEMPTED_TODAY';
  if(t-at<23*HOUR)return 'MIN_ATTEMPT_INTERVAL';
 }
 return 'DUE';
}
export async function runTokenWatchdog(env,now=new Date(),deps={}){
 const tick=deps.tick||now;
 if(env.BLUE_KIS_TOKEN_WATCHDOG_ENABLED!=='true'||env.COLLECTOR_ENABLED!=='true')return {status:'DISABLED'};
 if(tick.getUTCMinutes()%5!==0)return {status:'NOT_TICK'};
 const token=env.BLUE_PROVISIONAL_WATCHDOG_GITHUB_TOKEN;
 if(!token||!env.KIS_APP_KEY||!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN)return {status:'CONFIG_MISSING'};
 const db=(deps.clientFactory||createClient)({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{
  const scope=await vaultScope(env.KIS_APP_KEY),query=async(sql,args)=>(await db.execute({sql,args})).rows;
  const inspect=async t=>renewalGate((await query('SELECT expires_at_utc,saved_at_utc FROM blue_turso_kis_vault_v1 WHERE scope=? LIMIT 1',[scope]))[0],(await query('SELECT last_attempt_at_utc,last_attempt_day_kst,status FROM blue_turso_kis_issuance_v1 WHERE scope=? LIMIT 1',[scope]))[0],t);
  const status=await inspect(now);if(!['DUE','DUE_RETRY'].includes(status))return {status};
  await db.execute('CREATE TABLE IF NOT EXISTS blue_kis_token_watchdog_v1 (scope TEXT PRIMARY KEY,next_attempt_utc TEXT NOT NULL)');
  const stamp=now.toISOString(),next=new Date(now.getTime()+15*MIN).toISOString();
  const claim=await db.execute({sql:'INSERT INTO blue_kis_token_watchdog_v1(scope,next_attempt_utc) VALUES(?,?) ON CONFLICT(scope) DO UPDATE SET next_attempt_utc=excluded.next_attempt_utc WHERE blue_kis_token_watchdog_v1.next_attempt_utc<=?',args:[scope,next,stamp]});
  if(claim.rowsAffected!==1)return {status:'COOLDOWN'};
  const request=deps.fetchFn||workerFetch,headers={authorization:'Bearer '+token,accept:'application/vnd.github+json','content-type':'application/json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'blue-kis-token-watchdog'};
  for(const state of ACTIVE){
   const r=await request(API+'/runs?status='+state+'&per_page=1',{headers,signal:AbortSignal.timeout(8000)});
   if(!r.ok)return {status:'GITHUB_LIST_FAILED',http:r.status};
   const b=await r.json();
   if(!Number.isSafeInteger(b.total_count)||b.total_count<0||!Array.isArray(b.workflow_runs)||((b.total_count>0)!==(b.workflow_runs.length>0)))return {status:'GITHUB_LIST_INVALID'};
   if(b.total_count>0)return {status:'STEWARD_ACTIVE'};
  }
  const second=await inspect(deps.nowFn?deps.nowFn():new Date());
  if(!['DUE','DUE_RETRY'].includes(second))return {status:'NO_LONGER_DUE',gate:second};
  const r=await request(API+'/dispatches',{method:'POST',headers,body:JSON.stringify({ref:'main',inputs:{mode:'issue',confirm_cutover:'blue-turso-kis-cutover',allow_early_cutover:'false'}}),signal:AbortSignal.timeout(8000)});
  return {status:r.status===204||r.status===200?'DISPATCH_ACCEPTED':'DISPATCH_REJECTED',http:r.status};
 }catch(error){const code=safeTransportFailure(error);return {status:'WATCHDOG_UNAVAILABLE',...(code==='UNCLASSIFIED'?{}:{code})};}finally{db.close()}
}
