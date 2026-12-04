/** Frozen pre-reference selection, no filing requests or business labels. */
import {createHash} from 'node:crypto';
const need=(v,m)=>{if(!v)throw Error(m)};
const codePattern=/^[0-9A-Z]{6}$/;
export const digest=s=>createHash('sha256').update(s).digest('hex');
export function priorCodes(fixedText,holdoutText){
  const parse=t=>[...t.matchAll(/^([0-9A-Z]{6})\|\d{14}\|[a-f0-9]{64}(?:\|[a-f0-9]{64})?$/gm)].map(x=>x[1]);
  const a=parse(fixedText),b=parse(holdoutText);
  need(a.length===20&&b.length===20&&new Set([...a,...b]).size===40,'DART_PRIOR_MANIFEST_INVALID');
  return [...a,...b];
}
export function selectProductHoldout(eligible,excluded){
  need(excluded instanceof Set&&[...excluded].every(c=>codePattern.test(c)),'DART_EXCLUSION_INVALID');
  need(new Set(eligible.map(r=>r.code)).size===eligible.length,'DART_PRODUCT_DUPLICATE');
  const stocks=[],pools={};
  for(const market of ['KOSPI','KOSDAQ']){
    const pool=eligible.filter(r=>r.market===market&&!excluded.has(r.code));
    need(pool.length>=10&&pool.every(r=>codePattern.test(r.code)&&typeof r.name==='string'&&r.name.trim()&&/^\d+$/.test(r.amount)),'DART_PRODUCT_POOL_INVALID');
    pool.sort((a,b)=>BigInt(a.amount)>BigInt(b.amount)?-1:BigInt(a.amount)<BigInt(b.amount)?1:a.code.localeCompare(b.code));
    pools[market]=pool.length;
    for(let i=0;i<5;i++){
      const index=Math.floor((i+0.5)*pool.length/5);
      stocks.push({...pool[index],group:'PRODUCT_HOLDOUT',turnover_quintile:i+1,rank_in_pool:index+1});
    }
  }
  need(stocks.length===10&&new Set(stocks.map(r=>r.code)).size===10&&stocks.every(r=>!excluded.has(r.code)),'DART_PRODUCT_SELECTION_INVALID');
  return {stocks,pools,excluded_codes:[...excluded].sort(),selection_method:'TURNOVER_QUINTILE_MIDPOINT_V1',selection_sha256:digest(JSON.stringify(stocks))};
}
