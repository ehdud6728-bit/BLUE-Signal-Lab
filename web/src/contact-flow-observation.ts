/** Exact-date post-close reference only. Never changes signal eligibility or ranking. */
type Actor=[number,number,number,number];
export type FlowEvidence={date:string;event:Actor;amount:number;post:Actor|null;postDay:string|null;source:'RECENT'|'V68'};
type DayRow=[string,string,number,number,number,number,number,number,number];
type HistRow=[string,string,string,number,number,number,number,number,number,number,string,number,number,number,number];
type Target={code:string;market:string|null;asof:string;date:string;close:number;confirmed:boolean};
const day=(v:unknown):v is string=>typeof v==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const code=(v:unknown)=>typeof v==='string'&&/^[0-9A-Z]{6}$/.test(v);
const market=(v:unknown)=>v==='KOSPI'||v==='KOSDAQ';
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v);
const pos=(v:unknown):v is number=>int(v)&&v>0;
const actor=(a:unknown[]):a is Actor=>a.length===4&&a.every(int)&&a.reduce<number>((s,v)=>s+(v as number),0)===0;
const matchMarket=(m:string,t:Target)=>!t.market||!market(t.market)||m===t.market;
export const validTarget=(t:Target)=>t.confirmed&&code(t.code)&&day(t.date)&&day(t.asof)&&t.date<=t.asof&&pos(t.close);
export function parseManifest(v:any):string[]|null{
 if(v?.schema!=='BLUE_CONTACT_FLOW_MANIFEST_V1'||!Array.isArray(v.days)||!Array.isArray(v.requested)||v.days.length>v.requested.length||v.requested.length<20||v.requested.length>1500||!v.requested.every(day)||new Set(v.requested).size!==v.requested.length||v.requested.some((d:string,i:number)=>i>0&&d<=v.requested[i-1])||!v.days.every((d:unknown)=>day(d)&&v.requested.includes(d))||new Set(v.days).size!==v.days.length)return null;
 return v.requested;
}
export function parseRemoteManifest(v:any):{calendar:string[];days:string[];files:Record<string,string>}|null{
 const calendar=parseManifest(v);
 if(!calendar||!v.files||typeof v.files!=='object'||Array.isArray(v.files)||Object.keys(v.files).length!==v.days.length||!v.days.every((d:string)=>typeof v.files[d]==='string'&&/^[a-f0-9]{64}$/.test(v.files[d])))return null;
 return {calendar,days:v.days,files:v.files};
}
export function parseDay(v:any,expected:string):Map<string,DayRow>|null{
 if(v?.schema!=='BLUE_CONTACT_FLOW_DAY_V1'||v.source!=='KRX_VIA_PYKRX_1_2_9'||v.date!==expected||!day(expected)||!Array.isArray(v.rows)||!pos(v.eligible)||v.rows.length>v.eligible||!Array.isArray(v.exactChecked)||v.exactChecked.length!==4||new Set(v.exactChecked).size!==4)return null;
 const map=new Map<string,DayRow>();
 for(const r of v.rows){if(!Array.isArray(r)||r.length!==9||!code(r[0])||!market(r[1])||!r.slice(2,5).every(pos)||!actor(r.slice(5))||r.slice(5).some((n:number)=>Math.abs(n)>r[4])||map.has(r[0]))return null;map.set(r[0],r as DayRow);}
 if(!v.exactChecked.every((c:string)=>map.has(c)))return null;
 return map;
}
export function parseHistory(v:any):Map<string,HistRow>|null{
 if(v?.schema!=='BLUE_CONTACT_FLOW_HISTORY_V1'||v.source!=='KRX_VIA_PYKRX_1_2_9'||v.sourceRun!==52995068940||v.artifactSha256!=='dc9fa37a45a962e5a19043896baea3bab9971300a26a304ed819059467394043'||!Array.isArray(v.rows)||v.rows.length!==3149)return null;
 const map=new Map<string,HistRow>();
 for(const r of v.rows){if(!Array.isArray(r)||r.length!==15||!code(r[0])||!market(r[1])||!day(r[2])||!r.slice(3,6).every(pos)||!actor(r.slice(6,10))||r.slice(6,10).some((n:number)=>Math.abs(n)>r[5])||!day(r[10])||r[10]<=r[2]||!actor(r.slice(11)))return null;const k=r[0]+'|'+r[2];if(map.has(k))return null;map.set(k,r as HistRow);}
 return map;
}
export function historyEvidence(t:Target,map:Map<string,HistRow>|null):FlowEvidence|null{
 if(!validTarget(t))return null;const r=map?.get(t.code+'|'+t.date);if(!r||r[3]!==t.close||!matchMarket(r[1],t))return null;
 return {date:t.date,event:r.slice(6,10) as Actor,amount:r[5],post:r[10]<=t.asof?r.slice(11) as Actor:null,postDay:r[10]<=t.asof?r[10]:null,source:'V68'};
}
export function recentEvidence(t:Target,calendar:string[],data:Map<string,Map<string,DayRow>|null>):FlowEvidence|null{
 if(!validTarget(t))return null;const r=data.get(t.date)?.get(t.code);
 if(!r||r[2]!==t.close||!matchMarket(r[1],t))return null;const k=calendar.indexOf(t.date);if(k<0)return null;
 const ds=calendar.slice(k+1,k+6);const days=ds.map(d=>data.get(d)?.get(t.code));
 const known=ds.length===5&&ds[4]<=t.asof&&days.every(x=>x&&x[1]===r[1]);
 const post=known?days.reduce<Actor>((a,x)=>a.map((n,i)=>n+(x![5+i] as number)) as Actor,[0,0,0,0]):null;
 return {date:t.date,event:r.slice(5) as Actor,amount:r[4],post:post&&actor(post)?post:null,postDay:post&&actor(post)?ds[4]:null,source:'RECENT'};
}
export function flowLabel(a:Actor){return a[0]<0&&a[1]>0&&a[2]>0?'개인 매도·기관/외인 동반 매수':a[0]<0&&(a[1]>0||a[2]>0)?'개인 매도·기관/외인 한쪽 매수':a[0]>0&&a[1]<0&&a[2]<0?'개인 매수·기관/외인 동반 매도':'혼합 수급';}
