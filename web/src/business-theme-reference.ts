/** Current manually reviewed company-business references, NOT dated market memberships.
 * Never merge into scanner extras, historical classification or rotation metrics.
 * Reviewed date is a snapshot of evidence review, not an effective membership date.
 */
import {BUSINESS_THEME_BATCH_20261204} from './business-theme-batch-20261204.ts';
import {REVIEWED_THEME_IMPORT} from './business-theme-import-20261204.ts';
import {REVIEWED_KOSDAQ_001} from './business-theme-kosdaq-001-reviewed.ts';
type ReviewedTheme={scope?:'PARENT'|'SUBSIDIARY'|'GROUP';label:string;relation:'CORE'|'RELATED'|'POTENTIAL';basis:string;source:string;url:string;sourceDay:string|null};
type ReviewedRow={name:string;market:'KOSPI'|'KOSDAQ';reviewedOn:string;themes:readonly ReviewedTheme[]};
const reviewed:Readonly<Record<string,ReviewedRow>>=REVIEWED_THEME_IMPORT;
type BusinessReference={reviewedOn?:string;name:string;labels:readonly string[];source:string;url:string;sourceDay:string|null;basis:string;relatedUrls?:readonly string[];reviewedThemes?:readonly ReviewedTheme[]};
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
    reviewedOn:row.reviewedOn,labels:[...new Set([...(old?.labels??[]),...direct.map(t=>t.label)])],reviewedThemes:[...(old?.reviewedThemes??[]).filter(t=>!row.themes.some(r=>r.label===t.label)),...row.themes]};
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
export const BUSINESS_REFERENCES=combineReviewed(combineReviewed(combineReviewed(combineReviewed(BASE_BUSINESS_REFERENCES,reviewed),REVIEWED_KOSDAQ_001),E01_DISPLAY_20261205),E01_DISPLAY_BATCH002);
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
