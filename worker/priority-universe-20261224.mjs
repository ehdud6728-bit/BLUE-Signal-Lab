import {createClient} from '@libsql/client/web';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const hash=x=>createHash('sha256').update(x).digest('hex'),validHash=x=>/^[a-f0-9]{64}$/.test(String(x));
const calendar=JSON.parse(readFileSync('research/priority-universe-calendar.json','utf8'));
const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
let queries=0;
async function get(sql,args=[]){assert(/^SELECT\s/i.test(sql)&&!/[;]/.test(sql));queries++;return (await db.execute({sql,args})).rows}
const pos=x=>Number.isSafeInteger(Number(x))&&Number(x)>0;
const barOK=b=>[b.o,b.h,b.l,b.c].every(x=>Number.isSafeInteger(x)&&x>0)&&b.l<=Math.min(b.o,b.c)&&b.h>=Math.max(b.o,b.c);
async function prices(){
 const a=await get('SELECT a.trade_day,a.row_count,a.source,a.day_sha256,(SELECT COUNT(*) FROM blue_eod_daily_v1 e WHERE e.trade_day=a.trade_day) AS actual FROM blue_eod_ingest_audit_v1 a WHERE a.trade_day BETWEEN ? AND ? ORDER BY a.trade_day',[calendar[0],calendar.at(-1)]);
 const valid=new Map(a.filter(x=>calendar.includes(x.trade_day)&&Number(x.row_count)>=1700&&Number(x.row_count)===Number(x.actual)&&String(x.source).startsWith('KRX_')&&validHash(x.day_sha256)).map(x=>[x.trade_day,x]));
 const days=[...valid.keys()],out=[],scope=[];
 for(let i=0;i<days.length;i+=3){
  const chunk=days.slice(i,i+3),s=await get('SELECT trade_day,code,name,market,open,high,low,close,volume,amount FROM blue_eod_daily_v1 WHERE trade_day IN ('+chunk.map(()=>'?').join(',')+') ORDER BY trade_day,code',chunk);
  for(const d of chunk){const r=s.filter(x=>x.trade_day===d);assert(r.length===Number(valid.get(d).row_count)&&new Set(r.map(x=>x.code)).size===r.length);
   let n=0;for(const x of r){const b={date:d,code:String(x.code),name:String(x.name),market:String(x.market),o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close),v:Number(x.volume),amount:x.amount===null?null:Number(x.amount)};
    if(!/^[0-9A-Z]{6}$/.test(b.code)||!['KOSPI','KOSDAQ'].includes(b.market)||!barOK(b)||!Number.isSafeInteger(b.v)||b.v<=0)continue;
    if(b.amount!==null&&(!Number.isSafeInteger(b.amount)||b.amount<=0))b.amount=null;
    out.push(b);n++;
   }scope.push({day:d,observed:r.length,valid:n});
  }
 }
 writeFileSync('priority-prices.json',JSON.stringify({calendar,audits:[...valid.values()],scope,rows:out}));console.log(JSON.stringify({type:'PRICE_SCOPE',auditDays:days.length,first:days[0],last:days.at(-1),rows:out.length,queries,missing:calendar.filter(d=>!valid.has(d))}));
}
async function overlays(){
 const spec=JSON.parse(readFileSync('priority-wanted.json','utf8')),p=JSON.parse(readFileSync('priority-prices.json','utf8'));
 const E=new Map(p.audits.map(x=>[x.trade_day,x]));const base=new Map(p.rows.map(x=>[x.code+'|'+x.date,x]));const rows=[],scope=[];
 for(const [d,codes] of Object.entries(spec.wanted)){
  const e=E.get(d),a=(await get('SELECT row_count,observed,overlay_sha256,source_day_sha256,version,candidate_count FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',[d]))[0];
  if(!e||!a||a.version!=='G80_OVERLAY_V1'||a.source_day_sha256!==e.day_sha256||Number(a.observed)!==Number(e.row_count)){scope.push({day:d,status:'MISSING',requested:codes.length});continue}
  const m=await get('SELECT code,row_sha256,candidate FROM blue_g80_overlay_v1 WHERE trade_day=? ORDER BY code',[d]);const pairs=m.map(x=>[String(x.code),String(x.row_sha256)]);
  if(m.length!==Number(a.row_count)||m.reduce((n,x)=>n+Number(x.candidate),0)!==Number(a.candidate_count)||new Set(pairs.map(x=>x[0])).size!==m.length||!pairs.every(x=>validHash(x[1]))||hash(JSON.stringify(pairs))!==a.overlay_sha256){scope.push({day:d,status:'MANIFEST_FAIL',requested:codes.length});continue}
  const manifest=new Map(pairs);let good=0;
  for(let i=0;i<codes.length;i+=80){const cc=codes.slice(i,i+80);const s=await get('SELECT code,row_sha256,close_price,candidate,payload_json FROM blue_g80_overlay_v1 WHERE trade_day=? AND code IN ('+cc.map(()=>'?').join(',')+')',[d,...cc]);
   for(const x of s){const code=String(x.code),raw=String(x.payload_json);if(manifest.get(code)!==x.row_sha256||hash(raw)!==x.row_sha256)continue;
    const payload=JSON.parse(raw),b=payload.bars?.at(-1),prev=payload.bars?.at(-2),z=base.get(code+'|'+d);
    const pi=calendar.indexOf(d)-1,prior=base.get(code+'|'+calendar[pi]);
    if(payload.code!==code||payload.day!==d||payload.close!==Number(x.close_price)||Number(payload.candidate)!==Number(x.candidate)||payload.bars?.length!==11||!b||!prev||b.t!==d||prev.t!==calendar[pi]||!z||!prior||!barOK(b)||!barOK(prev)||[b,prev].some(q=>!Number.isFinite(q.blue)||q.blue<=0||!Number.isFinite(q.green)||q.green<=0)||[b.o,b.h,b.l,b.c,b.v].some((v,i)=>v!==[z.o,z.h,z.l,z.c,z.v][i])||[prev.o,prev.h,prev.l,prev.c,prev.v].some((v,i)=>v!==[prior.o,prior.h,prior.l,prior.c,prior.v][i]))continue;
    rows.push({code,date:d,blue:b.blue,green:b.green,prevBlue:prev.blue,prevGreen:prev.green,rowHash:x.row_sha256});good++;
   }
  }
  scope.push({day:d,status:'PASS',requested:codes.length,matched:good,eligible:Number(a.row_count)});
 }
 writeFileSync('priority-overlays.json',JSON.stringify({scope,rows}));console.log(JSON.stringify({type:'OVERLAY_SCOPE',scope,rows:rows.length,queries,writes:0}));
}
try{if(process.argv[2]==='prices')await prices();else if(process.argv[2]==='overlays')await overlays();else throw Error('mode')}catch(e){console.error('PRIORITY_AUDIT_FAILED',e.name);process.exitCode=1}finally{db.close()}
