import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {paperTracking} from '../worker/src/turso-paper-tracking.ts';
import {initial} from '../tools/turso/paper-tracking-core.mjs';
import {allowedGatewayRequest} from '../worker/src/gateway-policy.mjs';
test('owner scope, read only, no cross-account code or altered ledger',async()=>{
 const db=new DatabaseSync(':memory:'),factory=()=>({execute:async q=>{assert.match(q.sql,/^SELECT/);return {rows:db.prepare(q.sql).all(...q.args)}},close(){}});
 const env={TURSO_DATABASE_URL:'https://test.invalid',TURSO_AUTH_TOKEN:'fixture'},owner='a'.repeat(64),other='b'.repeat(64),get=(o,p={})=>paperTracking(env,o,new URLSearchParams(p),factory);
 try{
 assert.equal((await get('bad')).status,401);assert.equal((await get(owner)).body.status,'NOT_AVAILABLE');
 db.exec('CREATE TABLE blue_tracking_roster_v1(owner TEXT,revision INT,roster_json TEXT);CREATE TABLE blue_ai_paper_events_v1(code TEXT,seq INT,payload_json TEXT,payload_sha256 TEXT)');
 db.prepare('INSERT INTO blue_tracking_roster_v1 VALUES(?,?,?)').run(owner,1,JSON.stringify([{code:'000001',precise:true}]));
 db.prepare('INSERT INTO blue_tracking_roster_v1 VALUES(?,?,?)').run(other,1,JSON.stringify([{code:'000002',precise:false}]));
 for(const code of ['000001','000002']){const raw=JSON.stringify({version:'BLUE_AI_PAPER_V1',state:initial(code),event:{type:'OBSERVATIONS',observed:[]}});db.prepare('INSERT INTO blue_ai_paper_events_v1 VALUES(?,?,?,?)').run(code,1,raw,createHash('sha256').update(raw).digest('hex'))}
 assert.deepEqual((await get(owner)).body.items.map(x=>x.code),['000001']);assert.equal((await get(owner,{code:'000002'})).status,403);
 db.exec("UPDATE blue_ai_paper_events_v1 SET payload_sha256='bad' WHERE code='000001'");await assert.rejects(get(owner),/HASH/);
 const u='https://blue-signal-lab.ehdud6728.workers.dev/api/basket/paper';assert.ok(allowedGatewayRequest(new Request(u)));assert.equal(allowedGatewayRequest(new Request(u,{method:'POST'})),false);
 }finally{db.close()}
});
