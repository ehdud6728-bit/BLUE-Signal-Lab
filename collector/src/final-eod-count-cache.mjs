// Reuse a positive count only for a finalized, insert-only EOD audit.
// Every invocation must still read the live audit before calling this helper.
// No negative/error caching, no TTL extension on hits, no persistent state.
const TTL_MS=5*60_000;
export class FinalEodCountCache {
  #proof=null;
  clear(){this.#proof=null;}
  matches(key,nowMs){
    const p=this.#proof;
    return !!p&&p.key===key&&Number.isFinite(nowMs)&&
      nowMs>=p.at&&nowMs-p.at<TTL_MS;
  }
  remember(key,nowMs){
    this.#proof=key&&Number.isFinite(nowMs)?{key,at:nowMs}:null;
  }
}
export async function checkFinalEodCount({client,cache,database,day,audit,nowMs}){
  const expected=Number(audit.row_count);
  if(!Number.isSafeInteger(expected)||expected<1700||expected>10000){
    cache?.clear();return {complete:false,kind:'INVALID_AUDIT'};
  }
  // This key is private memory only; no auth token or DB URL is logged.
  // Legacy/malformed digest always takes the full verification path.
  const key=typeof database==='string'&&database&&
    /^20\d{2}-\d{2}-\d{2}$/.test(day)&&
    typeof audit.source==='string'&&audit.source.length>0&&
    typeof audit.day_sha256==='string'&&/^[0-9a-f]{64}$/i.test(audit.day_sha256)
    ?JSON.stringify([database,day,expected,audit.source,audit.day_sha256]):null;
  if(key&&cache?.matches(key,nowMs))return {complete:true,kind:'CACHED'};
  cache?.clear();
  const actual=await client.execute({sql:'SELECT COUNT(*) AS n FROM blue_eod_daily_v1 WHERE trade_day=?',args:[day]});
  const complete=Number(actual.rows?.[0]?.n)===expected;
  if(complete&&key)cache?.remember(key,nowMs);
  return {complete,kind:'VERIFIED'};
}
