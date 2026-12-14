import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {technicalFilterWhere} from '../worker/src/technical-filters.ts';

test('inverse alignment checks positive verified 20/40/60-day moving averages',()=>{
 const where=technicalFilterWhere('inverse','any');
 assert.match(where,/ma20/);
 assert.match(where,/ma40/);
 assert.match(where,/ma60/);
 assert.match(where,/json_type/);
 assert.match(where,/</);
});
test('112/224 breakouts can be selected with OR or AND before SQL paging',()=>{
 const either=technicalFilterWhere('ma112,ma224','any');
 const both=technicalFilterWhere('ma112,ma224','all');
 assert.match(either,/ OR /);
 assert.match(both,/ AND /);
 assert.match(either,/ma112_cross/);
 assert.match(both,/ma224_cross/);
});
test('invalid or repeated trend fields are rejected',()=>{
 assert.equal(technicalFilterWhere('bad','any'),null);
 assert.equal(technicalFilterWhere('ma112,ma112','any'),null);
 assert.equal(technicalFilterWhere('ma112','xor'),null);
 assert.equal(technicalFilterWhere('','any'),'');
});
test('actual SQLite selects only matching search-day signals, including combined filters',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('CREATE TABLE signals (code TEXT, extras_json TEXT)');
  const add=db.prepare('INSERT INTO signals(code,extras_json) VALUES (?,?)');
  add.run('000001',JSON.stringify({ma20:100,ma40:110,ma60:120,ma112_cross:true}));
  add.run('000002',JSON.stringify({ma20:120,ma40:110,ma60:100,ma224_cross:true}));
  add.run('000003',JSON.stringify({ma20:100,ma40:110,ma60:120,ma112_cross:true,ma224_cross:true}));
  add.run('000004',JSON.stringify({name:'missing historical moving averages'}));
  // Production csv_to_d1.py stores research extras as JSON text, not JSON numbers.
  add.run('000005',JSON.stringify({ma20:'100.125',ma40:'110.5',ma60:'120.75'}));
  add.run('000006',JSON.stringify({ma20:'100xxx',ma40:'110',ma60:'120'}));
  add.run('000007',JSON.stringify({ma20:'0',ma40:'110',ma60:'120'}));
  add.run('000008',JSON.stringify({ma20:' ',ma40:'110',ma60:'120'}));
  const codes=(where)=>db.prepare(`SELECT code FROM signals WHERE ${where} ORDER BY code`).all().map(x=>x.code);
  assert.deepEqual(codes(technicalFilterWhere('inverse','any')),['000001','000003','000005']);
  assert.deepEqual(codes(technicalFilterWhere('ma112,ma224','all')),['000003']);
  assert.deepEqual(codes(technicalFilterWhere('inverse,ma224','any')),['000001','000002','000003','000005']);
 }finally{db.close();}
});

test('50/60 trend filters require saved dated flags and preserve existing OR/AND',()=>{
 const db=new DatabaseSync(':memory:');try{
  db.exec('CREATE TABLE signals(code TEXT,extras_json TEXT)');
  const add=db.prepare('INSERT INTO signals VALUES(?,?)');
  for(const [code,extras] of [['a',{ma50_cross:true,ma60_cross:false}],['b',{ma50_cross:'true',ma60_cross:1,ma112_cross:true}],['c',{ma60_cross:true}],['d',{ma50:100,ma60:100}],['e',{ma50_cross:false,ma60_cross:'false'}]])add.run(code,JSON.stringify(extras));
  const codes=(raw,logic)=>db.prepare('SELECT code FROM signals WHERE '+technicalFilterWhere(raw,logic)+' ORDER BY code').all().map(x=>x.code);
  assert.deepEqual(codes('ma50,ma60','any'),['a','b','c']);
  assert.deepEqual(codes('ma50,ma60','all'),['b']);
  assert.deepEqual(codes('ma50,ma60,ma112','all'),['b']);
  assert.ok(technicalFilterWhere('inverse,ma50,ma60,ma112,ma224','all'));
 }finally{db.close()}
});

import {INDICATOR_STATES,indicatorStateMatches} from '../web/src/indicator-state-filters.ts';
import {indicatorStateClauses} from '../worker/src/indicator-state-sql.ts';
test('all indicator state predicates agree in JS, confirmed SQL and provisional SQL',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('CREATE TABLE samples(id INTEGER,extras_json TEXT,record_json TEXT)');
  const insert=db.prepare('INSERT INTO samples VALUES(?,?,?)');
  const samples=[{}, {rsi:0,rsi_signal:0,macd_12_26_9:-3,macd_signal_9:-5,ma20:3,ma40:2,ma60:1},
   {rsi:'30',rsi_signal:'25.5',macd_12_26_9:'0',macd_signal_9:'-1',ma20:'120',ma40:'110',ma60:'100'},
   {rsi:70,rsi_signal:75,macd_12_26_9:4,macd_signal_9:5,ma20:3,ma40:2,ma60:0},
   {rsi:'30x',rsi_signal:true,macd_12_26_9:'1e999',macd_signal_9:null,ma20:3,ma40:2,ma60:'junk'},
   {rsi:-1,rsi_signal:101,macd_12_26_9:' ',macd_signal_9:'NaN'},
   {rsi:' 30 ',rsi_signal:'2.5e1',macd_12_26_9:'-2',macd_signal_9:'-3'},
   {rsi:true,rsi_signal:false,macd_12_26_9:false,macd_signal_9:true},
   {rsi:'01',rsi_signal:'30',macd_12_26_9:'1e',macd_signal_9:'2'},
   {rsi:'\t30\n',rsi_signal:'20',macd_12_26_9:'-0',macd_signal_9:'-1'},
   {rsi:'\u00a030\u00a0',rsi_signal:30,macd_12_26_9:'0x10',macd_signal_9:'1'}];
  for(const p of ['14_3_3','12_5_5','20_12_12']){
   samples.push({['slow_'+p+'_k']:20,['slow_'+p+'_d']:10},{['slow_'+p+'_k']:80,['slow_'+p+'_d']:90},{['slow_'+p+'_k']:null,['slow_'+p+'_d']:10},{['slow_'+p+'_k']:'bad',['slow_'+p+'_d']:10});
  }
  samples.forEach((s,i)=>insert.run(i,JSON.stringify(s),JSON.stringify(s)));
  insert.run(samples.length,'bad json','bad json');
  const pending=indicatorStateClauses('record_json');
  for(const spec of INDICATOR_STATES){
   const expected=samples.flatMap((s,i)=>indicatorStateMatches(spec.key,s)===true?[i]:[]);
   for(const clause of [technicalFilterWhere(spec.key,'all'),pending[spec.key]]){
    assert.ok(clause,spec.key);
    assert.deepEqual(db.prepare('SELECT id FROM samples WHERE '+clause+' ORDER BY id').all().map(x=>x.id),expected,spec.key);
   }
  }
  assert.equal(technicalFilterWhere('constructor','all'),null);
  assert.equal(technicalFilterWhere('rsi30,rsi30','all'),null);
  assert.deepEqual(db.prepare('SELECT id FROM samples WHERE '+technicalFilterWhere('rsi30,macdAbove','all')+' ORDER BY id').all().map(x=>x.id),samples.flatMap((s,i)=>indicatorStateMatches('rsi30',s)===true&&indicatorStateMatches('macdAbove',s)===true?[i]:[]));
 }finally{db.close();}
});
