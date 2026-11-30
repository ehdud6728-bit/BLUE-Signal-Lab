import test from 'node:test';
import assert from 'node:assert/strict';
import {renewalGate,runTokenWatchdog} from './src/kis-token-watchdog.mjs';
const now=new Date('2026-12-01T01:00:00Z'),row={saved_at_utc:'2026-11-30T01:59:00Z',expires_at_utc:'2026-12-01T01:59:00Z'},ledger={last_attempt_at_utc:'2026-11-30T01:59:00Z',last_attempt_day_kst:'2026-11-30',status:'SAVED'};
test('renewal gate follows the persisted issuer interval and same-day retry rules',()=>{
 assert.equal(renewalGate(row,ledger,now),'DUE');
 assert.equal(renewalGate(row,ledger,new Date('2026-12-01T00:55:00Z')),'VALID_NOT_DUE');
 assert.equal(renewalGate(null,ledger,now),'MISSING_REQUIRES_MANUAL_REVIEW');
 assert.equal(renewalGate(row,{...ledger,last_attempt_day_kst:'2026-12-01',last_attempt_at_utc:'2026-12-01T00:20:00Z',status:'ISSUE_FAILED'},now),'DUE_RETRY');
 assert.equal(renewalGate(row,{...ledger,last_attempt_day_kst:'2026-12-01',last_attempt_at_utc:'2026-12-01T00:40:00Z',status:'ISSUE_FAILED'},now),'ALREADY_ATTEMPTED_TODAY');
});
test('only dispatch existing steward, no tokenP, no public credentials',async()=>{
 const env={BLUE_KIS_TOKEN_WATCHDOG_ENABLED:'true',COLLECTOR_ENABLED:'true',BLUE_PROVISIONAL_WATCHDOG_GITHUB_TOKEN:'test-only',KIS_APP_KEY:'test-only',TURSO_DATABASE_URL:'https://example.invalid',TURSO_AUTH_TOKEN:'test-only'};
 let claimed=0,posts=0,closed=0,active=false;
 const db={execute:async q=>{const sql=typeof q==='string'?q:q.sql;if(sql.startsWith('SELECT expires'))return {rows:[row]};if(sql.startsWith('SELECT last_attempt'))return {rows:[ledger]};if(sql.startsWith('INSERT'))return {rowsAffected:claimed++===0?1:0};return {rowsAffected:0}},close:()=>closed++};
 const fetchFn=async(url,opts)=>{assert.match(url,/blue_turso_kis_token_steward\.yml/);assert.doesNotMatch(url,/tokenP/);if(opts.method==='POST'){posts++;assert.equal(JSON.parse(opts.body).inputs.mode,'issue');return {status:204}}return {ok:true,json:async()=>({total_count:active?1:0,workflow_runs:active?[{}]:[]})}};
 const deps={clientFactory:()=>db,fetchFn,nowFn:()=>now};
 assert.equal((await runTokenWatchdog({},now,deps)).status,'DISABLED');
 assert.equal((await runTokenWatchdog(env,now,deps)).status,'DISPATCH_ACCEPTED');
 assert.equal((await runTokenWatchdog(env,now,deps)).status,'COOLDOWN');
 assert.equal(posts,1);assert.equal(closed,2);
 active=true;claimed=0;assert.equal((await runTokenWatchdog(env,now,deps)).status,'STEWARD_ACTIVE');assert.equal(posts,1);
});
