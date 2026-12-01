# 2026-12-01 경량 검색 운영 연결 — 제한적 전환
## 실제 성공 근거
- run46651038236 (27일): 599행, 일봉 2656종목, 48,450,900→4,376,396 bytes, 원본 SHA/가격/20조건 41페이지/저장 후 전수 검증 통과. 300억 20종목 749/865ms, 전체 599종목 첫 100행 1037ms. projection ec045ce812c137e6c8f56ec20a256cccc416c0efa1c24dd6818e6e940a9f18ee.
- run46652133969 (30일): 506행, 일봉 2658종목, 39,405,079→3,505,052 bytes, 원본 SHA/가격/20조건 39페이지/저장 후 전수 검증 통과. 300억 37종목 1337/1320ms, 전체 506종목 첫 100행 1575ms. projection 04db022a4fb5af004951bbac07cd599ac787c206aa834a3136e485c1acaf50bf.
- 두 run 실제 covering hash index 및 amount index 사용. 6회 5초 기준 통과. 1105행, compact 7,881,448 bytes vs source 87,855,979 bytes. 전체 DB 물리 용량 감소 아님. 기존 API 미전환.
## 변경/범위
- API search/chart 호출에 compactEnabled=true. 검증된 27/30일 및 그 사이 범위(27~30일)만 사용. source audit/compact audit 양쪽 일자, row count, observed/event count, 원본 payload/audit SHA, 고정 projection SHA 및 version 일치와 전체/동일 source hash 행수 재검증. 불일치 시 오류(빈 결과로 대체 금지). 그 외 날짜/범위는 기존 경로. 기존 D1 보조 경로와 당일 잠정 API 변경 없음.
- 원래 필터/정렬/추천/캔들/분류 로직 유지. compact의 bars 생략에 대응하여 선택 페이지/추천 결과의 bars를 원본 날짜+종목+row SHA로 20개씩 가져와 리듬 복원. 상세 chart 및 stats는 원본에서 조회하고 compact 행의 원본 SHA와 비교. 원본 전체 recount 병목 대신 이미 검증된 고정 projection과 원장/건수 확인 사용. 원본 및 compact는 append-only 게시 절차의 불변성에 의존; 요청마다 전체 JSON SHA 재계산하는 구조 아님. 추가 수정/삭제 금지.
- 일반 기간 중 pilot 밖 날짜 포함 시 원래 경로이므로 느릴 수 있음. 전체 71일 등 다른 날짜 경량화/신규 수집 자동 생성은 후속. 12/1 날짜 UI는 PR357 별도 웹 배포/실사용 확인 필요.
## 검증 및 배포
- 실제 SQLite 합성 fixture: 기본/상세/AI/정렬/두 날짜 범위/원본 chart 동등성 비교, stale marker/행 누락/잘못된 원본 SHA 차단. 테스트 작성, 아직 실행 전.
- 수동 기존 blue_turso_api_eod_deploy.yml의 deploy_api 전에 실제 DB read-only preflight: 27/30 각각 basic 300억 5초, evidence/AI 20초, chart/rhythm 원본 일치, amount sort 및 range 57건 5초. 실제 API 함수 실행, Cloudflare 변경 전에 실패하면 중단. 실제 사용자 화면 및 Cloudflare runtime 검증은 배포 후 별도. 기존 CI 빌드 및 regression 통과 후 병합. API만 배포 필요. 신규 테이블/인덱스 생성 및 데이터 쓰기 없음. 
- 원복 필요하면 PR의 routing 옵션 true를 false로 변경하여 기존 API 배포(기존 데이터 보존). 사전시험은 기본 검색 기준 5초, 상세/AI는 초기 20초 한도(기존 30초 UI 제한보다 낮음, 별도 실측)로 설정. 사용자 환경에서 1~3초 목표는 기본 검색에 한정. 실제 결과 없이는 정상화 완료 보고 금지.
