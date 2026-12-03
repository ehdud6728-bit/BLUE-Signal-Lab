import {createClient} from '@libsql/client/web';
import {processPaperQueue} from '../../tools/turso/paper-gemini-queue.mjs';
export const PAPER_GEMINI_CRON='* 0-6 * * MON-FRI';
type Env={TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string;GEMINI_API_KEY?:string};
export async function runPaperGeminiCron(event:ScheduledController,env:Env){
 if(event.cron!==PAPER_GEMINI_CRON)return;
 const now=Date.now();
 // A late cron must not start a stale request.
 if(now-event.scheduledTime>60000||event.scheduledTime>now+5000)return;
 const url=env.TURSO_DATABASE_URL?.trim()||'',authToken=env.TURSO_AUTH_TOKEN?.trim()||'';
 if(!/^(https|libsql):\/\//.test(url)||!authToken)return;
 const db=createClient({url,authToken,intMode:'string'});
 try{const result=await processPaperQueue(db,{key:env.GEMINI_API_KEY||''});if(result.status!=='IDLE')console.log('BLUE_PAPER_GEMINI',JSON.stringify(result));}
 finally{db.close();}
}
