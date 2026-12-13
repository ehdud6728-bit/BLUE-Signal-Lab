/** Same six bounded KIS requests as the existing diagnostic; ephemeral comparison input only. */
import {createClient} from '@libsql/client';
import {writeFile,readFile} from 'node:fs/promises';
import {probe,inspectRows} from './kis-flow-source-probe.mjs';
const fields=['frgn_ntby_qty','orgn_ntby_qty','prsn_ntby_qty','etc_ntby_qty','frgn_ntby_tr_pbmn','orgn_ntby_tr_pbmn','prsn_ntby_tr_pbmn','etc_ntby_tr_pbmn'];
const codes=['005930','000660','247540'],anchors=['20261102','20261126'];
const env=process.env;
async function main(){
 const path=process.argv[2];
 if(!path||!path.startsWith('/tmp/'))throw Error('PARITY_OUTPUT_PATH');
 const manifest=process.argv[3]?JSON.parse(await readFile(process.argv[3],'utf8')):null;
 const targets=manifest?manifest.targets.map(({code,anchor})=>({code,anchor})):anchors.flatMap(anchor=>codes.map(code=>({code,anchor})));
 if(targets.length!==6||manifest&&(manifest.schema!=='BLUE_FLOW_SPARSE_SAMPLE_V1'||new Set(targets.map(x=>x.code)).size!==6||targets.some(x=>codes.includes(x.code)||x.anchor!=='20261126')))throw Error('PARITY_TARGETS');
 const allowed=new Set(targets.map(x=>x.code+'|'+x.anchor));
 const db=createClient({url:env.TURSO_DATABASE_URL,authToken:env.TURSO_AUTH_TOKEN,intMode:'string'});
 const records=[];
 try{
  const result=await probe(db,env,{targets,fetchFn:async(url,options)=>{
   const u=new URL(url),code=u.searchParams.get('FID_INPUT_ISCD'),anchor=u.searchParams.get('FID_INPUT_DATE_1');
   const r=await fetch(url,options);
   if(r.ok){
    const body=await r.clone().json();
    if(body.rt_cd==='0'){
     const proof=inspectRows(body,anchor);
     if(allowed.has(code+'|'+anchor)&&proof.anchor_present&&proof.quantity_complete===proof.rows&&proof.amount_complete===proof.rows&&!['M','F'].includes(r.headers.get('tr_cont'))){
      records.push({code,anchor,rows:body.output2.map(row=>({day:row.stck_bsop_date,values:fields.map(k=>Number(row[k]))}))});
     }
    }
   }
   return r;
  }});
  console.log('BLUE_FLOW_PARITY_KIS_STATUS',JSON.stringify({status:result.status,requests:result.requests,anchors:result.anchors??0,complete_responses:records.length,writes:0}));
  if(result.status!=='SHAPE_PROBE_COMPLETE'||records.length!==6||new Set(records.map(r=>r.code+'|'+r.anchor)).size!==6)throw Error('PARITY_KIS_INCOMPLETE');
  await writeFile(path,JSON.stringify({schema:'BLUE_FLOW_PARITY_INPUT_V1',records}),{mode:0o600,flag:'wx'});
 }finally{db.close()}
}
main().catch(()=>{console.error('BLUE_FLOW_PARITY_KIS_FAILED');process.exitCode=1});
