import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createClient} from '@libsql/client';
import {validateEodRange} from './eod-range-import.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
export async function storedDay(client,day){
 const a=await client.execute({sql:'SELECT row_count,source,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',args:[day]});
 if(!a.rows.length)return null;
 if(a.rows.length!==1)throw Error('G82_EOD_DUPLICATE_AUDIT');
 const audit=a.rows[0];
 const r=await client.execute({sql:'SELECT code,market,name,open,high,low,close,volume,amount,source FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',args:[day]});
 const rows=r.rows.map(x=>({trade_day:day,code:String(x.code),market:String(x.market),name:String(x.name),open:String(x.open),high:String(x.high),low:String(x.low),close:String(x.close),volume:String(x.volume),amount:String(x.amount),source:String(x.source)}));
 const buffer=Buffer.from(rows.map(x=>JSON.stringify(x)+'\n').join(''),'utf8');
 if(rows.length!==Number(audit.row_count)||sha(buffer)!==String(audit.day_sha256))throw Error('G82_STORED_EOD_HASH_MISMATCH');
 const manifest={format:'BLUE_TURSO_VERIFIED_EOD_RANGE_V1',start_day:day,end_day:day,days:[{day,rows:rows.length,source:String(audit.source),sha256:String(audit.day_sha256)}],total_rows:rows.length,data_sha256:sha(buffer),prepared_at_kst:new Date(Date.now()+9*3600000).toISOString().replace('Z','+09:00')};
 validateEodRange(manifest,buffer);
 return {manifest,buffer};
}
if(process.argv[1]?.endsWith('/g82-stored-eod.mjs')){
 const day=process.argv[2],dir=process.argv[3];
 if(!/^20\d{2}-\d{2}-\d{2}$/.test(day||'')||!dir)throw Error('G82_ARGS');
 const c=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{
  const p=await storedDay(c,day);
  if(!p){console.log('G82_NO_EOD_AUDIT',day);process.exitCode=3}
  else{await mkdir(dir,{recursive:true});await writeFile(join(dir,'daily.jsonl'),p.buffer);await writeFile(join(dir,'manifest.json'),JSON.stringify(p.manifest));console.log('G82_REUSED_EOD',day,p.manifest.total_rows,p.manifest.data_sha256)}
 }finally{c.close()}
}
