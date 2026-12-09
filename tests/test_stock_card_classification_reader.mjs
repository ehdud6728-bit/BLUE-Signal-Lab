import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {attachStockCardClassification,attachEtfThemeReference} from '../worker/src/stock-card-classification.ts';
import {stockCardClassification,etfThemeReference} from '../web/src/stock-card-classification.ts';
const day='2026-11-26',hash='a'.repeat(64),code='100790';
const row={market:'KOSDAQ',name:'미래에셋벤처투자',industry:'금융',close:100,themes:[{label:'2차전지',index:'KRX 2차전지 TOP 10 지수'}]};
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE blue_eod_ingest_audit_v1 (trade_day TEXT PRIMARY KEY,day_sha256 TEXT); CREATE TABLE blue_stock_card_classification_v1 (trade_day TEXT PRIMARY KEY,payload_json TEXT,payload_sha256 TEXT)');
 for(const d of [day,'2026-11-30']){
  db.prepare('INSERT INTO blue_eod_ingest_audit_v1 VALUES (?,?)').run(d,hash);
  db.prepare('INSERT INTO blue_stock_card_classification_v1 VALUES (?,?,?)').run(d,JSON.stringify({schema:'BLUE_STOCK_CARD_CLASSIFICATION_V1',day:d,eod_sha256:hash,industry_source:'KRX_VIA_PYKRX_1_2_9',theme_status:'REQUESTED_DATE_MEMBERS_UNVERIFIED',theme_coverage:{available:38,total:39},rows:{[code]:row}}),hash);
 }
 return {db,client:{execute:async({sql,args})=>({rows:db.prepare(sql).all(...args)})}};
}
test('exact-day and prior reference classification does not look into future or affect ordering',async()=>{
 const {db,client}=fixture();
 try{
  const items=[{code,day:'2026-11-27',name:row.name,close_price:101,extras:{}},{code,day,name:row.name,close_price:100,extras:{}},{code,day:'2026-11-25',extras:{stock_card_classification:'forged'}},{code,day,name:row.name,close_price:999,extras:{}},{code,day,name:'다른 회사',close_price:100,extras:{}},{code:'000000',day,extras:{}}];
  const keys=items.map(x=>x.code+':'+x.day);await attachStockCardClassification(client,items);
  assert.deepEqual(items.map(x=>x.code+':'+x.day),keys);
  assert.equal(items[0].extras.stock_card_classification.asof,day);
  assert.equal(items[1].extras.stock_card_classification.industry,'금융');
  for(const item of items.slice(2))assert.equal(item.extras.stock_card_classification,undefined);
  const live=[{code,name:row.name,extras:{}}];await attachStockCardClassification(client,live,day);
  assert.equal(live[0].extras.stock_card_classification.asof,day);
 }finally{db.close()}
});
test('metadata absence and mismatched audit are nonfatal',async()=>{
 const {db,client}=fixture();try{
  const x={code,day,extras:{stock_card_classification:'forged'}};
  db.prepare('UPDATE blue_eod_ingest_audit_v1 SET day_sha256=? WHERE trade_day=?').run('bad',day);
  await attachStockCardClassification(client,[x]);assert.equal(x.extras.stock_card_classification,undefined);
  db.exec('DROP TABLE blue_stock_card_classification_v1');await attachStockCardClassification(client,[x]);assert.equal(x.extras.stock_card_classification,undefined);
 }finally{db.close()}
});
test('reported theme is separate from KRX, identity-checked and not backdated',()=>{
 const x=stockCardClassification(code,row.name,day,{});assert.equal(x.event.label,'SpaceX');assert.equal(x.industry,null);
 assert.equal(stockCardClassification(code,row.name,'2026-04-13',{}).event,null);
 assert.equal(stockCardClassification(code,'다른 회사',day,{}).event,null);
 const e={stock_card_classification:{asof:day,source:'KRX_DATED_REFERENCE',market:'KOSDAQ',industry:'금융',themes:[...row.themes,...row.themes]}};
 assert.deepEqual(stockCardClassification(code,row.name,day,e).labels,['2차전지']);
 assert.equal(stockCardClassification(code,row.name,'2026-11-25',e).industry,null);
 assert.equal(stockCardClassification(code,row.name,'2026-12-05',e).industry,null);
});

