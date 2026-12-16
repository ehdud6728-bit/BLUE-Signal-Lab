import type {createClient} from '@libsql/client/web';
type DB=Pick<ReturnType<typeof createClient>,'execute'>;
type NamedCase={code:string;day:string;name?:unknown;market?:unknown};
const day=(x:string)=>/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
/** Enrich only a verified, already paginated private case list; never mutate its saved payload. */
export async function privateCaseDisplayNames<T extends NamedCase>(db:DB,items:T[]){
 const q=(sql:string,args:(string|number)[]=[])=>db.execute({sql,args});
 const validName=(v:unknown,code:string):v is string=>typeof v==='string'&&v.trim().length>0&&v.trim()!==code&&v.length<=100&&!/[\u0000-\u001f\u007f]/.test(v);
 const missing=items.filter(x=>!validName(x.name,x.code)&&(x.market==='KOSPI'||x.market==='KOSDAQ'));
 const directory=new Map<string,{name:string;asof_day:string}>();
 if(missing.length&&(await q("SELECT name FROM sqlite_master WHERE type='table' AND name='blue_symbol_directory_v1'")).rows.length){
  const pairs=[...new Map<string,{code:string;market:string}>(missing.map(x=>[String(x.market)+'/'+x.code,{code:x.code,market:String(x.market)}])).values()];
  const found=await q('SELECT code,market,name,asof_day FROM blue_symbol_directory_v1 WHERE '+pairs.map(()=>'(code=? AND market=?)').join(' OR '),pairs.flatMap(x=>[x.code,x.market]));
  const ambiguous=new Set<string>();
  for(const n of found.rows){
   const code=String(n.code),market=String(n.market),k=market+'/'+code,asof_day=String(n.asof_day??'');
   if(!pairs.some(x=>x.code===code&&x.market===market)||!validName(n.name,code)||!day(asof_day))continue;
   if(directory.has(k)||ambiguous.has(k)){directory.delete(k);ambiguous.add(k);continue;}
   directory.set(k,{name:n.name.trim(),asof_day});
  }
 }
 return items.map(x=>{
  if(validName(x.name,x.code))return {...x,display_name:x.name.trim(),name_source:'SIGNAL_EOD',name_asof_day:x.day};
  const n=directory.get(String(x.market)+'/'+x.code);
  return {...x,display_name:n?.name??null,name_source:n?'SYMBOL_DIRECTORY':'UNKNOWN',name_asof_day:n?.asof_day??null};
 });
}
