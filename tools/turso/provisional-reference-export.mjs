/** Read-only exact audited days for provisional history. No provider calls. */
import {createClient} from '@libsql/client';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {reconstructVerifiedDay} from './research-v2-eod-export.mjs';
const valid=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
export async function readReferenceDays(client,reference,days){
 if(!valid(reference)||!Array.isArray(days)||!days.length||days.length>33||days.at(-1)!==reference||
    !days.every((d,i)=>valid(d)&&d<=reference&&(i===0||d>days[i-1])&&Date.parse(reference)-Date.parse(d)<=45*86400000))throw Error('PROVISIONAL_REFERENCE_DATES_INVALID');
 const query=async(sql,args)=>(await client.execute({sql,args})).rows;
 const result=[];
 for(const day of days){
  const audit=await query('SELECT trade_day,row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',[day]);
  if(audit.length!==1)throw Error('PROVISIONAL_SAVED_DAY_MISSING:'+day);
  const rows=await query('SELECT trade_day,code,market,name,open,high,low,close,volume,amount,source FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',[day]);
  result.push({day,...reconstructVerifiedDay(day,audit[0],rows)});
 }
 return result;
}
async function main(){
 const [root,reference,...days]=process.argv.slice(2);
 if(!root)throw Error('PROVISIONAL_REFERENCE_OUTPUT_REQUIRED');
 const client=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{
  const result=await readReferenceDays(client,reference,days);
  for(const x of result){
   const dir=join(root,x.day);await mkdir(dir,{recursive:true});
   await writeFile(join(dir,'manifest.json'),JSON.stringify(x.manifest)+'\n');
   await writeFile(join(dir,'daily.jsonl'),x.payload);
   console.log('BLUE_PROVISIONAL_SAVED_DAY',JSON.stringify({day:x.day,rows:x.manifest.total_rows,sha256:x.manifest.data_sha256}));
  }
 }finally{client.close();}
}
if(process.argv[1]?.endsWith('/provisional-reference-export.mjs'))main().catch(e=>{console.error('BLUE_PROVISIONAL_REFERENCE_FAILED',/^(PROVISIONAL_|V2_REPLAY_)/.test(String(e.message))?e.message:'SANITIZED');process.exitCode=1;});
