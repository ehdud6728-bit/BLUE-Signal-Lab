// Reuse existing select-only exporter without changing its internal audit checks.
// Pin the initial EOD selection at the previously verified OOS as-of (2026-12-18).
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../tools/turso/package.json',import.meta.url));
const {createClient}=require('@libsql/client');
import {exportPatternExitSource} from '../../tools/turso/pattern-exit-export.mjs';
import {writeFile} from 'node:fs/promises';
const end='2026-12-18';
let client;
try {
 const url=process.env.TURSO_DATABASE_URL,authToken=process.env.TURSO_AUTH_TOKEN;
 if(!url||!authToken)throw Error('EXIT_EXPORT_MISSING_CONFIG');
 client=createClient({url,authToken,intMode:'string'});
 let calls=0;
 const proxy={execute:async ({sql,args=[]})=>{
  if(!/^\s*SELECT\b/i.test(sql))throw Error('EXIT_EXPORT_NON_SELECT');
  calls++;
  if(calls===1){
   if(!/FROM blue_eod_ingest_audit_v1 ORDER BY trade_day DESC LIMIT \?/.test(sql))throw Error('EXIT_EXPORT_PIN_QUERY_MISMATCH');
   sql=sql.replace('FROM blue_eod_ingest_audit_v1 ORDER BY','FROM blue_eod_ingest_audit_v1 WHERE trade_day<=? ORDER BY');args=[end,...args];
  }
  return client.execute({sql,args});
 }};
 const source=await exportPatternExitSource(proxy,{sessions:120,mode:'study'});
 if(source.asof_day!==end)throw Error('EXIT_EXPORT_PIN_ASOF_MISMATCH');
 await writeFile(process.argv[2],JSON.stringify(source)+'\n','utf8');
 console.log('BLUE_P2_V3_PINNED_EXPORT',source.asof_day,source.eod_days.length,source.signals.length,source.bars.length,'SELECTS',calls,'WRITES 0');
} catch(e){
 const m=String(e?.message||''); const c=String(e?.code||'');
 console.error('BLUE_P2_V3_EXPORT_FAILED',/^EXIT_EXPORT_[A-Z_]+$/.test(m)?m:/^[A-Z0-9_]{1,50}$/.test(c)?c:'UNCLASSIFIED');
 process.exitCode=1;
} finally {client?.close()}
