/** Only explicit, pre-write date validation failures may be skipped.
 * Unknown, transport, schema, parity and post-write failures stop the batch.
 */
const isolated=new Set(['SOURCE_AUDIT_MISSING','SOURCE_COUNT_LIMIT','EOD_CROSSCHECK_FAILED']);
export function classifyPilotFailure(status,timedOut=false){
 if(timedOut)return {reason:'CHILD_TIMEOUT',isolated:false};
 if(typeof status!=='string'||!/^[A-Z][A-Z0-9_]{0,95}$/.test(status))return {reason:'UNKNOWN_CHILD_FAILURE',isolated:false};
 return {reason:status,isolated:isolated.has(status)};
}