import {currentBusinessReference,BUSINESS_REFERENCES} from '../web/src/business-theme-reference.ts';
// Fixed audited totals after E01 batches 8 and 9; batch-specific identity and evidence tests remain independent.
const EXPECTED_BUSINESS_REFERENCE_COUNT=505;
const EXPECTED_BUSINESS_LABEL_COUNT=1253;
test('reviewed business references are identity checked, bounded and separate from historical themes',()=>{
 assert.equal(Object.keys(BUSINESS_REFERENCES).length,EXPECTED_BUSINESS_REFERENCE_COUNT);
 assert.deepEqual(currentBusinessReference('195870','해성디에스','2026-12-04').labels,['반도체 패키징','리드프레임','패키지 기판']);
 assert.equal(currentBusinessReference('195870','다른 회사','2026-12-04'),null);
 assert.equal(currentBusinessReference('195870','해성디에스','2026-12-03'),null);
 assert.equal(currentBusinessReference('195870','해성디에스','2027-04-04').reviewDue,false);
 assert.equal(currentBusinessReference('195870','해성디에스','2027-07-04').reviewDue,true);
 assert.equal(currentBusinessReference('195870','해성디에스','2026-02-30'),null);
 assert.deepEqual(stockCardClassification('195870','해성디에스','2026-12-03',{}).labels,[]);
 for(const [code,r] of Object.entries(BUSINESS_REFERENCES)){assert.match(code,/^[0-9A-Z]{6}$/);assert.match(r.url,/^https:\/\//);assert.equal(new Set(r.labels).size,r.labels.length);}
});

test('ETF references are separate, audited, fresh, hashed and identity checked',async()=>{
 const {db,client}=fixture();
 try{
  db.exec('CREATE TABLE blue_kis_etf_theme_reference_v1 (observed_at_utc TEXT PRIMARY KEY,receipt_day TEXT,eod_day TEXT,payload_json TEXT,payload_sha256 TEXT)');
  const p={schema:'BLUE_KIS_ETF_THEME_REFERENCE_V1',source:'KIS_ETF_COMPONENT_STOCK_PRICE',receipt_day:'2026-11-30',observed_at_utc:'2026-11-30T01:00:00.000Z',eod_day:day,eod_sha256:hash,funds:[{code:'445290',name:'KODEX 로봇액티브',theme:'로봇'}],rows:{[code]:{name:row.name,market:'KOSDAQ',refs:[{label:'로봇',fund_code:'445290',fund_name:'KODEX 로봇액티브'}]}}};
  const raw=JSON.stringify(p),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join('');
  db.prepare('INSERT INTO blue_kis_etf_theme_reference_v1 VALUES (?,?,?,?,?)').run(p.observed_at_utc,p.receipt_day,p.eod_day,raw,digest);
  const now=new Date('2026-12-01T01:00:00Z'),items=[{code,day,name:row.name,extras:{}},{code,day,name:'다른 회사',extras:{}},{code,day:'2026-11-25',name:code,extras:{market:'KOSDAQ'}},{code,day,name:row.name,extras:{market:'KOSPI'}}];
  await attachEtfThemeReference(client,items,now);
  assert.deepEqual(etfThemeReference(code,row.name,'2026-12-01',items[0].extras).labels,['로봇']);
  assert.deepEqual(stockCardClassification(code,row.name,day,items[0].extras).labels,[]);
  for(const item of items.slice(1))assert.equal(item.extras.stock_etf_theme_reference,undefined);
  assert.equal(etfThemeReference(code,row.name,'2026-12-08',items[0].extras),null);
  db.prepare('UPDATE blue_kis_etf_theme_reference_v1 SET payload_sha256=?').run('bad');
  await attachEtfThemeReference(client,items,now);assert.equal(items[0].extras.stock_etf_theme_reference,undefined);
 }finally{db.close();}
});

 test('business dictionary batch preserves known identities and cited evidence',()=>{
 const a=BUSINESS_REFERENCES;assert.equal(Object.values(a).reduce((n,x)=>n+x.labels.length,0),EXPECTED_BUSINESS_LABEL_COUNT);
 assert.deepEqual(currentBusinessReference('079550','LIG디펜스앤에어로스페이스','2026-12-04').labels,['방산','유도무기','감시정찰']);
 assert.equal(currentBusinessReference('079550','LIG넥스원','2026-12-04'),null);
 assert.ok(a['034020'].relatedUrls.length>=2);assert.equal(currentBusinessReference('034020','다른 회사','2026-12-04'),null);
 for(const [c,r] of Object.entries(a)){assert.ok(r.basis&&r.name&&r.source&&r.labels.length);assert.ok(!r.sourceDay||r.sourceDay<=(r.reviewedOn??'2026-12-04'));assert.equal(new Set(r.labels).size,r.labels.length);}
 });

test('reviewed external import extends without replacing legacy evidence; potential stays separate',()=>{
 assert.equal(Object.keys(BUSINESS_REFERENCES).length,EXPECTED_BUSINESS_REFERENCE_COUNT);
 assert.deepEqual(currentBusinessReference('402340','SK스퀘어','2026-12-04').labels,['반도체 투자','ICT 투자']);
 assert.ok(currentBusinessReference('005930','삼성전자','2026-12-04').labels.includes('HBM'));
 assert.ok(currentBusinessReference('005930','삼성전자','2026-12-04').labels.includes('파운드리'));
 const s=currentBusinessReference('009150','삼성전기','2026-12-04');
 assert.ok(!s.labels.includes('유리기판'));assert.equal(s.reviewedThemes.find(t=>t.label==='유리기판').relation,'POTENTIAL');
 assert.equal(currentBusinessReference('402340','다른 이름','2026-12-04'),null);
 for(const r of Object.values(BUSINESS_REFERENCES))for(const t of r.reviewedThemes??[]){assert.match(t.url,/^https:\/\//);assert.ok(t.basis&&t.source);assert.ok(['CORE','RELATED','POTENTIAL'].includes(t.relation));}
});

test('KOSDAQ reviewed batch adds 3 identities and preserves legacy and potential separation',()=>{
 const a=currentBusinessReference('196170','알테오젠','2026-12-04');assert.ok(a.labels.includes('피하주사 제형'));assert.ok(a.labels.includes('키트루다 SC'));assert.ok(!a.labels.includes('ADC'));assert.equal(a.reviewedThemes.find(t=>t.label==='ADC').relation,'POTENTIAL');
 const b=currentBusinessReference('247540','에코프로비엠','2026-12-04');assert.ok(b.labels.includes('양극재'));assert.ok(b.labels.includes('하이니켈 양극재'));assert.ok(!b.labels.includes('LFP 양극재'));
 assert.deepEqual(currentBusinessReference('277810','레인보우로보틱스','2026-12-04').labels,['로봇','협동로봇','휴머노이드 로봇']);assert.equal(currentBusinessReference('086520','에코프로비엠','2026-12-04'),null);
 assert.ok(currentBusinessReference('036930','주성엔지니어링','2026-12-04').labels.includes('ALG 장비'));
});

test('E01 partial business display preserves old dates, new identity and deferred labels',()=>{
 const a=currentBusinessReference('018260','삼성에스디에스','2026-12-05');
 assert.deepEqual(a.labels,['클라우드','기업용 AI','디지털 물류']);
 assert.equal(a.reviewedOn,'2026-12-05');
 assert.equal(currentBusinessReference('018260','삼성에스디에스','2026-12-04'),null);
 assert.equal(currentBusinessReference('018260','다른 회사','2026-12-05'),null);
 assert.equal(currentBusinessReference('195870','해성디에스','2026-12-05').reviewedOn,'2026-12-04');
 const h=currentBusinessReference('489790','한화비전','2026-12-05');
 assert.deepEqual(h.labels,['영상보안','반도체 장비']);
 assert.equal(h.reviewedThemes.find(t=>t.label==='반도체 장비').scope,'SUBSIDIARY');
 assert.equal(currentBusinessReference('275630','에스에스알','2026-12-05'),null);
 assert.equal(currentBusinessReference('058610','에스피지','2026-12-05').labels.includes('정밀감속기'),true);
 assert.deepEqual(stockCardClassification('018260','삼성에스디에스','2026-12-04',{}).labels,[]);
});

test('E01 second reviewed subset preserves existing labels and held company boundaries',()=>{
 const s=currentBusinessReference('001430','세아베스틸지주','2026-12-05');
 assert.deepEqual(s.labels,['특수강 지주사','특수강','항공·방산 소재']);
 assert.equal(s.reviewedThemes.find(t=>t.label==='항공·방산 소재').scope,'SUBSIDIARY');
 assert.equal(currentBusinessReference('001430','세아베스틸지주','2026-12-04'),null);
 assert.equal(currentBusinessReference('001430','세아베스틸','2026-12-05'),null);
 const r=currentBusinessReference('090360','로보스타','2026-12-05');
 assert.deepEqual(r.labels,['산업용 로봇','AMR·AGV','반도체 장비','디스플레이 장비']);
 const h=currentBusinessReference('024850','HLB이노베이션','2026-12-05');
 assert.deepEqual(h.labels,['리드프레임','테스트 소켓 부품']);
 assert.ok(!h.reviewedThemes.some(t=>t.label==='CAR-T'));
 assert.equal(currentBusinessReference('061250','화일약품','2026-12-05'),null);
 assert.deepEqual(currentBusinessReference('042000','카페24','2026-12-05').labels,['이커머스 플랫폼','디지털 마케팅']);
 assert.deepEqual(stockCardClassification('090360','로보스타','2026-12-04',{}).labels,[]);
 assert.equal(currentBusinessReference('195870','해성디에스','2026-12-05').reviewedOn,'2026-12-04');
});

test('dated filings display a distinct evidence status; latest unresolved labels stay excluded',()=>{
 const p=currentBusinessReference('016100','리더스코스메틱','2026-12-05');
 assert.deepEqual(p.labels,['화장품','골판지']);
 assert.equal(p.datedEvidence,true);
 assert.equal(p.sourceDay,'2026-05-15');
 assert.equal(currentBusinessReference('016100','리더스코스메틱','2026-12-04'),null);
 assert.equal(currentBusinessReference('016100','다른 이름','2026-12-05'),null);
 assert.equal(currentBusinessReference('018260','삼성에스디에스','2026-12-05').datedEvidence,undefined);
 assert.equal(currentBusinessReference('061250','화일약품','2026-12-05'),null);
 assert.equal(currentBusinessReference('371950','풍원정밀','2026-12-05'),null);
 assert.deepEqual(currentBusinessReference('199800','툴젠','2026-12-05').labels,['유전자교정']);
 assert.deepEqual(stockCardClassification('016100','리더스코스메틱','2026-12-03',{}).labels,[]);
});

test('frozen second batch exactly matches committed identity digest and only evidenced labels display',()=>{
 const d=JSON.parse(readFileSync(new URL('../docs/research/e01-frozen-batch002-review-20261205.json',import.meta.url),'utf8'));
 const identities=d.records.map(({code,name,market})=>({code,name,market}));
 assert.equal(identities.length,50);
 assert.equal(new Set(identities.map(r=>r.code)).size,50);
 assert.equal(createHash('sha256').update(JSON.stringify(identities)).digest('hex'),'1e9d20e6e9bb7a1695e880151a538f4b59370a40b343e671549b48d8a52071be');
 assert.deepEqual(d.counts,{reviewed:50,display:40,dated:30,official:10,held:10,labels:79});
 assert.equal(d.records.filter(r=>r.status==='HOLD').length,10);
 assert.equal(d.records.reduce((s,r)=>s+r.themes.length,0),79);
 for(const r of d.records){
  if(r.status==='HOLD'){assert.equal(currentBusinessReference(r.code,r.name,'2026-12-05'),null);continue;}
  const a=currentBusinessReference(r.code,r.name,'2026-12-05');
  assert.ok(a);
  assert.deepEqual(a.labels,r.themes.map(t=>t.label));
  assert.equal(!!a.datedEvidence,r.datedEvidence);
  assert.equal(currentBusinessReference(r.code,r.name,'2026-12-04'),null);
  assert.equal(currentBusinessReference(r.code,'다른 회사','2026-12-05'),null);
  assert.deepEqual(stockCardClassification(r.code,r.name,'2026-12-03',{}).labels,[]);
 }
 assert.deepEqual(currentBusinessReference('000760','이화산업','2026-12-05').labels,['염료·화학품 유통','부동산 임대']);
 assert.equal(currentBusinessReference('000990','DB하이텍','2026-12-05').reviewedThemes.find(t=>t.label==='디스플레이 구동 IC').scope,'SUBSIDIARY');
});

test('frozen third batch identity digest, evidence boundaries and display-only references',()=>{
 const d=JSON.parse(readFileSync(new URL('../docs/research/e01-frozen-batch003-review-20261205.json',import.meta.url),'utf8'));
 const ids=d.records.map(({code,name,market})=>({code,name,market}));
 assert.equal(ids.length,50);assert.equal(new Set(ids.map(r=>r.code)).size,50);
 assert.equal(createHash('sha256').update(JSON.stringify(ids)).digest('hex'),'9a04e3885f1e582321188389967de80ba636af67497ddb0f9fbb1c47bafd5613');
 assert.deepEqual(d.counts,{reviewed:50,display:42,dated:36,official:6,held:8,labels:90});
 assert.equal(d.records.filter(r=>r.status==='HOLD').length,8);
 assert.equal(d.records.reduce((n,r)=>n+r.themes.length,0),90);
 for(const r of d.records){
  if(r.status==='HOLD'){assert.equal(currentBusinessReference(r.code,r.name,'2026-12-05'),null);continue;}
  const a=currentBusinessReference(r.code,r.name,'2026-12-05');assert.ok(a);
  assert.deepEqual(a.labels,r.themes.map(t=>t.label));
  assert.equal(!!a.datedEvidence,r.datedEvidence);
  assert.equal(currentBusinessReference(r.code,r.name,'2026-12-04'),null);
  assert.equal(currentBusinessReference(r.code,'다른 회사','2026-12-05'),null);
  assert.deepEqual(stockCardClassification(r.code,r.name,'2026-12-03',{}).labels,[]);
 }
 assert.deepEqual(currentBusinessReference('008060','대덕','2026-12-05').labels,['지주회사']);
 assert.equal(currentBusinessReference('006260','LS','2026-12-05').reviewedThemes.find(t=>t.label==='동제련').scope,'SUBSIDIARY');
});

test('frozen fourth batch identity digest, dated evidence, held rows and business boundaries',()=>{
 const d=JSON.parse(readFileSync(new URL('../docs/research/e01-frozen-batch004-review-20261205.json',import.meta.url),'utf8'));
 const ids=d.records.map(({code,name,market})=>({code,name,market}));
 assert.equal(ids.length,50);assert.equal(new Set(ids.map(r=>r.code)).size,50);
 assert.equal(createHash('sha256').update(JSON.stringify(ids)).digest('hex'),'0597f472cffa4d567f743cbb4294448e85e261a75e296e7f1ac5b195a4c6b18c');
 assert.deepEqual(d.counts,{reviewed:50,display:49,dated:45,official:4,held:1,labels:103});
 assert.equal(d.records.filter(r=>r.status==='HOLD').length,1);
 assert.equal(d.records.reduce((n,r)=>n+r.themes.length,0),103);
 for(const r of d.records){
  if(r.status==='HOLD'){assert.equal(currentBusinessReference(r.code,r.name,'2026-12-05'),null);continue;}
  const a=currentBusinessReference(r.code,r.name,'2026-12-05');assert.ok(a);
  assert.deepEqual(a.labels,r.themes.map(t=>t.label));
  assert.equal(!!a.datedEvidence,r.datedEvidence);
  assert.equal(currentBusinessReference(r.code,r.name,'2026-12-04'),null);
  assert.equal(currentBusinessReference(r.code,'다른 회사','2026-12-05'),null);
  assert.deepEqual(stockCardClassification(r.code,r.name,'2026-12-03',{}).labels,[]);
 }
 assert.deepEqual(currentBusinessReference('036620','감성코퍼레이션','2026-12-05').labels,['아웃도어 의류']);
 assert.deepEqual(currentBusinessReference('045660','에이텍','2026-12-05').labels,['금융자동화','물류자동화']);
 assert.deepEqual(currentBusinessReference('048410','현대바이오','2026-12-05').labels,['바이오 화장품']);
 assert.deepEqual(currentBusinessReference('054620','APS','2026-12-05').labels,['그룹 경영관리','소재·부품 공급']);
 assert.equal(currentBusinessReference('042370','비츠로테크','2026-12-05').reviewedThemes.find(t=>t.label==='전력기기').scope,'SUBSIDIARY');
});

import {marketStrength,matchingStrength,reportedTheme,reportedMarketTheme} from '../web/src/search-market-strength.ts';
test('market strength uses only same-day received positive relative and absolute top-three, not search candidates',()=>{
 const today='2026-12-07',now=Date.parse('2026-12-07T08:00:00Z');
 const mk=(market,change_pct)=>({market,change_pct,sector_coverage:{status:'COMPLETE_RESPONSE'},sectors:[{code:'0010',name:'강세 지수',change_pct:3,relative_pct:3-change_pct,turnover_share_pct:10},{code:'0011',name:'하락 지수',change_pct:-1,relative_pct:-1-change_pct,turnover_share_pct:5}]});
 const p={status:'READY',state:'MIXED_OR_INCOMPLETE',receipt_day:today,quote_trade_day:null,observed_at_utc:'2026-12-07T07:30:00Z',markets:[mk('KOSPI',1),mk('KOSDAQ',-2)]};
 const s=marketStrength(p,today,now);assert.equal(s.rows.length,2);assert.ok(s.rows.every(x=>x.name==='강세 지수'));
 assert.equal(marketStrength(p,'2026-12-08',now),null);
 assert.equal(marketStrength({...p,state:'STALE_RECEIPT'},today,now),null);
 assert.equal(marketStrength({...p,observed_at_utc:'2026-12-07T08:30:00Z'},today,now),null);
 assert.equal(matchingStrength(s,today,{market:'KOSDAQ',asof:today,industry:null,themes:[{index:'강세 지수',label:'테마'}]})[0].kind,'THEME_INDEX');
 assert.deepEqual(matchingStrength(s,today,{market:'KOSDAQ',asof:today,industry:null,themes:[{index:'강세',label:'테마'}]}),[]);
 assert.deepEqual(matchingStrength(s,'2026-12-08',{market:'KOSDAQ',asof:today,industry:'강세 지수',themes:[]}),[]);
 const q=structuredClone(p);q.markets[0].sectors.push({...q.markets[0].sectors[0],code:'9999'});assert.equal(marketStrength(q,today,now).rows.length,1);
});
test('same-day attributed news expires and rejects wrong identity and before-publication time',()=>{
 const today='2026-12-07',now=Date.parse('2026-12-07T08:00:00Z');
 assert.ok(reportedTheme('170790','파이오링크',today,now));
 assert.equal(reportedTheme('170790','다른 종목',today,now),null);
 assert.equal(reportedTheme('170790','파이오링크','2026-12-08',now),null);
 assert.equal(reportedMarketTheme(today,Date.parse('2026-12-07T07:19:00Z')),null);
 assert.ok(reportedMarketTheme(today,now));
});

test('frozen fifth batch 50 identities, evidence-only 49 display and date boundaries',()=>{
 const d=JSON.parse(readFileSync(new URL('../docs/research/e01-frozen-batch005-review-20261207.json',import.meta.url),'utf8'));
 assert.equal(d.records.length,50);
 const identities=d.records.map(({code,name,market})=>({code,name,market}));
 assert.equal(createHash('sha256').update(JSON.stringify(identities)).digest('hex'),'d3595022afa123303fc1424932fd06e6a964a79e42ccfddd506d45e0ec948594');
 assert.equal(new Set(identities.map(x=>x.code)).size,50);
 assert.equal(d.records.filter(x=>x.status==='DISPLAY').length,49);
 assert.equal(d.records.filter(x=>x.status==='HOLD').length,1);
 assert.equal(d.records.reduce((n,x)=>n+x.themes.length,0),113);
 for(const r of d.records){
  assert.equal(currentBusinessReference(r.code,r.name,'2026-12-04'),null);
  assert.equal(currentBusinessReference(r.code,'다른 회사','2026-12-07'),null);
  if(r.status==='HOLD'){assert.equal(currentBusinessReference(r.code,r.name,'2026-12-07'),null);continue;}
  const a=currentBusinessReference(r.code,r.name,'2026-12-07');
  assert.equal(a.reviewedOn,r.reviewedOn);
  assert.deepEqual(a.labels,r.themes.filter(t=>t.relation!=='POTENTIAL').map(t=>t.label));
  assert.deepEqual(a.reviewedThemes,r.themes);
  assert.equal(currentBusinessReference(r.code,r.name,r.reviewedOn==='2026-12-07'?'2026-12-06':'2026-12-04'),null);
  for(const t of r.themes){assert.match(t.url,/^https:\/\//);assert.ok(t.basis&&t.source);assert.ok(!t.sourceDay||t.sourceDay<=r.reviewedOn);}
 }
});

for(const [batch,digest,display,held,labels] of [[6,'270e31f991b0b23149b5b009415a393c4e66c87bf565b6cccb0e1a3d5b4b7b8e',49,1,122],[7,'591137ad14afed26b20f05e09cbb8b0c333bd8fda976099580c3e7d6e2fb3995',50,0,109]]){
 test('frozen batch '+batch+' identity, evidence and date boundaries',()=>{
 const d=JSON.parse(readFileSync(new URL('../docs/research/e01-frozen-batch00'+batch+'-review-20261209.json',import.meta.url),'utf8'));
 const ids=d.records.map(({code,name,market})=>({code,name,market}));
 assert.equal(ids.length,50);assert.equal(new Set(ids.map(r=>r.code)).size,50);assert.equal(createHash('sha256').update(JSON.stringify(ids)).digest('hex'),digest);
 assert.equal(d.records.filter(r=>r.status==='DISPLAY').length,display);assert.equal(d.records.filter(r=>r.status==='HOLD').length,held);assert.equal(d.records.reduce((n,r)=>n+r.themes.length,0),labels);
 for(const r of d.records){
 assert.equal(currentBusinessReference(r.code,'다른 회사','2026-12-09'),null);assert.deepEqual(stockCardClassification(r.code,r.name,'2026-12-03',{}).labels,[]);
 if(r.status==='HOLD'){assert.equal(currentBusinessReference(r.code,r.name,'2026-12-09'),null);continue;}
 const a=currentBusinessReference(r.code,r.name,'2026-12-09');assert.ok(a);assert.equal(a.reviewedOn,r.reviewedOn);assert.deepEqual(a.labels,r.themes.filter(t=>t.relation!=='POTENTIAL').map(t=>t.label));assert.deepEqual(a.reviewedThemes,r.themes);assert.equal(!!a.datedEvidence,r.datedEvidence);
 const prev=new Date(Date.parse(r.reviewedOn)-86400000).toISOString().slice(0,10);assert.equal(currentBusinessReference(r.code,r.name,prev),null);
 for(const t of r.themes){assert.match(t.url,/^https:\/\//);assert.ok(t.basis&&t.source);assert.ok(!t.sourceDay||t.sourceDay<=r.reviewedOn);}
 }
 });
}

for(const [batch,digest,display,held,labels] of [[8,'0695b699a74c1cc6913f0ec0c6a80e8b54e7c9368a1dcf8f3cb683a84326506d',50,0,170],[9,'81766fa095f91ae837833834b49aec863a3ed09e5388c99419ea3e53a01b5439',50,0,146]]){
 test('frozen batch '+batch+' identity, evidence and date boundaries',()=>{
 const d=JSON.parse(readFileSync(new URL('../docs/research/e01-frozen-batch00'+batch+'-review-20261209.json',import.meta.url),'utf8'));
 const ids=d.records.map(({code,name,market})=>({code,name,market}));
 assert.equal(ids.length,50);assert.equal(new Set(ids.map(r=>r.code)).size,50);assert.equal(createHash('sha256').update(JSON.stringify(ids)).digest('hex'),digest);
 assert.equal(d.records.filter(r=>r.status==='DISPLAY').length,display);assert.equal(d.records.filter(r=>r.status==='HOLD').length,held);assert.equal(d.records.reduce((n,r)=>n+r.themes.length,0),labels);
 for(const r of d.records){
 assert.equal(currentBusinessReference(r.code,'다른 회사','2026-12-09'),null);assert.deepEqual(stockCardClassification(r.code,r.name,'2026-12-03',{}).labels,[]);
 if(r.status==='HOLD'){assert.equal(currentBusinessReference(r.code,r.name,'2026-12-09'),null);continue;}
 const a=currentBusinessReference(r.code,r.name,'2026-12-09');assert.ok(a);assert.equal(a.reviewedOn,r.reviewedOn);assert.deepEqual(a.labels,r.themes.filter(t=>t.relation!=='POTENTIAL').map(t=>t.label));assert.deepEqual(a.reviewedThemes,r.themes);assert.equal(!!a.datedEvidence,r.datedEvidence);
 const prev=new Date(Date.parse(r.reviewedOn)-86400000).toISOString().slice(0,10);assert.equal(currentBusinessReference(r.code,r.name,prev),null);
 for(const t of r.themes){assert.match(t.url,/^https:\/\//);assert.ok(t.basis&&t.source);assert.ok(!t.sourceDay||t.sourceDay<=r.reviewedOn);}
 }
 });
}


test('frozen alphanumeric listing identity retains its exact code and review date',()=>{
 const r=currentBusinessReference('0015G0','그린광학','2026-12-09');
 assert.ok(r);assert.ok(r.labels.includes('정밀광학'));
 assert.equal(currentBusinessReference('0015g0','그린광학','2026-12-09'),null);
 assert.equal(currentBusinessReference('0015G0','그린광학','2026-12-08'),null);
 assert.equal(currentBusinessReference('0015G0','다른 회사','2026-12-09'),null);
});


test('frozen batch 10 final identity, evidence and date boundaries',()=>{
 const d=JSON.parse(readFileSync(new URL('../docs/research/e01-frozen-batch010-review-20261209.json',import.meta.url),'utf8'));
 const ids=d.records.map(({code,name,market})=>({code,name,market}));
 assert.equal(ids.length,50);assert.equal(new Set(ids.map(r=>r.code)).size,50);assert.equal(createHash('sha256').update(JSON.stringify(ids)).digest('hex'),'4a11fa1aae69b7f36881e3526c65cb5b54266213e207348a9bb333ded77df1a8');
 assert.equal(d.records.filter(r=>r.status==='DISPLAY').length,50);assert.equal(d.records.filter(r=>r.status==='HOLD').length,0);assert.equal(d.records.reduce((n,r)=>n+r.themes.length,0),124);
 for(const r of d.records){
 const a=currentBusinessReference(r.code,r.name,'2026-12-09');assert.ok(a);assert.equal(a.reviewedOn,r.reviewedOn);assert.deepEqual(a.labels,r.themes.filter(t=>t.relation!=='POTENTIAL').map(t=>t.label));assert.deepEqual(a.reviewedThemes,r.themes);assert.equal(!!a.datedEvidence,r.datedEvidence);
 assert.equal(currentBusinessReference(r.code,'다른 회사','2026-12-09'),null);assert.equal(currentBusinessReference(r.code,r.name,'2026-12-08'),null);assert.deepEqual(stockCardClassification(r.code,r.name,'2026-12-03',{}).labels,[]);
 for(const t of r.themes){assert.match(t.url,/^https:\/\//);assert.ok(t.basis&&t.source);assert.ok(!t.sourceDay||t.sourceDay<=r.reviewedOn);}
 }
});
