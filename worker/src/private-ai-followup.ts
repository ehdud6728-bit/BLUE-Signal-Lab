import type {createClient} from '@libsql/client/web';
import {validMiniCandle} from '../../web/src/observed-candles.ts';
import {HISTORICAL_FOLLOWUP_MAX, type HistoricalBar,type HistoricalFollowup} from '../../web/src/historical-mini-chart.ts';
type DB=Pick<ReturnType<typeof createClient>,'execute'>;
type Case={code:string;market:string;day:string;close:number;end_day:string;end_close:number;path:HistoricalBar[]|null};
const key=(r:Pick<Case,'code'|'day'>)=>r.code+':'+r.day;
const same=(a:HistoricalBar,b:HistoricalBar)=>a.day===b.day&&a.open===b.open&&a.high===b.high&&a.low===b.low&&a.close===b.close;
const cutoff=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);

/** One bounded read for an already authorized & verified page.
 * The archived cohort remains immutable. Match every saved OHLC and audited
 * session before appending; never skip a missing/invalid candle or use quotes.
 * D offsets describe audited stored sessions, not an independent KRX calendar.
 */
export async function readHistoricalFollowup(db:DB,rows:Case[],horizon:number,today=cutoff()){
 const out=new Map<string,HistoricalFollowup>();
 if(rows.length>20||horizon>=HISTORICAL_FOLLOWUP_MAX||horizon<1)return out;
 const eligible=rows.filter(r=>Array.isArray(r.path)&&r.path.length===horizon+1&&r.day<=today&&r.end_day<=today);
 if(!eligible.length)return out;
 const result=await db.execute({sql:`WITH cases(idx,code,day) AS (VALUES ${eligible.map(()=>'(?,?,?)').join(',')})
 SELECT s.idx,a.trade_day AS day,a.row_count,e.market,e.open,e.high,e.low,e.close
 FROM cases s JOIN blue_eod_ingest_audit_v1 a ON a.trade_day IN (
   SELECT trade_day FROM blue_eod_ingest_audit_v1
   WHERE trade_day>=s.day AND trade_day<=?
   ORDER BY trade_day ASC LIMIT ${HISTORICAL_FOLLOWUP_MAX+1}
 )
 LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=a.trade_day AND e.code=s.code
 ORDER BY s.idx,a.trade_day LIMIT ${eligible.length*(HISTORICAL_FOLLOWUP_MAX+1)+1}`,
 args:[...eligible.flatMap((r,i)=>[i,r.code,r.day]),today]});
 if(result.rows.length>eligible.length*(HISTORICAL_FOLLOWUP_MAX+1))return out;
 const grouped=new Map<number,typeof result.rows>();
 for(const x of result.rows){
  const i=Number(x.idx);
  if(!Number.isSafeInteger(i)||i<0||i>=eligible.length)return out;
  const g=grouped.get(i)||[];g.push(x);grouped.set(i,g);
 }
 for(const [i,items] of grouped){
  const r=eligible[i],original=r.path!;
  if(items.length<=horizon+1||items.length>HISTORICAL_FOLLOWUP_MAX+1||items.some((x,j)=>j>0&&String(x.day)<=String(items[j-1].day)))continue;
  const bars:HistoricalBar[]=[];
  for(const x of items){
   const b={day:String(x.day),open:Number(x.open),high:Number(x.high),low:Number(x.low),close:Number(x.close)};
   if(!Number.isSafeInteger(Number(x.row_count))||Number(x.row_count)<1700||x.market!==r.market||b.day<r.day||b.day>today||!validMiniCandle({t:b.day,o:b.open,h:b.high,l:b.low,c:b.close})||
      ![b.open,b.high,b.low,b.close].every(Number.isSafeInteger)||bars.length&&Math.abs(b.open/bars.at(-1)!.close-1)>=.4)break;
   if(bars.length<=horizon&&!same(b,original[bars.length]))break;
   bars.push(b);
  }
  if(bars.length<=horizon+1)continue;
  out.set(key(r),{basis:'AUDITED_POST_STUDY_V1',study_end_day:r.end_day,study_end_close:r.end_close,bars:bars.slice(horizon+1)});
 }
 return out;
}
