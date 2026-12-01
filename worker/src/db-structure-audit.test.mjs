import test from 'node:test';
import assert from 'node:assert/strict';
import {countResult,candidateIndexes,classifyPath,collectInventory} from './db-structure-audit.mjs';
test('large counts are lower bounds, never exact',()=>{
 assert.deepEqual(countResult(12),{exact:12,at_least:12});
 assert.deepEqual(countResult(10001),{exact:null,at_least:10001});
 assert.throws(()=>countResult(10002));assert.throws(()=>countResult(null));
});
test('prefix candidates require matching collation and direction; partial/expression excluded',()=>{
 const key=(name,coll='BINARY',desc=0,cid=0)=>({name,coll,desc,cid});
 const idx=(name,keys,extra={})=>({table:'blue_t',name,keys,partial:0,unique:0,origin:'c',...extra});
 const a=idx('a',[key('day')]),b=idx('b',[key('day'),key('code')],{unique:1,origin:'pk'});
 const c=idx('c',[key('day','NOCASE')]),d=idx('d',[key('day','BINARY',1)]),e=idx('e',[key('day')],{partial:1}),f=idx('f',[key(null,'BINARY',0,-2)]);
 assert.deepEqual(candidateIndexes([a,b,c,d,e,f]),[{table:'blue_t',short:'a',long:'b',same_columns:false,short_unique:0,short_origin:'c',review_only:true}]);
});
test('path classification distinguishes runtime, tests and docs',()=>{
 assert.equal(classifyPath('collector/src/core.mjs'),'runtime_candidate');
 assert.equal(classifyPath('collector/src/core.test.mjs'),'test');
 assert.equal(classifyPath('.github/workflows/backup/a.yml'),'history_docs');
 assert.equal(classifyPath('.github/workflows/a.yml'),'workflow');
});
test('mock inventory reads metadata and caps rows without mutations or payload access',async()=>{
 const calls=[];
 const factory=()=>({close(){},async execute({sql,args}){
  calls.push(sql);assert.match(sql,/^SELECT /);assert.ok(!sql.includes(';'));
  if(sql.includes('sqlite_master'))return {rows:[{type:'table',name:'blue_t',tbl_name:'blue_t'},{type:'index',name:'idx',tbl_name:'blue_t'}]};
  if(sql.includes('pragma_page_count'))return {rows:[{pages:2,page_size:4096,free_pages:0}]};
  if(sql.includes('pragma_table_info'))return {rows:[{cid:0,name:'day',type:'TEXT',required:1,pk:1}]};
  if(sql.includes('pragma_foreign_key_list'))return {rows:[]};
  if(sql.includes('pragma_index_list'))return {rows:[{name:'idx',is_unique:1,origin:'pk',partial:0}]};
  if(sql.includes('pragma_index_xinfo'))return {rows:[{cid:0,name:'day',coll:'BINARY',descending:0,is_key:1}]};
  if(sql.includes('LIMIT 10001'))return {rows:[{n:10001}]};
  throw Error('unexpected');
 }});
 const out=await collectInventory({factory});
 assert.equal(out.tables.length,1);assert.equal(out.indexes.length,1);assert.equal(out.tables[0].count.exact,null);
 assert.equal(out.errors.length,0);assert.equal(out.storage,null);assert.ok(!calls.some(x=>x.includes('dbstat')));
});
