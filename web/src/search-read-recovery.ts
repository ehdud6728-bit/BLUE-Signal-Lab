/** Search-only recovery. Preserve every matching, paging and date parameter. */
export async function searchFailureCode(r:Response):Promise<string|null>{
 if(r.ok)return null;
 try{const x=await r.clone().json();return typeof x?.error==='string'?x.error:null}catch{return null}
}
export async function readSearchWithRecovery(url:URL,signal:AbortSignal,fetcher:typeof fetch=fetch){
 const init:RequestInit={method:'GET',credentials:'include',cache:'no-store',signal};
 const initial=await fetcher(url.toString(),init);
 const code=await searchFailureCode(initial);
 if(signal.aborted||initial.status!==503||!['GATEWAY_API_UNAVAILABLE','GATEWAY_API_RETRYABLE'].includes(code??'')||
    url.pathname!=='/api/research/search'||url.searchParams.get('basic')!=='1'||url.searchParams.get('g79_overlay')!=='1')
  return {response:initial,reduced:false};
 // The G80 attachment is optional display evidence, not the watermelon filter.
 // Do not change the original query, source, sort, sample floor or filters.
 const light=new URL(url);light.searchParams.set('g79_overlay','0');
 const response=await fetcher(light.toString(),init);
 return {response,reduced:true};
}
export function describeSearchGatewayError(code:string){
 const descriptions:Record<string,string>={
  GATEWAY_API_UNAVAILABLE:'API Worker 호출 실패 · 검색 조건의 오류로 확정할 수 없습니다.',
  GATEWAY_API_RETRYABLE:'API 일시 연결 오류 · 재조회 후에도 실패했습니다.',
  GATEWAY_API_OVERLOADED:'API Worker 과부하 · 잠시 후 다시 검색해 주세요.',
  GATEWAY_BINDING_UNAVAILABLE:'웹–API 서비스 연결 설정 확인 필요',
  GATEWAY_UPSTREAM_REDIRECT:'API 경로 또는 인증 연결 확인 필요',
  GATEWAY_UNEXPECTED_RESPONSE:'API 응답 형식 오류 · 운영 상태 확인 필요'
 };
 return descriptions[code]?descriptions[code]+' ('+code+')':code;
}
