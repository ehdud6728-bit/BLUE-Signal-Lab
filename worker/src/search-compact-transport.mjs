/** Retry only known transport faults on read-only SQL. No retry of any write,
 * timeout, SQL error, or data validation failure. Caller enforces SQL allowlist. */
export function transportCode(e){
 for(const x of [e,e?.cause,e?.cause?.cause]){
  if(typeof x?.code==='string'&&['UND_ERR_SOCKET','UND_ERR_CONNECT_TIMEOUT','ECONNRESET','EPIPE','ETIMEDOUT'].includes(x.code))return x.code;
 }
 return null;
}
export const isRetryableTransport=e=>transportCode(e)!==null;
export async function recoverPilotRead({write,run,reconnect,onRetry=()=>{}}){
 for(let attempt=1;attempt<=3;attempt++){
  try{return await run();}
  catch(e){
   const code=transportCode(e);
   if(write||!code||attempt===3)throw e;
   onRetry(attempt,code);
   await reconnect(attempt);
  }
 }
 throw Error('UNREACHABLE');
}
