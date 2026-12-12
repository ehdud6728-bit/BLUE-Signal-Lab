import {createClient} from '@libsql/client/web';
import {requireG80Scope} from './g80-overlay.ts';
import {validateW03Stored,w03Assert as ok} from '../../web/src/w03-snapshot.ts';
type Client=Pick<ReturnType<typeof createClient>,'execute'|'close'>;
export class W03SnapshotMissing extends Error{constructor(){super('W03_SNAPSHOT_NOT_COLLECTED')}}
export class InvalidW03SnapshotQuery extends Error{constructor(){super('INVALID_W03_SNAPSHOT_QUERY')}}
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export function w03SnapshotDay(p:URLSearchParams,today:string){
 const day=p.get('day')??'';
 if([...p.keys()].length!==1||!/^20\d{2}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||day<'2024-01-02'||day>today)throw new InvalidW03SnapshotQuery();
 return day;
}
export async function readW03Snapshot(c:Client,day:string){
 const tables=await c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='blue_w03_snapshot_v1'");
 if(tables.rows.length!==1)throw new W03SnapshotMissing();
 const r=await c.execute({sql:'SELECT payload_json,payload_sha256 FROM blue_w03_snapshot_v1 WHERE trade_day=?',args:[day]});
 if(!r.rows.length)throw new W03SnapshotMissing();
 const raw=String(r.rows[0].payload_json),proof=String(r.rows[0].payload_sha256);
 ok(r.rows.length===1&&new TextEncoder().encode(raw).length<=2_000_000&&await digest(raw)===proof,'PAYLOAD_HASH');
 const v=validateW03Stored(JSON.parse(raw),day);
 await requireG80Scope(c,[day]);
 const a=await c.execute({sql:'SELECT row_count,observed,overlay_sha256,source_day_sha256 FROM blue_g80_overlay_audit_v1 WHERE trade_day=?',args:[day]});
 const x=a.rows[0];
 ok(a.rows.length===1&&Number(x.row_count)===v.eligible&&Number(x.observed)===v.observed&&x.overlay_sha256===v.overlay_sha256&&x.source_day_sha256===v.source_day_sha256,'CURRENT_SCOPE');
 return {storage:'TURSO',status:'READY',proof,snapshot:v};
}
export async function tursoW03Snapshot(env:{TURSO_DATABASE_URL?:string;TURSO_AUTH_TOKEN?:string},p:URLSearchParams,today:string){
 const day=w03SnapshotDay(p,today);
 if(!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN)throw Error('G150_NOT_CONFIGURED');
 const c=createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{return await readW03Snapshot(c,day)}finally{c.close()}
}
