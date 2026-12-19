// Read-only targeted EOD and G80 receipt/payload readback. No public rows.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createClient} from '@libsql/client';
const sha=x=>createHash('sha256').update(x).digest('hex');
const need=(x,m)=>{if(!x)throw Error(m)};
const [srcPath,selectionPath,out]=process.argv.slice(2);
const src=JSON.parse(await readFile(srcPath,'utf8')),sel=JSON.parse(await readFile(selectionPath,'utf8'));
const keys=new Set(sel.rows.map(r=>r.day+'|'+r.code)),codes=[...new Set(sel.rows.map(r=>r.code))].sort();
const byDay=new Map(); for(const r of sel.rows){if(!byDay.has(r.day))byDay.set(r.day,[]);byDay.get(r.day).push(r.code)}
need(keys.size===284&&codes.every(c=>/^[0-9A-Z]{6}$/.test(c)),'JOINT_SELECTION');
const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
const q=async(sql,args=[])=>{need(/^SELECT\b/i.test(sql),'JOINT_READ_ONLY');return (await db.execute({sql,args})).rows};
const ledger=[],overlays=[],receipt_status={};
try{
 const allowed=new Set(src.eod_days.map(x=>x.day));
 // One indexed range scan per audited day, bounded to selected stocks.
 for(const a of src.eod_days){
  const rows=await q('SELECT trade_day AS day,code,market,open,high,low,close,volume,amount FROM blue_eod_daily_v1 WHERE trade_day=? ORDER BY code',[a.day]);
  need(rows.length===a.expected&&new Set(rows.map(x=>String(x.code))).size===rows.length,'JOINT_EOD_COUNT');
  const wanted=new Set(codes);
  for(const x of rows)if(wanted.has(String(x.code))){
   const row={day:String(x.day),code:String(x.code),market:String(x.market)};
   for(const k of ['open','high','low','close','volume','amount']){row[k]=x[k]==null?null:Number(x[k]);need(row[k]===null||Number.isSafeInteger(row[k])&&row[k]>=0,'JOINT_EOD_NUMBER')}
   need(allowed.has(row.day),'JOINT_EOD_DATE');ledger.push(row);
  }
 }
 const tables=new Set((await q("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_g80_overlay_v1','blue_g80_overlay_audit_v1')")).map(r=>String(r.name)));
 for(const [day,wanted] of [...byDay].sort()){
  if(tables.size!==2){receipt_status[day]='NO_TABLE';continue}
  const ar=(await q('SELECT row_count,day_sha256 FROM blue_eod_ingest_audit_v1 WHERE trade_day=?',[day]))[0];
  const rec=(await q('SELECT row_count,candidate_count,observed,source_day_sha256,overlay_sha256,version FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',[day]))[0];
  if(!rec){receipt_status[day]='NO_RECEIPT';continue}
  const all=await q('SELECT code,close_price,candidate,row_sha256 FROM blue_g80_overlay_v1 WHERE trade_day=? ORDER BY code',[day]);
  const n=Number(rec.row_count),hits=Number(rec.candidate_count);
  if(!ar||rec.version!=='G80_OVERLAY_V1'||Number(rec.observed)!==Number(ar.row_count)||rec.source_day_sha256!==ar.day_sha256||all.length!==n||all.filter(x=>Number(x.candidate)===1).length!==hits||new Set(all.map(x=>String(x.code))).size!==n||sha(JSON.stringify(all.map(x=>[String(x.code),String(x.row_sha256)])))!==rec.overlay_sha256){receipt_status[day]='BAD_RECEIPT';continue}
  receipt_status[day]='VERIFIED_RECEIPT';
  const map=new Map(all.map(x=>[String(x.code),x]));
  const rs=await q('SELECT code,close_price,candidate,payload_json,row_sha256 FROM blue_g80_overlay_v1 WHERE trade_day=? AND code IN ('+wanted.map(()=>'?').join(',')+')',[day,...wanted]);
  for(const r of rs){const m=map.get(String(r.code));need(m&&m.row_sha256===r.row_sha256&&sha(String(r.payload_json))===r.row_sha256&&Number(m.close_price)===Number(r.close_price)&&Number(m.candidate)===Number(r.candidate),'JOINT_G80_PAYLOAD_HASH');const p=JSON.parse(String(r.payload_json));need(p.day===day&&p.code===String(r.code)&&p.close===Number(r.close_price)&&Number(p.candidate)===Number(r.candidate),'JOINT_G80_IDENTITY');overlays.push(p)}
 }
 await writeFile(out,JSON.stringify({ledger,overlays,receipt_status,writes:0})+'\n',{mode:0o600});
 console.log('JOINT_READBACK',JSON.stringify({ledger:ledger.length,overlays:overlays.length,receipts:Object.values(receipt_status).reduce((a,k)=>(a[k]=(a[k]||0)+1,a),{}),writes:0}));
}finally{db.close()}
