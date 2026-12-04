/** Current manually reviewed company-business references, NOT dated market memberships.
 * Never merge into scanner extras, historical classification or rotation metrics.
 * Reviewed date is a snapshot of evidence review, not an effective membership date.
 */
import {BUSINESS_THEME_BATCH_20261204} from './business-theme-batch-20261204.ts';
type BusinessReference={name:string;labels:readonly string[];source:string;url:string;sourceDay:string|null;basis:string;relatedUrls?:readonly string[]};
export const BUSINESS_REFERENCE_REVIEW='2026-12-04';
export const BUSINESS_REFERENCES:Readonly<Record<string,BusinessReference>>=Object.freeze({
 ...BUSINESS_THEME_BATCH_20261204,
 '000660':{name:'SK하이닉스',labels:['HBM','AI 메모리'],source:'SK하이닉스 뉴스룸',url:'https://news.skhynix.co.kr/mass-production-hbm-4/',sourceDay:'2025-09-12',basis:'HBM4 개발 및 양산체제 구축 발표'},
 '005930':{name:'삼성전자',labels:['HBM','AI 메모리'],source:'삼성전자 뉴스룸',url:'https://news.samsung.com/global/samsung-ships-industry-first-commercial-hbm4-with-ultimate-performance-for-ai-computing',sourceDay:'2026-02-12',basis:'HBM4 양산 제품 출하 발표'},
 '195870':{name:'해성디에스',labels:['반도체 패키징','리드프레임','패키지 기판'],source:'KIND 분기보고서',url:'https://kind.krx.co.kr/external/2026/05/15/003197/20260515007298/11013.htm',sourceDay:'2026-05-15',basis:'반도체 패키징용 리드프레임 및 기판 제조·판매'},
 '039440':{name:'에스티아이',labels:['반도체 장비','반도체 패키징','디스플레이 장비'],source:'KIND 사업보고서',url:'https://kind.krx.co.kr/external/2026/03/12/000583/20260312001678/11011.htm',sourceDay:'2026-03-12',basis:'약액 공급·세정 및 진공 리플로우 장비 사업'},
 '042700':{name:'한미반도체',labels:['반도체 장비','반도체 패키징'],source:'KIND IR 안내',url:'https://kind.krx.co.kr/external/2026/06/01/000176/20260527000278/99664.htm',sourceDay:'2026-06-01',basis:'2.5D 패키지 TC본더 출시 관련 IR 안내'},
 '454910':{name:'두산로보틱스',labels:['로봇','협동로봇'],source:'두산로보틱스 기업정보',url:'https://www.doosanrobotics.com/kr/about/company/overview/',sourceDay:null,basis:'협동로봇 제품 및 사업 소개'},
 '010120':{name:'LS ELECTRIC',labels:['전력설비','변압기'],source:'LS ELECTRIC 생산품목 안내',url:'https://www.ls-electric.com/ko/company/place',sourceDay:null,basis:'전력기기 및 변전·배전 설비 생산품목 안내'}
});
export function currentBusinessReference(code:string,name:string,today:string){
 if(!/^20\d{2}-\d{2}-\d{2}$/.test(today)||!Number.isFinite(Date.parse(today))||new Date(today).toISOString().slice(0,10)!==today||today<BUSINESS_REFERENCE_REVIEW)return null;
 // Semiannual review: keep old evidence visible with an explicit review-due
 // marker. Never use stale display references as a dated trading signal.
 const reviewDue=Date.parse(today)-Date.parse(BUSINESS_REFERENCE_REVIEW)>183*86400000;
 const r=Object.hasOwn(BUSINESS_REFERENCES,code)?BUSINESS_REFERENCES[code]:null;
 return r&&name.trim()===r.name?{...r,reviewedOn:BUSINESS_REFERENCE_REVIEW,reviewDue}:null;
}
