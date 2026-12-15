import {AUDITED_CONTEXT_MARKER,PROVISIONAL_CONTEXT_MARKER} from '../../web/src/recent-match.ts';
type Row=Record<string,unknown>;
type Reader={execute:(q:{sql:string;args:(string|number)[]})=>Promise<{rows:readonly Row[]}>};
export type Candidate={day:string;code:string;close:number};
type Audit={day:string;expected:number;complete:boolean};
type Context={tags:string[];status:'READY'|'PARTIAL'|'UNAVAILABLE'};
const DAY=/^20\d{2}-\d{2}-\d{2}$/;
const CODE=/^[0-9A-Z]{6}$/;
const integer=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)?x:
 typeof x==='string'&&/^\d+$/.test(x)&&Number.isSafeInteger(Number(x))?Number(x):null;
const key=(x:Candidate)=>x.day+':'+x.code;
const band=(ratio:number)=>ratio<.5?'LT_0_5':ratio<1?'0_5_1':ratio<1.5?'1_1_5':ratio<2?'1_5_2':ratio<3?'2_3':'GE_3';
const returnBand=(change:number)=>change<0?'NEGATIVE':change<2?'UP_0_2':change<5?'UP_2_5':change<10?'UP_5_10':'UP_10_PLUS';
const unavailable=():Context=>({tags:[],status:'UNAVAILABLE'});

// Same reference as pattern_performance_audited.py: prior audited EOD
// sessions, never stock-specific LAG and never the signal day's amount in the mean.
export function contextTags(candidate:Candidate,audits:Audit[],rows:readonly Row[],market:string|null):Context{
 const current=rows.find(r=>String(r.trade_day)===candidate.day&&String(r.code)===candidate.code);
 if(!audits[0]?.complete||audits[0].day!==candidate.day||!current||integer(current.close)!==candidate.close||candidate.close<=0)return unavailable();
 const byDay=new Map<string,Row>();
 for(const row of rows){
  if(String(row.code)!==candidate.code)continue;
  const d=String(row.trade_day);
  if(byDay.has(d))return unavailable();
  byDay.set(d,row);
 }
 const tags:string[]=[];
 const amount=integer(current.amount);
 const priorClose=audits[1]?.complete?integer(byDay.get(audits[1].day)?.close):null;
 if(priorClose!==null&&priorClose>0)tags.push(returnBand(100*(candidate.close/priorClose-1)));
 for(const n of [5,10,20]){
  if(amount===null||amount<0||audits.length<=n)continue;
  const prior=audits.slice(1,n+1);
  if(!prior.every(a=>a.complete))continue;
  const values=prior.map(a=>integer(byDay.get(a.day)?.amount));
  if(values.some(v=>v===null||v<0))continue;
  const sum=values.reduce<number>((s,v)=>s+(v??0),0);
  if(!Number.isSafeInteger(sum)||sum<=0||!Number.isSafeInteger(amount*n))continue;
  tags.push('AMOUNT_'+n+'|'+band(amount*n/sum));
 }
 if(market)tags.push('MARKET_'+market);
 return {tags:tags.length?[AUDITED_CONTEXT_MARKER,...tags]:[],status:tags.length===5?'READY':tags.length?'PARTIAL':'UNAVAILABLE'};
}

