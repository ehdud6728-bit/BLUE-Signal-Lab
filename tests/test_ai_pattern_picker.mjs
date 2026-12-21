import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {visiblePickerGroups,searchPickerGroups,activePickerOption} from '../web/src/ai-pattern-picker.ts';

const groups=[
 {label:'전체',options:[{key:'',label:'전체 검색',count:139},{key:'ALL_AI',label:'AI 추천 전체',count:47}]},
 {label:'빠른 패턴 검색',options:[
  {key:'bull',label:'엔벨20 하단 + 일반·장대양봉',count:1},
  {key:'doji50',label:'엔벨20 도지 · 보수형',count:0,unknown:7},
  {key:'doji70',label:'엔벨20 도지 · 균형형',count:0},
  {key:'doji90',label:'엔벨20 도지 · 일반형',count:0},
  {key:'wick',label:'엔벨20 도지 · 극단 아래꼬리 관찰',count:1},
  {key:'recent28',label:'최근 28거래일 우수 패턴',count:1},
  {key:'recent5',label:'최근 5거래일 우수 패턴',count:0},
  {key:'improving',label:'최근 성과 개선 중인 관찰 패턴',count:12}]},
 {label:'1일 관측',options:[{key:'day1',label:'엔벨20 하단 터치 · 직전 10일 평균 거래대금 대비 · 1~1.5배',count:2,detail:'과거 상승 비율 70.18%'}]},
 {label:'2일 관측',options:[{key:'day2',label:'2일 조건',count:0}]}
];
test('positive exact counts only, including unknown-only presets and empty groups; original order and input untouched',()=>{
 const before=JSON.stringify(groups),visible=visiblePickerGroups(groups);
 assert.deepEqual(visible.map(g=>g.label),['전체','빠른 패턴 검색','1일 관측']);
 assert.deepEqual(visible.flatMap(g=>g.options.map(o=>o.key)),['','ALL_AI','bull','wick','recent28','improving','day1']);
 assert.equal(JSON.stringify(groups),before);
 assert.equal(activePickerOption(visible,'doji50'),undefined);
});
test('zero-result and invalid counts are not selectable; absent current selection is not silently replaced',()=>{
 assert.deepEqual(visiblePickerGroups([{label:'전체',options:[0,-1,NaN,1.5,Infinity].map((count,i)=>({key:String(i),label:'x',count}))}]),[]);
 assert.equal(activePickerOption(visiblePickerGroups(groups),'missing'),undefined);
 assert.equal(activePickerOption(visiblePickerGroups(groups),'')?.count,139);
});
test('local text search only refines the visible list and does not change counts or source data',()=>{
 const visible=visiblePickerGroups(groups);
 assert.deepEqual(searchPickerGroups(visible,'엔벨20 거래대금').flatMap(g=>g.options.map(o=>o.key)),['day1']);
 assert.deepEqual(searchPickerGroups(visible,'보수형'),[]);
 assert.deepEqual(searchPickerGroups(visible,'1일 관측').flatMap(g=>g.options.map(o=>o.key)),['day1']);
 assert.deepEqual(searchPickerGroups(visible,'   '),visible);
});
test('picker uses only the verified facets and original draft gate; no API request on filter selection',()=>{
 const main=readFileSync(new URL('../web/src/main.tsx',import.meta.url),'utf8');
 const picker=readFileSync(new URL('../web/src/AiPatternPicker.tsx',import.meta.url),'utf8');
 const handlers=main.slice(main.indexOf('const chooseAiFilter='),main.indexOf('const [error,setError]'));
 assert.match(handlers,/setDraftAi\(next\);markFilterDraft\(\)/);
 assert.match(handlers,/aiPresetOptions\.map/);
 assert.match(handlers,/aiCaseOptions\.filter/);
 assert.match(handlers,/x\.count>0/);
 assert.doesNotMatch(handlers,/\b(?:fetch|search)\(/);
 assert.doesNotMatch(picker,/\b(?:fetch|search)\(/);
 assert.match(picker,/if\(key!==selectedKey\)onSelect\(key\)/);
 assert.match(picker,/전체 조건으로 초기화/);
});
