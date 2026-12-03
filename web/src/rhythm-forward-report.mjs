// Shared strict aggregate schema; no symbol rows or trading decisions.
export const CAPTURES=['SAME_DAY_EOD','REPLAY'];
export const ANCHORS=['H','L'];
export const GROUPS=['BOTH','BASE_ONLY','CLOUD_ONLY','NEITHER'];
export const STATES=['MISSING','WARMUP','LOW_LIQUIDITY','ANCHOR_UNKNOWN','ELIGIBLE'];
const keys=(x,a)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===a.length&&a.every(k=>Object.hasOwn(x,k));
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const day=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const run=x=>typeof x==='string'&&/^[1-9]\d{0,19}$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const near=(a,b)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<1e-8;
export function validRhythmReport(x){
 if(!keys(x,['schema','asof','issued_at','source_run','research_run','audit_sha256','core_sha256','cohort','coverage','groups','matched'])||x.schema!=='BLUE_RHYTHM_FORWARD_UI_V1'||!day(x.asof)||x.asof<'2026-12-02'||!run(x.source_run)||!run(x.research_run)||!sha(x.audit_sha256)||!sha(x.core_sha256)||x.cohort!==550||typeof x.issued_at!=='string'||!Number.isFinite(Date.parse(x.issued_at))||new Date(Date.parse(x.issued_at)+32400000).toISOString().slice(0,10)<x.asof)return false;
 if(!Array.isArray(x.coverage)||x.coverage.length>2500||!x.coverage.every((v,i)=>keys(v,['day','capture',...STATES])&&day(v.day)&&v.day>='2026-12-03'&&v.day<=x.asof&&(!i||x.coverage[i-1].day<v.day)&&CAPTURES.includes(v.capture)&&STATES.every(k=>integer(v[k]))&&STATES.reduce((s,k)=>s+v[k],0)===550))return false;
 if(x.asof>='2026-12-03'&&x.coverage.at(-1)?.day!==x.asof)return false;
 if(!Array.isArray(x.groups)||x.groups.length!==16||!x.groups.every(v=>keys(v,['capture','anchor','group','n','stocks','dates','mature','pending','censored','next_pivot','rate','wait_events','median_wait'])&&CAPTURES.includes(v.capture)&&ANCHORS.includes(v.anchor)&&GROUPS.includes(v.group)&&['n','stocks','dates','mature','pending','censored','next_pivot','wait_events'].every(k=>integer(v[k]))&&v.stocks<=Math.min(550,v.n)&&v.dates<=Math.min(x.coverage.length,v.n)&&v.mature+v.pending+v.censored===v.n&&v.next_pivot<=v.mature&&v.wait_events<=v.n&&(v.mature?near(v.rate,100*v.next_pivot/v.mature):v.rate===null)&&(v.median_wait===null||integer(v.median_wait)&&v.median_wait>0&&v.wait_events>0)))return false;
 if(new Set(x.groups.map(v=>[v.capture,v.anchor,v.group].join('|'))).size!==16)return false;
 for(const cap of CAPTURES)if(x.groups.filter(v=>v.capture===cap).reduce((s,v)=>s+v.n,0)!==x.coverage.filter(v=>v.capture===cap).reduce((s,v)=>s+v.ELIGIBLE,0))return false;
 if(!Array.isArray(x.matched)||x.matched.length!==12||!x.matched.every(v=>keys(v,['capture','anchor','other','cells','diff_pp'])&&CAPTURES.includes(v.capture)&&ANCHORS.includes(v.anchor)&&GROUPS.slice(1).includes(v.other)&&integer(v.cells)&&(v.cells?typeof v.diff_pp==='number'&&Number.isFinite(v.diff_pp)&&Math.abs(v.diff_pp)<=100:v.diff_pp===null)))return false;
 return new Set(x.matched.map(v=>[v.capture,v.anchor,v.other].join('|'))).size===12;
}
