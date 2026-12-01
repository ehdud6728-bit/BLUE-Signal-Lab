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

## 후속 실데이터 사전검증 — run46655915003
- 115/115 모듈 테스트 및 dry-run 성공. 11/27 basic 4842ms, evidence 3715ms, 11/30 basic 2415ms, evidence 4924ms; 양일 180봉 chart/rhythm 검증. range 57건 7184ms (audit 4241, rows 2940, rank 3), PREFLIGHT_SPEED_LIMIT. mutations=0, secrets/deploy skipped. AI-only 0건은 검증 당시 결과이며 AI 성과 검증 아님.
- 후속 개선: 기존 proof 원장 결과 재사용, compact basic만 COUNT(*) OVER()로 전체 count/page 통합. 빈 페이지는 별도 정확한 count 조회. 기존 proof/hash/건수 검증, 원본 경로, 5초/20초 기준 유지. 일반 basic nonempty SQL 4회→2회, empty 3회. 합성 pagination/sort/empty parity 및 호출수 테스트 추가. 실제 DB 속도 개선은 미검증, CI 실행 전. 병합 후 기존 수동 preflight 재실행, 통과 시 배포 및 실제 사용자 화면 확인. 원본 데이터 변경 없음.

## 후속 실측 run46657160013 (PR361)
- 116/116 테스트 및 dry-run 통과. 첫 11/27 basic 20건 5442ms (audit1534, rows3903, rank2); PREFLIGHT_SPEED_LIMIT, mutations=0, deploy skipped. 나머지 날짜/범위 미실행. 이전과 네트워크 조건이 같다는 증거 없음.
- 후속 변경: compact basic window/sort에 JSON payload를 넣지 않고 key/hash 및 정렬용 metric만 materialized page_keys에 보존. 페이지에 한하여 exact day/code/row/source hash join으로 원래 compact record 조회. compact에 없는 bars를 json_remove로 재직렬화하지 않음. 기존 proof, count 및 빈 페이지 정확 count 유지. 원본 경로/5초 기준 유지. 사전검증 SQL별 sanitized wall time 로그 추가. CI 및 실 DB 성능 미검증; SQL CPU/네트워크 편차 분리 미완. 새 PR 병합 전 합성 parity 테스트, 병합 후 preflight 및 웹 실측 필요.

## run46659104393 및 읽기 전용 성능 진단
116/116 통과, 첫 27일 20건 5122ms (proof1476/page3638), 속도 기준 실패, 배포 미실행. 사용자와 재수집 비교 합의: 기존 삭제 금지, 우선 AB/BA 각 2회와 기간 2회, 동일 SQL warm replay, SELECT 1, 실행계획, 양일 원본/compact 크기·JSON 유효성 집계. 결과 hash 일치 필수. 속도 초과도 관측하되 이 모드는 배포 불가. SQL 및 DB 데이터 변경 없음. 기존 5초 배포 기준 유지. 별도 신규 수집·백업·독립 비교는 아직 미실행. 실제 데이터 및 CI 미검증. 진단 결과 후 재수집 범위 결정.

## 실제 교차 성능 진단 run46660113932
- 116/116 offline tests, dry-run, performance_probe success, 40 read queries, mutations=0, deploy skipped. 27일 4289/1727/1636/1117ms (median1681.5), 30일 2587/1157/1796/1247ms (median1521.5), range2093/1912ms. 10/10 <=5000ms, repeated result hashes identical within each scope; 20/37/57 rows. First proof1332ms, subsequent proof113~186ms, replay proof113~176ms, replay page27 883/947ms, 30 733/1021ms. SELECT1 112/492/112/116ms. Both plans identical; amount/date and hash indexes used, temp sort. 27/30 raw max106318/106638 bytes, compact max10371/10503 bytes; invalid JSON zero, counts599/506. No evidence of day-specific corruption in checked fields. Cold start/cache/network contributions not independently isolated; AB/BA within one runner does not counterbalance genuinely cold connections across runners. No deletion/recollection justified yet; preserve both snapshots. Next: existing deploy_api unchanged gate (5s basic/range,20s evidence/AI), real evidence and operational verification required; if cold gate fails again, isolate cold/warm across independent jobs before further code edits. No claim of deployment success or independent source validation.

