/** Per scheduled invocation, never isolate-global. Free plan: 50 external
 * subrequests; stop at 48, forbid automatic redirects, reserve 6 for the
 * provisional pacing/schema/transaction and any SDK stream close.
 * D1 internal bindings have a separate platform allowance. */
export const WATCHDOG_CRON='*/5 * * * *';
export const MARKET_CRON='* * * * *';
export function createExternalRequestBudget({fetchFn=fetch,limit=48,reserve=0,legacyCap=16}={}){
  if(!Number.isInteger(limit)||limit<1||limit>48||!Number.isInteger(reserve)||reserve<0||reserve>=limit||
    !Number.isInteger(legacyCap)||legacyCap<0)throw Error('INVALID_EXTERNAL_BUDGET');
  let spent=0,legacy=0,protectedSlots=reserve;
  const available=()=>Math.max(0,limit-spent-protectedSlots);
  const request=lane=>async(input,init)=>{
    if(spent>=limit||(lane!=='storage'&&available()===0)||
      (lane==='legacy'&&protectedSlots>0&&legacy>=legacyCap))
      throw Error('LOCAL_EXTERNAL_REQUEST_BUDGET');
    spent++;
    if(lane==='legacy')legacy++;
    // Redirects count separately at Cloudflare; fail closed instead of silently
    // following an unbudgeted redirect. All configured endpoints are HTTPS.
    return fetchFn(input,{...init,redirect:'error'});
  };
  return {normal:request('normal'),legacy:request('legacy'),storage:request('storage'),
    available,release:()=>{protectedSlots=0;},stats:()=>({spent,limit,legacy,reserved:protectedSlots})};
}
