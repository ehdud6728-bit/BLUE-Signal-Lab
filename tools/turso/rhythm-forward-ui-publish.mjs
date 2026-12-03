/** Separate, explicit aggregate publication. Research artifacts remain read-only. */
import {createClient} from '@libsql/client';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {validRhythmReport,CAPTURES,ANCHORS,GROUPS,STATES} from '../../web/src/rhythm-forward-report.mjs';
const TABLE='blue_rhythm_forward_ui_v1';
const hash=x=>createHash('sha256').update(x).digest('hex');
const check=(x,msg)=>{if(!x)throw Error(msg)};
const k=x=>x.day+':'+x.code;
const day=x=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const kst=x=>new Date(Date.parse(x)+32400000).toISOString();
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const avg=a=>a.reduce((s,n)=>s+n,0)/a.length;
export async function compact(root,run){
 const raw=await readFile(resolve(root,'audit.json'));const a=JSON.parse(raw);
 check(a.status==='COMPUTED_RESEARCH_ONLY'&&a.version==='STAGE5_FORWARD_V1'&&a.frozen_start==='2026-12-03'&&a.run_id===run&&a.writes_to_db===0&&a.cohort===550&&day(a.asof)&&Array.isArray(a.calendar)&&a.calendar.at(-1)===a.asof&&a.calendar.every((d,i)=>day(d)&&(!i||a.calendar[i-1]<d)),'RHYTHM_AUDIT');
 const files=a.file_sha256;check(files&&Object.hasOwn(files,'observations.jsonl')&&Object.hasOwn(files,'outcomes.jsonl')&&Object.keys(files).length<=10,'RHYTHM_FILES');
 const loaded={};
 for(const [name,digest] of Object.entries(files)){
  check(/^[a-z_]+\.(csv|jsonl)$/.test(name)&&/^[a-f0-9]{64}$/.test(digest),'RHYTHM_FILE_NAME');
  const b=await readFile(resolve(root,name));check(hash(b)===digest,'RHYTHM_FILE_HASH');loaded[name]=b;
 }
 const rows=name=>loaded[name].toString('utf8').split('\n').filter(Boolean).map(s=>JSON.parse(s));
 const obs=rows('observations.jsonl'),out=rows('outcomes.jsonl'),days=a.calendar.filter(d=>d>='2026-12-03'),daySet=new Set(days);
 check(obs.length===a.observations&&obs.length===days.length*550&&out.length===a.eligible,'RHYTHM_COUNTS');
 const o=new Map(),eligible=new Map(),coverage=new Map(days.map(d=>[d,{day:d,capture:null,...Object.fromEntries(STATES.map(s=>[s,0]))}]));
 for(const r of obs){
  check(/^[0-9A-Z]{6}$/.test(r.code)&&daySet.has(r.day)&&!o.has(k(r))&&STATES.includes(r.state)&&CAPTURES.includes(r.capture)&&typeof r.issued_at==='string'&&Number.isFinite(Date.parse(r.issued_at))&&Date.parse(r.issued_at)<=Date.parse(a.issued_at)&&kst(r.issued_at).slice(0,10)>=r.day,'RHYTHM_OBSERVATION');
  if(r.capture==='SAME_DAY_EOD')check(kst(r.issued_at).slice(0,10)===r.day&&kst(r.issued_at).slice(11,16)>='15:40','RHYTHM_CAPTURE_TIME');
  o.set(k(r),r);const c=coverage.get(r.day);check(c.capture===null||c.capture===r.capture,'RHYTHM_MIXED_CAPTURE');c.capture=r.capture;c[r.state]++;
  if(r.state==='ELIGIBLE'){check(ANCHORS.includes(r.anchor)&&GROUPS.includes(r.reaction_type)&&['KOSPI','KOSDAQ'].includes(r.market)&&integer(r.age)&&r.age>=3&&Number.isFinite(r.move),'RHYTHM_ELIGIBLE');eligible.set(k(r),r)}
 }
 const outcomes=new Map();
 for(const q of out){
  check(eligible.has(k(q))&&!outcomes.has(k(q))&&['MATURE','PENDING','CENSORED'].includes(q.next_status)&&['EVENT','OPEN','CENSORED'].includes(q.wait_status)&&integer(q.wait),'RHYTHM_OUTCOME');
  const pos=a.calendar.indexOf(q.day);
  if(q.next_status==='MATURE')check(typeof q.next_pivot==='boolean'&&q.next_confirm_day===a.calendar[pos+4]&&q.next_confirm_day<=a.asof,'RHYTHM_NEXT_CONFIRM');
  else check(q.next_pivot===null&&q.next_confirm_day===null,'RHYTHM_UNSETTLED');
  if(q.wait_status==='EVENT')check(q.wait>0&&q.pivot_actual===a.calendar[pos+q.wait]&&q.pivot_confirm===a.calendar[pos+q.wait+3]&&q.pivot_confirm<=a.asof,'RHYTHM_WAIT_CONFIRM');
  else check(q.pivot_actual===null&&q.pivot_confirm===null,'RHYTHM_WAIT_UNKNOWN');
  outcomes.set(k(q),q);
 }
 check(eligible.size===outcomes.size&&out.filter(x=>x.next_status==='MATURE').length===a.mature&&[...eligible.values()].filter(x=>x.capture==='SAME_DAY_EOD').length===a.same_day&&[...eligible.values()].filter(x=>x.capture==='REPLAY').length===a.replay,'RHYTHM_OUTCOME_COUNTS');
 const groups=[],matched=[];
 const joined=[...eligible.values()].map(r=>({...r,...outcomes.get(k(r))}));
 for(const capture of CAPTURES)for(const anchor of ANCHORS){
  const q=joined.filter(x=>x.capture===capture&&x.anchor===anchor);
  for(const group of GROUPS){
   const z=q.filter(x=>x.reaction_type===group),m=z.filter(x=>x.next_status==='MATURE'),n=m.filter(x=>x.next_pivot).length;
   let survival=1,median=null;const times=[...new Set(z.map(x=>x.wait).filter(x=>x>0))].sort((a,b)=>a-b);
   for(const t of times){const risk=z.filter(x=>x.wait>=t).length,event=z.filter(x=>x.wait===t&&x.wait_status==='EVENT').length;survival*=1-event/risk;if(median===null&&survival<=.5)median=t}
   groups.push({capture,anchor,group,n:z.length,stocks:new Set(z.map(x=>x.code)).size,dates:new Set(z.map(x=>x.day)).size,mature:m.length,pending:z.filter(x=>x.next_status==='PENDING').length,censored:z.filter(x=>x.next_status==='CENSORED').length,next_pivot:n,rate:m.length?100*n/m.length:null,wait_events:z.filter(x=>x.wait_status==='EVENT').length,median_wait:median});
  }
  const cells=new Map();
  for(const x of q.filter(x=>x.next_status==='MATURE')){
   const age=[5,10,20,40,Infinity].findIndex(n=>x.age<=n),move=Math.max(-10,Math.min(10,Math.floor(x.move/5))),key=[x.market,x.day,age,move].join('|');
   if(!cells.has(key))cells.set(key,{});const g=cells.get(key);(g[x.reaction_type]??=[]).push(Number(x.next_pivot));
  }
  for(const other of GROUPS.slice(1)){const diffs=[...cells.values()].filter(g=>g.BOTH&&g[other]).map(g=>avg(g.BOTH)-avg(g[other]));matched.push({capture,anchor,other,cells:diffs.length,diff_pp:diffs.length?100*avg(diffs):null})}
 }
 const data={schema:'BLUE_RHYTHM_FORWARD_UI_V1',asof:a.asof,issued_at:a.issued_at,source_run:a.source_run,research_run:a.run_id,audit_sha256:hash(raw),core_sha256:a.core_sha256,cohort:550,coverage:[...coverage.values()],groups,matched};
 check(validRhythmReport(data)&&Buffer.byteLength(JSON.stringify(data))<=250000,'RHYTHM_REPORT');return data;
}
export async function publish(db,data,{apply=false}={}){
 const raw=JSON.stringify(data),sha=hash(raw);
 check(validRhythmReport(data)&&Buffer.byteLength(raw)<=250000,'RHYTHM_REPORT');
 if(!apply)return {status:'INSPECT_ONLY',asof:data.asof,writes:0};
 await db.execute('CREATE TABLE IF NOT EXISTS '+TABLE+' (asof TEXT PRIMARY KEY,issued_at TEXT NOT NULL,research_run TEXT NOT NULL,payload_json TEXT NOT NULL,payload_sha256 TEXT NOT NULL)');
 await db.execute({sql:'INSERT INTO '+TABLE+' (asof,issued_at,research_run,payload_json,payload_sha256) VALUES(?,?,?,?,?) ON CONFLICT(asof) DO UPDATE SET issued_at=excluded.issued_at,research_run=excluded.research_run,payload_json=excluded.payload_json,payload_sha256=excluded.payload_sha256 WHERE julianday(excluded.issued_at)>julianday('+TABLE+'.issued_at)',args:[data.asof,data.issued_at,data.research_run,raw,sha]});
 const r=(await db.execute({sql:'SELECT payload_json,payload_sha256,issued_at,research_run FROM '+TABLE+' WHERE asof=?',args:[data.asof]})).rows[0];
 check(r&&r.payload_json===raw&&r.payload_sha256===sha&&r.issued_at===data.issued_at&&r.research_run===data.research_run,'RHYTHM_READBACK');
 return {status:'PUBLISHED_READBACK_MATCH',asof:data.asof,writes:2};
}
async function main(){
 const data=await compact('input/rhythm',process.env.RHYTHM_RUN);
 const apply=process.env.PUBLISH_RHYTHM_UI==='true';
 if(!apply){console.log('BLUE_RHYTHM_UI',JSON.stringify(await publish(null,data)));return}
 check(process.env.GITHUB_REPOSITORY==='ehdud6728-bit/BLUE-Signal-Lab'&&process.env.GITHUB_REF==='refs/heads/main'&&process.env.RHYTHM_CONFIRM==='blue-rhythm-ui-v1','RHYTHM_PUBLISH_CONFIRM');
 const url=process.env.TURSO_DATABASE_URL||'',authToken=process.env.TURSO_AUTH_TOKEN||'';
 check(/^(libsql|https):\/\//.test(url)&&authToken,'RHYTHM_DB_CONFIG');
 const db=createClient({url,authToken,intMode:'string'});try{console.log('BLUE_RHYTHM_UI',JSON.stringify(await publish(db,data,{apply:true})));}finally{db.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('BLUE_RHYTHM_UI_FAILED',/^[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
