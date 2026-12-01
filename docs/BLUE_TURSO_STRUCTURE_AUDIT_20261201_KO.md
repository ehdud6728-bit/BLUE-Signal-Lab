# BLUE Turso DB 전체 구조 점검 — 2026-12-01
## 근거와 우선순위
run46621619690: 실제 30개 테이블, 33개 인덱스(기본키 자동 30, 명시 3), 289601*4096=1186205696 bytes, freelist 0. 원본 날짜 인덱스 count 161ms, 해시 3건 346ms. run46622911809: 599건 원본 참조 해시 전수 일치 39.195초. run46624638611: 599 원본 행/전체 payload SHA 검증과 KRX 종가 교차 검증 통과, 48,450,900 → 4,376,396 JSON bytes(-90.97%), 20가지 기본 검색 조합 41페이지 전체 동일. 실제 시험 테이블 CREATE 요청 3ms UND_ERR_SOCKET 실패; 테이블 생성 여부 미확인, 쓰기 성공/운영 성능 주장 금지. 기존 기능/API 변경 없음. PR355 pilot 재실행 보류.
## 실제 테이블별 정적 참조
아래는 30개 실제 운영 목록(진단 시점)과 main 코드 읽기/검색으로 확인한 참조다. 참조 존재는 실행 빈도나 실제 배포/사용을 입증하지 않는다. 분류는 업무 역할 기준이며 중복 저장·삭제 판단은 미검증.
| 역할 | 테이블(blue_ 접두사 생략) | 확인한 코드 참조 |
|---|---|---|
| 일봉 | eod_daily_v1 | worker/src/turso-eod.ts; tools/turso/eod-range-import.mjs |
| 일봉 감사 | eod_ingest_audit_v1 | tools/turso/eod-range-import.mjs; worker/src/turso-research.ts |
| 종목 사전 | symbol_directory_v1 | worker/src/turso-eod.ts; tools/turso/eod-directory-pilot.mjs |
| 검색 원본 | research_signals_v1 | worker/src/turso-research.ts; tools/turso/signal-snapshot-import.mjs |
| 검색 감사 | research_signal_audit_v1 | worker/src/turso-research.ts; tools/turso/signal-snapshot-import.mjs |
| 연구 요청 | research_requests_v1 | worker/src/turso-research-request.ts |
| 시세 최신 | kis_live_quotes_r141 | worker/src/turso-eod.ts; tools/turso/mirror-schema.sql |
| 시세 이력 | kis_live_history_r141 | worker/src/live.ts; collector/src/turso-mirror.mjs (검색 결과) |
| 장중 임시 일봉 | kis_provisional_daily_v1 | worker/src/turso-provisional-search.ts |
| 호출 페이싱 | kis_provisional_pacing_v1 | collector/src/turso-provisional.mjs (검색 결과) |
| 종목 호출 제한 | turso_instant_code_limit_v1 | collector/src/turso-direct.mjs (검색 결과) |
| 분당 호출 제한 | turso_instant_minute_budget_v1 | collector/src/turso-direct.mjs (검색 결과) |
| KIS 토큰 발급 | turso_kis_issuance_v1 | tools/turso/kis-token-steward.mjs |
| KIS 토큰 보관 | turso_kis_vault_v1 | tools/turso/kis-token-steward.mjs |
| 임시 패턴 헤더 | provisional_pattern_head_v1 | worker/src/turso-published-provisional.ts; tools/turso/provisional-pattern-publish.mjs |
| 임시 패턴 행 | provisional_pattern_rows_v1 | worker/src/turso-published-provisional.ts; tools/turso/provisional-pattern-publish.mjs |
| 임시 상태 감시 | provisional_watchdog_v1 | collector/src/provisional-watchdog.mjs (검색 결과) |
| AI 시황 | ai_market_calls_v1 | worker/src/turso-market-ai.ts |
| 해외 추세 | global_trends_v1 | worker/src/turso-market-trends.ts |
| 시장 순환 | market_rotation_v1 | worker/src/turso-market-rotation.ts |
| 시장 추세 | market_trends_v1 | worker/src/turso-market-trends.ts |
| 순환 주도 | rotation_leaders_v1 | worker/src/turso-rotation-leaders.ts |
| 순환 관측 | rotation_observations_v1 | collector/src/rotation-forward-export.mjs (검색 결과) |
| 순환 성과 | rotation_outcomes_v1 | collector/src/rotation-outcomes.mjs (검색 결과) |
| 전진 관측 | forward_observation_v1 | tools/turso/forward-ledger.mjs |
| 전진 보고 | forward_ui_report_v1 | worker/src/turso-forward-view.ts; tools/turso/forward-ui-publish.mjs |
| 비공개 사례 헤더 | private_case_heads_v1 | worker/src/turso-private-combined-cases.ts |
| 비공개 사례 페이지 | private_case_pages_v1 | worker/src/turso-private-combined-cases.ts |
| 비공개 패턴 차트 | private_pattern_charts_v1 | tools/turso/private-pattern-charts.mjs |
| 종목 분류 | stock_card_classification_v1 | worker/src/stock-card-classification.ts; tools/turso/stock-card-classification.mjs |
기존 30개 전부 최소 하나 이상의 코드 참조 확인. 미사용 확정 0개. 별도 코드에서 blue_pattern_exit_reports_v1, blue_forward_symbol_settlement_v1, blue_tracking_roster_v1 참조 발견: 해당 진단 시점 운영 목록에는 없었음. 현재 존재/기능 사용 여부는 재조회 필요.
## 주요 검토 대상
- research_signals_v1 PK(trade_day,code)와 date-only index: 접두 중복 후보이나 더 작은 covering index로 count 161ms가 확인됐으므로 삭제 금지. actual index xinfo/쿼리 계획 및 쓰기 비용 검증 전 변경 금지.
- 일봉과 장중 임시 일봉 및 시세 이력은 시간/확정 기준이 달라 중복이라 단정하지 않는다.
- 원본 JSON에 상세 chart/stats 포함. projection 용량 감소 실측 성공이나 remote 생성/속도 미확인. 데이터 중복 최소화를 위해 검색용 컬럼/복합 인덱스 설계는 실제 조회 조건, 실행 계획, 쓰기 비용 비교 기반으로 확정.
- pilot socket 오류가 DB 부하인지 연결 재사용 문제인지 미확인. 추가 시도 전 존재 여부와 건수 확인.
## 전수 진단 실행
blue_turso_structure_audit.yml 수동 실행: live sqlite_master, column/PK/FK/index key/collation/order/unique/partial, 10001행 제한 count(>=10001은 하한), git tracked source 전수 정적 참조 경로/행 번호, optional dbstat aggregate 15초 제한(기본 false, 지원 여부 미확인). DB 변경 없이 metadata-only JSON/Markdown artifact 저장. 비밀/종목값 읽기 및 출력 금지. 전체 테이블 정확한 행 수·개별 용량·중복 데이터 및 실제 운영 호출 빈도는 미검증; 메타데이터 점검 후 우선 대상에 한해 검증. 테스트 작성, 아직 CI/live 미실행. 타 프로젝트/외부 DB 참조나 동적 이름 누락 가능. 실제 코드 실행 여부와 정적 참조 구분. 삭제/통합/인덱스 변경 없음.
