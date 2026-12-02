import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare';

// Execute the production request-budget module in actual workerd, not Node's
// permissive native fetch. All outbound requests terminate at a local mock.
test('workerd native fetch succeeds through the real budget with POST body and headers',async()=>{
  const source=readFileSync(new URL('./src/request-budget.mjs',import.meta.url),'utf8');
  // The real budget is a dependency module, not a Worker entrypoint.
  // workerd interprets named exports of the entry module as RPC handlers.
  const script=`
import {createExternalRequestBudget,safeTransportFailure} from './src/request-budget.mjs';
export default {async fetch(){
  const budget=createExternalRequestBudget({limit:4,reserve:1});
  const req=new Request('https://fixture.invalid/v2/pipeline',{
    method:'POST',headers:{authorization:'Bearer synthetic-only','content-type':'application/json'},
    body:JSON.stringify({fixture:1})
  });
  try{
    const first=await budget.normal(req);
    const value=await first.json();
    await budget.normal('https://fixture.invalid/second');
    await budget.normal('https://fixture.invalid/third');
    let blocked=false;
    try{await budget.normal('https://fixture.invalid/blocked');}catch(e){blocked=e.message==='LOCAL_EXTERNAL_REQUEST_BUDGET';}
    const stored=await budget.storage('https://fixture.invalid/store');
    const redirectBudget=createExternalRequestBudget({limit:8});
    const redirects=[];
    for(const status of [301,302,303,307,308]){
      try{await redirectBudget.normal('https://fixture.invalid/redirect/'+status);}
      catch(e){redirects.push(e.code);}
    }
    const notModified=await redirectBudget.normal('https://fixture.invalid/redirect/304');
    return Response.json({value,blocked,stored:stored.ok,stats:budget.stats(),redirects,
      redirectSpent:redirectBudget.stats().spent,notModified:notModified.status});
  }catch(e){return Response.json({error:safeTransportFailure(e)},{status:500});}
}};`;
  const calls=[];
  // Wrangler 4.160 bundles Miniflare with the config-based workers schema.
  const mf=new Miniflare(convertV4MiniflareOptions({
    modulesRoot:fileURLToPath(new URL('./',import.meta.url)),
    modules:[
      {type:'ESModule',path:fileURLToPath(new URL('./budget-fixture-entry.mjs',import.meta.url)),contents:script},
      {type:'ESModule',path:fileURLToPath(new URL('./src/request-budget.mjs',import.meta.url)),contents:source}
    ],compatibilityDate:'2026-11-01',
    outboundService:async request=>{
      const url=new URL(request.url);
      assert.equal(url.hostname,'fixture.invalid');
      calls.push(url.pathname);
      if(url.pathname==='/v2/pipeline'){
        assert.equal(request.method,'POST');
        assert.equal(request.headers.get('authorization'),'Bearer synthetic-only');
        assert.deepEqual(await request.json(),{fixture:1});
      }
      if(url.pathname.startsWith('/redirect/')){
        const status=Number(url.pathname.split('/').pop());
        return new Response(null,{status,headers:{location:'https://fixture.invalid/must-not-follow'}});
      }
      return new Response(JSON.stringify({ok:true}),{headers:{'content-type':'application/json'}});
    }}));
  try{
    const response=await mf.dispatchFetch('http://localhost/');
    const value=await response.json();
    assert.equal(response.status,200,JSON.stringify(value));
    assert.deepEqual(value,{value:{ok:true},blocked:true,stored:true,stats:{spent:4,limit:4,legacy:0,reserved:1},
      redirects:Array(5).fill('HTTP_REDIRECT_REJECTED'),redirectSpent:6,notModified:304});
    assert.deepEqual(calls,['/v2/pipeline','/second','/third','/store',...([301,302,303,307,308,304].map(s=>'/redirect/'+s))]);
  }finally{await mf.dispose();}
});
