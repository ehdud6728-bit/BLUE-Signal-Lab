// Research-only. Cohort begins with archived original signal, not G80 outcomes.
import {createClient} from '@libsql/client/web';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const DAYS=['2026-11-23','2026-11-24','2026-11-25','2026-11-26','2026-11-27','2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-21','2026-12-22','2026-12-23'];
const NAMES=['ENV20_LOWER_TOUCH','ENV20','ENV40'];
const hash=s=>createHash('sha256').update(s).digest('hex');
const validHash=s=>/^[a-f0-9]{64}$/.test(String(s));
const validBar=b=>[b.o,b.h,b.l,b.c].every(x=>Number.isSafeInteger(x)&&x>0)&&b.l<=Math.min(b.o,b.c)&&b.h>=Math.max(b.o,b.c)&&Number.isFinite(b.blue)&&b.blue>0&&Number.isFinite(b.green)&&b.green>0;
export function analyze(b){
 assert(b.length===16&&b.every(validBar));
 const c=b.findIndex((x,i)=>i>0&&b[i-1].c<=b[i-1].blue&&x.c>x.blue);
 const t=c<0?-1:b.findIndex((x,i)=>i>c&&x.l<=x.blue);
 const r=t<0?-1:b.findIndex((x,i)=>i>=t&&x.c>=x.blue);
 const returns=i=>i<0||i===15?null:100*(b[15].c/b[i+1].o-1);
 return {startAbove:b[0].c>b[0].blue,cross:c<0?null:b[c].t,touch:t<0?null:b[t].t,reclaim:r<0?null:b[r].t,base:returns(0),crossReturn:returns(c),reclaimReturn:returns(r),crossLow:c<0?null:b[c].l,touchLow:t<0?null:b[t].l,firstTouchHeld:t<0?null:b[t].c>=b[t].blue,upper:c<0?null:b[c].c>b[c].green,blueAbove112:c<0?null:b[c].blue>b[c].green};
}
async function main(){
 const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});let queries=0;
 const get=async(sql,args=[])=>{assert(/^SELECT\s/i.test(sql)&&!/[;]/.test(sql));queries++;return (await db.execute({sql,args})).rows};
 try{
 const audit=await get("SELECT a.trade_day,a.row_count,a.source,a.day_sha256,(SELECT COUNT(*) FROM blue_eod_daily_v1 e WHERE e.trade_day=a.trade_day) AS actual FROM blue_eod_ingest_audit_v1 a WHERE a.trade_day BETWEEN ? AND ? ORDER BY a.trade_day",[DAYS[0],DAYS.at(-1)]);
 const verified=new Map(audit.filter(x=>Number(x.row_count)>=1700&&Number(x.row_count)===Number(x.actual)&&String(x.source).startsWith('KRX_')&&validHash(x.day_sha256)).map(x=>[String(x.trade_day),x]));
 const scopes=[],seeds=[],calendar=Array.from(verified.keys());assert(calendar.every(d=>DAYS.includes(d)));
 for(const d of DAYS.slice(0,8)){
  const e=verified.get(d),a=(await get('SELECT row_count,observed_stocks,signal_events,source_payload_sha256 FROM blue_research_signal_audit_v1 WHERE trade_day=?',[d]))[0];
  if(!e||!a||Number(a.observed_stocks)!==Number(e.row_count)||!validHash(a.source_payload_sha256)){scopes.push({day:d,status:'LEDGER_UNKNOWN'});continue;}
  const s=await get('SELECT s.code,s.signal_names,s.source_payload_sha256,e.open,e.high,e.low,e.close FROM blue_research_signals_v1 s LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=s.trade_day AND e.code=s.code WHERE s.trade_day=? ORDER BY s.code',[d]);
  if(s.length!==Number(a.row_count)||new Set(s.map(x=>x.code)).size!==s.length||s.reduce((n,x)=>n+String(x.signal_names).split(',').length,0)!==Number(a.signal_events)||s.some(x=>x.source_payload_sha256!==a.source_payload_sha256||![x.open,x.high,x.low,x.close].every(x=>Number.isSafeInteger(Number(x))&&Number(x)>0))){scopes.push({day:d,status:'LEDGER_UNKNOWN'});continue;}
  for(const x of s)for(const n of NAMES)if(String(x.signal_names).split(',').includes(n))seeds.push({day:d,code:String(x.code),lane:n,prices:[x.open,x.high,x.low,x.close].map(Number)});
  scopes.push({day:d,status:'PASS',rows:s.length});
 }
 const codes=[...new Set(seeds.map(x=>x.code))].sort(),all=new Map(),scopeRows=[];
 for(const d of DAYS){
  const e=verified.get(d);if(!e){scopeRows.push({day:d,status:'NO_EOD'});continue;}
  const a=(await get('SELECT row_count,observed,overlay_sha256,source_day_sha256,version,candidate_count FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',[d]))[0];
  if(!a||a.version!=='G80_OVERLAY_V1'||a.source_day_sha256!==e.day_sha256||Number(a.observed)!==Number(e.row_count)){scopeRows.push({day:d,status:'NO_G80'});continue;}
  const m=await get('SELECT code,row_sha256,candidate FROM blue_g80_overlay_v1 WHERE trade_day=? ORDER BY code',[d]);
  const pairs=m.map(x=>[String(x.code),String(x.row_sha256)]);
  if(m.length!==Number(a.row_count)||m.reduce((n,x)=>n+Number(x.candidate),0)!==Number(a.candidate_count)||new Set(pairs.map(x=>x[0])).size!==m.length||!pairs.every(x=>validHash(x[1]))||hash(JSON.stringify(pairs))!==a.overlay_sha256){scopeRows.push({day:d,status:'MANIFEST_FAIL'});continue;}
  const manifest=new Map(pairs);let good=0;
  for(let i=0;i<codes.length;i+=100){
   const cc=codes.slice(i,i+100),rows=await get('SELECT o.code,o.row_sha256,o.close_price,o.payload_json,e.open,e.high,e.low,e.close,e.volume FROM blue_g80_overlay_v1 o JOIN blue_eod_daily_v1 e ON e.trade_day=o.trade_day AND e.code=o.code WHERE o.trade_day=? AND o.code IN ('+cc.map(()=>'?').join(',')+')',[d,...cc]);
   for(const x of rows){
    const code=String(x.code),raw=String(x.payload_json);if(manifest.get(code)!==x.row_sha256||hash(raw)!==x.row_sha256)continue;
    const p=JSON.parse(raw),b=p.bars?.at(-1);if(p.code!==code||p.day!==d||p.close!==Number(x.close_price)||p.bars?.length!==11||b?.t!==d||!validBar(b)||[b.o,b.h,b.l,b.c,b.v].some((v,i)=>v!==Number([x.open,x.high,x.low,x.close,x.volume][i])))continue;
    all.set(code+'|'+d,b);good++;
   }
  }
  scopeRows.push({day:d,status:'PASS',matched:good});
 }
 const events=seeds.map(s=>{
  const d=DAYS.indexOf(s.day),path=DAYS.slice(d,d+16).map(t=>all.get(s.code+'|'+t)??null);
  if(path.length!==16||path.some(b=>!b))return {...s,status:'INCOMPLETE',known:path.filter(Boolean).length};
  if(s.prices.some((x,i)=>x!==[path[0].o,path[0].h,path[0].l,path[0].c][i]))return {...s,status:'D0_MISMATCH'};
  return {...s,status:'OK',...analyze(path),path};
 });
 const summary=NAMES.map(lane=>{const a=events.filter(x=>x.lane===lane),b=a.filter(x=>x.status==='OK');return {lane,total:a.length,complete:b.length,cross:b.filter(x=>x.cross).length,touch:b.filter(x=>x.touch).length,reclaim:b.filter(x=>x.reclaim).length,below:b.filter(x=>!x.startAbove).length}});
 writeFileSync('env-g80-exact.json',JSON.stringify({schema:'ENV_G80_SEQUENCE_V1',authority:'RESEARCH_ONLY',calendar:DAYS,scopes,scopeRows,summary,events,queries}));
 console.log(JSON.stringify({scopes,scopeRows,summary,queries,writes:0}));
 }finally{db.close()}
}
if(process.argv[2]==='--test'){
 const b=Array.from({length:16},(_,i)=>({t:String(i),o:9,h:12,l:i===2?11:9,c:i===0?9:i===1?11:i===2?12:10,blue:10,green:8}));b[2].o=11;
 const x=analyze(b);assert.equal(x.cross,'1');assert.equal(x.touch,'3');assert.equal(x.reclaim,'3');assert.equal(analyze(b.map(x=>({...x,c:9,l:9,o:9}))).cross,null);console.log('sequence synthetic PASS');
}else main().catch(e=>{console.error('ENV_G80_AUDIT_FAILED',e?.name);process.exitCode=1});
