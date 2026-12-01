# 검색 날짜 정합성 및 27/30일 검색 병목 개선 — 2026-12-01
## 검증된 현황
- run46626337554: 실제 DB 30개 테이블/33개 인덱스, 773개 소스 파일 조사(1개 제외), 오류 0, compact table 없음, 용량 미측정. 감사 원장 각각 71일. 기존 테이블/인덱스 삭제 금지.
- run46626515071: 11/26 300억 조건 5종목, 기본 검색 10.149초, 상세 1.673초, 페이지 동일; audit recount 7.537→0.152초. 11/27 run46620261047 및 11/30 run46628905062 같은 recount 25초 시간 초과. 캐시/페이지 접근 의심이나 물리적 원인 확정 아님. 27일 원본 전체 payload/row SHA와 KRX 종가 통과, 48.45→4.38MB, 20조건 41페이지 일치(run46624638611). DDL 소켓 실패(UND_ERR_SOCKET), DB 구조 점검에서 미생성 확인.
- 사용자 관측: 12/1 선택 시 11/30 검색 결과 표시. 정확한 재현은 미확인. main.tsx에 날짜 목록 갱신 시 선택일 덮어쓰기, 수동 선택 시 이전 결과/요청 미초기화, 확정 결과 날짜 검증 누락 발견. 당일 잠정 API는 헤더 day와 서버 raw date 및 KST 수신 시각을 검증, reference_day는 이전 거래일이며 결과일이 아님. D1/확정 API는 mode/start/end/row day/daily_counts를 반환.
## A: 날짜 정합성
선택 날짜 자동 초기화는 최초 한 번만, 직접 선택/검색 이후는 보존. 날짜/기간 변경 즉시 기존 결과/상세 요청 취소 및 초기화. 새로운 검색 시작 시 이전 목록 제거. 확정 응답 요청 범위/감사 거래일/각 종목 day 검증, 잠정 응답 날짜 및 KST 관측일 검증. 다른 날짜로 조용히 대체 금지. 기존 명시적 최근 확정 거래일 검색 버튼은 유지. API 기능 및 기존 투자 기준 변경 없음. 회귀 테스트와 웹 빌드 CI 작성, 실행 전. 실제 PWA 사용자 현상 재현/검증 전.
## B: 검색 성능
PR355 기존 격리 pilot 수정. 27일과 30일 중 명시 선택, 독립 원본/원장/EOD 검증 그대로 유지. 이전 local parity 동안 idle socket 뒤 DDL 실패했으므로 DDL 직전 fresh client, 성능 측정 직전 fresh client, 실패 자동 재시도 없음. 경량 테이블 생성 직후 day+source hash covering index와 day+거래대금 JSON expression index를 생성. 현재 SQL 표현과 동일한 SQLite expression index로 시범 검증, 독립 물리 컬럼 추가 대신 기존 계산 타입/의미 보존 선택. SQLite synthetic test 및 실제 EXPLAIN QUERY PLAN, 20조건/전 페이지 비교, 전수 readback, 300억 2회+전체 1회 검색 5초 이하 기준 유지. 실제 libsql expression index 지원/실행계획/효과 미검증. 두 일자 별도 실행, 순차적으로 먼저 27일, 성공 후 30일. 실패 시 중단하고 원인 분석. 기존 원본 테이블·인덱스·검색 API 수정 없음, pilot만 2개 테이블 및 2개 인덱스. 이미 작성된 기존 경량 테이블 구조를 재활용. full/range/detail/AI routing 미변경 및 미검증. 운영 전환은 실측/정확성 확인 후 별도 검증.
## 실행
CI 통과 및 병합 후 웹만 재배포하여 A 검증(기존 API 호환), 12/1 선택·11/30 선택·27일 선택, 날짜 변경 시 이전 결과 사라지는지 확인. B: blue_search_compact_pilot.yml mode=apply, search_day=2026-11-27, confirm=BUILD_SEARCH_PILOT_20261127; 이후 2026-11-30 / BUILD_SEARCH_PILOT_20261130. DB write는 격리 pilot만. 실제 배포/DB 실행은 아직 하지 않음. 
