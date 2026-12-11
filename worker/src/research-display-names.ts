/** Display-only names from the existing Turso directory, not a rewrite of audited EOD. */
export async function fillResearchNames(c:{execute:(q:any)=>Promise<{rows:any[]}>},rows:{code:string;name:string;market:string}[]){
 const missing=rows.filter(x=>!x.name.trim()||x.name===x.code);
 const found=new Map<string,{name:string;asof:string}>();
 if(!missing.length)return found;
 try{
  const table=await c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='blue_symbol_directory_v1'");
  if(table.rows.length!==1)return found;
  const names=await c.execute({sql:'SELECT code,market,name,asof_day FROM blue_symbol_directory_v1 WHERE code IN ('+missing.map(()=>'?').join(',')+')',args:missing.map(x=>x.code)});
  const by=new Map(missing.map(x=>[x.code,x.market]));
  const ambiguous=new Set<string>();
  for(const n of names.rows){
   const code=String(n.code),name=typeof n.name==='string'?n.name.trim():'',asof=String(n.asof_day??'');
   if(by.get(code)!==n.market||!name||name===code||name.length>100||!/^20\d{2}-\d{2}-\d{2}$/.test(asof)||!Number.isFinite(Date.parse(asof))||new Date(asof).toISOString().slice(0,10)!==asof)continue;
   if(found.has(code)){found.delete(code);ambiguous.add(code);continue}
   if(!ambiguous.has(code))found.set(code,{name,asof});
  }
 }catch{/* Optional name lookup cannot change the independently verified price result. */}
 return found;
}