## 실제 운영 API 배포 성공 run46660621144
- 2026-12-01 22:51:30 KST deploy success, Worker blue-signal-lab-api-v2 version abe774e9-e690-41ae-b879-bc3cdaa3d29b. 116/116 tests, dry-run, 50 read queries, preflight passed, mutations=0 during preflight. Secrets installation and deploy steps success; original DB unchanged. 27/30 basic 4499/2278ms; evidence 4930/5926ms; recommended 3186/2336ms; AI-only 2892/2216ms (0 matches both); amount sort 1500/1160ms; range 57 rows 2584ms. 180-bar original chart/rhythm sampled on both days. All preflight thresholds passed. Existing 27/30-only routing and outside range fallback unchanged. No deletion/recollection. Next verify actual authenticated web/PWA date, counts, charts, AI/filter/pagination, search latency; separate Cloudflare deployment from end-user verification. Wider historical compact publication and automatic new-day generation remain unimplemented. Do not expand routing until real web verification and audited per-day publication.

## 과거 날짜 확대 1단계
기존 pilot의 날짜 제한만 엄격한 ISO 날짜 검증으로 확장. 명시적 날짜별 승인 및 main 실행, 기존 source audit/hash/독립 EOD/parity/readback/성능 기준, append-only compact 저장 유지. 운영 routing은 27/30 고정 그대로. 최초 추가 후보 2026-11-26 (원본 감사 존재 여부는 실행 시 검증). 기존 byte/row limits 유지; 0 rows 또는 제한 초과는 실패. 새 테스트 작성, CI/실 DB 미실행. 다음: 실제 날짜별 검증 성공 후 audit 목록 기반 batch 및 routing 설계, 신규 수집 자동화. 실제 PWA 확인은 미완료.

## 11/26 실제 생성 검증 run46664135211
9/9 tests, 185 signals, audited EOD 2658, raw14767639/compact1313144 bytes, 20 conditions/24 pages parity, full readback, projection SHA 4f0e655cd7e88b16301f1f425aecda99b517fe3b9f935359a11182abeebd471e. Live pilot 440/446/734ms. Original unchanged; production routing unchanged. Earlier run46663045785 failed authorization only (day27 vs confirm26).
## 일괄 생성 2단계
기존 검증된 pilot subprocess를 재사용; inventory 모드 read-only audited 날짜 및 published/missing/conflict 집계; batch 모드 명시 승인으로 최신 미발행일 최대10개 순차 생성, 35분 시작 예산 및 child timeout, conflict/검증 실패 시 중단. 재실행 시 published는 건너뜀(단, audit 발행 후 속도 실패한 날짜도 published로 분류되므로 routing 활성화 전 별도 성능/동등성 검증 필수). 기본 범위 2026-01-01~2026-12-01은 사용자 전체 범위 확정이 아니라 초기 인벤토리용 선택. DB 원본 수정 금지, routing 27/30 그대로. CI/실행 미검증. 다음 inventory/batch 결과 확인, 전체 routing 별도 PR 및 운영 검증.

## 실제 batch 및 원본 감사 불일치 — 2026-12-02 KST
run46668514075: inventory 46 audited signal dates, 3 published, 43 missing. 11/25 183, 11/24 302, 11/23 192, 11/20 89, 11/19 243, 11/18 189 rows completed (6 days; cumulative 9). 11/17 raw140 read then EOD_CROSSCHECK_FAILED before compact write; batch stopped, remaining37. run46671539779 November apply found 17 matching audit counts and four blocked, no missing audit sessions, zero new writes. run46669533498 confirms 11/10 observed2612/eod2662, 11/13 2613/2663, 11/16 2611/2661, 11/17 2611/2661. Existing WORK_LOG 11/21 KOSDAQ GLOBAL scope omission reproduced; original historical exact code membership not independently confirmed. Investigate existing v2 recovery and actual prior results before modifying; preserve raw rows and audit, no bypass. Need separate diagnostic/isolated dates for unaffected batch (not implemented); 27/30 production routing unchanged, PWA verification pending. Research independent of compact publication, excludes four inconsistent signal dates; see root handoff section11.
