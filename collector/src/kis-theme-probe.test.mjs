import test from 'node:test';
import assert from 'node:assert/strict';
import {parseComponents,probeKisThemes,FUNDS,joinNames,publishEtfReferences} from './kis-theme-probe.mjs';
const universe=new Map([['005930',{name:'삼성전자'}],['000660',{name:'SK하이닉스'}]]);
const body={rt_cd:'0',output1:{nav:'100'},output2:[{stck_shrn_iscd:'005930',hts_kor_isnm:'삼성전자',etf_cnfg_issu_rlim:'8.2'},{stck_shrn_iscd:'000660',hts_kor_isnm:'다른기업'},{stck_shrn_iscd:'999999',hts_kor_isnm:'다른종목'},{stck_shrn_iscd:'CASH',hts_kor_isnm:'현금'}]};
test('exact code and name only, nonstocks and unknown separate',()=>{const x=parseComponents(body,universe);assert.deepEqual(x.matched,[{code:'005930',weight:8.2}]);assert.deepEqual(x.unmatched,{not_in_eod:1,name_mismatch:1,non_stock_code:1,reference_name_missing:0,reference_conflict:0});assert.throws(()=>parseComponents({...body,output2:[body.output2[0],body.output2[0]]},universe),/ETF_MEMBER_INVALID/)});
test('missing cached token causes zero provider calls or writes',async()=>{let closed=false;const r=await probeKisThemes({TURSO_DATABASE_URL:'https://test',TURSO_AUTH_TOKEN:'x'},{factory:()=>({close(){closed=true},execute(){throw Error('unexpected query')}}),token:async()=>({status:'TURSO_TOKEN_EXPIRED'}),fetchFn:()=>{throw Error('unexpected call')}});assert.equal(r.status,'TURSO_TOKEN_EXPIRED');assert.equal(r.kis_calls,0);assert.ok(closed)});
test('sample probe deduplicates theme members, excludes control and stops at rate limit',async()=>{const rows=Array.from({length:1700},(_,i)=>({code:String(i+100000).padStart(6,'0'),market:'KOSPI',name:'테스트'+i}));rows[0]={code:'005930',market:'KOSPI',name:'삼성전자'};const db={close(){},execute:async q=>{assert.match(typeof q==='string'?q:q.sql,/^SELECT/);return {rows:typeof q==='string'?[{trade_day:'2026-12-03',row_count:1700}]:rows}}};let calls=0;const r=await probeKisThemes({TURSO_DATABASE_URL:'https://test',TURSO_AUTH_TOKEN:'x'},{factory:()=>db,token:async()=>({token:'fake'}),now:new Date('2026-12-04T01:00:00Z'),master:masterFixture([]),wait:async()=>{},fetchFn:async u=>{assert.equal(u.searchParams.get('FID_INPUT_ISCD'),FUNDS[calls].code);calls++;return calls===4?{status:429}:{status:200,ok:true,headers:new Headers(),json:async()=>body}}});assert.equal(r.status,'PROVIDER_STOP');assert.equal(r.kis_calls,4);assert.equal(r.theme_unique_stocks,1);assert.equal(r.turso_writes,0);assert.equal(r.funds[0].theme,null)});

function masterFixture(rows){return {schema:'BLUE_KIS_STOCK_MASTER_V1',receipt_day:'2026-12-04',observed_at_utc:'2026-12-03T15:00:00Z',hashes:{KOSPI:'a'.repeat(64),KOSDAQ:'b'.repeat(64)},rows};}
test('missing or code-only EOD names use official master, real conflicts do not get overwritten',()=>{
 const m=masterFixture([{code:'005930',market:'KOSPI',name:'삼성전자'},{code:'000660',market:'KOSPI',name:'SK하이닉스'}]);
 const a=joinNames([{code:'005930',market:'KOSPI',name:'005930'},{code:'000660',market:'KOSDAQ',name:''},{code:'123456',market:'KOSDAQ',name:''}],m,'2026-12-04');
 assert.equal(a.coverage.master_filled,1);assert.equal(a.coverage.master_conflict,1);assert.equal(a.coverage.master_missing,1);
 assert.equal(a.universe.get('005930').name,'삼성전자');
 assert.equal(a.universe.get('000660').identity,'CONFLICT');
 assert.equal(a.universe.get('123456').identity,'MISSING');
 assert.equal(parseComponents(body,a.universe).matched.length,1);
 assert.throws(()=>joinNames([],m,'2026-12-05'),/THEME_MASTER_INVALID/);
});

test('publish is explicit; complete snapshot writes only reference table and reads back exact bytes',async()=>{
 const rows=Array.from({length:1700},(_,i)=>({code:String(i+100000),market:'KOSPI',name:'테스트'+i}));rows[0]={code:'005930',market:'KOSPI',name:'삼성전자'};
 const now=new Date('2026-12-04T01:00:00Z'),calls=[];let saved=null;
 const db={close(){},execute:async q=>{const sql=typeof q==='string'?q:q.sql;calls.push(sql);if(sql.startsWith('CREATE'))return {rows:[]};if(sql.startsWith('INSERT')){saved=q.args;return {rows:[]};}if(sql.includes('payload_sha256 FROM'))return {rows:[{receipt_day:saved[1],eod_day:saved[2],payload_json:saved[3],payload_sha256:saved[4]}]};return {rows:typeof q==='string'?[{trade_day:'2026-12-03',row_count:1700,day_sha256:'a'.repeat(64)}]:rows};}};
 const options={factory:()=>db,token:async()=>({token:'fake'}),now,receiptClock:()=>new Date(now.getTime()+1000),master:masterFixture([]),wait:async()=>{},fetchFn:async()=>({status:200,ok:true,headers:new Headers(),json:async()=>({...body,output2:[body.output2[0]]})})};
 const env={TURSO_DATABASE_URL:'https://test',TURSO_AUTH_TOKEN:'x'};
 const a=await probeKisThemes(env,options);assert.equal(a.status,'INSPECT_ONLY');assert.ok(calls.every(x=>x.startsWith('SELECT')));
 const r=await probeKisThemes(env,{...options,mode:'publish'});assert.equal(r.status,'PUBLISHED_READBACK_MATCH');
 const p=JSON.parse(saved[3]);assert.equal(p.rows['005930'].refs.length,FUNDS.length-1);assert.ok(p.rows['005930'].refs.every(t=>t.fund_code!=='069500'));assert.equal(Object.keys(p.rows).length,1);assert.equal(r.theme_unique_stocks,1);
 const core=await probeKisThemes(env,{...options,scope:'core'});assert.equal(core.kis_calls,7);assert.equal(core.scope,'core');
 const before=calls.filter(x=>!x.startsWith('SELECT')).length;
 const bad=await probeKisThemes(env,{...options,mode:'publish',fetchFn:async()=>({status:429})});assert.equal(bad.status,'PUBLISH_BLOCKED_INCOMPLETE');assert.equal(calls.filter(x=>!x.startsWith('SELECT')).length,before);
});
