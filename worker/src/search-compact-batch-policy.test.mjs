import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyPilotFailure as classify} from './search-compact-batch-policy.mjs';
test('known pre-write date failures are isolated',()=>{for(const x of ['SOURCE_AUDIT_MISSING','SOURCE_COUNT_LIMIT','EOD_CROSSCHECK_FAILED'])assert.deepEqual(classify(x),{reason:x,isolated:true})});
test('global and potentially post-write failures stop',()=>{for(const x of ['PILOT_SQL_FAILED','PILOT_SCHEMA_READBACK_FAILED','SOURCE_AUDIT_CHANGED','PILOT_READBACK_MISMATCH','REMOTE_SEARCH_PARITY_FAILED','PILOT_PARITY_PASSED_SPEED_NOT_MET','SANITIZED_FAILURE'])assert.equal(classify(x).isolated,false)});
test('timeout and unknown statuses fail closed',()=>{assert.deepEqual(classify('EOD_CROSSCHECK_FAILED',true),{reason:'CHILD_TIMEOUT',isolated:false});assert.equal(classify(null).reason,'UNKNOWN_CHILD_FAILURE');assert.equal(classify('secret URL').reason,'UNKNOWN_CHILD_FAILURE')});