async function readAudits(client:Reader,day:string){
 const result=await client.execute({sql:`SELECT a.trade_day,a.row_count,a.source,a.day_sha256,
   (SELECT COUNT(*) FROM blue_eod_daily_v1 e WHERE e.trade_day=a.trade_day) AS actual
   FROM blue_eod_ingest_audit_v1 a WHERE a.trade_day<=? ORDER BY a.trade_day DESC LIMIT 21`,args:[day]});
 const audits:Audit[]=result.rows.map(r=>{
  const d=String(r.trade_day),expected=integer(r.row_count),actual=integer(r.actual);
  return {day:d,expected:expected??0,complete:DAY.test(d)&&expected!==null&&expected>=1700&&expected<=10000&&actual===expected&&String(r.source).startsWith('KRX_')&&/^[a-f0-9]{64}$/.test(String(r.day_sha256))};
 });
 if(!audits.length||audits[0].day!==day||audits.some((a,i)=>!DAY.test(a.day)||i>0&&audits[i-1].day<=a.day))return [];
 const actualDays=await client.execute({sql:'SELECT DISTINCT trade_day FROM blue_eod_daily_v1 WHERE trade_day BETWEEN ? AND ? ORDER BY trade_day DESC',args:[audits[audits.length-1].day,day]});
 if(actualDays.rows.length!==audits.length||actualDays.rows.some((r,i)=>String(r.trade_day)!==audits[i].day))return [];
 const proof=await client.execute({sql:'SELECT observed_stocks FROM blue_research_signal_audit_v1 WHERE trade_day=?',args:[day]});
 if(proof.rows.length!==1||integer(proof.rows[0].observed_stocks)!==audits[0].expected)return [];
 return audits;
}
async function readMarket(client:Reader,audits:Audit[]):Promise<string|null>{
 if(audits.length<6||!audits[0].complete||!audits[5].complete)return null;
 const r=await client.execute({sql:`SELECT COUNT(*) AS universe,
   SUM(CASE WHEN e.close IS NULL OR e.close<=0 THEN 1 ELSE 0 END) AS invalid_prices,
   SUM(CASE WHEN p.close>0 THEN 1 ELSE 0 END) AS matched5,
   SUM(CASE WHEN p.close>0 AND e.close>p.close THEN 1 ELSE 0 END) AS up5
   FROM blue_eod_daily_v1 e LEFT JOIN blue_eod_daily_v1 p ON p.trade_day=? AND p.code=e.code
   WHERE e.trade_day=?`,args:[audits[5].day,audits[0].day]});
 if(r.rows.length!==1)return null;
 const row=r.rows[0],u=integer(row.universe),m=integer(row.matched5),up=integer(row.up5);
 if(u===null||u!==audits[0].expected||m===null||up===null||m<=0||m>u||up>m||integer(row.invalid_prices)!==0||m<.8*u)return null;
 return up/m>=.6?'BROAD_UP':up/m<=.4?'BROAD_WEAK':'MIXED';
}
export async function auditedAiContext(client:Reader,candidates:Candidate[]){
 const out=new Map<string,Context>(),groups=new Map<string,Candidate[]>();
 for(const x of candidates){
  if(!DAY.test(x.day)||!CODE.test(x.code)||!Number.isSafeInteger(x.close)||x.close<=0)continue;
  out.set(key(x),unavailable());
  if(!groups.has(x.day))groups.set(x.day,[]);
  groups.get(x.day)!.push(x);
 }
 for(const [day,group] of groups){
  try{
   const audits=await readAudits(client,day);
   if(!audits[0]?.complete)continue;
   const market=await readMarket(client,audits);
   for(let i=0;i<group.length;i+=80){
    const chunk=group.slice(i,i+80),codes=[...new Set(chunk.map(x=>x.code))],days=audits.map(x=>x.day);
    const result=await client.execute({sql:`SELECT trade_day,code,close,amount FROM blue_eod_daily_v1
      WHERE trade_day IN (SELECT value FROM json_each(?)) AND code IN (SELECT value FROM json_each(?))
      ORDER BY trade_day,code LIMIT ${days.length*codes.length+1}`,args:[JSON.stringify(days),JSON.stringify(codes)]});
    if(result.rows.length>days.length*codes.length)continue;
    const byCode=new Map<string,Row[]>();
    for(const row of result.rows){const code=String(row.code);if(!byCode.has(code))byCode.set(code,[]);byCode.get(code)!.push(row);}
    for(const x of chunk)out.set(key(x),contextTags(x,audits,byCode.get(x.code)??[],market));
   }
  }catch{
   // Optional evidence must not break legacy candle search. Missing context
   // cannot match any expanded condition; callers disclose incomplete coverage.
  }
 }
 return out;
}

export type ProvisionalCandidate=Candidate&{amount:number|null};
// Only the published KIS row supplies today's price and cumulative amount.
// Previous dates come from the same audited reference ledger as EOD matching.
export function provisionalContextTags(candidate:ProvisionalCandidate,reference:string,audits:Audit[],rows:readonly Row[]):Context{
 if(!audits[0]?.complete||audits[0].day!==reference||reference>=candidate.day||!Number.isSafeInteger(candidate.close)||candidate.close<=0)return unavailable();
 const byDay=new Map<string,Row>();
 for(const row of rows){
  if(String(row.code)!==candidate.code)continue;
  const d=String(row.trade_day);
  if(d>=candidate.day||byDay.has(d))return unavailable();
  byDay.set(d,row);
 }
 const tags:string[]=[];
 const priorClose=integer(byDay.get(reference)?.close);
 if(priorClose!==null&&priorClose>0)tags.push(returnBand(100*(candidate.close/priorClose-1)));
 for(const n of [5,10,20]){
  const prior=audits.slice(0,n),amount=integer(candidate.amount);
  if(prior.length!==n||!prior.every(a=>a.complete)||amount===null||amount<0)continue;
  const values=prior.map(a=>integer(byDay.get(a.day)?.amount));
  if(values.some(v=>v===null||v<0))continue;
  const sum=values.reduce<number>((s,v)=>s+(v??0),0);
  if(!Number.isSafeInteger(sum)||sum<=0||!Number.isSafeInteger(amount*n))continue;
  tags.push('AMOUNT_'+n+'|'+band(amount*n/sum));
 }
 return {tags:tags.length?[PROVISIONAL_CONTEXT_MARKER,...tags]:[],status:tags.length===4?'READY':tags.length?'PARTIAL':'UNAVAILABLE'};
}
export async function provisionalAiContext(client:Reader,reference:string,candidates:ProvisionalCandidate[]){
 const out=new Map<string,Context>();
 if(!candidates.length)return out;
 for(const c of candidates)out.set(c.code,unavailable());
 try{
  const audits=(await readAudits(client,reference)).slice(0,20);
  if(!audits[0]?.complete)return out;
  for(let i=0;i<candidates.length;i+=80){
   const chunk=candidates.slice(i,i+80),codes=[...new Set(chunk.map(x=>x.code))],days=audits.map(x=>x.day);
   const result=await client.execute({sql:`SELECT trade_day,code,close,amount FROM blue_eod_daily_v1
     WHERE trade_day IN (SELECT value FROM json_each(?)) AND code IN (SELECT value FROM json_each(?))
     ORDER BY trade_day,code LIMIT ${days.length*codes.length+1}`,args:[JSON.stringify(days),JSON.stringify(codes)]});
   if(result.rows.length>days.length*codes.length)continue;
   const byCode=new Map<string,Row[]>();
   for(const row of result.rows){const code=String(row.code);if(!byCode.has(code))byCode.set(code,[]);byCode.get(code)!.push(row);}
   for(const x of chunk)out.set(x.code,provisionalContextTags(x,reference,audits,byCode.get(x.code)??[]));
  }
 }catch{/* Missing reference history is never interpreted as matching. */}
 return out;
}
