import {archivedDiscoveryCandles} from '../../web/src/observed-candles.ts';
import type {createClient} from '@libsql/client/web';
type Client=Pick<ReturnType<typeof createClient>,'execute'>;
type Item={day:string;code:string;close_price:number;extras:Record<string,unknown>};
/** Small exact-key archive tail for the first page. Never reconstruct OHLC
 * from indicator values, and never transfer all 180 bars for a mini chart. */
export async function attachG81Prior(c:Client,items:Item[],hashes:Map<string,string>){
 const pending=items.filter(x=>archivedDiscoveryCandles(x.extras.observed_discovery_candles_v1,x.day,x.close_price).length<2&&hashes.has(x.day+':'+x.code));
 for(let i=0;i<pending.length;i+=40){
  const chunk=pending.slice(i,i+40),by=new Map(chunk.map(x=>[x.day+':'+x.code,x]));
  const rows=await c.execute({sql:`WITH wanted(day,code,hash) AS (VALUES ${chunk.map(()=>'(?,?,?)').join(',')})
 SELECT s.trade_day,s.code,s.row_sha256,(SELECT json_group_array(json(value)) FROM
 (SELECT value FROM json_each(s.record_json,'$.chart.bars') ORDER BY CAST(key AS INTEGER) DESC LIMIT 11)) AS mini_bars_json
 FROM wanted w JOIN blue_research_signals_v1 s ON s.trade_day=w.day AND s.code=w.code AND s.row_sha256=w.hash
 JOIN blue_research_signal_audit_v1 a ON a.trade_day=s.trade_day AND a.source_payload_sha256=s.source_payload_sha256
 WHERE json_extract(s.record_json,'$.chart.asof')=s.trade_day`,args:chunk.flatMap(x=>[x.day,x.code,hashes.get(x.day+':'+x.code)!])});
  for(const row of rows.rows){
   const key=String(row.trade_day)+':'+String(row.code),x=by.get(key);if(!x||String(row.row_sha256)!==hashes.get(key))continue;
   try{
    const raw=JSON.parse(String(row.mini_bars_json));if(!Array.isArray(raw))continue;
    const bars=archivedDiscoveryCandles(raw.reverse(),x.day,x.close_price);
    const old=archivedDiscoveryCandles(x.extras.observed_discovery_candles_v1,x.day,x.close_price);
    if(bars.length>old.length&&(!old.length||old.every(b=>bars.some(v=>v.t===b.t&&v.o===b.o&&v.h===b.h&&v.l===b.l&&v.c===b.c))))x.extras.observed_discovery_candles_v1=bars;
   }catch{/* malformed archive is not a substitute for verified candles */}
  }
 }
}
