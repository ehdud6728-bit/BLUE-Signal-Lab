# E01 — KIS 우선 테마 원천 검증 (2026-12-04)
사용자 지시: 키움 신규 신청 보류, 기존 KIS 활용 우선. #405 병합 확인. 기존 11/26 KRX 경제테마 162개 고유종목 상한, 운영 실제 분류율은 coverage 실행 전 미확인.
공식 KIS https://github.com/koreainvestment/open-trading-api/tree/main/examples_llm/etfetn/inquire_component_stock_price : ETF 구성종목시세 FHKST121600C0, J/11216, output2 stck_shrn_iscd/hts_kor_isnm/etf_cnfg_issu_rlim. 응답에 요청 ETF 자체 식별·거래일 및 전체 구성 완전성 보증 없음. 조건검색 psearch-title/result 공식 예제는 HTS0110 사용자조건 서버저장, 조건당100개, 대상변경 설정 API 미적용 명시. 일반 테마 목록 API 대체 불가. HTS ID 신규 요구하지 않음.
신규 읽기 전용 collector/src/kis-theme-probe.mjs: 기존 tursoDirectCachedToken 재사용, 신규 발급 없음, 7개 ETF(069500 대조군, 나머지 6개 경제 테마 후보; 운용사 공식 목록 및 KRX 공시 코드 대조). 최근 7일 이내 감사일 종목코드/시장/이름/행수 대조, 원시 EOD 해시 전체 재구성 아닌 감사 건수와 코드/이름 연결 검사. 원시 구성종목 비공개, 집계만 artifact. continuation 필요 시 partial 제외, 공급자 제한/인증 오류 중단, 최대7호출 간격1.2초. ETF 편입은 사업 테마 증거와 별개. 조회 시점 현재 참고, 과거 소급 금지. 실제 토큰/응답/운용사 편입 독립 대조/데이터 이용조건 미검증. CI 및 수동 실행 후에만 실제 사용 가능 범위 보고. 키움 probe 수동 보류, 기존 수집/검색/순환매/DB/배포 변경 없음.
다음: #405 coverage 및 신규 KIS probe 실제 집계 검증, ETF 표본 확장 타당성 판단, 운용사 구성 교차검증 및 사용조건 확인 후 별도 근거형 테마 표시/일자별 원장 및 E02/E03 연결. 테마가 없는 기업을 억지로 분류하지 않음.


## 실제 1차 실행 및 수정 (2026-12-04)
run47150086919 job144408819308: 3 unit tests success, 실호출 실패 status NO_USABLE_THEME_RESPONSE. 기존 token 정상, 7 ETF 응답 총145행, 최신 EOD 12/03 2658종목, 모든 145행 code 일치 및 name_mismatch, matched0, token issuance0/write0. 069500 30행 응답은 전체 구성 증명 아님. 실제 이름 값은 로그 미포함이므로 blank/code placeholder 원인 확정 전. 기존 공식 KIS master 다운로드/해시/당일 receipt 재사용하여 EOD 빈/코드값만 이름 보완, 시장/실제 이름 충돌 제외, 누락/충돌/실제 불일치 별도 집계. 신규 토큰/DB 쓰기 없음. master와 ETF는 동일 제공원, 독립 이름 검증 아님. 실제 원인과 회귀 검증은 다음 실행 필요. 7종목 사업 참고 #407 CI success/병합, 웹 배포 별도. 기존 테마 전체 커버리지 미해결.
