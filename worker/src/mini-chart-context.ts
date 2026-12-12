import type {createClient} from '@libsql/client/web';
import {attachG80} from './g80-overlay.ts';
import {CONTEXT_PRIOR,validatedContext,type MiniChartContext} from '../../web/src/mini-chart-context.ts';
import {validMiniCandle} from '../../web/src/observed-candles.ts';
type Client=Pick<ReturnType<typeof createClient>,'execute'>;
type Pair={code:string;day:string};
const key=(p:Pair)=>p.code+':'+p.day;
/** Optional bounded display read, no change to the signal or price return query. */
export async function readMiniContexts(c:Client,pairs:Pair[],today:string){
 const out=new Map<string,MiniChartContext>();
 if(!pairs.length||pairs.length>8)return out;
 const r=await c.execute({sql:`WITH wanted(code,anchor) AS (VALUES ${pairs.map(()=>'(?,?)').join(',')})
 SELECT w.code AS wanted_code,w.anchor,a.trade_day AS day,e.code,e.market,e.open,e.high,e.low,e.close
 FROM wanted w JOIN blue_eod_ingest_audit_v1 a ON a.trade_day IN (
  SELECT trade_day FROM blue_eod_ingest_audit_v1 WHERE trade_day<=w.anchor AND row_count>=1700 ORDER BY trade_day DESC LIMIT ${CONTEXT_PRIOR})
 OR a.trade_day IN (SELECT trade_day FROM blue_eod_ingest_audit_v1 WHERE trade_day>w.anchor AND trade_day<=? AND row_count>=1700 ORDER BY trade_day ASC LIMIT 9)
 LEFT JOIN blue_eod_daily_v1 e ON e.trade_day=a.trade_day AND e.code=w.code
 ORDER BY w.code,w.anchor,a.trade_day LIMIT ${(CONTEXT_PRIOR+9)*8+1}`,args:[...pairs.flatMap(p=>[p.code,p.day]),today]});
 if(r.rows.length>pairs.length*(CONTEXT_PRIOR+9))throw Error('G151_CONTEXT_RANGE');
 const keys=new Set(pairs.map(key));if(r.rows.some(x=>!keys.has(String(x.wanted_code)+':'+String(x.anchor))))throw Error('G151_CONTEXT_SCOPE');
 const evidence=new Map<string,{day:string;code:string;close_price:number;extras:Record<string,unknown>}>();
 const owners=new Map<string,string[]>();
 for(const p of pairs){
  const all=r.rows.filter(x=>x.wanted_code===p.code&&x.anchor===p.day),rows=all.filter(x=>String(x.day)<=p.day),days=rows.map(x=>String(x.day));
  if(all.some((x,i)=>String(x.day)>today||i>0&&String(x.day)<=String(all[i-1].day)))continue;
  const last=rows.at(-1);if(last?.day!==p.day||last.code!==p.code||!['KOSPI','KOSDAQ'].includes(String(last.market)))continue;
  const bars=rows.flatMap(x=>{
   const b={t:String(x.day),o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close)};
   return x.code===p.code&&x.market===last.market&&[b.o,b.h,b.l,b.c].every(Number.isSafeInteger)&&validMiniCandle(b)?[b]:[];
  });
  const v=validatedContext({basis:'AUDITED_CONTEXT_V1',day:p.day,days,bars},p.day,Number(last.close));if(!v)continue;
  out.set(key(p),v);
  // Three overlapping archived 11-bar windows cover the prior 30; one later
  // window extends through D+9. The original G80 snapshot is not altered.
  const by=new Map(bars.map(b=>[b.t,b]));
  const later=all.filter(x=>String(x.day)>p.day&&x.code===p.code&&x.market===last.market).map(x=>({t:String(x.day),o:Number(x.open),h:Number(x.high),l:Number(x.low),c:Number(x.close)})).filter(b=>validMiniCandle(b)&&[b.o,b.h,b.l,b.c].every(Number.isSafeInteger)).at(-1);
  const anchors=[by.get(p.day),by.get(days.at(-11)??''),by.get(days.at(-21)??''),later];
  for(const b of anchors){if(!b)continue;const id=p.code+':'+b.t;
   if(!evidence.has(id))evidence.set(id,{code:p.code,day:b.t,close_price:b.c,extras:{}});
   if(evidence.get(id)!.close_price!==b.c)continue;
   const list=owners.get(id)??[];list.push(key(p));owners.set(id,list);
  }
 }
 try{
  await attachG80(c,[...evidence.values()]);
  for(const [id,e] of evidence){if(e.extras.g80_overlay_status!=='READY')continue;for(const k of owners.get(id)??[]){const v=out.get(k);if(v)(v.g80_windows??=[]).push(e.extras.g80_overlay_v1)}}
 }catch{/* Optional research line history unavailable; real OHLC stays available. */}
 return out;
}
