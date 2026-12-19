import test from 'node:test';
import assert from 'node:assert/strict';
import {outcomes} from './env20-f-outcome-core.mjs';
const sessions=['2026-12-17','2026-12-18','2026-12-21','2026-12-22'];
const bars=sessions.slice(1).map((day,i)=>({day,open:100,high:110+i,low:95-i,close:105+i}));
test('session horizons and separate entry prices',()=>{
 const e={day:sessions[0],price:100,kind:'CONFIRMED'};
 const r=outcomes(e,sessions,bars);
 assert.equal(r[1].end,'2026-12-22');assert.ok(Math.abs(r[1].ret-7)<1e-9);
 assert.ok(Math.abs(r[1].mfe-12)<1e-9);assert.ok(Math.abs(r[1].mae+7)<1e-9);
 assert.equal(r[2].status,'PENDING');
 assert.notEqual(outcomes({...e,kind:'PROVISIONAL',price:102},sessions,bars)[1].ret,r[1].ret);
});
test('missing day never shifts horizon',()=>assert.equal(outcomes({day:sessions[0],price:100,kind:'CONFIRMED'},sessions,bars.slice(1))[1].status,'MISSING'));
test('discontinuity and duplicate rejection',()=>{
 const e={day:sessions[0],price:100,kind:'CONFIRMED'};
 assert.equal(outcomes(e,sessions,[{...bars[0],open:150,high:160,close:155}])[0].status,'REVIEW');
 assert.throws(()=>outcomes(e,sessions,[bars[0],bars[0]]));
});
