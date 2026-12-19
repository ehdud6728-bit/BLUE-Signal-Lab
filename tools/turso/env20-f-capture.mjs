import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createClient} from '@libsql/client';
const hash=s=>createHash('sha256').update(s).digest('hex');
const need=(x,m)=>{if(!x)throw Error(m)};
export async function capture(db,b){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 need(b.day===today&&/^[a-f0-9]{64}$/.test(b.source_sha256)&&/^[a-f0-9]{64}$/.test(b.index_sha256),'CAPTURE_DATE_OR_HASH');
 const seen=new Set();
 for(const r of b.rows){
  need(r.day===b.day&&/^[0-9A-Z]{6}$/.test(r.code)&&Number.isSafeInteger(r.close)&&r.close>0&&!seen.has(r.code),'CAPTURE_IDENTITY');seen.add(r.code);
  need([true,false,null].includes(r.chart_risk)&&[true,false,null].includes(r.market_risk),'CAPTURE_FLAGS');
  need(r.state===(r.chart_risk===true||r.market_risk===true?'RISK':r.chart_risk===false&&r.market_risk===false?'CLEAR':'UNKNOWN'),'CAPTURE_STATE');
  need(!['1','3','5','10','15','ret'].some(k=>k in r),'CAPTURE_OUTCOME_LEAK');
 }
 const q=(sql,args=[])=>db.execute({sql,args});
 await q('CREATE TABLE IF NOT EXISTS blue_env20_f_capture_v1(day TEXT PRIMARY KEY,payload_json TEXT NOT NULL,payload_sha256 TEXT NOT NULL,captured_at TEXT NOT NULL)');
 const payload=JSON.stringify({...b,rows:[...b.rows].sort((a,b)=>a.code.localeCompare(b.code))}),sha=hash(payload);
 await q('INSERT INTO blue_env20_f_capture_v1 VALUES(?,?,?,?) ON CONFLICT DO NOTHING',[b.day,payload,sha,new Date().toISOString()]);
 const rows=(await q('SELECT payload_json,payload_sha256 FROM blue_env20_f_capture_v1 WHERE day=?',[b.day])).rows;
 need(rows.length===1&&rows[0].payload_json===payload&&rows[0].payload_sha256===sha,'CAPTURE_IMMUTABLE_CONFLICT');
 return {day:b.day,count:b.rows.length,readback_verified:true};
}
if(process.argv[2]){
 const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN});
 try{console.log('ENV20_F_CAPTURE',JSON.stringify(await capture(db,JSON.parse(await readFile(process.argv[2],'utf8')))));}catch(e){console.error('ENV20_F_CAPTURE_FAILED',/^[A-Z_]+$/.test(e.message)?e.message:'SANITIZED_FAILURE');process.exitCode=1;}finally{db.close();}
}
