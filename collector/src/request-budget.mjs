/** Per scheduled invocation, never isolate-global. Free plan: 50 external
 * subrequests; stop at 48, forbid automatic redirects, reserve 6 for the
 * provisional pacing/schema/transaction and any SDK stream close.
 * D1 internal bindings have a separate platform allowance. */
export const WATCHDOG_CRON='*/5 * * * *';
export const MARKET_CRON='* * * * *';
// Call the runtime method on its original receiver. Capturing the bare native
// fetch and calling it as a local variable can fail in workerd, unlike Node.
export const workerFetch=(input,init)=>globalThis.fetch(input,init);
export function safeTransportFailure(error){
  let cause=error;
  for(let depth=0;cause&&depth<4;depth++,cause=cause.cause){
    const m=typeof cause.message==='string'?cause.message.slice(0,2048):'';
    if(/\bIllegal invocation\b|incorrect this reference/i.test(m))return 'CF_FETCH_RECEIVER';
    if(/\bToo many subrequests\b/i.test(m))return 'CF_SUBREQUEST_LIMIT';
    if(/\bToo many API requests by single Worker invocation\b/i.test(m))return 'CF_API_REQUEST_LIMIT';
    if(cause.code==='CF_REDIRECT_MODE_UNSUPPORTED'||/Invalid redirect value|unsupported redirect mode/i.test(m))return 'CF_REDIRECT_MODE_UNSUPPORTED';
    if(cause.code==='HTTP_REDIRECT_REJECTED'||m==='HTTP_REDIRECT_REJECTED')return 'HTTP_REDIRECT_REJECTED';
    if(cause.name==='AbortError')return 'ABORT_ERROR';
    if(cause.name==='TimeoutError')return 'TIMEOUT_ERROR';
  }
  return 'UNCLASSIFIED';
}
export function createExternalRequestBudget({fetchFn=workerFetch,limit=48,reserve=0,legacyCap=16}={}){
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
    try{
      // Compatibility date 2026-11-01 predates fetch_redirect_error.
      // manual is supported and does not contact the redirect destination.
      const response=await fetchFn(input,{...init,redirect:'manual'});
      if([301,302,303,307,308].includes(response.status)||response.type==='opaqueredirect'){
        try{await response.body?.cancel();}catch{/* Never follow the redirect. */}
        throw Object.assign(Error('HTTP_REDIRECT_REJECTED'),{code:'HTTP_REDIRECT_REJECTED'});
      }
      return response;
    }catch(error){
      const code=safeTransportFailure(error);
      // Fixed vocabulary only; do not expose raw errors, URLs or credentials.
      if(code!=='UNCLASSIFIED')throw Object.assign(Error(code,{cause:error}),{code});
      throw error;
    }
  };
  return {normal:request('normal'),legacy:request('legacy'),storage:request('storage'),
    available,release:()=>{protectedSlots=0;},stats:()=>({spent,limit,legacy,reserved:protectedSlots})};
}
