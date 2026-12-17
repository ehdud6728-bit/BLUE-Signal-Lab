/** Display-only observations, not a trading signal or complete theme ranking. */
const validDay=(x:unknown):x is string=>typeof x==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const text=(x:unknown):x is string=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=100;
export type Strength={market:string;code:string;name:string;change:number;relative:number;share:number|null};
export type MarketStrength={receiptDay:string;observedAt:string;rows:Strength[];partial:boolean;indexes:{market:string;change:number}[]};
/** Use existing authenticated KIS category snapshot. Receipt day is NOT trade day.
 * Top 3 positive absolute AND relative readings per market, descriptive only.
 */
export function marketStrength(payload:unknown,today:string,nowMs:number):MarketStrength|null{
 const p=payload as any;
 if(!validDay(today)||!finite(nowMs)||p?.status!=='READY'||p.state==='STALE_RECEIPT'||p.receipt_day!==today||p.quote_trade_day!==null||typeof p.observed_at_utc!=='string'||!Number.isFinite(Date.parse(p.observed_at_utc))||Date.parse(p.observed_at_utc)>nowMs||new Date(Date.parse(p.observed_at_utc)+32400000).toISOString().slice(0,10)!==today||!Array.isArray(p.markets)||p.markets.length!==2)return null;
 const seen=new Set<string>(),rows:Strength[]=[],indexes:MarketStrength['indexes']=[];let partial=false;
 for(const m of p.markets){
  if(!m||!['KOSPI','KOSDAQ'].includes(m.market)||seen.has(m.market)||!finite(m.change_pct)||!Array.isArray(m.sectors)||!m.sectors.length||m.sectors.length>100)return null;
  seen.add(m.market);indexes.push({market:m.market,change:m.change_pct});if(m.sector_coverage?.status!=='COMPLETE_RESPONSE')partial=true;
  const codes=new Set<string>(),names=new Map<string,number>(),items:Strength[]=[];
  for(const s of m.sectors){
   if(!s||typeof s.code!=='string'||!/^\d{4,5}$/.test(s.code)||codes.has(s.code)||!text(s.name)||!finite(s.change_pct)||!finite(s.relative_pct)||Math.abs(s.relative_pct-(s.change_pct-m.change_pct))>.011||!(s.turnover_share_pct===null||finite(s.turnover_share_pct)&&s.turnover_share_pct>=0&&s.turnover_share_pct<=100))return null;
   codes.add(s.code);names.set(s.name,(names.get(s.name)??0)+1);
   if(s.change_pct>0&&s.relative_pct>0)items.push({market:m.market,code:s.code,name:s.name,change:s.change_pct,relative:s.relative_pct,share:s.turnover_share_pct});
  }
  rows.push(...items.filter(x=>names.get(x.name)===1).sort((a,b)=>b.relative-a.relative||a.code.localeCompare(b.code)).slice(0,3));
 }
 return {receiptDay:today,observedAt:p.observed_at_utc,rows,partial,indexes};
}
export function matchingStrength(snapshot:MarketStrength|null,today:string,classification:{market:string|null;asof:string|null;industry:string|null;themes:{index:string;label:string}[]}){
 const classificationDay=classification.asof;
 if(!snapshot||snapshot.receiptDay!==today||!classificationDay||classificationDay>today)return [];
 // Cross-provider names are reference matches only; never infer a business
 // theme from substring, synonym, ETF membership or an unrelated industry.
 return snapshot.rows.flatMap<Strength&{kind:'THEME_INDEX'|'INDUSTRY';label:string;classificationDay:string}>(x=>{
  if(x.market!==classification.market)return [];
  const theme=classification.themes.find(t=>t.index===x.name);
  if(theme)return [{...x,kind:'THEME_INDEX' as const,label:theme.label,classificationDay}];
  if(classification.industry===x.name)return [{...x,kind:'INDUSTRY' as const,label:x.name,classificationDay}];
  return [];
 });
}
// Explicit same-day news observation: expires, never backfills or ranks stocks.
// Only identities explicitly named in the cited article, not an inferred full list.
const NEWS_DAY='2026-12-07',NEWS_AT='2026-12-07T07:20:00Z';
const NEWS_URL='https://www.yna.co.kr/view/AKR20261207045751008';
const NEWS_STOCKS:Readonly<Record<string,string>>=Object.freeze({'170790':'파이오링크','263860':'지니언스','067920':'이글루','053300':'한국정보인증','158430':'아톤','290270':'휴네시온'});
export function reportedTheme(code:string,name:string,today:string,nowMs:number){
 if(today!==NEWS_DAY||!finite(nowMs)||nowMs<Date.parse(NEWS_AT)||!Object.hasOwn(NEWS_STOCKS,code)||NEWS_STOCKS[code]!==name.trim())return null;
 return {label:'정보보안·인증 강세 보도',day:NEWS_DAY,at:NEWS_AT,url:NEWS_URL,source:'연합뉴스'};
}
export function reportedMarketTheme(today:string,nowMs:number){
 return today===NEWS_DAY&&finite(nowMs)&&nowMs>=Date.parse(NEWS_AT)?{label:'정보보안·인증 / 양자내성암호 이슈',day:NEWS_DAY,at:NEWS_AT,url:NEWS_URL,source:'연합뉴스'}:null;
}
