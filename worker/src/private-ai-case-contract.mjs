/** Minimal private case contract; independently recompute displayed arithmetic. */
export const GROUPS=['rankings','candle_rankings','detail_rankings','turnover_rankings','market_rankings'];
export const HORIZONS=[1,2,3,5,10,20];
export const dayOK=x=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
export const hashOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export const patternOK=x=>typeof x==='string'&&x.length<=160&&/^[A-Z0-9_]+(?:\|[A-Z0-9_]+){0,3}$/.test(x);
export const caseKey=x=>x.group+'/'+x.pattern+'/'+x.horizon;
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
const price=x=>Number.isSafeInteger(x)&&x>0;
const ohlc=x=>x&&dayOK(x.day)&&['open','high','low','close'].every(k=>price(x[k]))&&x.low<=Math.min(x.open,x.close)&&Math.max(x.open,x.close)<=x.high;
const pct=(a,b)=>100*(a/b-1);
const near=(a,b,t)=>typeof b==='number'&&Number.isFinite(b)&&Math.abs(a-b)<=t;
export function verifyCaseGroup(g,asof,windowStart){
 need(GROUPS.includes(g?.group)&&patternOK(g.pattern)&&HORIZONS.includes(g.horizon)&&dayOK(asof)&&dayOK(windowStart)&&windowStart<=asof,'AI_CASE_ID');
 const p=g.published,rows=g.rows;
 need(p?.group===g.group&&p.pattern===g.pattern&&p.horizon_trading_days===g.horizon&&['SHORT_RECOMMENDATION','RANKING_ONLY'].includes(p.tier)&&Array.isArray(rows)&&rows.length>0&&rows.length<=50000&&rows.length===p.sample_count,'AI_CASE_COUNT');
 const keys=new Set(),codes=new Set(),dates=new Set(),returns=[];
 let last='';
 for(const x of rows){
  const key=x.day+'/'+x.code;
  need(dayOK(x.day)&&x.day>=windowStart&&dayOK(x.end_day)&&x.end_day>x.day&&x.end_day<=asof&&/^[0-9A-Z]{6}$/.test(x.code)&&key>last&&!keys.has(key)&&['KOSPI','KOSDAQ'].includes(x.market)&&price(x.close)&&price(x.end_close)&&(x.name===null||typeof x.name==='string'&&x.name.length<=100&&!/[\u0000-\u001f\u007f]/.test(x.name)),'AI_CASE_ROW');
  if(x.path!==null){
   need(Array.isArray(x.path)&&x.path.length===g.horizon+1&&x.path.every(ohlc)&&x.path[0].day===x.day&&x.path[0].close===x.close&&x.path.at(-1).day===x.end_day&&x.path.at(-1).close===x.end_close&&x.path.every((b,i)=>i===0||b.day>x.path[i-1].day&&Math.abs(b.open/x.path[i-1].close-1)<.4),'AI_CASE_PATH');
  }
  keys.add(key);codes.add(x.code);dates.add(x.day);last=key;returns.push(pct(x.end_close,x.close));
 }
 returns.sort((a,b)=>a-b);const n=returns.length,median=(returns[(n-1)>>1]+returns[n>>1])/2;
 need(codes.size===p.distinct_stocks&&dates.size===p.distinct_signal_dates&&near(100*returns.filter(x=>x>0).length/n,p.positive_return_probability_pct,.005000001)&&near(returns.reduce((s,x)=>s+x,0)/n,p.mean_return_pct,.000500001)&&near(median,p.median_return_pct,.000500001)&&near(returns[0],p.min_return_pct,.000500001)&&near(returns.at(-1),p.max_return_pct,.000500001),'AI_CASE_STAT_PARITY');
 return g;
}
export function verifyCaseBundle(b){
 need(b?.schema==='BLUE_PRIVATE_SHORT_CASES_V1'&&dayOK(b.asof)&&dayOK(b.window_start)&&b.window_start<=b.asof&&hashOK(b.source_sha256)&&hashOK(b.snapshot_sha256)&&Array.isArray(b.groups)&&b.groups.length>0&&b.groups.length<=500,'AI_CASE_BUNDLE');
 const keys=new Set();
 for(const g of b.groups){verifyCaseGroup(g,b.asof,b.window_start);const key=caseKey(g);need(!keys.has(key),'AI_CASE_DUPLICATE');keys.add(key);}
 return b;
}
