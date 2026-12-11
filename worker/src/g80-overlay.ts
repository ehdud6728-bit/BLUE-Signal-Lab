import {g80Prior,g80MatchingBars} from '../../web/src/g80-mini-overlay.ts';
import type {createClient} from '@libsql/client/web';
type Client=Pick<ReturnType<typeof createClient>,'execute'>;
type Item={day:string;code:string;close_price:number;extras:Record<string,unknown>};
export class G80Missing extends Error{constructor(){super('G80_OVERLAY_NOT_COLLECTED')}}
export const G80_FILTER_SQL="EXISTS (SELECT 1 FROM blue_g80_overlay_v1 o WHERE o.trade_day=verified.day AND o.code=verified.code AND o.close_price=verified.close_price AND o.candidate=1)";
async function exists(c:Client){
 const r=await c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('blue_g80_overlay_v1','blue_g80_overlay_audit_v1')");
 return r.rows.length===2;
}
// The ordinary result and its pagination remain unchanged. A selected filter
// is never permitted to silently turn an uncollected day into zero results.
export async function requireG80Scope(c:Client,days:string[]){
 if(!days.length)throw new G80Missing();
 if(!await exists(c))throw new G80Missing();
 const r=await c.execute({sql:`SELECT a.trade_day,a.row_count,a.candidate_count,a.observed,a.source_day_sha256,a.version,e.row_count AS eod_count,e.day_sha256,
 (SELECT COUNT(*) FROM blue_g80_overlay_v1 o WHERE o.trade_day=a.trade_day) AS actual,
 (SELECT COUNT(*) FROM blue_g80_overlay_v1 o WHERE o.trade_day=a.trade_day AND o.candidate=1) AS hits
 FROM blue_g80_overlay_audit_v1 a JOIN blue_eod_ingest_audit_v1 e ON e.trade_day=a.trade_day
 WHERE a.trade_day IN (${days.map(()=>'?').join(',')})`,args:days});
 if(r.rows.length!==days.length||r.rows.some(x=>x.version!=='G80_OVERLAY_V1'||Number(x.row_count)!==Number(x.actual)||Number(x.candidate_count)!==Number(x.hits)||Number(x.observed)!==Number(x.eod_count)||String(x.source_day_sha256)!==String(x.day_sha256)))throw new G80Missing();
}
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
export async function attachG80(c:Client,items:Item[]){
 if(!items.length)return;
 for(const x of items){delete x.extras.g80_overlay_v1;x.extras.g80_overlay_status='NOT_COLLECTED'}
 if(!await exists(c))return;
 for(let i=0;i<items.length;i+=40){
  const chunk=items.slice(i,i+40),by=new Map(chunk.map(x=>[x.day+':'+x.code,x]));
  const r=await c.execute({sql:`WITH wanted(day,code) AS (VALUES ${chunk.map(()=>'(?,?)').join(',')})
 SELECT o.trade_day,o.code,o.close_price,o.candidate,o.payload_json,o.row_sha256
 FROM wanted w JOIN blue_g80_overlay_v1 o ON o.trade_day=w.day AND o.code=w.code
 JOIN blue_g80_overlay_audit_v1 a ON a.trade_day=o.trade_day AND a.version='G80_OVERLAY_V1'
 JOIN blue_eod_ingest_audit_v1 e ON e.trade_day=a.trade_day AND e.day_sha256=a.source_day_sha256 AND e.row_count=a.observed`,args:chunk.flatMap(x=>[x.day,x.code])});
  for(const row of r.rows){
   const x=by.get(String(row.trade_day)+':'+String(row.code));if(!x)continue;
   if(x.close_price!==Number(row.close_price)){x.extras.g80_overlay_status='PRICE_BASIS_MISMATCH';continue}
   const raw=String(row.payload_json);if(await digest(raw)!==String(row.row_sha256)){x.extras.g80_overlay_status='HASH_MISMATCH';continue}
   let p;try{p=JSON.parse(raw)}catch{x.extras.g80_overlay_status='INVALID';continue}
   if(p.day!==x.day||p.code!==x.code||p.close!==x.close_price||Number(p.candidate)!==Number(row.candidate)||!Array.isArray(p.bars)||p.bars.length!==11||g80MatchingBars(p,x.day,x.close_price,p.bars).length!==11){x.extras.g80_overlay_status='INVALID';continue}
   x.extras.g80_overlay_v1=p;x.extras.g80_overlay_status='READY';
   const candles=g80Prior(p,x.day,x.close_price,x.extras.observed_discovery_candles_v1);
   if(candles.length)x.extras.observed_discovery_candles_v1=candles;
  }
 }
}

/** Same fixed 11-bar predicates as blueStateMatches; only allowlisted modes.
 * Immutable audited G80 rows, no new tables or historical rewrites. */
import type {BlueStateMode} from '../../web/src/blue-state-filter.ts';
export function blueStateFilterSql(mode:BlueStateMode):string{
 if(mode==='1')return G80_FILTER_SQL;
 if(mode==='0')return '1=1';
 const payload="(CASE WHEN json_valid(o.payload_json) THEN o.payload_json ELSE '{}' END)";
 const field=(i:number,k:string)=>"json_extract("+payload+",'$.bars["+i+"]."+k+"')";
 const c=(i:number)=>field(i,'c'),b=(i:number)=>field(i,'blue'),l=(i:number)=>field(i,'l'),h=(i:number)=>field(i,'h');
 const cross=(i:number)=>"("+c(i)+">"+b(i)+" AND "+c(i-1)+"<="+b(i-1)+")";
 const support=(i:number)=>"("+c(i-1)+">="+b(i-1)+" AND "+l(i)+"<="+b(i)+" AND "+b(i)+"<="+h(i)+" AND "+c(i)+">="+b(i)+")";
 const seq=(a:number,z:number)=>Array.from({length:Math.max(0,z-a+1)},(_,i)=>a+i);
 const guard=seq(0,10).flatMap(i=>[
  ...['c','blue','l','h'].map(k=>"json_type("+payload+",'$.bars["+i+"]."+k+"') IN ('integer','real') AND "+field(i,k)+">0"),
  h(i)+">="+c(i),c(i)+">="+l(i)
 ]).join(' AND ');
 let condition:string;
 switch(mode){
  case 'breakout':condition=cross(10);break;
  case 'above':condition=c(9)+">"+b(9)+" AND "+c(10)+">"+b(10);break;
  case 'support':condition=support(10);break;
  case 'first_support':condition=support(10)+" AND ("+seq(1,9).map(i=>"("+[cross(i),...seq(i,9).map(j=>c(j)+">="+b(j)),...seq(i+1,9).flatMap(j=>["NOT "+cross(j),"NOT "+support(j)])].join(' AND ')+")").join(' OR ')+")";break;
  case 'recross':condition=cross(10)+" AND ("+seq(0,8).map(i=>c(i)+">"+b(i)).join(' OR ')+")";break;
  case 'breakdown':condition=c(9)+">="+b(9)+" AND "+c(10)+"<"+b(10);break;
  default:throw Error('INVALID_BLUE_STATE');
 }
 return "EXISTS (SELECT 1 FROM blue_g80_overlay_v1 o WHERE o.trade_day=verified.day AND o.code=verified.code AND o.close_price=verified.close_price AND json_array_length("+payload+",'$.bars')=11 AND json_extract("+payload+",'$.day')=o.trade_day AND json_extract("+payload+",'$.code')=o.code AND json_extract("+payload+",'$.close')=o.close_price AND "+field(10,'t')+"=o.trade_day AND "+c(10)+"=o.close_price AND "+guard+" AND ("+condition+"))";
}
