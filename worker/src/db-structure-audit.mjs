// Read-only inventory: no stock values, secrets, DDL or mutation.
// Counts are intentionally capped; absence of static references is NOT deletion authority.
import {createClient} from '@libsql/client/web';
import {execFileSync} from 'node:child_process';
import {readFileSync,statSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const SAFE=/^[A-Za-z_][A-Za-z0-9_]*$/;
const CAP=10001;
const assert=(v,c)=>{if(!v)throw Error(c)};
const quote=name=>{assert(SAFE.test(name),'IDENTIFIER_DENIED');return '"'+name+'"';};
const int=x=>{const n=Number(x);assert(x!=null&&Number.isSafeInteger(n)&&n>=0,'BAD_INTEGER');return n;};
export function countResult(n){
 n=int(n);assert(n<=CAP,'COUNT_LIMIT');
 return n===CAP?{exact:null,at_least:CAP}:{exact:n,at_least:n};
}
export function candidateIndexes(indexes){
 const usable=indexes.filter(i=>i.partial===0&&i.keys?.length&&i.keys.every(k=>k.cid>=0&&typeof k.name==='string'));
 const out=[];
 for(let i=0;i<usable.length;i++)for(let j=i+1;j<usable.length;j++){
  const a=usable[i],b=usable[j];if(a.table!==b.table)continue;
  const keys=x=>x.keys.map(k=>[k.name,k.coll,k.desc]);
  const [short,long]=a.keys.length<=b.keys.length?[a,b]:[b,a];
  const sk=keys(short),lk=keys(long);
  if(JSON.stringify(sk)===JSON.stringify(lk.slice(0,sk.length)))out.push({table:a.table,short:short.name,long:long.name,
   same_columns:sk.length===lk.length,short_unique:short.unique,short_origin:short.origin,
   review_only:true});
 }
 return out;
}
export function classifyPath(p){
 if(/(^|\/)(tests?|fixtures?|__tests__)(\/|\.)|\.test\.|(^|\/)test_/i.test(p))return 'test';
 if(/(^|\/)(docs|backup|archive|archives)(\/|$)|\.md$/i.test(p))return 'history_docs';
 if(/^\.github\/workflows\//.test(p))return 'workflow';
 if(/^(worker|collector)\//.test(p))return 'runtime_candidate';
 if(/^(tools|scripts|research)\//.test(p))return 'tool_research';
 return 'other_source';
}
export function scanTracked(names){
 const tracked=execFileSync('git',['ls-files','-z'],{maxBuffer:16_000_000}).toString().split('\0').filter(Boolean);
 const candidates=tracked.filter(p=>/\.(?:m?js|cjs|m?ts|tsx|jsx|py|sql|ya?ml|toml|sh|md)$/i.test(p));
 const refs=Object.fromEntries(names.map(n=>[n,[]]));
 const lookup=new Set(names),skipped=[];
 let scanned=0;
 for(const path of candidates){
  let source;
  try{if(statSync(path).size>2_000_000){skipped.push(path);continue;}source=readFileSync(path,'utf8');}
  catch{skipped.push(path);continue;}
  scanned++;
  const seen=new Map();
  for(const [i,line] of source.split('\n').entries()){
   for(const n of new Set(line.match(/\bblue_[a-zA-Z0-9_]+\b/g)||[])){
    if(!lookup.has(n))continue;
    const ref=seen.get(n)||{path,category:classifyPath(path),lines:[],mentions:0,read_hint:false,write_hint:false};
    ref.mentions++;if(ref.lines.length<8)ref.lines.push(i+1);
    if(/\b(?:FROM|JOIN)\s+/i.test(line))ref.read_hint=true;
    if(/\b(?:INSERT\s+(?:OR\s+\w+\s+)?INTO|UPDATE|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE)\b/i.test(line))ref.write_hint=true;
    seen.set(n,ref);
   }
  }
  for(const [n,ref] of seen)refs[n].push(ref);
 }
 return {tracked:tracked.length,candidates:candidates.length,scanned,skipped,refs};
}
export async function collectInventory({factory,withSizes=false,log=()=>{},deadlineMs=420000}){
 const start=performance.now(),errors=[];
 async function query(stage,sql,args=[],limit=6000){
  assert(/^SELECT\s/i.test(sql)&&!sql.includes(';'),'READ_ONLY_REQUIRED');
  if(performance.now()-start>deadlineMs){errors.push({stage,kind:'TOTAL_DEADLINE'});return null;}
  let c,timer;const t=performance.now();
  try{
   c=factory();const out=await Promise.race([c.execute({sql,args}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('QUERY_DEADLINE')),limit);})]);
   return out.rows;
  }catch(e){const code=e?.code??e?.cause?.code;
   const error={stage,kind:e?.message==='QUERY_DEADLINE'?'TIMEOUT':'DB_ERROR',code:typeof code==='string'&&/^[A-Z0-9_]{1,64}$/.test(code)?code:null,ms:Math.round(performance.now()-t)};
   errors.push(error);log(error);return null;
  }finally{clearTimeout(timer);try{c?.close();}catch{}}
 }
 const schema=await query('schema',"SELECT type,name,tbl_name FROM sqlite_master WHERE type IN ('table','index','view','trigger') ORDER BY type,name LIMIT 513");
 assert(schema&&schema.length<513,'SCHEMA_INVENTORY_INCOMPLETE');
 const pages=await query('page_stats','SELECT (SELECT page_count FROM pragma_page_count) AS pages,(SELECT page_size FROM pragma_page_size) AS page_size,(SELECT freelist_count FROM pragma_freelist_count) AS free_pages');
 const pageStats=pages?.length===1?{pages:int(pages[0].pages),page_size:int(pages[0].page_size),free_pages:int(pages[0].free_pages)}:null;
 const tables=[],indexes=[];
 for(const s of schema.filter(x=>x.type==='table'&&String(x.name).startsWith('blue_'))){
  const name=String(s.name);assert(SAFE.test(name),'TABLE_IDENTIFIER_DENIED');
  const columns=await query(name+'.columns','SELECT cid,name,type,"notnull" AS required,pk FROM pragma_table_info(?) ORDER BY cid',[name]);
  const foreign=await query(name+'.foreign_keys','SELECT id,seq,"table" AS target,"from" AS source_column,"to" AS target_column,on_update,on_delete FROM pragma_foreign_key_list(?) ORDER BY id,seq',[name]);
  const list=await query(name+'.indexes','SELECT name,"unique" AS is_unique,origin,partial FROM pragma_index_list(?) ORDER BY name',[name]);
  const counts=await query(name+'.bounded_count','SELECT COUNT(*) AS n FROM (SELECT 1 FROM '+quote(name)+' LIMIT '+CAP+')');
  const count=counts?.length===1?countResult(counts[0].n):null;
  const table={name,columns:columns?.map(x=>({cid:int(x.cid),name:String(x.name),type:String(x.type),required:int(x.required),pk:int(x.pk)}))??null,
   foreign_keys:foreign?.map(x=>({...x}))??null,count,indexes:list?.map(x=>String(x.name))??null};
  tables.push(table);
  for(const i of list||[]){
   const keys=await query(String(i.name)+'.keys','SELECT seqno,cid,name,coll,"desc" AS descending,"key" AS is_key FROM pragma_index_xinfo(?) ORDER BY seqno',[String(i.name)]);
   indexes.push({table:name,name:String(i.name),unique:int(i.is_unique),origin:String(i.origin),partial:int(i.partial),
    keys:keys?.filter(k=>Number(k.is_key)===1).map(k=>({cid:Number(k.cid),name:k.name==null?null:String(k.name),coll:String(k.coll),desc:int(k.descending)}))??null});
  }
  log({stage:'table_complete',table:name,count,indexes:table.indexes?.length??null});
 }
 // Optional separate, single bounded dbstat aggregate. May be unsupported or costly;
 // no retry, and no whole-table payload scan as fallback.
 let storage=null;
 if(withSizes){
  const sizes=await query('dbstat_sizes','SELECT name,pgsize,pageno FROM dbstat WHERE aggregate=TRUE LIMIT 513',[],15000);
  if(sizes&&sizes.length<513)storage=sizes.map(x=>({name:String(x.name),bytes:int(x.pgsize),pages:int(x.pageno)}));
 }
 const known=new Set(indexes.map(x=>x.name));
 const uninspected=schema.filter(x=>x.type==='index'&&!known.has(String(x.name))).map(x=>String(x.name));
 return {schema:schema.map(x=>({type:String(x.type),name:String(x.name),table:String(x.tbl_name)})),page_stats:pageStats,tables,indexes,
  uninspected_indexes:uninspected,index_review_candidates:candidateIndexes(indexes),storage,storage_requested:withSizes,errors};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const url=process.env.TURSO_DATABASE_URL||'',authToken=process.env.TURSO_AUTH_TOKEN||'';
 assert(url&&authToken,'DB_CONFIG_MISSING');
 const log=x=>console.log('BLUE_DB_STRUCTURE '+JSON.stringify(x));
 try{
  const report=await collectInventory({factory:()=>createClient({url,authToken,intMode:'number'}),withSizes:process.env.AUDIT_SIZES==='true',log});
  const refs=scanTracked(report.tables.map(t=>t.name));
  const out={format:'BLUE_DB_STRUCTURE_AUDIT_V1',commit:process.env.GITHUB_SHA||null,created_utc:new Date().toISOString(),...report,code_references:refs,
   limitations:['bounded counts: >=10001 not exact','static text references are not proof of runtime activity','index candidates are review only','storage absent when dbstat not requested/supported','no data deletion authorized']};
  mkdirSync('output/db-structure',{recursive:true});
  writeFileSync('output/db-structure/report.json',JSON.stringify(out,null,2)+'\n');
  const lines=['# BLUE Turso DB structure audit','Commit: '+out.commit,'Tables: '+report.tables.length+', schema indexes: '+report.schema.filter(x=>x.type==='index').length,
   'Schema/index metadata and capped row counts; no payload values.','','| Table | Rows | Indexes | Code reference files |','|---|---:|---:|---:|'];
  for(const t of report.tables)lines.push('| '+t.name+' | '+(t.count?.exact??(t.count?'≥'+t.count.at_least:'unknown'))+' | '+(t.indexes?.length??'unknown')+' | '+refs.refs[t.name].filter(x=>!['test','history_docs'].includes(x.category)).length+' |');
  lines.push('','Index review candidates: '+JSON.stringify(report.index_review_candidates),'Storage: '+(report.storage?'see report.json':'not verified'),'Probe errors: '+report.errors.length,'No tables/indexes were modified.');
  writeFileSync('output/db-structure/summary.md',lines.join('\n')+'\n');
  log({event:'complete',tables:report.tables.length,indexes:report.indexes.length,uninspected_indexes:report.uninspected_indexes,errors:report.errors.length,
   static_files:refs.scanned,skipped_files:refs.skipped.length,storage_verified:report.storage!==null,
   compact_tables:report.tables.filter(t=>t.name.startsWith('blue_search_compact_')).map(t=>({name:t.name,count:t.count})),
   review_candidates:report.index_review_candidates});
  if(report.errors.some(e=>e.stage!=='dbstat_sizes')||report.uninspected_indexes.length)process.exitCode=1;
 }catch(e){log({event:'failed',code:/^[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE'});process.exitCode=1;}
}
