/** Current manually reviewed company-business references, NOT dated market memberships.
 * Never merge into scanner extras, historical classification or rotation metrics.
 * Reviewed date is a snapshot of evidence review, not an effective membership date.
 */
import {BUSINESS_THEME_BATCH_20261204} from './business-theme-batch-20261204.ts';
import {REVIEWED_THEME_IMPORT} from './business-theme-import-20261204.ts';
import {REVIEWED_KOSDAQ_001} from './business-theme-kosdaq-001-reviewed.ts';
type ReviewedTheme={scope?:'PARENT'|'SUBSIDIARY'|'GROUP';label:string;relation:'CORE'|'RELATED'|'POTENTIAL';basis:string;source:string;url:string;sourceDay:string|null};
type ReviewedRow={datedEvidence?:boolean;name:string;market:'KOSPI'|'KOSDAQ';reviewedOn:string;themes:readonly ReviewedTheme[]};
const reviewed:Readonly<Record<string,ReviewedRow>>=REVIEWED_THEME_IMPORT;
type BusinessReference={datedEvidence?:boolean;reviewedOn?:string;name:string;labels:readonly string[];source:string;url:string;sourceDay:string|null;basis:string;relatedUrls?:readonly string[];reviewedThemes?:readonly ReviewedTheme[]};
export const BUSINESS_REFERENCE_REVIEW='2026-12-04';
const BASE_BUSINESS_REFERENCES:Readonly<Record<string,BusinessReference>>=Object.freeze({
 ...BUSINESS_THEME_BATCH_20261204,
 '000660':{name:'SK하이닉스',labels:['HBM','AI 메모리'],source:'SK하이닉스 뉴스룸',url:'https://news.skhynix.co.kr/mass-production-hbm-4/',sourceDay:'2025-09-12',basis:'HBM4 개발 및 양산체제 구축 발표'},
 '005930':{name:'삼성전자',labels:['HBM','AI 메모리'],source:'삼성전자 뉴스룸',url:'https://news.samsung.com/global/samsung-ships-industry-first-commercial-hbm4-with-ultimate-performance-for-ai-computing',sourceDay:'2026-02-12',basis:'HBM4 양산 제품 출하 발표'},
 '195870':{name:'해성디에스',labels:['반도체 패키징','리드프레임','패키지 기판'],source:'KIND 분기보고서',url:'https://kind.krx.co.kr/external/2026/05/15/003197/20260515007298/11013.htm',sourceDay:'2026-05-15',basis:'반도체 패키징용 리드프레임 및 기판 제조·판매'},
 '039440':{name:'에스티아이',labels:['반도체 장비','반도체 패키징','디스플레이 장비'],source:'KIND 사업보고서',url:'https://kind.krx.co.kr/external/2026/03/12/000583/20260312001678/11011.htm',sourceDay:'2026-03-12',basis:'약액 공급·세정 및 진공 리플로우 장비 사업'},
 '042700':{name:'한미반도체',labels:['반도체 장비','반도체 패키징'],source:'KIND IR 안내',url:'https://kind.krx.co.kr/external/2026/06/01/000176/20260527000278/99664.htm',sourceDay:'2026-06-01',basis:'2.5D 패키지 TC본더 출시 관련 IR 안내'},
 '454910':{name:'두산로보틱스',labels:['로봇','협동로봇'],source:'두산로보틱스 기업정보',url:'https://www.doosanrobotics.com/kr/about/company/overview/',sourceDay:null,basis:'협동로봇 제품 및 사업 소개'},
 '010120':{name:'LS ELECTRIC',labels:['전력설비','변압기'],source:'LS ELECTRIC 생산품목 안내',url:'https://www.ls-electric.com/ko/company/place',sourceDay:null,basis:'전력기기 및 변전·배전 설비 생산품목 안내'}
});
function combineReviewed(base:Readonly<Record<string,BusinessReference>>,batch:Readonly<Record<string,ReviewedRow>>){
 const result:Record<string,BusinessReference>={...base};
 for(const [code,row] of Object.entries(batch)){
  const old=base[code];if(old&&old.name!==row.name)continue;
  const direct=row.themes.filter(t=>t.relation!=='POTENTIAL');
  if(!old&&!direct.length)continue;
  const first=direct[0];
  result[code]={...(old??{name:row.name,labels:[],source:first.source,url:first.url,sourceDay:first.sourceDay,basis:first.basis}),
    reviewedOn:row.reviewedOn,datedEvidence:row.datedEvidence??old?.datedEvidence,labels:[...new Set([...(old?.labels??[]),...direct.map(t=>t.label)])],reviewedThemes:[...(old?.reviewedThemes??[]).filter(t=>!row.themes.some(r=>r.label===t.label)),...row.themes]};
 }
 return Object.freeze(result);
}
// E01 partial, manually checked display references. Remaining source ledger is research-only.
const E01_DISPLAY_20261205:Readonly<Record<string,ReviewedRow>>={
  "237820": {
    "name": "플레이디",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "광고·마케팅",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "광고·마케팅 서비스 및 고객 캠페인 사례",
        "source": "플레이디 공식 홈페이지",
        "url": "https://www.playd.com/w/",
        "sourceDay": null
      }
    ]
  },
  "489790": {
    "name": "한화비전",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "영상보안",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "2026년 3분기 IR Vision 부문 매출 및 영상감시 수요 기재(연결, 잠정)",
        "source": "한화비전 2026년 3분기 잠정 실적 IR",
        "url": "https://upload.hanwhavision.com/hanwha-global/ir/2026/9/%5BHV%5D3Q26%20IR%20Material_En.pdf",
        "sourceDay": null
      },
      {
        "label": "반도체 장비",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "2026년 3분기 IR Semitech 부문 반도체 장비 매출 기재(자회사 사업, 잠정). 특정 고객·수주 미확인",
        "source": "한화비전 2026년 3분기 잠정 실적 IR",
        "url": "https://upload.hanwhavision.com/hanwha-global/ir/2026/9/%5BHV%5D3Q26%20IR%20Material_En.pdf",
        "sourceDay": null
      }
    ]
  },
  "002390": {
    "name": "한독",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "제약",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전문·일반 의약품 제품군",
        "source": "한독 공식 사업 소개",
        "url": "https://www.handok.co.kr/page/business",
        "sourceDay": null
      },
      {
        "label": "당뇨 치료제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 전문의약품 소개에 당뇨 분야 기재",
        "source": "한독 공식 사업 소개",
        "url": "https://www.handok.co.kr/page/business",
        "sourceDay": null
      },
      {
        "label": "체외진단",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "체외진단 장비와 시약 공급",
        "source": "한독 공식 사업 소개",
        "url": "https://www.handok.co.kr/page/business",
        "sourceDay": null
      },
      {
        "label": "건강기능식품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "한독헬스케어에서 건강기능식품 판매 (자회사 사업, 모회사 직접 사업 아님)",
        "source": "한독 공식 사업 소개",
        "url": "https://www.handok.co.kr/page/business",
        "sourceDay": null
      }
    ]
  },
  "005870": {
    "name": "휴니드",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "방산",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "군 전술통신 및 방위산업 사업",
        "source": "휴니드 공식 회사 소개",
        "url": "https://www.huneed.com/about",
        "sourceDay": null
      },
      {
        "label": "전술통신",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "TICN 등 통신체계 및 통신장비 사업",
        "source": "휴니드 공식 회사 소개",
        "url": "https://www.huneed.com/about",
        "sourceDay": null
      },
      {
        "label": "항공전자",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "항공전자 시스템 및 전기 패널·와이어하네스 제조 역량",
        "source": "휴니드 공식 회사 소개",
        "url": "https://www.huneed.com/about",
        "sourceDay": null
      }
    ]
  },
  "005880": {
    "name": "대한해운",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "벌크 해운",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전용 벌크선으로 철광석·석탄·곡물 등 수송",
        "source": "대한해운 공식 전용선 사업",
        "url": "https://www.korealines.co.kr/default/business/tab4.php",
        "sourceDay": null
      },
      {
        "label": "원유 운송",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "탱커 전용선 사업",
        "source": "대한해운 공식 전용선 사업",
        "url": "https://www.korealines.co.kr/default/business/tab4.php",
        "sourceDay": null
      }
    ]
  },
  "017900": {
    "name": "광전자",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "광센서",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "Opto Sensor 제품군에 검출기, 거리 및 조도센서 등 기재",
        "source": "광전자 공식 제품 소개",
        "url": "https://auk.co.kr/",
        "sourceDay": null
      },
      {
        "label": "LED",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 광소자 제품군에 LED 기재",
        "source": "광전자 공식 제품 소개",
        "url": "https://auk.co.kr/",
        "sourceDay": null
      },
      {
        "label": "전력반도체",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "Power Device 제품군의 MOSFET, 트랜지스터, 다이오드 등",
        "source": "광전자 공식 제품 소개",
        "url": "https://auk.co.kr/",
        "sourceDay": null
      }
    ]
  },
  "018260": {
    "name": "삼성에스디에스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "클라우드",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "3분기 IR 클라우드 부문 및 매출 기재(연결, 잠정)",
        "source": "삼성SDS 2026년 3분기 잠정 실적 IR",
        "url": "https://image.samsungsds.com/en/investor/ir_events/ear_rele/__icsFiles/afieldfile/2026/10/29/Samsung%20SDS%203Q26%20Earnings%20Release_1.pdf",
        "sourceDay": "2026-10-29"
      },
      {
        "label": "기업용 AI",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "3분기 IR 기업 고객 AX 프로젝트 확대 및 AI 적용 서비스 기재(연결). 독립 AI 매출 미확인",
        "source": "삼성SDS 2026년 3분기 잠정 실적 IR",
        "url": "https://image.samsungsds.com/en/investor/ir_events/ear_rele/__icsFiles/afieldfile/2026/10/29/Samsung%20SDS%203Q26%20Earnings%20Release_1.pdf",
        "sourceDay": "2026-10-29"
      },
      {
        "label": "디지털 물류",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "3분기 IR 물류 부문 및 Cello Square 성장 기재(연결, 잠정)",
        "source": "삼성SDS 2026년 3분기 잠정 실적 IR",
        "url": "https://image.samsungsds.com/en/investor/ir_events/ear_rele/__icsFiles/afieldfile/2026/10/29/Samsung%20SDS%203Q26%20Earnings%20Release_1.pdf",
        "sourceDay": "2026-10-29"
      }
    ]
  },
  "022100": {
    "name": "포스코DX",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "산업용 로봇 자동화",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "로봇 적용 컨설팅·설계·구축·운영 서비스",
        "source": "포스코DX 공식 Industrial Robot 소개",
        "url": "https://www.poscodx.com/kor/business/industrialRobot",
        "sourceDay": null
      },
      {
        "label": "스마트팩토리",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "산업 현장 로봇 자동화와 스마트팩토리 연계",
        "source": "포스코DX 공식 Industrial Robot 소개",
        "url": "https://www.poscodx.com/kor/business/industrialRobot",
        "sourceDay": null
      }
    ]
  },
  "027360": {
    "name": "아주IB투자",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "벤처캐피탈",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "성장 단계별 벤처기업 투자",
        "source": "아주IB투자 공식 회사소개",
        "url": "https://www.ajuib.co.kr/main",
        "sourceDay": null
      },
      {
        "label": "사모투자",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 소개의 PE 투자 사업",
        "source": "아주IB투자 공식 회사소개",
        "url": "https://www.ajuib.co.kr/main",
        "sourceDay": null
      }
    ]
  },
  "058610": {
    "name": "에스피지",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "모터",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "표준 AC 기어드모터 제품 확인",
        "source": "에스피지 공식 홈페이지 제품군",
        "url": "https://www.spg.co.kr/",
        "sourceDay": null
      },
      {
        "label": "정밀감속기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "정밀 유성감속기와 KSH·KSR 제품군 확인",
        "source": "에스피지 공식 홈페이지 제품군",
        "url": "https://www.spg.co.kr/",
        "sourceDay": null
      },
      {
        "label": "로봇 부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "로봇 감속기 및 SDD 액추에이터 제품군 확인. 품목별 매출 미확인",
        "source": "에스피지 공식 홈페이지 제품군",
        "url": "https://www.spg.co.kr/",
        "sourceDay": null
      }
    ]
  },
  "092220": {
    "name": "KEC",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "전력반도체",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자체 생산시설 기반 전력반도체 사업",
        "source": "KEC 공식 회사소개",
        "url": "https://www.kec.co.kr/kr/company/overview.asp",
        "sourceDay": null
      },
      {
        "label": "비메모리 반도체",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "트랜지스터·다이오드·IC·MOS 제품군",
        "source": "KEC 공식 회사소개",
        "url": "https://www.kec.co.kr/kr/company/overview.asp",
        "sourceDay": null
      }
    ]
  }
};
// E01 second source-reviewed display subset; held evidence remains research-only.
const E01_DISPLAY_BATCH002:Readonly<Record<string,ReviewedRow>>={
  "211050": {
    "name": "인카금융서비스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "보험대리점",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "인카금융서비스가 운영하는 보험 비교 사이트에 보험대리점 등록번호 및 제휴 보험사 안내 확인. 보험사 자체 인수와 구분.",
        "source": "인카금융서비스 공식 보험비교 서비스",
        "url": "https://www.incarinsumall.co.kr/",
        "sourceDay": null
      }
    ]
  },
  "001430": {
    "name": "세아베스틸지주",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "특수강 지주사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "2026년 1분기 공시에서 순수지주회사 및 특수강 사업 분할 명시. 공식 그룹 소개와 교차 대조.",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003060/20260515006974/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "특수강",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "그룹 공식 소개의 특수강 소재 및 단조품 사업. 세아베스틸 등 자회사 사업.",
        "source": "세아베스틸지주 공식 사업 소개",
        "url": "https://www.seahbesteelholdings.co.kr/www/main?LANG=ko",
        "sourceDay": null
      },
      {
        "label": "항공·방산 소재",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "세아항공방산소재의 알루미늄 합금 압출·단조 제품. 지주회사 1분기 공시와 대조, 현재 지분율 미확인.",
        "source": "세아항공방산소재 공식 기업소개",
        "url": "https://www.seahaerospace.com/about/intro.asp",
        "sourceDay": null
      }
    ]
  },
  "001790": {
    "name": "대한제당",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "설탕",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 사업 FAQ에 설탕 제조 사업 및 제당공장 기재.",
        "source": "대한제당 공식 FAQ",
        "url": "https://www.ts.co.kr/kor/sub06/menu01.php",
        "sourceDay": null
      },
      {
        "label": "사료",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "공식 사업 FAQ의 사료 사업. 기존 1분기 연결 사업부문과 일치.",
        "source": "대한제당 공식 FAQ",
        "url": "https://www.ts.co.kr/kor/sub06/menu01.php",
        "sourceDay": null
      },
      {
        "label": "축산물 유통",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "공식 사업 FAQ에 식육 유통과 축산물 사업 관계회사 명시.",
        "source": "대한제당 공식 FAQ",
        "url": "https://www.ts.co.kr/kor/sub06/menu01.php",
        "sourceDay": null
      }
    ]
  },
  "003090": {
    "name": "대웅",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "제약 지주사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 계열사 소개에서 대웅의 관계사 자원관리와 경영지원 명시.",
        "source": "대웅제약 공식 계열사 소개",
        "url": "https://www.daewoong.com/ko/about/introduction",
        "sourceDay": null
      },
      {
        "label": "제약",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "공식 계열사 소개의 대웅제약 의약품 제조·판매와 대웅바이오 원료의약품 사업. 모회사 직접 제조 아님.",
        "source": "대웅제약 공식 계열사 소개",
        "url": "https://www.daewoong.com/ko/about/introduction",
        "sourceDay": null
      }
    ]
  },
  "004690": {
    "name": "삼천리",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "도시가스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 삼천리 소개에 경기·인천 도시가스 공급 기재.",
        "source": "삼천리 공식 사업 소개",
        "url": "https://www.samchully.co.kr/en/group/samchully.do",
        "sourceDay": null
      },
      {
        "label": "집단에너지",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "공식 삼천리 소개에 광명열병합발전소의 냉난방용 열·전기 공급 명시. 종전 자회사 범위 대신 모회사 소개에서 확인되는 사업만 표시.",
        "source": "삼천리 공식 사업 소개",
        "url": "https://www.samchully.co.kr/en/group/samchully.do",
        "sourceDay": null
      }
    ]
  },
  "010960": {
    "name": "삼호개발",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "토목건설",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 주요사업에 토목 공사 명시. 2026년 7~8월 현장·시공능력 소식도 확인.",
        "source": "삼호개발 공식 주요사업",
        "url": "https://www.samhodev.co.kr/",
        "sourceDay": null
      },
      {
        "label": "건설골재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 골재 사업 소개에 생산 및 납품 명시.",
        "source": "삼호개발 공식 주요사업",
        "url": "https://www.samhodev.co.kr/",
        "sourceDay": null
      }
    ]
  },
  "024850": {
    "name": "HLB이노베이션",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "리드프레임",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 사업영역의 리드프레임·프리몰드·파워모듈 제품군.",
        "source": "HLB이노베이션 공식 사업 소개",
        "url": "https://www.hlbinnovation.com/hlb/main",
        "sourceDay": null
      },
      {
        "label": "테스트 소켓 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 반도체 제품 목록에 컨택핀 명시. 테스트 소켓 컨택핀 용도는 기존 2026년 사업보고서 근거; 세부 제품 페이지 직접 열기 실패.",
        "source": "HLB이노베이션 공식 사업 소개",
        "url": "https://www.hlbinnovation.com/hlb/main",
        "sourceDay": null
      }
    ]
  },
  "042000": {
    "name": "카페24",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "이커머스 플랫폼",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "공식 PRO 서비스의 쇼핑몰 구축·운영 및 판매 채널 연계.",
        "source": "카페24 공식 PRO 서비스",
        "url": "https://www.cafe24.com/commerce/service/cafe24pro.html",
        "sourceDay": null
      },
      {
        "label": "디지털 마케팅",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "공식 PRO 서비스에 광고, CRM, SNS, 프로모션 운영 지원 기재.",
        "source": "카페24 공식 PRO 서비스",
        "url": "https://www.cafe24.com/commerce/service/cafe24pro.html",
        "sourceDay": null
      }
    ]
  },
  "066700": {
    "name": "테라젠이텍스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "제약",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "그룹 공식 개요에 테라젠이텍스 전문·일반 의약품 제조·공급 명시.",
        "source": "테라젠이텍스 공식 그룹 개요",
        "url": "https://www.theragenetex.com/ko/overview",
        "sourceDay": null
      },
      {
        "label": "유전체 분석",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "그룹 공식 개요에 테라젠바이오 유전체 해독·분석 및 NGS 서비스 명시. 그룹 사업이며 모회사 직접 분석으로 확대하지 않음.",
        "source": "테라젠이텍스 공식 그룹 개요",
        "url": "https://www.theragenetex.com/ko/overview",
        "sourceDay": null
      },
      {
        "label": "의약품 유통",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "그룹 공식 개요에 리드팜 병원·약국 공급 명시. 최신 지배력 미확인으로 그룹 관련성만 표시.",
        "source": "테라젠이텍스 공식 그룹 개요",
        "url": "https://www.theragenetex.com/ko/overview",
        "sourceDay": null
      }
    ]
  },
  "090360": {
    "name": "로보스타",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "themes": [
      {
        "label": "산업용 로봇",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 제품 소개에서 SCARA·직교·수직다관절 로봇 확인.",
        "source": "로보스타 공식 제품 소개",
        "url": "https://www.robostar.com/kr/product/list?part_idx=2",
        "sourceDay": null
      },
      {
        "label": "AMR·AGV",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "공식 제품 소개에 모바일 로봇과 무인 이송 시스템 기재.",
        "source": "로보스타 공식 제품 소개",
        "url": "https://www.robostar.com/kr/product/list?part_idx=2",
        "sourceDay": null
      },
      {
        "label": "반도체 장비",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "웨이퍼 이송 로봇·EFEM·로딩 모듈 제작 및 공급 명시.",
        "source": "로보스타 공식 제품 소개",
        "url": "https://www.robostar.com/kr/product/list?part_idx=2",
        "sourceDay": null
      },
      {
        "label": "디스플레이 장비",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "글라스 이송·적재 로봇 및 자체 제어기 공급 기재.",
        "source": "로보스타 공식 제품 소개",
        "url": "https://www.robostar.com/kr/product/list?part_idx=2",
        "sourceDay": null
      }
    ]
  }
};
// Dated original filings, not newly verified current business. Explicit UI marking.
const E01_DATED_FILING_REFERENCES:Readonly<Record<string,ReviewedRow>>={
  "199800": {
    "name": "툴젠",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "유전자교정",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "유전자가위 플랫폼 원천·응용 특허 라이선싱 (해당 법인 사업; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001175/20260514002579/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "273060": {
    "name": "와이즈버즈",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "모바일 광고",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "모바일 광고 기획·공급 (해당 법인 사업; 2026-08-07 공시 근거, 최신 변경 미확인)",
        "source": "KIND 반기보고서",
        "url": "https://kind.krx.co.kr/external/2026/08/07/000056/20260807000078/11012.htm",
        "sourceDay": "2026-08-07"
      }
    ]
  },
  "003480": {
    "name": "한진중공업홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "배당·상표권·임대수익 (해당 법인 사업; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000147/20260515000235/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "도시가스",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "대륜E&S 천연가스 공급 (자회사 사업, 모회사 직접 사업 아님; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000147/20260515000235/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "발전·열공급",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "대륜발전 전기·열 공급 (자회사 사업, 모회사 직접 사업 아님; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000147/20260515000235/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "골프장",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "한일레저 골프장 매출 (자회사 사업, 모회사 직접 사업 아님; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000147/20260515000235/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "005250": {
    "name": "녹십자홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "바이오·헬스케어 지주사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "생명공학·헬스케어 자회사 경영전략과 출자자산 관리 (해당 법인 사업; 2026-03-18 공시 근거, 최신 변경 미확인)",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001343/20260318006229/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "제약",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "녹십자 등 자회사의 의약품 제조·판매 (자회사 사업, 모회사 직접 사업 아님; 2026-03-18 공시 근거, 최신 변경 미확인)",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001343/20260318006229/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "008040": {
    "name": "사조동아원",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "제분",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "밀가루·프리믹스 등 원맥 가공 제품 (해당 법인 사업; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002792/20260515006358/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "배합사료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "양계·양돈·양어 사료 제조·판매 (해당 법인 사업; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002792/20260515006358/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "016100": {
    "name": "리더스코스메틱",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "화장품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "화장품 제조·판매 사업 (해당 법인 사업; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002347/20260515005272/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "골판지",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "골판지 및 골판지 상자 제조·판매, 2022년 산성피앤씨 흡수합병 (해당 법인 사업; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002347/20260515005272/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "023600": {
    "name": "삼보판지",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "골판지",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 판지부문 골판지원단 및 상자 생산 (연결 기준; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001010/20260515002172/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "골판지 원지",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "고려제지 골판지용 원지 제조 (자회사 사업, 모회사 직접 사업 아님; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001010/20260515002172/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "024720": {
    "name": "콜마홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "2012년 사업부문 분할 이후 지주회사 전환 (해당 법인 사업; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001386/20260514003017/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "화장품 ODM",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "한국콜마 화장품 연구개발·위탁생산 (자회사 사업, 모회사 직접 사업 아님; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001386/20260514003017/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "건강기능식품 ODM",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "콜마비앤에이치 건강기능식품 위탁생산 (자회사 사업, 모회사 직접 사업 아님; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001386/20260514003017/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "033530": {
    "name": "SJG세종",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 배기시스템",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "본사 소음기 및 배기가스정화기 생산 (해당 법인 사업; 2026-03-16 공시 근거, 최신 변경 미확인)",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/16/001513/20260316004588/11011.htm",
        "sourceDay": "2026-03-16"
      }
    ]
  },
  "035610": {
    "name": "솔본",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "계열사 주식 소유 및 경영관리 (해당 법인 사업; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000960/20260514002122/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "의료 IT",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "인피니트헬스케어 등 의료 소프트웨어 계열사 (자회사 사업, 모회사 직접 사업 아님; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000960/20260514002122/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "벤처투자",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "솔본인베스트먼트 등 투자 계열사 (자회사 사업, 모회사 직접 사업 아님; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000960/20260514002122/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "059120": {
    "name": "아진엑스텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "모션제어",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "모션제어 칩·모듈·시스템 개발 및 판매 (해당 법인 사업; 2026-03-23 공시 근거, 최신 변경 미확인)",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000323/20260323001508/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "로봇 제어기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "제조용 로봇 제어기 제품 (해당 법인 사업; 2026-03-23 공시 근거, 최신 변경 미확인)",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000323/20260323001508/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "071970": {
    "name": "HD현대마린엔진",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "선박엔진",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "중대형 선박용 저속 추진 엔진 생산 (해당 법인 사업; 2026-05-19 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/19/000418/20260519001017/11013.htm",
        "sourceDay": "2026-05-19"
      }
    ]
  },
  "076610": {
    "name": "해성옵틱스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "OIS 액추에이터",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "본사 개발·영업과 해성비나 생산 (연결 기준; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001576/20260514003453/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "스마트폰 카메라 부품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "손떨림 보정용 모바일 카메라 구동부품 공급 (연결 기준; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001576/20260514003453/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "080220": {
    "name": "제주반도체",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "저전력 메모리",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "모바일용 메모리 개발 및 공급 (연결 기준; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000598/20260514001392/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "NAND MCP",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "주요 제품 NAND MCP 개발·소싱·판매 (연결 기준; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000598/20260514001392/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "DRAM",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "디램 제품군 판매 (연결 기준; 2026-05-14 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000598/20260514001392/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "084110": {
    "name": "휴온스글로벌",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "헬스케어 지주사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자회사 지분관리·로열티·경영지원 (해당 법인 사업; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003311/20260515007589/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "제약",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "휴온스 등 계열 의약품 사업 (자회사 사업, 모회사 직접 사업 아님; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003311/20260515007589/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "에스테틱",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "계열사 미용·의료 사업 (자회사 사업, 모회사 직접 사업 아님; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003311/20260515007589/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "건강기능식품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "계열사 건강기능식품 사업 (자회사 사업, 모회사 직접 사업 아님; 2026-05-15 공시 근거, 최신 변경 미확인)",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003311/20260515007589/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  }
};
const E01_FROZEN_BATCH002_REFERENCES:Readonly<Record<string,ReviewedRow>>={
  "111770": {
    "name": "영원무역",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "의류 OEM",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 의류 위탁생산 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-03-19 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001944/20260319008070/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "스포츠·아웃도어 유통",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 스포츠·아웃도어 브랜드 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-03-19 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001944/20260319008070/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "122350": {
    "name": "삼기",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차 부품 생산; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002252/20260515005026/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "알루미늄 합금",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "알루미늄 합금 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002252/20260515005026/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "122450": {
    "name": "KX",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "방송송출",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "방송 송출 서비스; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003322/20260515007616/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "골프장",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "연결 계열 골프장 사업 (자회사 사업, 모회사 직접 사업 아님); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003322/20260515007616/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "반도체 소재",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "계열 반도체 소재 사업 (자회사 사업, 모회사 직접 사업 아님); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003322/20260515007616/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "정보보안",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "계열 정보보안 사업 (자회사 사업, 모회사 직접 사업 아님); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003322/20260515007616/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "129260": {
    "name": "인터지스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "항만하역",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "항만 하역 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001057/20260515002268/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "육상·해상 물류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "육상 및 해상 운송 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001057/20260515002268/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "133820": {
    "name": "화인베스틸",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "조선용 형강",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "조선용 형강 생산 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001726/20260515003822/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "138930": {
    "name": "BNK금융지주",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "금융지주",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "금융지주회사 사업; 2026-03-09 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/09/000843/20260309002298/00591.htm",
        "sourceDay": "2026-03-09"
      },
      {
        "label": "은행",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "은행 자회사 사업 (자회사 사업, 모회사 직접 사업 아님); 2026-03-09 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/09/000843/20260309002298/00591.htm",
        "sourceDay": "2026-03-09"
      }
    ]
  },
  "154030": {
    "name": "아시아종묘",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "종자 육종",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "종자 연구·육종 및 판매 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003329/20260515007631/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "161890": {
    "name": "한국콜마",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "화장품 ODM",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "화장품 연구개발·위탁생산 사업; 2026-03-18 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001680/20260318007788/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "166480": {
    "name": "코아스템켐온",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "세포치료제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "세포치료제 개발·공급 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001965/20260515004351/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "비임상 CRO",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "비임상 시험 수탁 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001965/20260515004351/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "175330": {
    "name": "JB금융지주",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "은행",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "광주은행·전북은행 등 그룹 은행 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "JB금융그룹 공식 계열사 소개",
        "url": "https://www.jbfg.com/ko/about/network.do",
        "sourceDay": null
      },
      {
        "label": "여신전문금융",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "JB우리캐피탈 할부금융·리스 (자회사 사업, 모회사 직접 사업 아님); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "JB금융그룹 공식 계열사 소개",
        "url": "https://www.jbfg.com/ko/about/network.do",
        "sourceDay": null
      },
      {
        "label": "자산운용",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "JB자산운용 사업 (자회사 사업, 모회사 직접 사업 아님); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "JB금융그룹 공식 계열사 소개",
        "url": "https://www.jbfg.com/ko/about/network.do",
        "sourceDay": null
      }
    ]
  },
  "194480": {
    "name": "데브시스터즈",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "게임",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "게임 개발·서비스 제품군 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "데브시스터즈 공식 게임 소개",
        "url": "https://www.devsisters.com/games",
        "sourceDay": null
      },
      {
        "label": "카드게임",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "카드게임 제품군 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "데브시스터즈 공식 게임 소개",
        "url": "https://www.devsisters.com/games",
        "sourceDay": null
      }
    ]
  },
  "211270": {
    "name": "AP위성",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "위성통신",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "위성통신 사업; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "AP위성 공식 사업 소개",
        "url": "https://www.apsi.co.kr/",
        "sourceDay": null
      },
      {
        "label": "위성영상",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "위성영상 사업; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "AP위성 공식 사업 소개",
        "url": "https://www.apsi.co.kr/",
        "sourceDay": null
      }
    ]
  },
  "224110": {
    "name": "에이텍모빌리티",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "교통카드 시스템",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "교통카드 시스템 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002046/20260515004537/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "차량용 단말기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "차량용 단말기 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002046/20260515004537/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "229640": {
    "name": "LS에코에너지",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "전력케이블",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "LS-VINA 전력 케이블 사업 (자회사 사업, 모회사 직접 사업 아님); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "LS에코에너지 공식 홈페이지",
        "url": "https://lsecoenergy.com/",
        "sourceDay": null
      }
    ]
  },
  "230240": {
    "name": "에치에프알",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "통신장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "유무선 통신장비 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002665/20260515006057/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "234080": {
    "name": "JW생명과학",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "기초수액",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기초 수액 제품; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "JW생명과학 공식 사업 포트폴리오",
        "url": "https://jw-holdings.co.kr/lifescience/ko/business/portfolio.jsp",
        "sourceDay": null
      },
      {
        "label": "영양수액",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "영양 수액 제품; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "JW생명과학 공식 사업 포트폴리오",
        "url": "https://jw-holdings.co.kr/lifescience/ko/business/portfolio.jsp",
        "sourceDay": null
      }
    ]
  },
  "263770": {
    "name": "유에스티",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "스테인리스 강관",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "스테인리스 강관 생산 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001119/20260515002418/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "267270": {
    "name": "HD건설기계",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "건설기계",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "2026년 합병 후 연결 건설기계 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002019/20260515004481/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "엔진",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "합병 후 연결 엔진 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002019/20260515004481/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "268280": {
    "name": "미원에스씨",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "스페셜티 모노머·올리고머",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "접착제·가교제 등에 사용되는 모노머·올리고머 제품; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "미원스페셜티케미칼 공식 제품 소개",
        "url": "https://www.miwonsc.com/kor/Market/specialty.html",
        "sourceDay": null
      }
    ]
  },
  "271830": {
    "name": "팸텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "카메라 모듈 장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "카메라 모듈용 자동화 장비 사업; 2026-03-18 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001233/20260318005715/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "274400": {
    "name": "이노시뮬레이션",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "XR·시뮬레이션",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "가상현실·시뮬레이션 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001777/20260515003950/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "국방 가상훈련",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "국방 가상훈련 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001777/20260515003950/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "277410": {
    "name": "인산가",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "죽염",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "죽염 제조·판매; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000625/20260515001307/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "건강기능식품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "자회사 건강기능식품 사업 (자회사 사업, 모회사 직접 사업 아님); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000625/20260515001307/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "287840": {
    "name": "인투셀",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "ADC 플랫폼 연구개발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "ADC 링커·약물 플랫폼 기술 연구개발; 승인·상용화 또는 현재 계약 유효성 의미 아님; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "인투셀 공식 회사 소개 포함 채용공고",
        "url": "https://intocell.com/bbs/board.php?bo_table=careers&wr_id=55",
        "sourceDay": null
      }
    ]
  },
  "317400": {
    "name": "자이에스앤디",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "건축·주택개발",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 건축·주택개발 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000710/20260515001504/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "스마트홈·시설관리",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "스마트홈·시설관리 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000710/20260515001504/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "323410": {
    "name": "카카오뱅크",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "인터넷전문은행",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "인터넷전문은행 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002207/20260515004916/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "금융 플랫폼",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "대출 비교 등 금융 플랫폼 서비스; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002207/20260515004916/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "348150": {
    "name": "고바이오랩",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "마이크로바이옴 신약 연구개발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "마이크로바이옴 치료 후보 연구개발 및 기술이전 전략; 승인·상용화 의미 아님; 2026-03-19 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/000027/20260319000246/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "건강기능식품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "위바이옴 건강기능식품 매출 사업 (자회사 사업, 모회사 직접 사업 아님); 2026-03-19 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/000027/20260319000246/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "419540": {
    "name": "비스토스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "생체신호 의료기기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "생체신호 의료기기 제품; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "비스토스 공식 제품 소개",
        "url": "https://www.bistos.co.kr/korean/",
        "sourceDay": null
      },
      {
        "label": "태아·신생아 의료기기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "태아·신생아 의료기기 제품; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "비스토스 공식 제품 소개",
        "url": "https://www.bistos.co.kr/korean/",
        "sourceDay": null
      }
    ]
  },
  "445680": {
    "name": "큐리옥스바이오시스템즈",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "세포 분석",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "세포 분석용 샘플 전처리 제품 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "큐리옥스 공식 제품 소개",
        "url": "https://www.curiox.co.kr/",
        "sourceDay": null
      },
      {
        "label": "세포 전처리 자동화",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "Laminar Wash 자동화 시스템 제품 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "큐리옥스 공식 제품 소개",
        "url": "https://www.curiox.co.kr/",
        "sourceDay": null
      }
    ]
  },
  "000020": {
    "name": "동화약품",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "의약품 제조·판매 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002370/20260515005331/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "건강기능식품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "건강기능식품 판매 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002370/20260515005331/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "000050": {
    "name": "경방",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "섬유",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 기준 방적·사염 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000685/20260515001448/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "부동산개발·임대",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "타임스퀘어 등 부동산 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000685/20260515001448/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "000140": {
    "name": "하이트진로홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주회사 전환 및 투자사업; 2026-03-18 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002101/20260318009829/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "000430": {
    "name": "대원강업",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 스프링",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차용 스프링 생산; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001262/20260514002751/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "자동차 시트",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "차량용 시트 생산; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001262/20260514002751/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "000760": {
    "name": "이화산업",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "염료·화학품 유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "염료 및 화학품 유통 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000787/20260515001680/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "부동산 임대",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "영화기업·이화물산 임대 사업 (자회사 사업, 모회사 직접 사업 아님); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000787/20260515001680/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "000860": {
    "name": "강남제비스코",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "도료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "각종 도료 생산; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001867/20260515004144/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "선박용 도료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "선박용 도료 제품군; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001867/20260515004144/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "합성수지·접착제",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 합성수지 및 접착제 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001867/20260515004144/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "000990": {
    "name": "DB하이텍",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 파운드리",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "8인치 웨이퍼 위탁생산; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001839/20260515004094/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전력반도체",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "아날로그·전력용 공정; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001839/20260515004094/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "디스플레이 구동 IC",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "DB글로벌칩 사업 (자회사 사업, 모회사 직접 사업 아님); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001839/20260515004094/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "001040": {
    "name": "CJ",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002157/20260515004789/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "식품",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 식품 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002157/20260515004789/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "산업바이오",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 아미노산 등 바이오 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002157/20260515004789/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "물류·유통",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 물류·유통 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002157/20260515004789/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "미디어·콘텐츠",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 미디어·콘텐츠 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002157/20260515004789/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "001460": {
    "name": "BYC",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "섬유제품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "섬유제품 제조·가공·판매 영위; 2026-03-19 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001757/20260319007246/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "부동산 임대",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "공시상 부동산 임대업 영위; 2026-03-19 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001757/20260319007246/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "001500": {
    "name": "현대차증권",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "금융투자업",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "증권·금융투자 서비스; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "현대차그룹 공식 계열사 소개",
        "url": "https://www.hyundaimotorgroup.com/ko/group/hyundai-motor-securities",
        "sourceDay": null
      },
      {
        "label": "퇴직연금",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "퇴직연금 서비스; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "현대차그룹 공식 계열사 소개",
        "url": "https://www.hyundaimotorgroup.com/ko/group/hyundai-motor-securities",
        "sourceDay": null
      },
      {
        "label": "기업금융",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기업금융 사업; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "현대차그룹 공식 계열사 소개",
        "url": "https://www.hyundaimotorgroup.com/ko/group/hyundai-motor-securities",
        "sourceDay": null
      }
    ]
  },
  "095270": {
    "name": "웨이브일렉트로",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "방산",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "방위산업 부문; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001218/20260515002650/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "통신장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "통신장비 사업 부문; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001218/20260515002650/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "099410": {
    "name": "동방선기",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "조선기자재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "선박 배관 제품; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000008/20260514000026/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "선박 환경장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "선박용 오수처리·조수 장비; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000008/20260514000026/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  }
};
const E01_FROZEN_BATCH003_REFERENCES:Readonly<Record<string,ReviewedRow>>={
  "001540": {
    "name": "안국약품",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "순환기계 의약품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 의약품 제품군 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000503/20260514001142/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "호흡기계 의약품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 의약품 제품군 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000503/20260514001142/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "001720": {
    "name": "신영증권",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "증권·금융투자",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "투자매매 및 중개; 2026-06-11 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/11/000902/20260611002043/11011.htm",
        "sourceDay": "2026-06-11"
      },
      {
        "label": "투자자문·일임",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "투자자문 및 일임업; 2026-06-11 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/11/000902/20260611002043/11011.htm",
        "sourceDay": "2026-06-11"
      },
      {
        "label": "신탁",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "신탁업; 2026-06-11 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/11/000902/20260611002043/11011.htm",
        "sourceDay": "2026-06-11"
      }
    ]
  },
  "002030": {
    "name": "아세아",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001780/20260515003955/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "시멘트·레미콘",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "아세아시멘트 등 연결 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001780/20260515003955/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "골판지·산업용지",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "아세아제지 등 연결 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001780/20260515003955/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "002150": {
    "name": "도화엔지니어링",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "토목설계·엔지니어링",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "종합토목설계 및 엔지니어링 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001020/20260514002238/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "신재생에너지 발전시설",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "발전시설 건설 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001020/20260514002238/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "태양광 발전",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "발전 및 전력 판매 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001020/20260514002238/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "002700": {
    "name": "신일전자",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "선풍기·생활가전",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기업지배구조보고서 주요 제품; 2026-06-01 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/01/000598/20260601000994/99667.htm",
        "sourceDay": "2026-06-01"
      }
    ]
  },
  "003010": {
    "name": "혜인",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "건설기계 유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "건설기계 판매 및 부품 유통; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000350/20260515000670/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "003220": {
    "name": "대원제약",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "제약",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 의약품 사업부문 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-03-18 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002010/20260318009278/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "화장품",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 화장품 사업부문 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-03-18 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002010/20260318009278/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "건강기능식품",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 건강기능식품 사업부문 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-03-18 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002010/20260318009278/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "003230": {
    "name": "삼양식품",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "면류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "면류 생산 및 판매; 2026-05-13 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000704/20260513001598/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "제분",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "삼양제분 사업 (계열 사업, 지주·모회사 직접 제조 아님); 2026-05-13 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000704/20260513001598/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "물류",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "삼양로지스틱스 사업 (계열 사업, 지주·모회사 직접 제조 아님); 2026-05-13 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000704/20260513001598/11013.htm",
        "sourceDay": "2026-05-13"
      }
    ]
  },
  "003240": {
    "name": "태광산업",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "석유화학",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "석유화학 사업부문; 2026-03-23 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/002312/20260323009742/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "섬유",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "섬유 사업부문; 2026-03-23 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/002312/20260323009742/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "003350": {
    "name": "한국화장품제조",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "화장품 OEM·ODM",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 OEM·ODM 상담 및 제품군 안내; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://www.hkcosm.com/06_contact/inquiry.jsp",
        "sourceDay": null
      }
    ]
  },
  "003490": {
    "name": "대한항공",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "항공운송",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 항공운송 부문 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002151/20260515004778/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "항공우주",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 항공우주 부문 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002151/20260515004778/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "호텔",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 호텔 부문 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002151/20260515004778/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "004800": {
    "name": "효성",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "분할 이후 투자 및 지주 사업; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001452/20260514003158/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "004840": {
    "name": "DRB동일",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공시 최대주주 현황의 DRB동일 지주사업 설명; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문 · 최대주주 현황",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002555/20260515005786/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "산업용 고무제품",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "DRB동일 그룹 고무벨트 및 트랙 사업 설명 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문 · 최대주주 현황",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002555/20260515005786/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "자동차 고무부품",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "DRB동일 그룹 자동차 고무부품 사업 설명 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문 · 최대주주 현황",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002555/20260515005786/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "004890": {
    "name": "동일산업",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "봉강",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "봉강 및 마봉강 사업; 2026-03-26 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/26/000500/20260326001649/11011.htm",
        "sourceDay": "2026-03-26"
      },
      {
        "label": "합금철",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "합금철 사업; 2026-03-26 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/26/000500/20260326001649/11011.htm",
        "sourceDay": "2026-03-26"
      },
      {
        "label": "주조·특수강",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "주강 및 특수강 사업; 2026-03-26 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/26/000500/20260326001649/11011.htm",
        "sourceDay": "2026-03-26"
      }
    ]
  },
  "005500": {
    "name": "삼진제약",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "제약",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "의약품 사업 및 매출; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002195/20260515004879/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "005710": {
    "name": "대원산업",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 시트",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 자동차 시트 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002033/20260515004509/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "005740": {
    "name": "크라운해태홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "분할 후 지주사업; 2026-03-18 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001237/20260318005735/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "제과",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 제과 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-03-18 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001237/20260318005735/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "006220": {
    "name": "제주은행",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "은행",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "은행업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003284/20260515007528/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "외국환",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "외국환 업무; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003284/20260515007528/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "신탁",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "신탁 업무; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003284/20260515007528/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "006260": {
    "name": "LS",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주사업; 2026-05-27 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/27/000326/20260527000729/11013.htm",
        "sourceDay": "2026-05-27"
      },
      {
        "label": "전력·산업용 전선",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "LS전선 사업 (계열 사업, 지주·모회사 직접 제조 아님); 2026-05-27 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/27/000326/20260527000729/11013.htm",
        "sourceDay": "2026-05-27"
      },
      {
        "label": "전력설비·자동화",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "LS ELECTRIC 사업 (계열 사업, 지주·모회사 직접 제조 아님); 2026-05-27 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/27/000326/20260527000729/11013.htm",
        "sourceDay": "2026-05-27"
      },
      {
        "label": "동제련",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "LS MnM 사업 (계열 사업, 지주·모회사 직접 제조 아님); 2026-05-27 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/27/000326/20260527000729/11013.htm",
        "sourceDay": "2026-05-27"
      }
    ]
  },
  "006910": {
    "name": "보성파워텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전력기자재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전력기자재 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000728/20260515001557/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "철탑·철구조물",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "철탑 및 철구조물 생산; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000728/20260515001557/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "007340": {
    "name": "DN오토모티브",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "공작기계",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "연결 종속회사 Heller 기계 사업 확인 (계열 사업, 지주·모회사 직접 제조 아님); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001819/20260515004049/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "008060": {
    "name": "대덕",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PCB 사업 분할 이후 지주사업; 2026-03-19 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001619/20260319006621/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "008830": {
    "name": "대동기어",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "동력전달 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "동력전달 부품 생산; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001120/20260515002419/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "농기계 부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "농기계용 부품; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001120/20260515002419/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "자동차 구동부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "자동차용 구동부품; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001120/20260515002419/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "009270": {
    "name": "신원",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "의류 제조·수출",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "의류 제조 및 해외 판매 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://www.shinwon.com/",
        "sourceDay": null
      },
      {
        "label": "패션",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "국내 패션 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://www.shinwon.com/",
        "sourceDay": null
      }
    ]
  },
  "009580": {
    "name": "무림P&P",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "표백화학펄프",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "표백화학펄프 제조; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002934/20260515006711/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "인쇄용지·제지",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "인쇄용지 제조; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002934/20260515006711/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "010060": {
    "name": "OCI홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "인적분할 이후 지주사업; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001004/20260514002215/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "010100": {
    "name": "한국무브넥스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 구동부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "하프샤프트 및 액슬 제품 매출; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000952/20260515002044/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "011210": {
    "name": "현대위아",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "자동차 엔진",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차 엔진 제품군; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://www.hyundai-wia.com/business/autopart.asp",
        "sourceDay": null
      },
      {
        "label": "구동시스템",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "조인트 및 구동 시스템; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://www.hyundai-wia.com/business/autopart.asp",
        "sourceDay": null
      },
      {
        "label": "자동차 모듈",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "섀시 모듈 제품군; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://www.hyundai-wia.com/business/autopart.asp",
        "sourceDay": null
      }
    ]
  },
  "011390": {
    "name": "부산산업",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "레미콘",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "레미콘 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000063/20260515000087/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "철도 콘크리트침목",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 철도용 콘크리트 침목 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000063/20260515000087/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "011500": {
    "name": "한농화성",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "계면활성제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "계면활성제 제조; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001030/20260514002254/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "글리콜에테르",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "글리콜에테르 제조; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001030/20260514002254/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "011560": {
    "name": "세보엠이씨",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 생산시설 공사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "생산시설 제작설치 사업; 2026-03-18 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002505/20260318011798/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "덕트·설비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "덕트 제조 및 설치 사업; 2026-03-18 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002505/20260318011798/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "012330": {
    "name": "현대모비스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "자동차 모듈",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "자동차 모듈 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://www.hyundaimotorgroup.com/ko/group/hyundai-mobis",
        "sourceDay": null
      },
      {
        "label": "A/S부품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "보수용 부품 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://www.hyundaimotorgroup.com/ko/group/hyundai-mobis",
        "sourceDay": null
      },
      {
        "label": "전동화 부품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "전동화 부품 및 시스템 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://www.hyundaimotorgroup.com/ko/group/hyundai-mobis",
        "sourceDay": null
      },
      {
        "label": "ADAS",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "첨단 운전자 지원 시스템 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://www.hyundaimotorgroup.com/ko/group/hyundai-mobis",
        "sourceDay": null
      }
    ]
  },
  "012630": {
    "name": "HDC",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "부동산 개발",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "그룹 부동산 개발 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://hdc-holdings.com/ko/business/introduction",
        "sourceDay": null
      },
      {
        "label": "스마트홈·빌딩관리",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "그룹 HDC랩스 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://hdc-holdings.com/ko/business/introduction",
        "sourceDay": null
      }
    ]
  },
  "012800": {
    "name": "대창",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "황동봉·동합금",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "황동봉 등 동합금 제품; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000826/20260515001754/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "013000": {
    "name": "세우글로벌",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "엔지니어링 플라스틱 유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "엔지니어링 플라스틱 상품 판매; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000081/20260514000127/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "고분자수지 제조",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "고분자수지 제품 제조; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000081/20260514000127/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "013890": {
    "name": "지누스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "매트리스",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "매트리스 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000883/20260515001885/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "침실가구",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "침실가구 사업 (연결·그룹 사업, 직접 영위 범위 미확인); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000883/20260515001885/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "014130": {
    "name": "한익스프레스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "화물운송",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "국내 화물운송 사업; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001085/20260514002366/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "국제물류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "국제물류 사업; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001085/20260514002366/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "유통물류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "유통물류 사업; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001085/20260514002366/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "014830": {
    "name": "유니드",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "가성칼륨",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "가성칼륨 제조 사업; 2026-05-14 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000440/20260514000982/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "014990": {
    "name": "인디에프",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "패션·의류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 의류 브랜드 및 사업 소개; 공식 페이지 확인, 게시일·최신 변경 미확인",
        "source": "회사·그룹 공식 사업 안내",
        "url": "https://inthef.co.kr/views/front/company/overview",
        "sourceDay": null
      }
    ]
  },
  "015710": {
    "name": "코콤",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "스마트홈 IoT",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "스마트홈 시스템; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003347/20260515007678/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "CCTV·보안시스템",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "CCTV 및 보안 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003347/20260515007678/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "도어폰·월패드",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "도어폰 및 월패드 제품; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003347/20260515007678/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "015860": {
    "name": "일진홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "순수 지주회사 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001789/20260515003977/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "016710": {
    "name": "대성홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001896/20260515004218/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "IT 시스템 구축·유지보수",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "IT 지원 및 유지보수 사업; 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001896/20260515004218/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "도시가스",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "종속회사 도시가스 사업 (계열 사업, 지주·모회사 직접 제조 아님); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001896/20260515004218/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "매립가스 자원화",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "종속회사 매립가스 사업 (계열 사업, 지주·모회사 직접 제조 아님); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001896/20260515004218/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "벤처캐피탈",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "종속회사 창업투자 사업 (계열 사업, 지주·모회사 직접 제조 아님); 2026-05-15 공시 근거, 최신 변경 미확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001896/20260515004218/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  }
};
const E01_FROZEN_BATCH004_REFERENCES:Readonly<Record<string,ReviewedRow>>={
  "016740": {
    "name": "두올",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 내장재",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 자동차 원단 및 시트커버 생산",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002078/20260318009689/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "에어백 쿠션",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 에어백 쿠션 공급",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002078/20260318009689/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "017510": {
    "name": "세명전기",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "송배전 금구류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "송배변전 선로용 금구류 생산 납품",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000131/20260514000202/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "철도 전력 금구류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전철용 금구류 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000131/20260514000202/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "섬유기계 부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "섬유직기용 섹셔날빔 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000131/20260514000202/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "021650": {
    "name": "한국큐빅",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "곡면표면처리",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "수압전사 등 곡면표면처리",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/13/001243/20260313003192/11011.htm",
        "sourceDay": "2026-03-13"
      },
      {
        "label": "자동차부품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "종속기업 자동차부품 제조",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/13/001243/20260313003192/11011.htm",
        "sourceDay": "2026-03-13"
      }
    ]
  },
  "023150": {
    "name": "MH에탄올",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "주정",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "주류 원료 주정 제조 및 판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/12/001235/20260312003064/11011.htm",
        "sourceDay": "2026-03-12"
      },
      {
        "label": "골프장",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 골프장 운영 수익",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/12/001235/20260312003064/11011.htm",
        "sourceDay": "2026-03-12"
      }
    ]
  },
  "023800": {
    "name": "인지컨트롤스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "자동차 열관리 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "엔진과 배터리 및 연료전지 열관리 제품 생산",
        "source": "공식 기업 홈페이지",
        "url": "https://inzi.co.kr/kr/sub/company/about.asp",
        "sourceDay": null
      },
      {
        "label": "전기차 배터리 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 소개에서 전기차 배터리 관련 제품 생산 명시",
        "source": "공식 기업 홈페이지",
        "url": "https://inzi.co.kr/kr/sub/company/about.asp",
        "sourceDay": null
      }
    ]
  },
  "024830": {
    "name": "세원물산",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 차체부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "대시 패널과 리어플로어 등 차체류 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001653/20260515003652/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "025880": {
    "name": "케이씨피드",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "배합사료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "가축용 배합사료 생산 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001071/20260514002331/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "계란 가공",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "계란 구입 및 액란 제조 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001071/20260514002331/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "027710": {
    "name": "팜스토리",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "배합사료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "사료부문 배합사료 생산",
        "source": "KIND 주주총회 소집공고",
        "url": "https://kind.krx.co.kr/external/2026/03/16/002679/20260316007563/00591.htm",
        "sourceDay": "2026-03-16"
      },
      {
        "label": "양돈·육가공",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 양돈 사육 및 도축 식육 부문",
        "source": "KIND 주주총회 소집공고",
        "url": "https://kind.krx.co.kr/external/2026/03/16/002679/20260316007563/00591.htm",
        "sourceDay": "2026-03-16"
      }
    ]
  },
  "029530": {
    "name": "신도리코",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "복합기·프린터",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "복합기와 프린터 생산 판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/11/000927/20260311002409/11011.htm",
        "sourceDay": "2026-03-11"
      },
      {
        "label": "프린터 소모품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기계 소모품 생산 판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/11/000927/20260311002409/11011.htm",
        "sourceDay": "2026-03-11"
      }
    ]
  },
  "029780": {
    "name": "삼성카드",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "신용카드",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "투자설명서 카드사업 취급실적과 신용카드 영위 확인",
        "source": "KIND 투자설명서",
        "url": "https://kind.krx.co.kr/external/2026/06/10/000698/20260610001900/10603.htm",
        "sourceDay": "2026-06-10"
      }
    ]
  },
  "031310": {
    "name": "아이즈비전",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "알뜰폰",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "가상이동통신 MVNO 서비스",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002856/20260515006505/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "031330": {
    "name": "에스에이엠티",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "반도체 및 관련제품 대리점",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000579/20260515001210/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "IT기기 유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "컴퓨터 유통 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000579/20260515001210/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "031820": {
    "name": "아이티센씨티에스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "IT 시스템 통합",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "인프라 구축 및 IT 기술통합 서비스",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001513/20260514003297/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "클라우드",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "클라우드 구축 및 재판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001513/20260514003297/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "AI 인프라",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "AI 인프라 구축·운영 및 데이터센터 서비스",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001513/20260514003297/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "032820": {
    "name": "우리기술",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "제어시스템",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "분산제어감시 장비 개발 판매 및 원전 제어 적용 기술",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002741/20260515006231/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "방산장비",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 방위산업장비 부문",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002741/20260515006231/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "폐기물 재활용",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 폐기물재활용 부문",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002741/20260515006231/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "033540": {
    "name": "파라텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "소방기기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "소방기구 제조",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002843/20260515006484/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "소방설비 공사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "소방설비 공사 및 하이테크 플랜트 소방",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002843/20260515006484/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "033640": {
    "name": "네패스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 패키징",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "WLP FOWLP 등 후공정 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002271/20260515005064/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "반도체 공정용 케미컬",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "현상액 및 세정제 전자재료",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002271/20260515005064/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "2차전지 리드탭",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 리드탭 제품",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002271/20260515005064/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "034730": {
    "name": "SK",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주·투자",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "투자부문 계열 지분 관리",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001535/20260514003345/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "IT서비스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "사업부문 종합 IT 서비스",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001535/20260514003345/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "035080": {
    "name": "그래디언트",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "산업재 B2B 전자상거래",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 부문 수익 확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001150/20260515002485/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "바이오·헬스케어",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 사업부문 수익 확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001150/20260515002485/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "지주사업",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "계열사 관리 지원 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001150/20260515002485/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "035720": {
    "name": "카카오",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "메신저 플랫폼",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "카카오톡 플랫폼",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002006/20260515004441/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "디지털 광고",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "톡비즈 광고 비즈니스 메시지",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002006/20260515004441/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전자상거래",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "카카오톡 선물하기 등 거래형 서비스",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002006/20260515004441/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "미디어 콘텐츠",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 콘텐츠 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002006/20260515004441/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "035810": {
    "name": "이지홀딩스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자회사 지분 관리 및 투자",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002310/20260515005169/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "배합사료",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "팜스토리 이지바이오 등 자회사 사료 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002310/20260515005169/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "육가공",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "팜스토리 식육 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002310/20260515005169/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "036540": {
    "name": "SFA반도체",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 패키징",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "후공정 패키징 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002777/20260515006322/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "036620": {
    "name": "감성코퍼레이션",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "아웃도어 의류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "의류 가방 신발 용품 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000447/20260513000961/11013.htm",
        "sourceDay": "2026-05-13"
      }
    ]
  },
  "036670": {
    "name": "삼양케이씨아이",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "화장품 원료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "폴리머 및 계면활성제 제품",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000759/20260514001684/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "계면활성제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공시 제품군",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000759/20260514001684/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "036890": {
    "name": "진성티이씨",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "건설기계 부품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "토목건설기계 부품 제조 및 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000021/20260515000034/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "039240": {
    "name": "경남스틸",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "철강 가공·유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "냉연 열연 코일 전단 절단 가공",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001929/20260515004285/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "039290": {
    "name": "인포뱅크",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "기업용 메시징",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "대량 모바일 메시지 및 상담 챗봇",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002974/20260515006794/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "양방향 미디어 서비스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "방송 문자 참여 서비스",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002974/20260515006794/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "스마트카 서비스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공시 스마트카 서비스 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002974/20260515006794/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "039310": {
    "name": "세중",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "여행알선·항공권",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "여행알선 및 항공권 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000835/20260514001844/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "IT서비스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "별도 IT 보고부문",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000835/20260514001844/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "039740": {
    "name": "한국정보공학",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "IT하드웨어 유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "컴퓨터 주변기기 총판 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000501/20260515001025/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "039980": {
    "name": "폴라리스AI",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "시스템 통합",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기존 SI 및 IT 서비스 사업",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/16/002599/20260316007314/11011.htm",
        "sourceDay": "2026-03-16"
      }
    ]
  },
  "041020": {
    "name": "폴라리스오피스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "오피스 소프트웨어",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "문서 기반 서비스",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/002280/20260323009543/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "AI 오피스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "2023년 AI 기능 적용 제품 출시 및 정기구독",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/002280/20260323009543/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "기업용 협업 솔루션",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "협업 서비스",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/002280/20260323009543/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "042370": {
    "name": "비츠로테크",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전력기기",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "비츠로일렉트릭 배전반 중전기기 차단기",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001002/20260323004623/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "리튬 일차전지",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "비츠로셀 일차전지 사업",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001002/20260323004623/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "항공기 부품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "비츠로넥스텍 공시상 항공기용 부품 제조",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001002/20260323004623/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "042500": {
    "name": "링네트",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "네트워크 구축",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "네트워크 구축 용역",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/07/000195/20260507000355/11013.htm",
        "sourceDay": "2026-05-07"
      },
      {
        "label": "네트워크 유지보수",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "링네트플러스 유지보수",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/07/000195/20260507000355/11013.htm",
        "sourceDay": "2026-05-07"
      }
    ]
  },
  "042940": {
    "name": "상지건설",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "건설",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 도급공사",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/001155/20260513002398/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "부동산 개발",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 분양공사",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/001155/20260513002398/11013.htm",
        "sourceDay": "2026-05-13"
      }
    ]
  },
  "043360": {
    "name": "디지아이",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "산업용 잉크젯 프린터",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "텍스타일 및 사인 광고 프린터 제조 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000540/20260515001122/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "043370": {
    "name": "피에이치에이",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 도어 부품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "도어 모듈 래치 힌지 제품 구분",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000795/20260515001695/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "044340": {
    "name": "위닉스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "공기청정기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공기청정기 제조 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001278/20260515002791/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "제습기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "제습기 제품",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001278/20260515002791/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "의류건조기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "건조기 제품",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001278/20260515002791/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "045660": {
    "name": "에이텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "금융자동화",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "ATM 생산 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003246/20260515007438/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "물류자동화",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 물류자동화기기 제품 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003246/20260515007438/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "048410": {
    "name": "현대바이오",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "바이오 화장품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "화장품 및 탈모방지 화장품 제품",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002868/20260515006528/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "050890": {
    "name": "쏠리드",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "통신장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "이동통신 중계기 및 광전송 장비",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001784/20260515003965/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "Open RAN",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "개방형 무선네트워크 기지국 솔루션",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001784/20260515003965/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "방산·항공 부품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "종속회사 국방 및 항공 부품 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001784/20260515003965/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "050960": {
    "name": "수산아이앤티",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "정보보안",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 네트워크 보안 제품 및 솔루션 안내",
        "source": "공식 기업 홈페이지",
        "url": "https://www.soosanint.com/",
        "sourceDay": null
      },
      {
        "label": "데이터 보안",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 DLP eWalker 제품 소개",
        "source": "공식 기업 홈페이지",
        "url": "https://www.soosanint.com/",
        "sourceDay": null
      }
    ]
  },
  "052860": {
    "name": "아이앤씨",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "스마트계량 인프라",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "AMI 모뎀 및 검침기 제품",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002473/20260318011583/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "통신반도체",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PLC 칩 등 통신 반도체 제품",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002473/20260318011583/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "전기화재 방지",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "Smart Arc 제품군",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002473/20260318011583/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "053080": {
    "name": "케이엔솔",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "산업용 클린룸",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "반도체·디스플레이 클린룸 설계 시공",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002134/20260515004740/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "배터리 드라이룸",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "이차전지 공장 드라이룸",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002134/20260515004740/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "바이오 클린룸",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "바이오 클린룸 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002134/20260515004740/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "데이터센터 액침냉각",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "공시 사업 영역 IDC 액침냉각",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002134/20260515004740/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "054620": {
    "name": "APS",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "그룹 경영관리",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "실질 그룹 관리 역할 및 경영컨설팅",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000847/20260515001805/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "소재·부품 공급",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "신소재 사업부 부품 소재 공급 및 포장운송",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000847/20260515001805/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "054930": {
    "name": "유신",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "토목 엔지니어링",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "종합 엔지니어링 컨설팅 사업",
        "source": "공식 기업 홈페이지",
        "url": "https://www.yooshin.com/about/yooshin",
        "sourceDay": null
      }
    ]
  },
  "058400": {
    "name": "KNN",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지상파 방송",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "TV 라디오 방송 및 광고",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/16/001039/20260316003357/11011.htm",
        "sourceDay": "2026-03-16"
      },
      {
        "label": "방송광고",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "TV 및 라디오 광고 매출",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/16/001039/20260316003357/11011.htm",
        "sourceDay": "2026-03-16"
      }
    ]
  },
  "058630": {
    "name": "엠게임",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "온라인게임",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PC 온라인게임 개발 퍼블리싱",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/16/000001/20260316000014/11011.htm",
        "sourceDay": "2026-03-16"
      },
      {
        "label": "모바일게임",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "모바일 게임 개발 및 서비스",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/16/000001/20260316000014/11011.htm",
        "sourceDay": "2026-03-16"
      }
    ]
  },
  "064240": {
    "name": "홈캐스트",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체·전자부품 유통",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 전자부품 유통 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003169/20260515007242/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "방송수신기 부품",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "STB 부품 상품 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003169/20260515007242/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "미용 의료기기 유통",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "메디컬 에스테틱 상품 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003169/20260515007242/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "064290": {
    "name": "인텍플러스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 외관검사 장비",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "PKG SSD MEMORY MODULE Flip-chip 검사",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002541/20260515005756/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "디스플레이 검사장비",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "OLED 외관 검사",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002541/20260515005756/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "2차전지 검사장비",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "2차전지 외관 검사",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002541/20260515005756/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "065370": {
    "name": "위세아이텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "AI·머신러닝 플랫폼",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "WiseAIOps WiseProphet 제품",
        "source": "공식 기업 홈페이지",
        "url": "https://www.wise.co.kr/",
        "sourceDay": null
      },
      {
        "label": "데이터 분석·관리",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "WiseIntelligence WiseDQ WiseMeta 제품",
        "source": "공식 기업 홈페이지",
        "url": "https://www.wise.co.kr/",
        "sourceDay": null
      }
    ]
  }
};
const E01_FROZEN_BATCH005_REFERENCES:Readonly<Record<string,ReviewedRow>>={
  "100790": {
    "name": "미래에셋벤처투자",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "벤처캐피탈",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "VC 투자조합 결성 및 투자",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002657/20260515006035/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "사모투자",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기관전용 사모집합투자기구 결성",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002657/20260515006035/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "101170": {
    "name": "우림피티에스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "산업용 감속기·기어",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "감속기·기어 제조 판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000901/20260323004206/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "자동화 정밀감속기",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "자동화설비·공작기계용 정밀감속기 상용화",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000901/20260323004206/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "102120": {
    "name": "어보브반도체",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": false,
    "themes": [
      {
        "label": "MCU 시스템반도체",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "8비트 및 32비트 MCU 제품군",
        "source": "공식 제품 목록",
        "url": "https://www.abovsemi.com/kr/main.php",
        "sourceDay": null
      },
      {
        "label": "센서·드라이버 IC",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "로직센서와 디스플레이 드라이버 IC 제품군",
        "source": "공식 제품 목록",
        "url": "https://www.abovsemi.com/kr/main.php",
        "sourceDay": null
      }
    ]
  },
  "107600": {
    "name": "새빗켐",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "폐배터리 재활용",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "폐전지·폐양극재 재활용",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002288/20260318010680/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "2차전지 전구체 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전구체용 복합액 및 고순도 탄산리튬 제조 판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002288/20260318010680/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "폐산 재활용",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "반도체 및 LCD 공정 폐산 정제 인산 생산",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002288/20260318010680/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "108860": {
    "name": "셀바스AI",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "음성인식 AI",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "SELVAS STT·음성기록 솔루션",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000426/20260515000856/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "음성합성 AI",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "SELVAS TTS·deepTTS 제품",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000426/20260515000856/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "의료 AI",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "MediVoice 의료 음성인식 제품",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000426/20260515000856/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "114630": {
    "name": "폴라리스우노",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "가발용 합성섬유",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "가발용 합성사 제조 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003247/20260515007440/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "광학제품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "광학제품 제조 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003247/20260515007440/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "117670": {
    "name": "알파칩스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "시스템반도체 설계",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "시스템반도체 설계 서비스",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/001043/20260513002283/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "파운드리 디자인하우스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "삼성 파운드리 디자인 솔루션 파트너 및 물리설계",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/001043/20260513002283/11013.htm",
        "sourceDay": "2026-05-13"
      }
    ]
  },
  "117730": {
    "name": "티로보틱스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체·OLED 이송로봇",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "진공로봇·이송모듈 제조 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003310/20260515007587/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "자율주행 물류로봇",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "AGV·AMR 양산 및 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003310/20260515007587/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "스마트팩토리",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "2차전지 스마트 공장 물류 자동화 시스템",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003310/20260515007587/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "119850": {
    "name": "지엔씨에너지",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "비상 발전기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "비상·상용 발전기 사업",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/31/002409/20260331005335/11011.htm",
        "sourceDay": "2026-03-31"
      },
      {
        "label": "데이터센터 전력설비",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "데이터센터 발전설비 공급·시공",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/31/002409/20260331005335/11011.htm",
        "sourceDay": "2026-03-31"
      },
      {
        "label": "바이오가스 발전",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "바이오가스 발전사업 영위",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/31/002409/20260331005335/11011.htm",
        "sourceDay": "2026-03-31"
      }
    ]
  },
  "122640": {
    "name": "예스티",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 열·가압 장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "칠러·가압큐어·퍼니스 등 제조",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000197/20260514000341/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "디스플레이 장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "디스플레이 공정 장비 제조",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000197/20260514000341/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "반도체 공정 부품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "종속회사 히팅자켓 및 공정용 산업 블레이드",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000197/20260514000341/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "123410": {
    "name": "코리아에프티",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 연료계통 부품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "카본 캐니스터·플라스틱 필러넥 매출",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001193/20260319004938/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "자동차 의장 부품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "실내외 의장부품 매출",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001193/20260319004938/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "123840": {
    "name": "뉴온",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": false,
    "themes": [
      {
        "label": "건강기능식품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "건강식품 브랜드 운영",
        "source": "공식 브랜드 소개",
        "url": "https://www.nuon.kr/front/index.php",
        "sourceDay": null
      },
      {
        "label": "생활용품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "살림백서 브랜드",
        "source": "공식 브랜드 소개",
        "url": "https://www.nuon.kr/front/index.php",
        "sourceDay": null
      },
      {
        "label": "화장품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "피부백서 뷰티 브랜드",
        "source": "공식 브랜드 소개",
        "url": "https://www.nuon.kr/front/index.php",
        "sourceDay": null
      }
    ]
  },
  "126700": {
    "name": "하이비젼시스템",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "카메라모듈 검사장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "CCM 제조 및 검사장비 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003047/20260515006943/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "스마트부품 검사장비",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "스마트부품 제조·검사장비 고도화",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003047/20260515006943/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "130580": {
    "name": "나이스디앤비",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "기업신용정보",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "신용정보조사·수집·관리·제공 업무",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000935/20260514002060/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "기업정보 데이터베이스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기업정보 DB 제공 및 소프트웨어 업무",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000935/20260514002060/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "065440": {
    "name": "이루온",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "이동통신 핵심망 솔루션",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "핵심망 및 부가망 통신 솔루션 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/000657/20260318003304/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "스마트카드 발급 시스템",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "카드 발급·발송 시스템 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/000657/20260318003304/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "디지털 아카이브",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "디지털 아카이브 시스템 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/000657/20260318003304/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "066310": {
    "name": "큐에스아이",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 레이저 다이오드",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 레이저 다이오드 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/07/02/000427/20260702001074/11013.htm",
        "sourceDay": "2026-07-02"
      },
      {
        "label": "로봇·자동화 센서 부품",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "센서용 레이저 다이오드 적용처에 공장자동화·로봇 기재",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/07/02/000427/20260702001074/11013.htm",
        "sourceDay": "2026-07-02"
      }
    ]
  },
  "066590": {
    "name": "스모트로닉",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 구동계 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "디퍼렌셜 케이스, 변속기 지지 브래킷 매출 품목",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000865/20260515001849/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전동화 부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "인버터하우징 등 전동화 관련 정밀부품 사업 설명; 별도 매출 미확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000865/20260515001849/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "067000": {
    "name": "조이시티",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "모바일 게임",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "건쉽배틀 등 모바일 게임 목록",
        "source": "회사 공식 홈페이지",
        "url": "https://corp.joycity.com/ko/game",
        "sourceDay": null
      },
      {
        "label": "PC·콘솔 게임",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "프리스타일 시리즈 PC 및 콘솔 게임 목록",
        "source": "회사 공식 홈페이지",
        "url": "https://corp.joycity.com/ko/game",
        "sourceDay": null
      }
    ]
  },
  "067080": {
    "name": "대화제약",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "의약품·경피흡수제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "고형제·경피흡수제 생산 공장 및 파스 제제",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000901/20260515001919/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "경구용 항암제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "리포락셀액 중국 시판허가 및 국내 유방암 적응증 변경허가 공시",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000901/20260515001919/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "미용의료기기·화장품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "S&V Technologies 등 종속회사 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000901/20260515001919/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "067170": {
    "name": "오텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "냉난방·산업용 공조",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "오텍캐리어 등 종속회사 냉난방 및 철도·산업용 공조",
        "source": "KIND 주주총회 소집공고",
        "url": "https://kind.krx.co.kr/external/2026/04/30/001109/20260430002729/00591.htm",
        "sourceDay": "2026-04-30"
      },
      {
        "label": "냉동·냉장 설비",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "씨알케이 상업용 냉동·냉장 및 관련 설비 매출",
        "source": "KIND 주주총회 소집공고",
        "url": "https://kind.krx.co.kr/external/2026/04/30/001109/20260430002729/00591.htm",
        "sourceDay": "2026-04-30"
      }
    ]
  },
  "067730": {
    "name": "로지시스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전산장비 유지보수",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전산장비 유지보수 용역 및 장비 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000176/20260515000285/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "VAN 서비스 대행",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "VAN 서비스 대행 용역",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000176/20260515000285/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "068760": {
    "name": "셀트리온제약",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "케미컬의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "정제·캡슐형 의약품 생산 및 공급",
        "source": "회사 공식 홈페이지",
        "url": "https://www.celltrionph.com/ko-kr/aboutus/company",
        "sourceDay": null
      },
      {
        "label": "바이오의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "항체 바이오시밀러 국내 공급",
        "source": "회사 공식 홈페이지",
        "url": "https://www.celltrionph.com/ko-kr/aboutus/company",
        "sourceDay": null
      },
      {
        "label": "의약품 위탁생산",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "경구고형의약품 및 프리필드 주사제 CMO",
        "source": "회사 공식 홈페이지",
        "url": "https://www.celltrionph.com/ko-kr/aboutus/company",
        "sourceDay": null
      }
    ]
  },
  "069330": {
    "name": "유아이디",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "디스플레이 ITO 코팅 유리",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "ITO 코팅 유리 주문생산 판매",
        "source": "KIND 공모 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/04/29/000662/20260429001886/10401.htm",
        "sourceDay": "2026-04-29"
      },
      {
        "label": "디스플레이 유리 필터",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "GLASS 필터 제품 주문생산 판매",
        "source": "KIND 공모 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/04/29/000662/20260429001886/10401.htm",
        "sourceDay": "2026-04-29"
      }
    ]
  },
  "069410": {
    "name": "엔텔스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "통신 운영·과금 시스템",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "서비스 개통, 과금 수집, 게이트웨이 및 정산 소프트웨어",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003086/20260515007044/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "서비스 제공 플랫폼",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "콘텐츠 관리 및 사용자 인증 플랫폼",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003086/20260515007044/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "072020": {
    "name": "중앙백신",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "산업동물 백신",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "소·돼지·가금 등 축종별 백신 제품",
        "source": "공식 기업 제품 페이지",
        "url": "https://www.cavac.co.kr/kor/Products/Vaccines.html",
        "sourceDay": null
      },
      {
        "label": "반려동물 백신",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "개 및 고양이 백신 제품",
        "source": "공식 기업 제품 페이지",
        "url": "https://www.cavac.co.kr/kor/Products/Vaccines.html",
        "sourceDay": null
      }
    ]
  },
  "072950": {
    "name": "빛샘전자",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "LED 전광판·모듈",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "LED 모듈 제조 및 전광판 제조·설치",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000506/20260515001042/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "광통신 장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "광케이블 접속함체 및 정보통신망 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000506/20260515001042/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "방산용 케이블·하네스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "방산용 케이블 조립체 및 와이어링 하네스 제조",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000506/20260515001042/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "077970": {
    "name": "STX엔진",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "디젤엔진",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "민수 및 특수용 디젤엔진 제조",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000834/20260323003906/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "방산 전자통신",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "방산 전자통신 분야 제조업",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000834/20260323003906/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "078020": {
    "name": "LS증권",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "증권 위탁매매·중개",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "유가증권 위탁매매 및 중개 영업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001001/20260514002204/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "증권 인수·주선",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "증권 인수 및 모집·매출 주선 업무 인가",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001001/20260514002204/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "080010": {
    "name": "이상네트웍스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전시·컨벤션",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "용역사업 중 전시사업 운영",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001268/20260515002767/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "기업 결제·PG",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "기업PG 사업 운영",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001268/20260515002767/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "스테인리스 가공·유통",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "스테인리스 판재 유통 및 가공 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001268/20260515002767/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "082740": {
    "name": "한화엔진",
    "market": "KOSPI",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "선박 엔진",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "대형선박 추진 및 보조엔진 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001262/20260318005857/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "선박 배출가스 저감장치",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "SCR 설계·제조·판매·설치",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001262/20260318005857/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "엔진 부품·정비 서비스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "AM 주요 부품 판매 및 유상 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001262/20260318005857/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "디젤발전 엔진",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "발전용 엔진 및 주변기기 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001262/20260318005857/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "083450": {
    "name": "GST",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 스크러버",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "반도체·디스플레이 공정 배기가스 정화장비 제조",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001986/20260318009159/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "반도체 칠러",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "반도체·디스플레이 공정 온도조절장비 제조",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001986/20260318009159/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "083500": {
    "name": "에프엔에스테크",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "디스플레이 제조장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "주요 장비 매출 품목",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000032/20260513000053/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "반도체 CMP 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "CMP PAD 소재 매출 품목",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000032/20260513000053/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "HBM 공정 소재",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "2024년 HBM용 CMP PAD 납품 이력",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000032/20260513000053/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "OLED 마스크 세정",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "부품소재 매출 품목에 OLED MASK 세정 기재",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000032/20260513000053/11013.htm",
        "sourceDay": "2026-05-13"
      }
    ]
  },
  "084370": {
    "name": "유진테크",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 전공정 증착장비",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "LPCVD·Plasma·ALD 장비 제품 항목",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000821/20260513001831/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "반도체 소재·전구체",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "박막 증착용 전구체 매출 항목",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000821/20260513001831/11013.htm",
        "sourceDay": "2026-05-13"
      }
    ]
  },
  "084440": {
    "name": "유비온",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "에듀테크",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "코스모스 학습 플랫폼 서비스",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/02/19/000653/20260219002005/11013.htm",
        "sourceDay": "2026-02-19"
      },
      {
        "label": "성인·직무교육",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자격증·취업·재직자 교육서비스 운영",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/02/19/000653/20260219002005/11013.htm",
        "sourceDay": "2026-02-19"
      }
    ]
  },
  "084650": {
    "name": "랩지노믹스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "분자진단",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "분자진단 및 유전자검사 서비스 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000674/20260515001419/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "유전자 검사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "검사 서비스 매출 품목",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000674/20260515001419/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "체외진단 제품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "진단제품 매출 별도 기재",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000674/20260515001419/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "085620": {
    "name": "미래에셋생명",
    "market": "KOSPI",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "생명보험",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "보험서비스 수익 및 인보험 영업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003073/20260515007006/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "086040": {
    "name": "바이오톡스텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "비임상 CRO",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "비임상시험 용역 수주 및 수행",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003039/20260515006925/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "086280": {
    "name": "현대글로비스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-07",
    "datedEvidence": false,
    "themes": [
      {
        "label": "자동차 물류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "완성차 및 자동차부품 물류 서비스",
        "source": "현대자동차그룹 공식 계열사 소개",
        "url": "https://www.hyundaimotorgroup.com/ko/group/hyundai-glovis",
        "sourceDay": null
      },
      {
        "label": "해운",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "선대를 통한 해상 운송",
        "source": "현대자동차그룹 공식 계열사 소개",
        "url": "https://www.hyundaimotorgroup.com/ko/group/hyundai-glovis",
        "sourceDay": null
      },
      {
        "label": "중고차 유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "중고차 경매 플랫폼 운영",
        "source": "현대자동차그룹 공식 계열사 소개",
        "url": "https://www.hyundaimotorgroup.com/ko/group/hyundai-glovis",
        "sourceDay": null
      }
    ]
  },
  "088130": {
    "name": "동아엘텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "OLED 검사장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "OLED 검사기 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003278/20260515007516/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "OLED 제조장비",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "선익시스템 등 종속회사 OLED 제조장비 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003278/20260515007516/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "088800": {
    "name": "에이스테크",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "기지국 안테나",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "안테나류 제품 제조 판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/002589/20260323010932/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "통신 RF 필터",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "Filter류 제품 판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/002589/20260323010932/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "090460": {
    "name": "비에이치",
    "market": "KOSPI",
    "reviewedOn": "2026-12-07",
    "datedEvidence": false,
    "themes": [
      {
        "label": "FPCB",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "연성 인쇄회로기판 사업",
        "source": "공식 사업개요",
        "url": "https://www.bhe.co.kr/sub03/sub01.php",
        "sourceDay": null
      },
      {
        "label": "자동차 전장 부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "자동차 디스플레이·무선충전기 등 적용 분야 명시",
        "source": "공식 사업개요",
        "url": "https://www.bhe.co.kr/sub03/sub01.php",
        "sourceDay": null
      }
    ]
  },
  "092200": {
    "name": "디아이씨",
    "market": "KOSPI",
    "reviewedOn": "2026-12-07",
    "datedEvidence": false,
    "themes": [
      {
        "label": "자동차 변속기·기어",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차 변속기와 구동축·기어 주요 제품",
        "source": "KIND 회사개요",
        "url": "https://kind.krx.co.kr/corpdetail/totalinfo.do?isurCd=09220&kisComCd=388122&method=searchTotalInfo&repIsuCd=KR7092200005",
        "sourceDay": null
      },
      {
        "label": "산업기계 부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "농기계 및 산업기계 부품 제조",
        "source": "KIND 회사개요",
        "url": "https://kind.krx.co.kr/corpdetail/totalinfo.do?isurCd=09220&kisComCd=388122&method=searchTotalInfo&repIsuCd=KR7092200005",
        "sourceDay": null
      }
    ]
  },
  "092300": {
    "name": "현우산업",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 전장 PCB",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "텔레매틱스 BMS 등 자동차 전장 PCB 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/12/000176/20260512000364/11013.htm",
        "sourceDay": "2026-05-12"
      },
      {
        "label": "디스플레이 PCB",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "LCD TV 등 IT용 PCB 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/12/000176/20260512000364/11013.htm",
        "sourceDay": "2026-05-12"
      }
    ]
  },
  "093190": {
    "name": "빅솔론",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": true,
    "themes": [
      {
        "label": "산업용 프린터",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "POS·모바일·라벨 프린터 생산·판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000113/20260514000175/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "POS·키오스크 시스템",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "시스템 매출 항목 확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000113/20260514000175/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "094850": {
    "name": "참좋은여행",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "여행·관광",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "여행상품 판매 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000464/20260513001002/11013.htm",
        "sourceDay": "2026-05-13"
      }
    ]
  },
  "095570": {
    "name": "AJ네트웍스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "산업장비 렌탈",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "고소장비 등 장비 렌탈",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001287/20260515002805/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "물류 파렛트 렌탈",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "파렛트 렌탈",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001287/20260515002805/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "IT·OA기기 렌탈",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "OA기기 렌탈",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001287/20260515002805/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "099320": {
    "name": "쎄트렉아이",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-05",
    "datedEvidence": false,
    "themes": [
      {
        "label": "지구관측 위성",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "중소형 지구관측 위성 및 위성본체 제품",
        "source": "공식 기업 제품 페이지",
        "url": "https://www.satreci.com/kr/page/21",
        "sourceDay": null
      },
      {
        "label": "위성 전자광학 탑재체",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "위성영상용 정밀 광학 탑재체",
        "source": "공식 기업 제품 페이지",
        "url": "https://www.satreci.com/kr/page/21",
        "sourceDay": null
      },
      {
        "label": "위성 지상국 시스템",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "위성 운용 지상 시스템",
        "source": "공식 기업 제품 페이지",
        "url": "https://www.satreci.com/kr/page/21",
        "sourceDay": null
      }
    ]
  },
  "099430": {
    "name": "바이오플러스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "미용 의료기기·필러",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "히알루론산 기반 필러 제품 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000731/20260514001609/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "099750": {
    "name": "이지케어텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-07",
    "datedEvidence": true,
    "themes": [
      {
        "label": "병원정보시스템",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "종합의료정보시스템 구축 운영",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/06/17/000429/20260617001279/11011.htm",
        "sourceDay": "2026-06-17"
      },
      {
        "label": "클라우드 의료정보",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "클라우드 병원정보시스템 구축 사업 수행",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/06/17/000429/20260617001279/11011.htm",
        "sourceDay": "2026-06-17"
      }
    ]
  }
};
const E01_FROZEN_BATCH006_REFERENCES:Readonly<Record<string,ReviewedRow>>={
  "137940": {
    "name": "넥스트아이",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "머신비전 검사장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "외관 검사장비 제조·판매",
        "source": "KIND 정정 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/07/03/000708/20260703001653/11011.htm",
        "sourceDay": "2026-07-03"
      },
      {
        "label": "산업용 스마트카메라",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "실로닉스의 영상처리 하드웨어 및 스마트카메라 제조·판매",
        "source": "KIND 정정 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/07/03/000708/20260703001653/11011.htm",
        "sourceDay": "2026-07-03"
      },
      {
        "label": "화장품 유통",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 사업부문 내 화장품 도소매 및 유통",
        "source": "KIND 정정 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/07/03/000708/20260703001653/11011.htm",
        "sourceDay": "2026-07-03"
      }
    ]
  },
  "143240": {
    "name": "사람인",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "채용 플랫폼",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "구인구직 매칭 기반 커리어 플랫폼",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/13/002157/20260313005253/11011.htm",
        "sourceDay": "2026-03-13"
      },
      {
        "label": "채용 컨설팅",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "기업·공공기관 채용 절차 지원",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/13/002157/20260313005253/11011.htm",
        "sourceDay": "2026-03-13"
      },
      {
        "label": "인력 아웃소싱",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "기업 인력 파견 서비스",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/13/002157/20260313005253/11011.htm",
        "sourceDay": "2026-03-13"
      }
    ]
  },
  "168360": {
    "name": "펨트론",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "SMT 검사장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PCB 납 도포 및 실장부품 3D 검사장비",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/20/000553/20260320002147/11011.htm",
        "sourceDay": "2026-03-20"
      },
      {
        "label": "반도체 검사장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "반도체 및 FC-BGA 기판 검사장비 제조·판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/20/000553/20260320002147/11011.htm",
        "sourceDay": "2026-03-20"
      },
      {
        "label": "이차전지 검사장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "주요 제품군에 이차전지 공정 검사장비 포함",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/20/000553/20260320002147/11011.htm",
        "sourceDay": "2026-03-20"
      }
    ]
  },
  "170900": {
    "name": "동아에스티",
    "market": "KOSPI",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전문의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자체 개발 및 기타 전문의약품 생산·판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001881/20260318008606/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "당뇨병 치료제",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "상용 전문의약품 슈가논 제조·판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001881/20260318008606/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "170920": {
    "name": "엘티씨",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "디스플레이 공정 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "TFT 공정용 PR 박리액 및 세정액 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000838/20260514001848/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "반도체 습식 화학재료",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "범프 박리액 및 종속회사 메모리 반도체 세정액·식각액 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000838/20260514001848/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "반도체 케미컬 공급장치",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "엘티씨에이엠의 CCSS 국내외 납품",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000838/20260514001848/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "178320": {
    "name": "서진시스템",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "ESS 장비",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "에너지저장장치 장비 제조·공급",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2025/03/19/001327/20250319005745/11011.htm",
        "sourceDay": "2025-03-19"
      },
      {
        "label": "반도체 장비 부품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "반도체 장비 사업부문 제품 제조",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2025/03/19/001327/20250319005745/11011.htm",
        "sourceDay": "2025-03-19"
      },
      {
        "label": "전기차·배터리 부품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "전기차 및 배터리 부품 사업",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2025/03/19/001327/20250319005745/11011.htm",
        "sourceDay": "2025-03-19"
      },
      {
        "label": "통신 장비",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "통신 장비 제품 제조·공급",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2025/03/19/001327/20250319005745/11011.htm",
        "sourceDay": "2025-03-19"
      }
    ]
  },
  "185750": {
    "name": "종근당",
    "market": "KOSPI",
    "reviewedOn": "2026-12-08",
    "datedEvidence": false,
    "themes": [
      {
        "label": "전문의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "고혈압·고지혈증·당뇨 치료제 판매",
        "source": "공식 기업 홈페이지",
        "url": "https://www.ckdpharm.com/company/summary_biz.do",
        "sourceDay": null
      },
      {
        "label": "일반의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "진통제·소화제 등 일반의약품 판매",
        "source": "공식 기업 홈페이지",
        "url": "https://www.ckdpharm.com/company/summary_biz.do",
        "sourceDay": null
      },
      {
        "label": "항암제",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "캄토벨 등 전문 항암제 제품 보유",
        "source": "공식 기업 홈페이지",
        "url": "https://www.ckdpharm.com/company/summary_biz.do",
        "sourceDay": null
      }
    ]
  },
  "188040": {
    "name": "바이오포트",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "가공식품·스낵",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "상장 공시 주요 제품에 오징어튀김 등 스낵 명시",
        "source": "KIND 합병상장 공시",
        "url": "https://kind.krx.co.kr/external/2025/05/14/000534/20250514001166/70980.htm",
        "sourceDay": "2025-05-14"
      },
      {
        "label": "음료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "상장 공시 주요 제품에 유자생강차 등 음료 명시",
        "source": "KIND 합병상장 공시",
        "url": "https://kind.krx.co.kr/external/2025/05/14/000534/20250514001166/70980.htm",
        "sourceDay": "2025-05-14"
      }
    ]
  },
  "189330": {
    "name": "씨이랩",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "GPU 인프라 운영",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "AstraGo GPU 관리 솔루션 및 GPU 공급 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000888/20260513001970/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "AI 영상분석",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "XAIVA·VidiGo 제품 및 영상분석 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000888/20260513001970/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "디지털 트윈",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "X-GEN 합성데이터 및 디지털트윈 구축 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000888/20260513001970/11013.htm",
        "sourceDay": "2026-05-13"
      }
    ]
  },
  "191420": {
    "name": "테고사이언스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "세포치료제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "허가된 세포치료제 제조 및 판매",
        "source": "KIND 정정 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/06/25/000261/20260625000584/11011.htm",
        "sourceDay": "2026-06-25"
      },
      {
        "label": "3차원 배양피부",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "배양피부 판매 및 동물대체시험 위탁연구",
        "source": "KIND 정정 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/06/25/000261/20260625000584/11011.htm",
        "sourceDay": "2026-06-25"
      },
      {
        "label": "세포치료제 위탁생산",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "세포치료제 개발 컨설팅·위탁생산·품질관리 서비스",
        "source": "KIND 정정 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/06/25/000261/20260625000584/11011.htm",
        "sourceDay": "2026-06-25"
      }
    ]
  },
  "192410": {
    "name": "오늘이엔엠",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "이동통신 안테나",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기지국·인빌딩 안테나 제조 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002774/20260515006316/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "물류로봇·AMR",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "실내 자율주행 물류로봇 제조 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002774/20260515006316/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "로봇 액추에이터",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "스마트 액추에이터 제조 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002774/20260515006316/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "194370": {
    "name": "제이에스코퍼레이션",
    "market": "KOSPI",
    "reviewedOn": "2026-12-08",
    "datedEvidence": false,
    "themes": [
      {
        "label": "핸드백 제조",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "해외 고객사 대상 패션 핸드백 제조 공급",
        "source": "공식 기업 홈페이지",
        "url": "https://www.jskor.com/business/outline",
        "sourceDay": null
      }
    ]
  },
  "198440": {
    "name": "강동씨앤엘",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "시멘트",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "건축·토목용 시멘트 생산 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000730/20260515001560/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "골프장·콘도",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "레저 보고부문에서 골프장과 콘도 운영 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000730/20260515001560/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "198940": {
    "name": "한주라이트메탈",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전기차 경량 부품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "알루미늄 모터하우징·배터리케이스 및 경량 부품 생산 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003242/20260515007426/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "자동차 알루미늄 주조",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "너클·서브프레임·엔진 등 알루미늄 부품 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003242/20260515007426/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "선박 부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "알루미늄 선박 부품 생산 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003242/20260515007426/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "200350": {
    "name": "스튜디오쏠쏠",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": false,
    "themes": [
      {
        "label": "드라마 제작",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 작품 목록에서 방송사 드라마 제작 실적 확인",
        "source": "공식 기업 홈페이지",
        "url": "https://www.artiststudio.co.kr/",
        "sourceDay": null
      }
    ]
  },
  "200710": {
    "name": "에이디테크놀로지",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "시스템반도체 설계",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "고객 맞춤형 SoC 설계 솔루션",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003342/20260515007664/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "파운드리 디자인하우스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "삼성 파운드리 설계 협력 파트너 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003342/20260515007664/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "반도체 설계 IP",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "파운데이션 IP 및 SRAM 라이브러리 개발 솔루션",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003342/20260515007664/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "204270": {
    "name": "제이앤티씨",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "스마트폰 커버글라스",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "강화유리 부문 커버글라스 제조 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003277/20260515007513/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전자기기 커넥터",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "방수형 C타입 등 커넥터 생산 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003277/20260515007513/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "자동차 강화유리",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "차량용 강화글라스 생산제품 및 판매경로 명시",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003277/20260515007513/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "212560": {
    "name": "네오오토",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 변속기 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "변속기용 피니언 기어와 정밀 기어류 생산 납품",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002319/20260515005198/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "자동차 동력전달 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "디퍼런셜 어셈블리 및 감속기 등 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002319/20260515005198/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "214270": {
    "name": "FSN",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "디지털 광고·마케팅",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "광고 대행·매체 운영·애드네트워크 서비스",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000383/20260514000837/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "D2C 커머스",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "연결 브랜드 및 플랫폼 부문 직접판매 커머스 운영",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000383/20260514000837/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "광고 AI 자동화",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "레코벨의 검색광고 자동화 솔루션 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000383/20260514000837/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "215090": {
    "name": "솔디펜스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "방산 전자부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "방산 전자장치 부품 제조 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002786/20260515006343/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "항공전자",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "항공전자 장비 부품 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002786/20260515006343/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "발전소 제어부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "민수 발전소 제어부품 양산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002786/20260515006343/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "215600": {
    "name": "신라젠",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "면역항암제 연구개발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "유전자 재조합 항암바이러스 기반 치료제 연구개발",
        "source": "KIND 반기보고서",
        "url": "https://kind.krx.co.kr/external/2025/08/14/002299/20250814007011/11012.htm",
        "sourceDay": "2025-08-14"
      },
      {
        "label": "항암 신약 임상연구",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "항암 후보물질 임상시험 연구개발",
        "source": "KIND 반기보고서",
        "url": "https://kind.krx.co.kr/external/2025/08/14/002299/20250814007011/11012.htm",
        "sourceDay": "2025-08-14"
      }
    ]
  },
  "219420": {
    "name": "링크제니시스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 생산 자동화 SW",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "반도체·디스플레이 생산설비 통신 표준 소프트웨어 개발 판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/13/000251/20260313000756/11011.htm",
        "sourceDay": "2026-03-13"
      },
      {
        "label": "시스템 검증 자동화",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "소프트웨어 기능 검증 자동화 사업",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/13/000251/20260313000756/11011.htm",
        "sourceDay": "2026-03-13"
      }
    ]
  },
  "223250": {
    "name": "드림씨아이에스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "임상시험수탁 CRO",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "제약·바이오 임상시험 대행 용역 매출",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/002505/20260323010515/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "의료 인허가 컨설팅",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 의료·인허가 컨설팅 용역 매출과 수주",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/23/002505/20260323010515/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "226320": {
    "name": "잇츠한불",
    "market": "KOSPI",
    "reviewedOn": "2026-12-08",
    "datedEvidence": false,
    "themes": [
      {
        "label": "화장품",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "잇츠스킨 및 ICS 등 피부관리 화장품 브랜드 운영",
        "source": "공식 기업 홈페이지",
        "url": "https://itshanbul.com/",
        "sourceDay": null
      },
      {
        "label": "더마코스메틱",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "아토팜과 딕셔니스트 등 피부관리 브랜드 공식 소개",
        "source": "공식 기업 홈페이지",
        "url": "https://itshanbul.com/",
        "sourceDay": null
      }
    ]
  },
  "228340": {
    "name": "동양파일",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-08",
    "datedEvidence": true,
    "themes": [
      {
        "label": "PHC 콘크리트파일",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "건설 기초자재 PHC파일 제조 판매 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000989/20260515002126/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "234690": {
    "name": "녹십자웰빙",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "영양 주사제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "라이넥·아르기닌·비타민 주사제 매출 확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002619/20260515005940/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "건강기능식품",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "건강기능식품 제품 매출 및 분할법인 사업 확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002619/20260515005940/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "236810": {
    "name": "엔비티",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "리워드 광고",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "애디슨 오퍼월 보상형 모바일 광고 서비스 운영",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001812/20260515004032/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "앱테크",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "캐시슬라이드 등 이용자 포인트 서비스 운영",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001812/20260515004032/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "포인트 쇼핑",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "칩스 경유쇼핑 포인트 적립 서비스 운영",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001812/20260515004032/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "241840": {
    "name": "에이스토리",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "콘텐츠 제작·유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "방송사·OTT 대상 콘텐츠 제작 및 공급",
        "source": "KIND 반기보고서",
        "url": "https://kind.krx.co.kr/external/2025/08/14/002283/20250814006959/11012.htm",
        "sourceDay": "2025-08-14"
      },
      {
        "label": "콘텐츠 IP",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "해외판권 및 방영·전송권 등 지적재산권 판매 수익",
        "source": "KIND 반기보고서",
        "url": "https://kind.krx.co.kr/external/2025/08/14/002283/20250814006959/11012.htm",
        "sourceDay": "2025-08-14"
      },
      {
        "label": "배우 매니지먼트",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "종속회사 매니지먼트 사업 영위",
        "source": "KIND 반기보고서",
        "url": "https://kind.krx.co.kr/external/2025/08/14/002283/20250814006959/11012.htm",
        "sourceDay": "2025-08-14"
      }
    ]
  },
  "244920": {
    "name": "에이플러스에셋",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "보험대리점",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "생명·손해보험 대리 및 중개 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001587/20260515003503/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "바이오 의료기기",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "연결 나노엔텍 생명과학 및 의료기기 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001587/20260515003503/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "상조 서비스",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "연결 에이플러스라이프 의전행사 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001587/20260515003503/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "부동산 중개",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "연결 부동산 중개 사업 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001587/20260515003503/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "대출 중개",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "연결 에이플러스모기지 대출판매 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001587/20260515003503/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "248070": {
    "name": "솔루엠",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전자 가격표시기 ESL",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "ICT 사업 ESL 제품 생산 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001430/20260514003109/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "전원공급 모듈",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "전자부품 사업 SMPS·어댑터 등 파워모듈 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001430/20260514003109/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "IoT 기기",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "ICT 부문의 IoT 제품 생산 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001430/20260514003109/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "251370": {
    "name": "와이엠티",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "PCB 화학소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PCB 제조사에 전자 화학소재 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003441/20260515007870/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "252990": {
    "name": "샘씨엔에스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 테스트 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "프로브카드용 세라믹 STF 제조 납품",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000756/20260515001608/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "세라믹 기판",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "웨이퍼 테스트 전기신호 전달용 세라믹 STF 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000756/20260515001608/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "258610": {
    "name": "케일럼",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "플랜트 기자재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "열수기화기·응축기·배관 등 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000508/20260515001046/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "항공기 부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "항공 부품 제조 사업 매출 확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000508/20260515001046/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "스마트 키즈폰",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "키위플러스 스마트커넥티비티 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000508/20260515001046/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "260930": {
    "name": "씨티케이",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "화장품 턴키 플랫폼",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기획부터 생산 파트너 연계·패키징·물류 지원",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003184/20260515007273/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "화장품 용기",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "해외 브랜드 대상 화장품 용기 공급 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003184/20260515007273/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "260970": {
    "name": "에스앤디",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "조미식품 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "혼합조미료 및 식품첨가물 매출",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/16/001591/20260316004830/11011.htm",
        "sourceDay": "2026-03-16"
      },
      {
        "label": "건강기능식품 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "감태·미강 추출물 등 기능성 소재 매출",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/16/001591/20260316004830/11011.htm",
        "sourceDay": "2026-03-16"
      }
    ]
  },
  "263690": {
    "name": "디알젬",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "디지털 X선 장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "디지털 및 이동형 진단 엑스선 촬영장치 제조 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000198/20260514000344/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "의료영상 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "엑스선 제너레이터 등 핵심 부품 제조 판매",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000198/20260514000344/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "264660": {
    "name": "씨앤지하이테크",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 화학약품 공급장치",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "정밀 화학약품 혼합·공급 장치와 CCSS 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002722/20260515006191/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "현상액 처리 장치",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "현상액 혼합 및 TMAH 재생 장치 OEM 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002722/20260515006191/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "265560": {
    "name": "영화테크",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차 정션박스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차 OEM 스마트정션박스 양산 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000854/20260515001819/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전기차 전력변환 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "컨버터·PDU·OBC 등 전력변환 부품 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000854/20260515001819/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "수소차 전장부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "연료전지용 DC-DC 컨버터 등 제품 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000854/20260515001819/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "265740": {
    "name": "엔에프씨",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "화장품 원료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "소재 및 원료 상품 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000483/20260513001063/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "화장품 ODM·OEM",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "화장품 완제품 생산 공급 및 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000483/20260513001063/11013.htm",
        "sourceDay": "2026-05-13"
      }
    ]
  },
  "270660": {
    "name": "에브리봇",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "로봇청소기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "물걸레·흡입·창문·침구 청소 로봇 출시 및 제품군 확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002538/20260515005749/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "281740": {
    "name": "레이크머티리얼즈",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 전구체 소재",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "반도체용 초고순도 유기금속 소재 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002927/20260515006689/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "태양광 소재",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "Solar용 유기금속 소재 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002927/20260515006689/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "LED 소재",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "LED용 유기금속 소재 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002927/20260515006689/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "석유화학 촉매",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "메탈로센 촉매 소재 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002927/20260515006689/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "285490": {
    "name": "노바텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "희토류 영구자석",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "네오디뮴 자석 기반 제품 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001569/20260515003445/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "스마트기기 자석부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "스마트폰·태블릿용 자석 설계 및 솔루션",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001569/20260515003445/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "290270": {
    "name": "휴네시온",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "망연계 보안",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "i-oneNet 망연계·파일 전송 보안 솔루션 공급",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002375/20260515005345/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "네트워크 접근제어",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "i-oneNAC 등 네트워크 인증 및 접근 통제 솔루션",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002375/20260515005345/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "클라우드 보안",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "클라우드 망연계 및 계정관리 제품 제공",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002375/20260515005345/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "295310": {
    "name": "에이치브이엠",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "첨단 특수금속",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "Fe·Ni·Cu계 첨단 합금 제품 개발·생산·판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/20/001681/20260320005875/11011.htm",
        "sourceDay": "2026-03-20"
      },
      {
        "label": "우주항공 금속소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "우주·항공·방위 산업 적용 합금 제품 판매",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/20/001681/20260320005875/11011.htm",
        "sourceDay": "2026-03-20"
      },
      {
        "label": "반도체 고순도 금속",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "반도체 및 전기전자 산업 적용 금속 제품 공급",
        "source": "KIND 사업보고서",
        "url": "https://kind.krx.co.kr/external/2026/03/20/001681/20260320005875/11011.htm",
        "sourceDay": "2026-03-20"
      }
    ]
  },
  "297890": {
    "name": "HB솔루션",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "디스플레이 제조장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "디스플레이 도포·검사·조립 장비 사업",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001674/20260515003704/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "반도체 웨이퍼 검사장비",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "Nano-Meis 웨이퍼 검사 장비 납품 실적 확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001674/20260515003704/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "298050": {
    "name": "HS효성첨단소재",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "타이어코드",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "타이어코드지·스틸코드 등 산업자재 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/18/000937/20260518002050/11013.htm",
        "sourceDay": "2026-05-18"
      },
      {
        "label": "자동차 에어백 소재",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "에어백 원단 및 쿠션 제품 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/18/000937/20260518002050/11013.htm",
        "sourceDay": "2026-05-18"
      },
      {
        "label": "탄소섬유",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "산업자재 사업 탄소섬유 제품 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/18/000937/20260518002050/11013.htm",
        "sourceDay": "2026-05-18"
      },
      {
        "label": "스판덱스 원사",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "종속기업 스판덱스 및 폴리에스터 원사 생산",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/18/000937/20260518002050/11013.htm",
        "sourceDay": "2026-05-18"
      }
    ]
  },
  "301300": {
    "name": "바이브컴퍼니",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "기업용 AI 솔루션",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "VAIV Agent·Search·KMS 등 AI 솔루션 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000295/20260513000534/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "소셜 빅데이터 분석",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "Sometrend 데이터 분석 및 모니터링 서비스 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000295/20260513000534/11013.htm",
        "sourceDay": "2026-05-13"
      },
      {
        "label": "AI 데이터 플랫폼",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "AI 기반 플랫폼 SI 및 운영 서비스 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/13/000295/20260513000534/11013.htm",
        "sourceDay": "2026-05-13"
      }
    ]
  },
  "307280": {
    "name": "원바이오젠",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "창상피복재",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "폴리우레탄 폼 및 하이드로콜로이드 드레싱 매출",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/12/000307/20260512000666/11013.htm",
        "sourceDay": "2026-05-12"
      },
      {
        "label": "화장품",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 화장품 사업 매출 확인",
        "source": "KIND 분기보고서",
        "url": "https://kind.krx.co.kr/external/2026/05/12/000307/20260512000666/11013.htm",
        "sourceDay": "2026-05-12"
      }
    ]
  },
  "308430": {
    "name": "셀비온",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "방사성의약품 연구개발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PSMA 표적 치료용 방사성의약품 임상 연구 수행",
        "source": "KIND 주주총회소집공고",
        "url": "https://kind.krx.co.kr/external/2026/02/27/001357/20260227002977/00591.htm",
        "sourceDay": "2026-02-27"
      }
    ]
  }
};
const E01_FROZEN_BATCH007_REFERENCES:Readonly<Record<string,ReviewedRow>>={
  "314140": {
    "name": "알피바이오",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "연질캡슐",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "연질캡슐 제형 기반 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001322/20260515002888/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "의약품 OEM·ODM",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "제약사 제품 개발 및 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001322/20260515002888/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "건강기능식품 OEM·ODM",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "건강기능식품 기업 제품 개발 및 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001322/20260515002888/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "318000": {
    "name": "KBG",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "실리콘 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "실란 모노머 폴리머 레진 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/000765/20260320003003/11011.htm",
        "sourceDay": "2026-03-20"
      },
      {
        "label": "실리카 에어로젤",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "연결종속회사 단열 소재 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/000765/20260320003003/11011.htm",
        "sourceDay": "2026-03-20"
      }
    ]
  },
  "318060": {
    "name": "그래피",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "3D프린팅 치아교정장치",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 제품 페이지 판매처 그래피 명시, 3D 프린팅 제조 의료기기",
        "source": "기업 공식 제품 페이지",
        "url": "https://graphy3d.com/",
        "sourceDay": null
      },
      {
        "label": "형상기억 투명교정장치",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "형상기억 디지털 교정 제품 판매처 명시",
        "source": "기업 공식 제품 페이지",
        "url": "https://graphy3d.com/",
        "sourceDay": null
      }
    ]
  },
  "321820": {
    "name": "아티스트컴퍼니",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "연예 매니지먼트",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "아티스트 발굴 육성 및 관리",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001600/20260515003527/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "콘텐츠 제작·배급",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "영상 및 방송 프로그램 제작 배급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001600/20260515003527/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "애드테크",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "온라인 모바일 광고 플랫폼",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001600/20260515003527/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "콘텐츠 IP 커머스",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "IP 기반 상품 및 브랜드 개발",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001600/20260515003527/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "322000": {
    "name": "HD현대에너지솔루션",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "태양광 모듈",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "태양광 셀 및 모듈 생산과 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002344/20260515005262/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "태양광 인버터",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "인버터 매출 실적",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002344/20260515005262/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "태양광 발전소 관리",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "시스템 설치 및 발전소 관리 용역 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002344/20260515005262/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "322180": {
    "name": "LS티라유텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "스마트팩토리",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "제조 솔루션 납품 구축 운영",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000515/20260515001063/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "MES·SCM",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "생산 및 공급망 관리 솔루션",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000515/20260515001063/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "공장 물류 자동화",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공장 물류 및 설비 자동화 솔루션",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000515/20260515001063/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "330350": {
    "name": "위더스제약",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전문의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "완제의약품 생산 및 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000229/20260515000391/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "순환기계 의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "고혈압 및 고지혈증 치료제 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000229/20260515000391/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "의약품 CMO",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "주요 품목 위탁생산 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000229/20260515000391/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "330730": {
    "name": "스톤브릿지벤처스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "벤처캐피탈",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "벤처투자조합 결성 운영 투자",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/11/000439/20260511001144/11013.htm",
        "sourceDay": "2026-05-11"
      },
      {
        "label": "사모펀드 운용",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PEF 결성을 통한 중소벤처기업 투자",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/11/000439/20260511001144/11013.htm",
        "sourceDay": "2026-05-11"
      }
    ]
  },
  "330860": {
    "name": "네패스아크",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "시스템반도체 테스트",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "시스템반도체 후공정 테스트 솔루션",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002309/20260515005166/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전력반도체 테스트",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PMIC 테스트 솔루션",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002309/20260515005166/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "디스플레이 구동칩 테스트",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "DDI 테스트 솔루션",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002309/20260515005166/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "336060": {
    "name": "웨이버스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "공간정보 GIS",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공간정보 플랫폼 및 SI SM 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/000607/20260318003093/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "전자정부",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "공공 공간정보 및 전자정부 지원 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/000607/20260318003093/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "336570": {
    "name": "원텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "미용 의료기기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "피부미용 기기 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/20/000319/20260520001079/11013.htm",
        "sourceDay": "2026-05-20"
      },
      {
        "label": "고주파·레이저 의료기기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "올리지오 및 피코케어 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/20/000319/20260520001079/11013.htm",
        "sourceDay": "2026-05-20"
      },
      {
        "label": "수술용 의료기기",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "써지컬 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/20/000319/20260520001079/11013.htm",
        "sourceDay": "2026-05-20"
      }
    ]
  },
  "347740": {
    "name": "피엔케이피부임상연구센타",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "화장품 인체적용시험",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "화장품 안전성 기능성 효능 시험",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/002216/20260323009239/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "미용기기 효능시험",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "미용기기 및 피부 적용 제품 시험",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/002216/20260323009239/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "347850": {
    "name": "디앤디파마텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "GLP-1 비만 치료제 연구개발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "경구용 펩타이드 후보 북미 임상 1상",
        "source": "기업 공식 제품 페이지",
        "url": "https://www.ddpharmatech.com/m21.php",
        "sourceDay": null
      },
      {
        "label": "MASH 치료제 연구개발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "DD01 미국 임상 2상 완료",
        "source": "기업 공식 제품 페이지",
        "url": "https://www.ddpharmatech.com/m21.php",
        "sourceDay": null
      },
      {
        "label": "퇴행성 뇌질환 연구개발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "NLY01 파킨슨 임상 2상 및 다발성경화증 연구",
        "source": "기업 공식 제품 페이지",
        "url": "https://www.ddpharmatech.com/m21.php",
        "sourceDay": null
      }
    ]
  },
  "352820": {
    "name": "하이브",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "K팝 엔터테인먼트",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "레이블 아티스트 육성 음악 제작",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002137/20260515004746/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "공연·음반",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "공연 기획 및 음반 음원 유통",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002137/20260515004746/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "아티스트 IP 콘텐츠",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "MD 및 아티스트 기반 콘텐츠 개발 유통",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002137/20260515004746/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "356890": {
    "name": "싸이버원",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "정보보안",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "보안관제 및 보안 솔루션 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003354/20260515007689/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "보안컨설팅",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "보안 컨설팅 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003354/20260515007689/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "357580": {
    "name": "아모센스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "무선충전 차폐시트",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "무선충전 안테나 자기장 차폐 제품",
        "source": "기업 공식 제품 페이지",
        "url": "https://amosense.co.kr/business/pro3-1/",
        "sourceDay": null
      },
      {
        "label": "NFC 차폐소재",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "NFC 안테나용 차폐시트",
        "source": "기업 공식 제품 페이지",
        "url": "https://amosense.co.kr/business/pro3-1/",
        "sourceDay": null
      }
    ]
  },
  "358570": {
    "name": "지아이이노베이션",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "면역항암제 연구개발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "GI-101 후보 기술이전 및 공동임상",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001484/20260515003243/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "알레르기 치료제 연구개발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "GI-301 개발 및 기술이전",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001484/20260515003243/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "360070": {
    "name": "탑머티리얼",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "이차전지 생산라인 엔지니어링",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "생산라인 장비 공급 설치 턴키 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000808/20260515001719/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "이차전지 전극소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전극소재 제조 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000808/20260515001719/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "377300": {
    "name": "카카오페이",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "간편결제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "온라인 오프라인 결제 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001075/20260514002342/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "증권 플랫폼",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "카카오페이증권 금융업 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001075/20260514002342/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "디지털 보험",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "카카오페이손해보험 금융업 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001075/20260514002342/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "388720": {
    "name": "유일로보틱스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "산업용 로봇",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "직교 다관절 협동로봇 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001950/20260515004318/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "공장 자동화",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동화 시스템 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001950/20260515004318/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "스마트팩토리",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "Link Factory 4.0 솔루션 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001950/20260515004318/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "389260": {
    "name": "대명에너지",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "풍력발전",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 풍력발전 사업 분야 및 국내 사업 경험 명시",
        "source": "기업 공식 제품 페이지",
        "url": "https://www.daemyoung-eng.com/child/sub/about/wind",
        "sourceDay": null
      }
    ]
  },
  "389500": {
    "name": "에스비비테크",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "정밀 감속기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "ROBO DRIVE 감속기 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000888/20260323004102/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "정밀 베어링",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "ROBO BEARING 및 HYBRID BEARING 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000888/20260323004102/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "389650": {
    "name": "넥스트바이오메디컬",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "내시경 지혈재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "Nexpowder 제품 국내외 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/06/000370/20260306000920/00591.htm",
        "sourceDay": "2026-03-06"
      },
      {
        "label": "혈관색전 치료재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "Nexsphere 제품 한국 유럽 허가 및 시판후 임상",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/06/000370/20260306000920/00591.htm",
        "sourceDay": "2026-03-06"
      }
    ]
  },
  "389680": {
    "name": "유디엠텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "스마트팩토리 소프트웨어",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "제조데이터 생산 품질 설비 모니터링 플랫폼",
        "source": "기업 공식 제품 페이지",
        "url": "https://www.udmtek.com/kor/platform",
        "sourceDay": null
      },
      {
        "label": "AI 예지보전",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PLC 센서 데이터 분석 및 고장 징후 감지 기능",
        "source": "기업 공식 제품 페이지",
        "url": "https://www.udmtek.com/kor/platform",
        "sourceDay": null
      }
    ]
  },
  "397030": {
    "name": "에이프릴바이오",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "항체치료제 연구개발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "인간항체 라이브러리 기반 후보 연구",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001306/20260515002854/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "지속형 단백질 의약품 연구개발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "SAFA 반감기 증대 플랫폼 기반 파이프라인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001306/20260515002854/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "403490": {
    "name": "우듬지팜",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "스마트팜",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "스마트팜 구축 컨설팅 및 직접 재배 운영",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003229/20260515007379/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "스테비아 토마토",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "스테비아 토마토 생산 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003229/20260515007379/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "농산물 유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "직접 및 계약재배 작물 유통 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003229/20260515007379/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "411080": {
    "name": "샌즈랩",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "사이버 위협 인텔리전스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "CTI 고객 제공 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001403/20260514003060/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "AI 정보보안",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "AI 빅데이터 기반 악성코드 자동 분석 및 대응",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001403/20260514003060/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "413640": {
    "name": "비아이매트릭스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "BI 데이터 분석",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기업 의사결정 지원 BI 솔루션",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001153/20260515002492/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "기업용 AI 분석",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "빅데이터 처리와 AI 모델링 예측 분석 솔루션 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001153/20260515002492/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "417860": {
    "name": "오브젠",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "기업용 AI",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "AI 모델 구축과 업무 자동화 프로젝트",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002892/20260515006584/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "AI 마케팅",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "금융 마케팅 및 유통 고객 분석 자동화",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002892/20260515006584/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "MLOps",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "AI 모델 통합관리 및 자체 MLOps 솔루션",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002892/20260515006584/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "418420": {
    "name": "라온텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "XR 마이크로디스플레이",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "AR VR MR 스마트안경용 마이크로디스플레이 설계 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002392/20260318011164/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "디스플레이 SoC",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "마이크로디스플레이 관련 시스템반도체 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002392/20260318011164/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "모바일TV 반도체",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "모바일TV SoC 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002392/20260318011164/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "424960": {
    "name": "스마트레이더시스템",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "레이더 센서",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "특수차량과 건설중장비용 레이더 모듈 및 완제품 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001154/20260514002526/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "439090": {
    "name": "마녀공장",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "화장품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "클렌징 오일과 에센스 앰플 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002273/20260515005070/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "443060": {
    "name": "HD현대마린솔루션",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "선박 유지보수",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "HD현대 연결 공시에서 해당 법인의 선박 엔진 유지보수 사업 확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/05/15/002863/20250515006712/11013.htm",
        "sourceDay": "2025-05-15"
      },
      {
        "label": "친환경 선박 개조",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "환경 규제 대응 선박 개조 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/05/15/002863/20250515006712/11013.htm",
        "sourceDay": "2025-05-15"
      },
      {
        "label": "스마트십",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "선박 자동화 및 전동화 솔루션 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/05/15/002863/20250515006712/11013.htm",
        "sourceDay": "2025-05-15"
      }
    ]
  },
  "443250": {
    "name": "레뷰코퍼레이션",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "인플루언서 마케팅",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "레뷰 플랫폼 기반 모집 매칭 캠페인 운영",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002121/20260515004704/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "숏폼 콘텐츠",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "숏폼 콘텐츠 서비스 운영",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002121/20260515004704/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "443670": {
    "name": "에스피소프트",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "기업용 소프트웨어",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "MS 소프트웨어 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000164/20260515000266/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "클라우드 DaaS",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "가상 데스크톱 구독 서비스 제공",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000164/20260515000266/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "445180": {
    "name": "퓨릿",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 공정 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "반도체용 케미컬 매출 확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000169/20260514000283/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "디스플레이 소재",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "디스플레이용 케미컬 매출 확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000169/20260514000283/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "450950": {
    "name": "아스테라시스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "미용 의료기기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "2025년 2분기 IR에 HIFU 및 모노폴라 RF 의료기기 주요사업 명시",
        "source": "KIND 기업 IR 2025년 2분기 자료",
        "url": "https://kind.krx.co.kr/external/dst/irReference/17201/2Q2025_%EC%95%84%EC%8A%A4%ED%85%8C%EB%9D%BC%EC%8B%9C%EC%8A%A4%20%EC%8B%A4%EC%A0%81%EB%B0%9C%ED%91%9C.pdf#page=9",
        "sourceDay": null
      }
    ]
  },
  "455900": {
    "name": "엔젤로보틱스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "웨어러블 로봇",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "산업 안전용 허리 보조 웨어러블 슈트 제품 제공",
        "source": "기업 공식 제품 페이지",
        "url": "https://www.angel-robotics.com/ko/products/angel-gear/brand",
        "sourceDay": null
      }
    ]
  },
  "456070": {
    "name": "이엔셀",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "세포 유전자치료제 CDMO",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "첨단바이오의약품 위탁개발생산 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/001219/20260320004527/11011.htm",
        "sourceDay": "2026-03-20"
      },
      {
        "label": "세포 유전자치료제",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "차세대 치료제 신약개발 사업이며 상용 허가 의미 아님",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/001219/20260320004527/11011.htm",
        "sourceDay": "2026-03-20"
      }
    ]
  },
  "456160": {
    "name": "지투지바이오",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "장기지속형 의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "미립구 약물 전달 기술 기반 연구개발 및 공동개발 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001927/20260318008835/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "바이오 CDMO",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "약물 개발 생산 용역 과거 매출 확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001927/20260318008835/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "457370": {
    "name": "한켐",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "OLED 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "OLED 유기화합물 소재 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002134/20260318009959/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "반도체 소재",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "반도체용 소재 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002134/20260318009959/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "정밀화학",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "맞춤형 화합물 연구개발 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002134/20260318009959/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "457550": {
    "name": "우진엔텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "원전 정비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "모회사 우진의 연결 공시에서 우진엔텍의 계측제어설비 정비 계약 확인",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2024/08/12/000255/20240812000735/11012.htm",
        "sourceDay": "2024-08-12"
      },
      {
        "label": "발전소 정비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "화력발전소 계측제어설비 경상정비 용역",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2024/08/12/000255/20240812000735/11012.htm",
        "sourceDay": "2024-08-12"
      }
    ]
  },
  "460860": {
    "name": "동국제강",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "철강",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "철근 형강 후판 생산 제품 인증 현황 확인",
        "source": "기업 공식 제품 페이지",
        "url": "https://www.dongkuksteel.com/ko/product/certification_system",
        "sourceDay": null
      }
    ]
  },
  "463020": {
    "name": "뉴엔AI",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "AI 빅데이터 분석",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "KRX 신규상장 공시 주요 제품 AI 분석 플랫폼",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/07/02/000464/20250702001368/70760.htm",
        "sourceDay": "2025-07-02"
      }
    ]
  },
  "464080": {
    "name": "에스오에스랩",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "라이다",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "차량 및 산업로봇용 라이다 센서 연구개발 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/000013/20260319000152/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "464580": {
    "name": "닷밀",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "실감미디어",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "프로젝션 맵핑 및 실감형 콘텐츠 수주 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/11/04/000058/20251104000166/11013.htm",
        "sourceDay": "2025-11-04"
      },
      {
        "label": "XR 콘텐츠",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "XR 등을 활용한 미디어 기술 솔루션 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/11/04/000058/20251104000166/11013.htm",
        "sourceDay": "2025-11-04"
      }
    ]
  },
  "465480": {
    "name": "인스피언",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "정보보안",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "SAP 암호화 접근제어 통합로그 솔루션",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/000239/20260319001164/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "기업용 IT",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "SAP 컨설팅과 EDI SaaS 플랫폼 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/000239/20260319001164/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "475400": {
    "name": "씨메스로보틱스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지능형 로봇",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "AI 및 정밀 제어 기반 로봇 자동화 솔루션 공급 구 사명 씨메스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/11/14/003051/20251114007054/11013.htm",
        "sourceDay": "2025-11-14"
      },
      {
        "label": "3D 검사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "3차원 영상 처리 기반 검사 제품 공급 구 사명 씨메스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/11/14/003051/20251114007054/11013.htm",
        "sourceDay": "2025-11-14"
      }
    ]
  },
  "478560": {
    "name": "블랙야크아이앤씨",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "산업안전용품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "안전화 산업안전용품 및 의류 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/24/000118/20260324000417/11011.htm",
        "sourceDay": "2026-03-24"
      }
    ]
  },
  "480370": {
    "name": "씨케이솔루션",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "이차전지 드라이룸",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "배터리 제조시설 드라이룸 구축 사업",
        "source": "기업 공식 제품 페이지",
        "url": "https://www.cksolution.co.kr/",
        "sourceDay": null
      },
      {
        "label": "클린룸",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "첨단산업 제조시설 클린룸 시스템 공급",
        "source": "기업 공식 제품 페이지",
        "url": "https://www.cksolution.co.kr/",
        "sourceDay": null
      },
      {
        "label": "전고체 배터리 설비",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "전고체 실험실 및 드라이룸 시공 실적 공개",
        "source": "기업 공식 제품 페이지",
        "url": "https://www.cksolution.co.kr/",
        "sourceDay": null
      }
    ]
  }
};
const E01_FROZEN_BATCH008_REFERENCES:Readonly<Record<string,ReviewedRow>>={
  "484590": {
    "name": "삼양컴텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "방산",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "방호 제품 연구 개발 및 양산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/26/002834/20260326005740/11011.htm",
        "sourceDay": "2026-03-26"
      },
      {
        "label": "복합소재",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "방호용 복합소재 양산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/26/002834/20260326005740/11011.htm",
        "sourceDay": "2026-03-26"
      }
    ]
  },
  "484870": {
    "name": "엠앤씨솔루션",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "방산부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "방산용 정밀제어 및 구동부품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/22/000345/20260622000807/00591.htm",
        "sourceDay": "2026-06-22"
      },
      {
        "label": "정밀구동장치",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전기식 구동 및 유압 시스템 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/22/000345/20260622000807/00591.htm",
        "sourceDay": "2026-06-22"
      }
    ]
  },
  "000070": {
    "name": "삼양홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주사업 부문",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001790/20260515003979/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "식품 소재",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "삼양사의 설탕·전분당 등 식품 소재",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001790/20260515003979/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "엔지니어링플라스틱",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "삼양사 화학 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001790/20260515003979/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "PET 패키징",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "삼양패키징의 PET 용기와 음료 충전",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001790/20260515003979/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "반도체 소재",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "삼양엔씨켐의 포토레지스트용 폴리머",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001790/20260515003979/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "000120": {
    "name": "CJ대한통운",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "택배",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "택배 사업 부문",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003075/20260515007013/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "이커머스 물류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "택배 부문 전자상거래 물류",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003075/20260515007013/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "항만물류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "CL 부문 하역·창고·운송",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003075/20260515007013/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "국제물류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "글로벌 부문 항공·해상 운송주선",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003075/20260515007013/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "000210": {
    "name": "DL",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "석유화학",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "DL케미칼의 석유화학 사업 및 사업재편 승인 공시; 통합 완료 의미 아님",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/07/22/000140/20260720001422/92008.htm",
        "sourceDay": "2026-07-22"
      }
    ]
  },
  "000270": {
    "name": "기아",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "완성차",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "승용·RV·상용차 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002903/20260515006616/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전기차",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "EV3·EV4·EV5·PV5 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002903/20260515006616/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "하이브리드차",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "쏘렌토 및 셀토스 HEV 판매·출시",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002903/20260515006616/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "000370": {
    "name": "한화손해보험",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "손해보험",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "보험 영업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/29/000301/20260529000475/11013.htm",
        "sourceDay": "2026-05-29"
      },
      {
        "label": "자동차보험",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차 보험계약 구분",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/29/000301/20260529000475/11013.htm",
        "sourceDay": "2026-05-29"
      },
      {
        "label": "장기보험",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "장기 보험계약 구분",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/29/000301/20260529000475/11013.htm",
        "sourceDay": "2026-05-29"
      }
    ]
  },
  "000500": {
    "name": "가온전선",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전력케이블",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전력케이블·절연전선 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/16/001474/20260316004496/11011.htm",
        "sourceDay": "2026-03-16"
      },
      {
        "label": "통신케이블",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "통신케이블 생산 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/16/001474/20260316004496/11011.htm",
        "sourceDay": "2026-03-16"
      },
      {
        "label": "자동차 전선",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "지앤피의 자동차전선",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/16/001474/20260316004496/11011.htm",
        "sourceDay": "2026-03-16"
      }
    ]
  },
  "000540": {
    "name": "흥국화재",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "손해보험",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "일반 손해보험 영업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003366/20260515007712/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "자동차보험",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차보험 취급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003366/20260515007712/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "장기보험",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "상해·질병 등 장기보험 취급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003366/20260515007712/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "000670": {
    "name": "영풍",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "아연 제련",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "아연 생산·제련",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/17/001007/20260317003708/11011.htm",
        "sourceDay": "2026-03-17"
      },
      {
        "label": "비철금속",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "아연·연 등 비철금속 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/17/001007/20260317003708/11011.htm",
        "sourceDay": "2026-03-17"
      },
      {
        "label": "PCB",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "인터플렉스·테라닉스 등 인쇄회로기판 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/17/001007/20260317003708/11011.htm",
        "sourceDay": "2026-03-17"
      }
    ]
  },
  "000700": {
    "name": "유수홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지배기업 지주사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003059/20260515006971/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "국제물류",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "유수로지스틱스 항공·해상 포워딩",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003059/20260515006971/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "계약물류",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "유수로지스틱스 창고·내륙운송",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003059/20260515006971/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "소프트웨어",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "싸이버로지텍 소프트웨어 개발",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003059/20260515006971/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "000720": {
    "name": "현대건설",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "토목건설",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "토목 도급공사 수익",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003185/20260515007276/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "주택건설",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "건축·주택 부문 계약수익",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003185/20260515007276/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "플랜트·전력",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "플랜트·전력 도급공사 수익",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003185/20260515007276/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "원전",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "원자력 분야 기존 시공과 EPC 사업 확대; 신규 원전 수주 확정 아님",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003185/20260515007276/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "001210": {
    "name": "금호전기",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "LED 조명",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "LED 램프·조명 제품 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001605/20260515003540/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "일반 조명",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "형광램프 등 일반 조명 제조·판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001605/20260515003540/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "001340": {
    "name": "PKC",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "기초화학",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "CA 사업 가성소다·염소·염산 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002331/20260318010896/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "반도체 특수가스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "고순도 염화수소·아산화질소·염소의 반도체 공정용 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002331/20260318010896/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "디스플레이 소재",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "디스플레이 공정용 특수가스 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002331/20260318010896/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "식품첨가제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "솔비톨·말티톨 판매 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002331/20260318010896/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "001520": {
    "name": "동양",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "레미콘",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "레미콘 제조 및 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002806/20260515006392/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "주택건설",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "아파트 건설 공사",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002806/20260515006392/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "산업용 송풍기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "산업용 송풍기 설계·제작 및 플랜트 기자재 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002806/20260515006392/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "0015G0": {
    "name": "그린광학",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "정밀광학",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "초정밀 광학시스템 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001022/20260323004704/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "방산 광학",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "방산용 광학시스템 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001022/20260323004704/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "디스플레이 광학",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "디스플레이용 광학시스템 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001022/20260323004704/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "반도체 광학",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "반도체용 광학시스템 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001022/20260323004704/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "우주항공 광학",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "우주항공용 광학시스템 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001022/20260323004704/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "광학 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "ZnS 광학 소재 양산 및 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001022/20260323004704/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "001630": {
    "name": "종근당홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자회사 지분 보유 및 관리",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003023/20260515006886/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "원료의약품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "경보제약·종근당바이오 원료의약품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003023/20260515006886/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "완제의약품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "경보제약 완제의약품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003023/20260515006886/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "건강기능식품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "종근당건강 및 종근당바이오 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003023/20260515006886/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "보툴리눔 톡신",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "종근당바이오 사업부문 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003023/20260515006886/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "001810": {
    "name": "무림SP",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "제지",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지류 제조 및 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003100/20260515007075/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "특수지",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "제조부문 특수지 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003100/20260515007075/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "001820": {
    "name": "삼화콘덴서",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "MLCC",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "적층세라믹 콘덴서 생산 및 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001560/20260515003424/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "필름 콘덴서",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전력용·전장용 필름 콘덴서 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001560/20260515003424/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전장부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "전장용 필름 콘덴서 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001560/20260515003424/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전력용 콘덴서",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "전력용 필름 콘덴서 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001560/20260515003424/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "001940": {
    "name": "KISCO홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "배당·경영관리 용역",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002607/20260515005912/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "철근",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "한국철강 및 환영철강공업 철근 제조업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002607/20260515005912/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "002230": {
    "name": "피에스텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "스마트미터",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "디지털 계량계측기 및 원격검침 시스템",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000657/20260515001379/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "태양광 EPC",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "태양광 발전설비 설치·판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000657/20260515001379/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전기차 충전기",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "전기차 충전기 설치·판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000657/20260515001379/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "스마트팩토리",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "금형 카운터기 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000657/20260515001379/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "002380": {
    "name": "KCC",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "건축자재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "석고보드·단열재·창호 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001457/20260515003185/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "도료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "산업 및 건축용 도료 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001457/20260515003185/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "자동차 도료",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "자동차용 도료 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001457/20260515003185/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "선박 도료",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "선박용 방청·방오 도료",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001457/20260515003185/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "실리콘",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "MOM 계열 실리콘 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001457/20260515003185/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "반도체 패키징 소재",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "기타 부문 EMC 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001457/20260515003185/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "세라믹 기판 소재",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "기타 부문 DCB·AMB 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001457/20260515003185/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "002450": {
    "name": "삼익악기",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "악기",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "피아노·기타·현악기 등 종합악기 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003304/20260515007577/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "디지털 피아노",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "디지털 피아노 제품 생산·유통",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003304/20260515007577/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "002620": {
    "name": "제일파마홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "종속기업 지배 및 투자",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/18/000857/20260518001897/11013.htm",
        "sourceDay": "2026-05-18"
      },
      {
        "label": "전문의약품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "제일약품 완제 전문의약품 제조·판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/18/000857/20260518001897/11013.htm",
        "sourceDay": "2026-05-18"
      },
      {
        "label": "일반의약품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "제일헬스사이언스 일반의약품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/18/000857/20260518001897/11013.htm",
        "sourceDay": "2026-05-18"
      }
    ]
  },
  "002790": {
    "name": "아모레퍼시픽홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자회사 지분 보유·관리",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001430/20260515003119/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "화장품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "아모레퍼시픽·이니스프리·에뛰드 등 화장품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001430/20260515003119/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "생활용품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "아모레퍼시픽 생활용품 제조·판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001430/20260515003119/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "건강기능식품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "아모레퍼시픽 식품 사업에 건강기능식품 포함",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001430/20260515003119/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "002840": {
    "name": "미원상사",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "계면활성제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "퍼스널케어용 계면활성제 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002525/20260515005713/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "반도체 소재",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "전자재료 제품군 반도체 재료",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002525/20260515005713/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "디스플레이 소재",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "전자재료 제품군 디스플레이 재료",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002525/20260515005713/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전지 소재",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "전자재료 제품군 전지 소재",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002525/20260515005713/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "003000": {
    "name": "부광약품",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "완제의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "완제 의약품 제조·판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/16/002024/20260316005844/11011.htm",
        "sourceDay": "2026-03-16"
      },
      {
        "label": "당뇨병성 신경병증 치료제",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "덱시드·치옥타시드 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/16/002024/20260316005844/11011.htm",
        "sourceDay": "2026-03-16"
      },
      {
        "label": "중추신경계 치료제",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "라투다 등 CNS 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/16/002024/20260316005844/11011.htm",
        "sourceDay": "2026-03-16"
      },
      {
        "label": "RNA 연구개발",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "콘테라파마 RNA 연구용역 매출; 신약 승인 의미 아님",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/16/002024/20260316005844/11011.htm",
        "sourceDay": "2026-03-16"
      }
    ]
  },
  "003030": {
    "name": "세아제강지주",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지분 관리 및 투자 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001291/20260515002818/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "강관",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "세아제강 등 강관 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001291/20260515002818/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "유정용 강관",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "유정용 및 배관용 강관 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001291/20260515002818/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "컬러강판",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "판재 부문 컬러강판 및 아연도강판 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001291/20260515002818/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "003100": {
    "name": "선광",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "항만하역",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "싸이로 및 일반화물 하역 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002324/20260318010840/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "컨테이너 터미널",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "선광신컨테이너터미널 컨테이너 하역 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002324/20260318010840/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "화물운송",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "화물 보관 및 운송 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002324/20260318010840/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "003120": {
    "name": "일성아이에스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "항생제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "페니실린계 및 마크로라이드계 항생제 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001662/20260515003674/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "전문의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "망막병증·췌장염 등 처방 치료제 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001662/20260515003674/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "003160": {
    "name": "디아이",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 검사장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "Burn-In Tester 등 반도체 신뢰성 검사장비",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000700/20260515001482/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "메모리 검사장비",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "Wafer Memory Tester 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000700/20260515001482/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "시스템반도체 검사장비",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "Logic Burn-In Tester 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000700/20260515001482/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "반도체 테스트보드",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "Burn-In Board 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000700/20260515001482/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "003200": {
    "name": "일신방직",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "방적",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "면사·혼방사·선염사 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000724/20260515001546/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "섬유소재",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "면사 및 화섬사 제조 가공",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000724/20260515001546/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "003380": {
    "name": "하림지주",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "로열티 및 배당 수익",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000449/20260514001000/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "해운",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "팬오션 곡물 등 해상운송",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000449/20260514001000/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "사료",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "제일사료 등 사료 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000449/20260514001000/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "닭고기",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "하림 가금 및 계육 가공",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000449/20260514001000/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "양돈",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "선진·팜스코 축산 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000449/20260514001000/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "홈쇼핑",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "엔에스쇼핑 판매 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000449/20260514001000/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "003470": {
    "name": "유안타증권",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "증권",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "위탁매매 및 법인영업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000206/20260514000362/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "기업금융",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "유가증권 인수·구조화금융·IPO",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000206/20260514000362/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "자산운용",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "전략운용 주식 채권 파생상품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000206/20260514000362/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "003540": {
    "name": "대신증권",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "증권",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "위탁매매 및 법인영업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/05/15/002331/20250515005466/11013.htm",
        "sourceDay": "2025-05-15"
      },
      {
        "label": "기업금융",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기업금융 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/05/15/002331/20250515005466/11013.htm",
        "sourceDay": "2025-05-15"
      },
      {
        "label": "저축은행",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "대신저축은행 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/05/15/002331/20250515005466/11013.htm",
        "sourceDay": "2025-05-15"
      },
      {
        "label": "자산운용",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "대신자산운용 자산관리 및 운용",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/05/15/002331/20250515005466/11013.htm",
        "sourceDay": "2025-05-15"
      }
    ]
  },
  "004140": {
    "name": "동방",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "항만하역",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "하역 및 창고보관 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001369/20260515002980/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "육상물류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "화물자동차 운송 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001369/20260515002980/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "해상운송",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "선박 운송 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001369/20260515002980/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "004150": {
    "name": "한솔홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "상표 및 경영자문 배당수익",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002284/20260318010661/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "골판지",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "한솔페이퍼텍 골판지 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002284/20260318010661/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "IT서비스",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "한솔피엔에스 IT시스템 구축 유지보수",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002284/20260318010661/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "종합물류",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "한솔로지스틱스 물류 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002284/20260318010661/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "004170": {
    "name": "신세계",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "백화점",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "백화점 상품 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002099/20260515004649/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "면세점",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "신세계디에프 면세업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002099/20260515004649/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "패션·화장품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "신세계인터내셔날 패션 및 화장품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002099/20260515004649/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "호텔",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "신세계센트럴 호텔 운영",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002099/20260515004649/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "홈쇼핑",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "신세계라이브쇼핑 통신판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002099/20260515004649/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "가구",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "신세계까사 가구 소매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002099/20260515004649/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "004310": {
    "name": "현대약품",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "완제의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전문 및 일반의약품 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/07/15/000784/20260715002021/11012.htm",
        "sourceDay": "2026-07-15"
      },
      {
        "label": "건강음료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "미에로화이바 등 섬유음료 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/07/15/000784/20260715002021/11012.htm",
        "sourceDay": "2026-07-15"
      },
      {
        "label": "화장품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "랩클 기초화장품 및 마이녹셀 두피케어 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/07/15/000784/20260715002021/11012.htm",
        "sourceDay": "2026-07-15"
      }
    ]
  },
  "004410": {
    "name": "서울식품",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "제빵",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "빵류 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001079/20260514002357/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "냉동생지",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "냉동 반죽 제품 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001079/20260514002357/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "음식물폐기물 처리",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "음식물 처리시설 제작 및 위탁관리",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001079/20260514002357/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "004560": {
    "name": "현대비앤지스틸",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "스테인리스 강판",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "스테인리스 냉연강판 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002883/20260515006562/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "자동차 부품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "자동차 엔진 등 부품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002883/20260515006562/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "004720": {
    "name": "팜젠사이언스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "완제의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "처방·일반 의약품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001575/20260515003459/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "비만치료제",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "제약사업 주요 제품 분류에 비만치료제 포함",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001575/20260515003459/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "건강기능식품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "헬스케어 제품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001575/20260515003459/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "화장품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "뷰티 제품 제조 유통",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001575/20260515003459/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "004960": {
    "name": "한신공영",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "주택건설",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "아파트 건축 공사",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/000998/20260319004186/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "토목건설",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "도로·교량·철도 공사",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/000998/20260319004186/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "전력설비 공사",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "송변전 및 전기공사 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/000998/20260319004186/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "005420": {
    "name": "코스모화학",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "이산화티타늄",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "이산화티타늄 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/02/000306/20260602000718/11013.htm",
        "sourceDay": "2026-06-02"
      },
      {
        "label": "이차전지 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "황산코발트 및 황산니켈 생산 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/02/000306/20260602000718/11013.htm",
        "sourceDay": "2026-06-02"
      },
      {
        "label": "양극재 원료",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "NCM 메탈 소재의 양극활물질 원료 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/02/000306/20260602000718/11013.htm",
        "sourceDay": "2026-06-02"
      }
    ]
  },
  "005610": {
    "name": "삼립",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "제빵",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "빵 샌드위치 케이크 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001108/20260515002388/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "식품제조",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "밀가루 계란 육가공품 등 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001108/20260515002388/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "식자재 유통",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "SPC GFS 등 식재료 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001108/20260515002388/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "단체급식",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "유통사업부문 단체급식 제공",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001108/20260515002388/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "005680": {
    "name": "삼영전자",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "알루미늄 전해콘덴서",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "알루미늄 전해콘덴서 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001996/20260319008339/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "고체콘덴서",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "고체콘덴서 제품 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001996/20260319008339/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "하이브리드콘덴서",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "하이브리드콘덴서 생산 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001996/20260319008339/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "콘덴서 소재",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "콘덴서 자재 생산 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001996/20260319008339/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "005750": {
    "name": "대림바스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "위생도기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "위생도기 자체 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003281/20260515007520/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "수전금구",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "수전금구 공급 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003281/20260515007520/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "욕실 리모델링",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "욕실자재 및 인테리어 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003281/20260515007520/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "005800": {
    "name": "신영와코루",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "여성내의류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "여성내의류 제조 실적",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2024/05/16/000093/20240516000192/11013.htm",
        "sourceDay": "2024-05-16"
      }
    ]
  },
  "005810": {
    "name": "풍산홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주부문",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003402/20260515007804/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "동합금 소재",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "동 및 동합금 제조 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003402/20260515007804/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "특수금속",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "기타 특수금속 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003402/20260515007804/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "기계장치",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "소재 및 기계장치 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003402/20260515007804/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "005950": {
    "name": "이수화학",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "석유화학",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "LAB 및 노말파라핀 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000541/20260515001124/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "합성세제 원료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "연성알킬벤젠 생산 및 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000541/20260515001124/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  }
};

const E01_FROZEN_BATCH009_REFERENCES:Readonly<Record<string,ReviewedRow>>={
  "005990": {
    "name": "매일홀딩스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001612/20260319006580/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "유가공",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "매일유업의 유제품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001612/20260319006580/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "006060": {
    "name": "화승인더",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "신발",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "신발 완제품 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000614/20260514001433/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "신발 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "신발자재 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000614/20260514001433/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "신발 ODM",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "화승엔터프라이즈 등 연결 신발 생산 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000614/20260514001433/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "006120": {
    "name": "SK디스커버리",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002456/20260515005530/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "코폴리에스터",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "SK케미칼 소재 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002456/20260515005530/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "제약",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "SK케미칼 의약품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002456/20260515005530/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "LPG",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "SK가스 LPG 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002456/20260515005530/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "혈장분획제제",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "SK플라즈마 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002456/20260515005530/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "백신",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "SK바이오사이언스 백신 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002456/20260515005530/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "발전사업",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "울산지피에스 발전 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002456/20260515005530/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "신재생에너지",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "SK이터닉스 에너지 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002456/20260515005530/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "부동산개발",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "SK디앤디 개발 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002456/20260515005530/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "006360": {
    "name": "GS건설",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "주택건설",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "건축 주택 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/07/01/000880/20260701002240/11013.htm",
        "sourceDay": "2026-07-01"
      },
      {
        "label": "토목건설",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "인프라 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/07/01/000880/20260701002240/11013.htm",
        "sourceDay": "2026-07-01"
      },
      {
        "label": "플랜트",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "플랜트 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/07/01/000880/20260701002240/11013.htm",
        "sourceDay": "2026-07-01"
      }
    ]
  },
  "006570": {
    "name": "대림통상",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "수전금구",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "수전금구 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002941/20260515006731/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "위생도기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "위생도기 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002941/20260515006731/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "비데",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "비데 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002941/20260515006731/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "양식기",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "PT.DLI 양식기 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002941/20260515006731/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "006620": {
    "name": "동구바이오제약",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전문의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "의약품 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001345/20260323005950/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "의약품 CMO",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "의약품 수탁 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001345/20260323005950/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "의료기기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "의료기기 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001345/20260323005950/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "화장품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "화장품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001345/20260323005950/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "006650": {
    "name": "대한유화",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "석유화학",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "석유화학 제품 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/03/06/001052/20250306002414/11011.htm",
        "sourceDay": "2025-03-06"
      },
      {
        "label": "폴리프로필렌",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PP 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/03/06/001052/20250306002414/11011.htm",
        "sourceDay": "2025-03-06"
      },
      {
        "label": "폴리에틸렌",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "HDPE 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/03/06/001052/20250306002414/11011.htm",
        "sourceDay": "2025-03-06"
      }
    ]
  },
  "006660": {
    "name": "삼성공조",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차부품 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002961/20260515006775/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "006800": {
    "name": "미래에셋증권",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "증권",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "증권 업무",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002657/20260515006035/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "기업금융",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "IB 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002657/20260515006035/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "자산관리",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "고객 자산관리 업무",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002657/20260515006035/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "006840": {
    "name": "AK홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003371/20260515007724/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "항공운송",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "제주항공 항공운송 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003371/20260515007724/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "006890": {
    "name": "태경케미컬",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "액체탄산",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "탄산가스 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002190/20260515004871/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "드라이아이스",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "드라이아이스 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002190/20260515004871/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "환경소재",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "수산화마그네슘 및 액상소석회",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002190/20260515004871/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "007370": {
    "name": "진양제약",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "완제의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "의약품 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002512/20260318011850/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "순환계용약",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "순환계 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002512/20260318011850/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "중추신경계용약",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "중추신경계 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002512/20260318011850/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "소화기관용약",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "소화기관 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/002512/20260318011850/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "007700": {
    "name": "F&F홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/11/14/002884/20251114006635/11013.htm",
        "sourceDay": "2025-11-14"
      },
      {
        "label": "종합물류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "물류 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/11/14/002884/20251114006635/11013.htm",
        "sourceDay": "2025-11-14"
      },
      {
        "label": "패션의류",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "F&F 의류 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/11/14/002884/20251114006635/11013.htm",
        "sourceDay": "2025-11-14"
      }
    ]
  },
  "008260": {
    "name": "NI스틸",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "강건재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "강재 제품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001262/20260515002754/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "강재리스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "시트파일 및 H형강 임대",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001262/20260515002754/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "008770": {
    "name": "호텔신라",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "면세점",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "면세 유통 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/11/14/003067/20251114007092/11013.htm",
        "sourceDay": "2025-11-14"
      },
      {
        "label": "호텔·레저",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "호텔 및 레저 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/11/14/003067/20251114007092/11013.htm",
        "sourceDay": "2025-11-14"
      }
    ]
  },
  "008870": {
    "name": "금비",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "유리병",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "유리병 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001417/20260515003085/11012.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "병마개",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "병마개 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001417/20260515003085/11012.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "플라스틱용기",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 포장용기 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001417/20260515003085/11012.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "화장품",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 화장품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001417/20260515003085/11012.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "008930": {
    "name": "한미사이언스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2024/05/16/002194/20240516005174/11013.htm",
        "sourceDay": "2024-05-16"
      },
      {
        "label": "의료기기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "합병 후 의료기기 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2024/05/16/002194/20240516005174/11013.htm",
        "sourceDay": "2024-05-16"
      },
      {
        "label": "식품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "합병 후 식품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2024/05/16/002194/20240516005174/11013.htm",
        "sourceDay": "2024-05-16"
      },
      {
        "label": "IT서비스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "합병 후 IT 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2024/05/16/002194/20240516005174/11013.htm",
        "sourceDay": "2024-05-16"
      }
    ]
  },
  "009180": {
    "name": "한솔로지스틱스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "종합물류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 기업 소개의 물류 서비스",
        "source": "기업 공식 홈페이지",
        "url": "https://www.hansollogistics.com/company/ceo",
        "sourceDay": null
      },
      {
        "label": "3PL",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "제3자 물류 서비스",
        "source": "기업 공식 홈페이지",
        "url": "https://www.hansollogistics.com/company/ceo",
        "sourceDay": null
      }
    ]
  },
  "009320": {
    "name": "아진전자부품",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전장부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차 전장품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/03/21/001114/20250321004196/11011.htm",
        "sourceDay": "2025-03-21"
      },
      {
        "label": "전해콘덴서",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "공시 전해콘덴서 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/03/21/001114/20250321004196/11011.htm",
        "sourceDay": "2025-03-21"
      }
    ]
  },
  "009450": {
    "name": "경동나비엔",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "콘덴싱 보일러",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 보도자료의 콘덴싱 보일러 제품 사업",
        "source": "기업 공식 홈페이지",
        "url": "https://www.kdnavien.co.kr/ko/pr/press-release/27038",
        "sourceDay": null
      }
    ]
  },
  "009680": {
    "name": "모토닉",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차 부품 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001052/20260515002255/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "하이브리드차 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "하이브리드차용 부품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001052/20260515002255/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "수소전기차 부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "수소전기차용 부품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001052/20260515002255/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "009810": {
    "name": "MDS스피어",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "MRO",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "구 플레이그램 공시 MRO 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001232/20260318005703/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "영상콘텐츠",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "영상콘텐츠 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001232/20260318005703/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "임베디드 소프트웨어",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "MDS테크 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001232/20260318005703/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "디지털트윈",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "MDS테크 계열 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001232/20260318005703/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "009900": {
    "name": "명신산업",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자동차부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차 차체부품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000741/20260514001638/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "핫스탬핑",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "핫스탬핑 차체부품 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000741/20260514001638/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "010130": {
    "name": "고려아연",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "아연 제련",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "아연 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002333/20260515005235/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "연 제련",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "연 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002333/20260515005235/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "귀금속 제련",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "금 은 부산물 회수",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002333/20260515005235/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "황산",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "제련 부산물 황산 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002333/20260515005235/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "010240": {
    "name": "흥국",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "건설기계부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "건설기계 부품 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000595/20260515001251/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "건설기계 롤러",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "롤러 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000595/20260515001251/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "010280": {
    "name": "아이티센엔텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "IT서비스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "IT서비스 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001372/20260514002988/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "디지털 엔지니어링",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "디지털 엔지니어링 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001372/20260514002988/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "IT 아웃소싱",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "IT 운영 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001372/20260514002988/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "010470": {
    "name": "오리콤",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "광고",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "광고 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001638/20260515003623/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "브랜드컨설팅",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "브랜드 관련 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001638/20260515003623/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "매거진",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "매거진 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001638/20260515003623/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "010780": {
    "name": "아이에스동서",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "콘크리트",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "콘크리트 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/11/002210/20260311004990/00591.htm",
        "sourceDay": "2026-03-11"
      },
      {
        "label": "건설",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "건축 토목 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/11/002210/20260311004990/00591.htm",
        "sourceDay": "2026-03-11"
      },
      {
        "label": "폐기물 처리",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "환경 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/11/002210/20260311004990/00591.htm",
        "sourceDay": "2026-03-11"
      },
      {
        "label": "폐배터리재활용",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "배터리 재활용 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/11/002210/20260311004990/00591.htm",
        "sourceDay": "2026-03-11"
      },
      {
        "label": "자동차재활용",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "자동차 재활용 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/11/002210/20260311004990/00591.htm",
        "sourceDay": "2026-03-11"
      }
    ]
  },
  "010820": {
    "name": "퍼스텍",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "방산부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "방산 장비 부품 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/12/001451/20260312003499/11011.htm",
        "sourceDay": "2026-03-12"
      }
    ]
  },
  "011150": {
    "name": "CJ씨푸드",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "어묵",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "어묵 제품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/01/000399/20260529000920/99667.htm",
        "sourceDay": "2026-06-01"
      },
      {
        "label": "생선구이",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "생선구이 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/01/000399/20260529000920/99667.htm",
        "sourceDay": "2026-06-01"
      },
      {
        "label": "조미김",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "조미김 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/01/000399/20260529000920/99667.htm",
        "sourceDay": "2026-06-01"
      }
    ]
  },
  "011170": {
    "name": "롯데케미칼",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "기초화학",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기초화학 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/05/000432/20260305000903/00591.htm",
        "sourceDay": "2026-03-05"
      },
      {
        "label": "폴리올레핀",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PE PP 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/05/000432/20260305000903/00591.htm",
        "sourceDay": "2026-03-05"
      },
      {
        "label": "엔지니어링플라스틱",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "ABS PC 소재 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/05/000432/20260305000903/00591.htm",
        "sourceDay": "2026-03-05"
      },
      {
        "label": "정밀화학",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "롯데정밀화학 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/05/000432/20260305000903/00591.htm",
        "sourceDay": "2026-03-05"
      },
      {
        "label": "전지 소재",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 전지 소재 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/05/000432/20260305000903/00591.htm",
        "sourceDay": "2026-03-05"
      }
    ]
  },
  "011330": {
    "name": "유니켐",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "피혁",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "피혁 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003461/20260515007902/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "011690": {
    "name": "와이투솔루션",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전원공급장치",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PSU 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000201/20260514000350/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "011930": {
    "name": "신성이엔지",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "클린룸",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "클린룸 설비 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/28/000253/20260528000533/99667.htm",
        "sourceDay": "2026-05-28"
      },
      {
        "label": "드라이룸",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "드라이룸 설비 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/28/000253/20260528000533/99667.htm",
        "sourceDay": "2026-05-28"
      },
      {
        "label": "태양광",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "태양광 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/28/000253/20260528000533/99667.htm",
        "sourceDay": "2026-05-28"
      }
    ]
  },
  "012160": {
    "name": "영흥",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "와이어로프",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "와이어로프 유통 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003101/20260515007077/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "012610": {
    "name": "경인양행",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "염료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "염료 제품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000327/20260515000615/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "사카린",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "사카린 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000327/20260515000615/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "012620": {
    "name": "원일특강",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "특수강",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "특수강 유통 가공",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/05/15/000796/20250515001813/11013.htm",
        "sourceDay": "2025-05-15"
      },
      {
        "label": "단조",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "단조 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/05/15/000796/20250515001813/11013.htm",
        "sourceDay": "2025-05-15"
      }
    ]
  },
  "012790": {
    "name": "신일제약",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "완제의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "완제 의약품 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001090/20260515002354/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "012860": {
    "name": "모베이스전자",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전장부품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자동차 전장품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/03/17/000285/20250317001486/11011.htm",
        "sourceDay": "2025-03-17"
      },
      {
        "label": "스마트키",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "차량 스마트키 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/03/17/000285/20250317001486/11011.htm",
        "sourceDay": "2025-03-17"
      },
      {
        "label": "차량용 스위치",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "차량용 스위치 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/03/17/000285/20250317001486/11011.htm",
        "sourceDay": "2025-03-17"
      }
    ]
  },
  "013810": {
    "name": "스페코",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "건설기계",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "아스팔트 및 콘크리트 플랜트",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001503/20260318006931/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "박용기계",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "함안정기 및 조타기",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001503/20260318006931/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "풍력타워",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "멕시코 연결사 윈드타워 제작",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001503/20260318006931/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "013990": {
    "name": "아가방컴퍼니",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "유아의류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "유아복 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000399/20260515000785/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "유아용품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "유아용품 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000399/20260515000785/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "014190": {
    "name": "원익큐브",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "화학원료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "화학원료 유통",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002023/20260515004488/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "엔지니어링플라스틱",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "폴리머 유통",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002023/20260515004488/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "건축자재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "목조주택 자재 유통",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002023/20260515004488/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "실리콘",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "실리콘 제조 및 유통",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002023/20260515004488/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "디지털인쇄",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "인디고 인쇄기 유통 및 유지보수",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002023/20260515004488/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "디스플레이 소재",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "나노이닉스 LCD 캐리어 필름",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002023/20260515004488/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "014280": {
    "name": "금강공업",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "강관",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "강관 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000775/20260515001650/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "건설가설재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "폼웍 및 가설재",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000775/20260515001650/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "모듈러건축",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "모듈러 건축 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000775/20260515001650/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "사료",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 사료 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000775/20260515001650/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "단조",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 단조 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000775/20260515001650/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "선박엔진",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 선박엔진 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000775/20260515001650/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "014470": {
    "name": "부방",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지주사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/002023/20260320007105/11011.htm",
        "sourceDay": "2026-03-20"
      },
      {
        "label": "주방가전",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "쿠첸 주방가전 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/002023/20260320007105/11011.htm",
        "sourceDay": "2026-03-20"
      },
      {
        "label": "대형마트",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "유통 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/002023/20260320007105/11011.htm",
        "sourceDay": "2026-03-20"
      },
      {
        "label": "소프트웨어",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "IT서비스 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/002023/20260320007105/11011.htm",
        "sourceDay": "2026-03-20"
      },
      {
        "label": "시설관리",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "시설관리 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/002023/20260320007105/11011.htm",
        "sourceDay": "2026-03-20"
      }
    ]
  },
  "014570": {
    "name": "고려제약",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "완제의약품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "의약품 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000458/20260515000929/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "014680": {
    "name": "한솔케미칼",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "과산화수소",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "과산화수소 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/06/000123/20260306000170/10601.htm",
        "sourceDay": "2026-03-06"
      },
      {
        "label": "정밀화학",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "정밀화학 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/06/000123/20260306000170/10601.htm",
        "sourceDay": "2026-03-06"
      },
      {
        "label": "전자소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전자소재 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/06/000123/20260306000170/10601.htm",
        "sourceDay": "2026-03-06"
      },
      {
        "label": "이차전지 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "이차전지 소재 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/06/000123/20260306000170/10601.htm",
        "sourceDay": "2026-03-06"
      },
      {
        "label": "반도체 세정제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "반도체 세정용 소재",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/06/000123/20260306000170/10601.htm",
        "sourceDay": "2026-03-06"
      }
    ]
  },
  "014710": {
    "name": "사조씨푸드",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "원양어업",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자체 원양참치어선 운용",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002587/20260515005857/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "수산물유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "수산물 판매업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002587/20260515005857/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "식품제조",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "식품 제조업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002587/20260515005857/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "014910": {
    "name": "성문전자",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "콘덴서 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "콘덴서용 금속증착필름 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/000185/20260318000842/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "014940": {
    "name": "오리엔탈정공",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "선박용 크레인",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "선박용 크레인 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/06/000588/20260306001482/00591.htm",
        "sourceDay": "2026-03-06"
      },
      {
        "label": "갑판기계",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "갑판기계 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/06/000588/20260306001482/00591.htm",
        "sourceDay": "2026-03-06"
      },
      {
        "label": "선박 구조물",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "연결 선박 상부구조물 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/06/000588/20260306001482/00591.htm",
        "sourceDay": "2026-03-06"
      }
    ]
  },
  "016090": {
    "name": "대현",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "여성의류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "여성복 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002820/20260515006430/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  }
};
const E01_FROZEN_BATCH010_REFERENCES:Readonly<Record<string,ReviewedRow>>={
  "016880": {
    "name": "웅진",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "브랜드 사용료 및 경영관리 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003180/20260515007262/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "IT서비스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "IT 유지보수와 컨설팅",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003180/20260515007262/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "ERP",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "SAP 기반 기업 시스템 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003180/20260515007262/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "017250": {
    "name": "인터엠",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "산업용 음향기기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전관방송 및 전문음향 제품 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002530/20260515005726/11012.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "영상방송장비",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "HD 영상방송 시스템 설계와 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002530/20260515005726/11012.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "017390": {
    "name": "서울가스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "도시가스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "지역 배관을 통한 도시가스 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001089/20260515002350/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "017890": {
    "name": "한국알콜",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "주정",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "정제 및 공업용 주정 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000450/20260514001001/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "화학용제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "초산에틸과 초산부틸 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000450/20260514001001/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "디스플레이 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "컬러페이스트 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000450/20260514001001/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "018290": {
    "name": "브이티",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "화장품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "화장품 판매 및 유통",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001471/20260319006058/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "라미네이팅",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "물적분할된 라미네이팅 기계와 필름 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001471/20260319006058/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "018470": {
    "name": "조일알미늄",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "알루미늄 압연",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "알루미늄 판재 제조 및 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/12/001130/20260312002885/11011.htm",
        "sourceDay": "2026-03-12"
      },
      {
        "label": "이차전지 양극박 소재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공시 영업현황에 양극박 시장 관련 매출 영향 기재",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/12/001130/20260312002885/11011.htm",
        "sourceDay": "2026-03-12"
      }
    ]
  },
  "019570": {
    "name": "GMI벤처",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "신기술사업금융",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "신기술기업 투자 및 융자",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002804/20260515006387/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "벤처투자",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "신기술투자조합 운영",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002804/20260515006387/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "020120": {
    "name": "키다리스튜디오",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "웹툰",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 웹툰 플랫폼 및 유통 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001096/20260515002363/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "웹소설",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 웹소설 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001096/20260515002363/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "콘텐츠 굿즈",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "콘텐츠 상품 판매 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001096/20260515002363/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "영상 콘텐츠",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "영상 제작 및 판권 유통 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001096/20260515002363/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "020180": {
    "name": "대신정보통신",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "시스템통합",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "컴퓨터 시스템 통합 구축 및 자문",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/18/000748/20260618001621/11011.htm",
        "sourceDay": "2026-06-18"
      },
      {
        "label": "IT서비스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "정보처리 용역 및 전산자원 대여",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/18/000748/20260618001621/11011.htm",
        "sourceDay": "2026-06-18"
      }
    ]
  },
  "021240": {
    "name": "코웨이",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "환경가전",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "정수기 공기청정기 비데 제품 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001109/20260515002389/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "렌탈",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "환경가전 렌탈 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001109/20260515002389/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "산업용 수처리",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "코웨이엔텍의 수처리 설비 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001109/20260515002389/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "가구",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "비렉스테크 가구 제조",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001109/20260515002389/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "021320": {
    "name": "KCC건설",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "주택건설",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 사업 분야 및 시공 실적",
        "source": "기업 공식 홈페이지",
        "url": "https://www.kccworld.net/business/enterprise.do",
        "sourceDay": null
      },
      {
        "label": "건축공사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 건축 사업 분야",
        "source": "기업 공식 홈페이지",
        "url": "https://www.kccworld.net/business/enterprise.do",
        "sourceDay": null
      },
      {
        "label": "토목건설",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 토목 사업 분야",
        "source": "기업 공식 홈페이지",
        "url": "https://www.kccworld.net/business/enterprise.do",
        "sourceDay": null
      },
      {
        "label": "플랜트건설",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "공식 산업 플랜트 사업 분야",
        "source": "기업 공식 홈페이지",
        "url": "https://www.kccworld.net/business/enterprise.do",
        "sourceDay": null
      }
    ]
  },
  "023410": {
    "name": "유진기업",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "레미콘",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "레미콘 제조 및 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/001717/20260320005972/11011.htm",
        "sourceDay": "2026-03-20"
      },
      {
        "label": "건축자재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "건자재 유통 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/001717/20260320005972/11011.htm",
        "sourceDay": "2026-03-20"
      }
    ]
  },
  "023530": {
    "name": "롯데쇼핑",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "백화점",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 백화점 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003089/20260515007049/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "대형마트",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 할인점 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003089/20260515007049/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "가전유통",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "롯데하이마트 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003089/20260515007049/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "슈퍼마켓",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "연결 슈퍼 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003089/20260515007049/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "홈쇼핑",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "우리홈쇼핑 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003089/20260515007049/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "영화관",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "롯데컬처웍스 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003089/20260515007049/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "이커머스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "롯데ON 운영",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003089/20260515007049/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "023760": {
    "name": "한국캐피탈",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "여신전문금융",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "시설대여 할부금융 및 대출 등 여신업 영위",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/000608/20260514001419/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "023770": {
    "name": "플레이위드",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "온라인게임",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "온라인 게임 서비스 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001260/20260514002746/11013.htm",
        "sourceDay": "2026-05-14"
      },
      {
        "label": "모바일게임",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "모바일 게임 서비스 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/14/001260/20260514002746/11013.htm",
        "sourceDay": "2026-05-14"
      }
    ]
  },
  "023790": {
    "name": "동일스틸럭스",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "봉강",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "마봉강 등 봉강 제품 생산 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001723/20260515003817/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "023910": {
    "name": "대한약품",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "기초수액",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "기초수액 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001308/20260515002863/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "영양수액",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "아미노산 보급용 수액 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001308/20260515002863/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "주사제",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "앰플 및 바이알 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001308/20260515002863/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "023960": {
    "name": "에쓰씨엔지니어링",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "플랜트 EPC",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "산업 플랜트 설계 시공 일괄수주",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002980/20260515006808/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "화학 플랜트",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "정밀화학 산업설비 공사",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002980/20260515006808/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "바이오·제약 플랜트",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "바이오 화학 및 제약 플랜트 공사",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002980/20260515006808/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "바이오 치료재료",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "셀론텍 치료재료 생산 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002980/20260515006808/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "024110": {
    "name": "기업은행",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "은행",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "예금과 대출 등 은행 업무",
        "source": "KIND 공시 검색 색인",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001503/20260515003286/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "중소기업 금융",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "중소기업과 소상공인 금융 지원",
        "source": "KIND 공시 검색 색인",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001503/20260515003286/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "신용카드",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "신용카드업 겸영",
        "source": "KIND 공시 검색 색인",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001503/20260515003286/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "024950": {
    "name": "삼천리자전거",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "자전거",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "자전거 제조 및 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/12/002442/20260312005523/11011.htm",
        "sourceDay": "2026-03-12"
      },
      {
        "label": "전기자전거",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "PHANTOM 전기자전거 제품군",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/12/002442/20260312005523/11011.htm",
        "sourceDay": "2026-03-12"
      },
      {
        "label": "자전거 용품",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "ALLUS 자전거 용품 브랜드",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/12/002442/20260312005523/11011.htm",
        "sourceDay": "2026-03-12"
      }
    ]
  },
  "025530": {
    "name": "SJM홀딩스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "2011년 지주회사 전환 및 자회사 관리",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003208/20260515007327/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "자동차부품",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "에스제이엠 등 자동차부품 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003208/20260515007327/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "025560": {
    "name": "미래산업",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 검사장비",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "ATE 사업부와 반도체장비 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001741/20260319007136/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "칩마운터",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "칩마운터 및 이형부품 삽입기 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001741/20260319007136/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "025770": {
    "name": "한국정보통신",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "카드결제 VAN",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "신용카드 부가통신 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/12/001830/20260312004234/11011.htm",
        "sourceDay": "2026-03-12"
      },
      {
        "label": "전자결제 PG",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "전자지급결제대행 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/12/001830/20260312004234/11011.htm",
        "sourceDay": "2026-03-12"
      },
      {
        "label": "벤처투자",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "중소기업창업투자 부문",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/12/001830/20260312004234/11011.htm",
        "sourceDay": "2026-03-12"
      },
      {
        "label": "ERP",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "종합 ERP 정보통신 부문",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/12/001830/20260312004234/11011.htm",
        "sourceDay": "2026-03-12"
      }
    ]
  },
  "025860": {
    "name": "남해화학",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "비료",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "복합비료 등 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/000831/20260319003629/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "암모니아·황산",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "화학제품 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/000831/20260319003629/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "유류 유통",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "유류 매입 및 주유소 납품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/000831/20260319003629/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "025900": {
    "name": "동화기업",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "목질보드",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "MDF PB MFB 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/02/25/001017/20250225002592/10002.htm",
        "sourceDay": "2025-02-25"
      },
      {
        "label": "건축 내장재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "바닥재 벽장재 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/02/25/001017/20250225002592/10002.htm",
        "sourceDay": "2025-02-25"
      },
      {
        "label": "이차전지 전해액",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "동화일렉트로라이트 전해액 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2025/02/25/001017/20250225002592/10002.htm",
        "sourceDay": "2025-02-25"
      }
    ]
  },
  "025980": {
    "name": "아난티",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "골프장",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "골프 시설 운영 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000548/20260515001138/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "호텔·리조트",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "호텔과 리조트 운영 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000548/20260515001138/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "리조트 분양",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "플랫폼 개발 및 회원 분양 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000548/20260515001138/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "026040": {
    "name": "제이에스티나",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "주얼리",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "J.ESTINA 주얼리 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001896/20260319007875/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "핸드백",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "J.ESTINA 핸드백 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001896/20260319007875/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "손목시계",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "ROMANSON 브랜드 손목시계 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001896/20260319007875/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "027040": {
    "name": "서울전자통신",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "전자제품 제조",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전자제품 제조 및 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/20/001922/20260320006721/11011.htm",
        "sourceDay": "2026-03-20"
      }
    ]
  },
  "027410": {
    "name": "BGF",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "2017년 편의점 사업 분할 후 지주 역할",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002014/20260515004467/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "028670": {
    "name": "팬오션",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "벌크 해운",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "벌크화물 해운 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001629/20260319006693/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "비벌크 해운",
        "relation": "CORE",
        "scope": "GROUP",
        "basis": "비벌크화물 해운 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001629/20260319006693/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "LNG 운송",
        "relation": "RELATED",
        "scope": "GROUP",
        "basis": "LNG선 장기대선 계약",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001629/20260319006693/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "029460": {
    "name": "케이씨",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "가스 공급장치",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "가스 관련 기구 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002797/20260515006371/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "산업용 기계장치",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "산업용 기계 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002797/20260515006371/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "031430": {
    "name": "신세계인터내셔날",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "패션",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "패션 브랜드 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002328/20260515005219/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "화장품",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "코스메틱 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002328/20260515005219/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "032560": {
    "name": "황금에스티",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "스테인리스 강판",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "스테인리스 열연 냉연 판 및 특수강 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000553/20260515001148/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "탄소강",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "탄소강 판 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/000553/20260515001148/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "032620": {
    "name": "GC메디아이",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "의료정보시스템",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "병의원 의료정보화 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002219/20260515004945/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "032750": {
    "name": "삼진",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "리모컨",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "TV 및 친환경 고기능 리모컨 개발 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001802/20260319007428/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "스피커",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "스피커 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001802/20260319007428/11011.htm",
        "sourceDay": "2026-03-19"
      },
      {
        "label": "IoT 모듈",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "IoT 모듈 사업 및 개발",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/19/001802/20260319007428/11011.htm",
        "sourceDay": "2026-03-19"
      }
    ]
  },
  "033160": {
    "name": "엠케이전자",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "반도체 본딩와이어",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "본딩와이어 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001993/20260323008323/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "솔더볼",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "반도체 패키징용 솔더볼 제품",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001993/20260323008323/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "033200": {
    "name": "모아텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "스테핑모터",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "스테핑모터 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/06/09/000363/20260609000866/00591.htm",
        "sourceDay": "2026-06-09"
      }
    ]
  },
  "033320": {
    "name": "제이씨현시스템",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "PC 부품 유통",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "그래픽카드 메인보드 CPU 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003239/20260515007420/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "모니터",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "Udea 모니터 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003239/20260515007420/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "드론 유통",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "드론 제품 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003239/20260515007420/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "정보보안",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "엘림넷 네트워크 및 정보보안 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003239/20260515007420/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "033500": {
    "name": "동성화인텍",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "LNG 초저온 보냉재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "LNG 수송 저장용 초저온 보냉재 생산",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001984/20260318009138/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "PU 단열재",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "폴리우레탄 단열재 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001984/20260318009138/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "033790": {
    "name": "피노",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "이차전지 전구체",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "NCM 전구체 위탁가공 생산 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/07/10/000513/20260710001188/00591.htm",
        "sourceDay": "2026-07-10"
      },
      {
        "label": "이차전지 소재 유통",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "이차전지 소재 무역업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/07/10/000513/20260710001188/00591.htm",
        "sourceDay": "2026-07-10"
      }
    ]
  },
  "033920": {
    "name": "무학",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "주류",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "소주 등 주류 제품 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003072/20260515007004/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "리큐르·과실주",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "리큐르 및 과실주 제품군",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/003072/20260515007004/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "034220": {
    "name": "LG디스플레이",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": false,
    "themes": [
      {
        "label": "OLED",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "OLED 디스플레이 제품군",
        "source": "기업 공식 사업 소개",
        "url": "https://www.lgdisplay.com/kor/company/info/outline/business-line",
        "sourceDay": null
      },
      {
        "label": "디스플레이",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "TV IT 모바일 자동차 디스플레이 생산 판매",
        "source": "기업 공식 사업 소개",
        "url": "https://www.lgdisplay.com/kor/company/info/outline/business-line",
        "sourceDay": null
      },
      {
        "label": "차량용 디스플레이",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "Automotive 제품군",
        "source": "기업 공식 사업 소개",
        "url": "https://www.lgdisplay.com/kor/company/info/outline/business-line",
        "sourceDay": null
      }
    ]
  },
  "034590": {
    "name": "인천도시가스",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "도시가스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "인천 및 일부 김포 지역 가스 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001411/20260515003072/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "034810": {
    "name": "해성산업",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "지주회사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "물적분할 이후 지주사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001042/20260515002229/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "부동산 임대",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "부동산 임대관리 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/001042/20260515002229/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "034830": {
    "name": "한국토지신탁",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "부동산신탁",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "부동산신탁업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001856/20260318008497/11011.htm",
        "sourceDay": "2026-03-18"
      },
      {
        "label": "토지신탁",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "토지신탁 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/18/001856/20260318008497/11011.htm",
        "sourceDay": "2026-03-18"
      }
    ]
  },
  "035000": {
    "name": "HS애드",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "광고·마케팅",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "광고물 제작과 매체집행 매출",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/12/001274/20260312003142/11011.htm",
        "sourceDay": "2026-03-12"
      }
    ]
  },
  "035250": {
    "name": "강원랜드",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "카지노",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "카지노 영업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001177/20260323005231/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "리조트",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "리조트 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/001177/20260323005231/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  },
  "035510": {
    "name": "신세계 I&C",
    "market": "KOSPI",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "IT서비스",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "전산 관련 서비스 및 IT서비스 계약",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002712/20260515006170/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "시스템통합",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "시스템 통합 구축 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002712/20260515006170/11013.htm",
        "sourceDay": "2026-05-15"
      },
      {
        "label": "소프트웨어",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "소프트웨어 개발 공급",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/05/15/002712/20260515006170/11013.htm",
        "sourceDay": "2026-05-15"
      }
    ]
  },
  "036010": {
    "name": "아비코전자",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "인덕터",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "인덕터 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/09/000265/20260309000721/00591.htm",
        "sourceDay": "2026-03-09"
      },
      {
        "label": "저항기",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "저항기 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/09/000265/20260309000721/00591.htm",
        "sourceDay": "2026-03-09"
      },
      {
        "label": "PCB",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "아비코테크 인쇄회로기판 제조 판매",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/09/000265/20260309000721/00591.htm",
        "sourceDay": "2026-03-09"
      }
    ]
  },
  "036120": {
    "name": "서울평가정보",
    "market": "KOSDAQ",
    "reviewedOn": "2026-12-09",
    "datedEvidence": true,
    "themes": [
      {
        "label": "신용조회·조사",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "신용조회 및 조사 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000662/20260323003085/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "채권추심",
        "relation": "CORE",
        "scope": "PARENT",
        "basis": "채권추심 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000662/20260323003085/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "본인확인",
        "relation": "RELATED",
        "scope": "PARENT",
        "basis": "본인확인 서비스",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000662/20260323003085/11011.htm",
        "sourceDay": "2026-03-23"
      },
      {
        "label": "신용평가",
        "relation": "RELATED",
        "scope": "SUBSIDIARY",
        "basis": "서울신용평가 자회사 사업",
        "source": "KIND 공시 원문",
        "url": "https://kind.krx.co.kr/external/2026/03/23/000662/20260323003085/11011.htm",
        "sourceDay": "2026-03-23"
      }
    ]
  }
};
export const BUSINESS_REFERENCES=combineReviewed(combineReviewed(combineReviewed(combineReviewed(combineReviewed(combineReviewed(combineReviewed(combineReviewed(combineReviewed(combineReviewed(combineReviewed(combineReviewed(combineReviewed(combineReviewed(BASE_BUSINESS_REFERENCES,reviewed),REVIEWED_KOSDAQ_001),E01_DISPLAY_20261205),E01_DISPLAY_BATCH002),E01_DATED_FILING_REFERENCES),E01_FROZEN_BATCH002_REFERENCES),E01_FROZEN_BATCH003_REFERENCES),E01_FROZEN_BATCH004_REFERENCES),E01_FROZEN_BATCH005_REFERENCES),E01_FROZEN_BATCH006_REFERENCES),E01_FROZEN_BATCH007_REFERENCES),E01_FROZEN_BATCH008_REFERENCES),E01_FROZEN_BATCH009_REFERENCES),E01_FROZEN_BATCH010_REFERENCES);
export function currentBusinessReference(code:string,name:string,today:string){
 if(!/^20\d{2}-\d{2}-\d{2}$/.test(today)||!Number.isFinite(Date.parse(today))||new Date(today).toISOString().slice(0,10)!==today||today<BUSINESS_REFERENCE_REVIEW)return null;
 // Semiannual review: keep old evidence visible with an explicit review-due
 // marker. Never use stale display references as a dated trading signal.
 const r=Object.hasOwn(BUSINESS_REFERENCES,code)?BUSINESS_REFERENCES[code]:null;
 if(!r||name.trim()!==r.name)return null;
 const reviewedOn=r.reviewedOn??BUSINESS_REFERENCE_REVIEW;
 if(today<reviewedOn)return null;
 const reviewDue=Date.parse(today)-Date.parse(reviewedOn)>183*86400000;
 return {...r,reviewedOn,reviewDue};
}
