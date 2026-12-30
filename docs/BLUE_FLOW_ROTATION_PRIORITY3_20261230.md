# 연구 우선순위 3 — 기관·외국인 순매수 순위 / 업종 순환 관찰
기준 main e25823ab2ef7dcfd1d0b7cc153e0b052c8b54062 (#604 병합, CI 3종 성공). 기존 운영 검색·선별·추천·DB 쓰기·스케줄 유지.

## 문제와 기존 원천
- 기존 MarketRotation은 KIS 시장 단위 투자자 수급 방향과 업종 상대강도/거래대금 비중. 순매수 금액 단위는 검증 전이며 종목 단위 수급 아님.
- 기존 RotationLeaders는 IMPROVING 업종의 가격/거래대금 후보에 한정; 확인된 주도 업종이 요약에서 섞여 보일 수 있음. 테마 사전 및 당시 구성종목 검증 없이 업종=테마로 간주하지 않음.
- v34 보관 보고서(원천/범위: docs/BLUE_RESEARCH_REGISTER_20261230.md 및 연구 ZIP): KRX pykrx exact_series에서 1,783종목, 필요 47,183 종목-일, 기존 집계만 보관. 기존 bulk는 sparse row 존재, 누락=0 금지. D-1 5일 기관 순매수군 D5 평균 -0.37% vs 순매도군 -1.19%, 외국인 방향 혼재. 단일 순매수 필수 필터나 수익률 우위 승인하지 않음.
- 현재 Turso에서 운영 종목별 순매수 전수 보유 및 최신 실제 데이터 미확인. 기존 시장/업종 API를 순매수로 둔갑시키지 않음.

## 이번 구현
1. MarketTrends 기존 일봉 payload 재사용, API 추가 호출 없음. 두 시장별 26개 날짜 동일 확인된 주도(10일 상대성과 양수와 변화 양수), 개선(상대성과 음수와 변화 양수), 약화(상대성과 양수와 변화 음수) 각각 최대 3개 별도 요약, 기존 전체 사분면과 연동. 기준일·자료 커버리지·과거 수집 경고 표시. 개선을 '다음 확정 주도 섹터'로 예측하지 않음. 공식 업종만 사용, 시장 통용 테마와 실제 수급은 아직 미연동.
2. KRX 순매수 상위 수집 pilot 수동 workflow: BLUE Stock Flow Rank Pilot (READ ONLY), trade_day 입력. 대상일 KST 당일 18시 이후 또는 이전 날짜. KOSPI/KOSDAQ benchmark 일봉 날짜 교집합이 아니라 양쪽 동일 최근 5관측일 확인, 대상일 미일치 시 중단. 날짜별 KRX 시장구성 조회, 중복/시장간 교차 금지. 기존 pykrx 1.2.9 bulk actor별 순매수 산식 buy-sell, 정확 정수 검증. 기관합계, 외국인+기타외국인 공통 키만 합산.
3. 각 시장/1·3·5일 순매수 금액 상위 10 (양수만), 매일 동일 구성에 해당하며 모든 일자 수급이 실제 존재하는 종목에 한함. 미확인 수치 0 대체 금지. 동률 순위/경계 동률 별도. coverage 100%와 관측 부분집합을 구분; 시장 전체 순위 주장 금지(공급자 구성 검증 한계). 각 그룹 상위 2개 및 고정 대조 1개/시장(중복 제거) exact_series 확인, 누락·불일치 시 시장의 순위 전부 보류. 원천 동일 제공자 비교이며 독립 검증 아님.
4. 최대 30 bulk calls + 26 exact calls, benchmark 2, membership 10. 인증정보 기존 KRX secrets 사용. API 응답 오류를 0으로 처리하지 않음. 결과는 14일 artifact JSON, production DB·웹 순매수 데이터 아직 연결하지 않음. 운영 순위·검색 필터 승격 금지.

## 실행 및 확인
병합 후 Actions > BLUE Stock Flow Rank Pilot (READ ONLY) > Run workflow, trade_day=2026-12-29(확정 이전 거래일 예시). 실제 당일 확정 여부는 benchmark에서 검증. 아티팩트 BLUE_STOCK_FLOW_RANK_PILOT: coverage, actor/기간 순위, exact sample, 데이터 관측 시각 및 출처 포함.
- Python 단위+provider mock end-to-end PASS(30 bulk/4 exact 모의, 누락/동률 규칙/비교 불일치/휴장일 차단; 실제 KRX 호출 아님).
- Node 순환매 모듈 2/2 PASS. PR workflow에서 재실행. 실제 마감 데이터·API 권한·브라우저·독립 원천 미검증.
- 다음: 실제 artifact의 범위/검산/누락 이유 확인 → 유효한 경우 읽기 전용 최신 수급 게시 경로(작은 snapshot, 별도 거래일·수신시각, 데이터 검증 해시) → 종목 카드/업종 후보의 동일 코드+날짜 매칭. 부분 coverage면 전시장 순위 표기 금지. 3/5일 단순 합과 3/5일 연속 순매수/전환을 별개 통계로 검증. 공식 업종과 테마 사전 교차 검증 후 시황 연구; 실전 추천은 독립 기간/비용/체결 검증 이후 승인.


## 12/29 대상일 실제 실행 감사 (run 52717002839)
- 2026-12-30 18:03 KST 수집; 12/22, 23, 24, 28, 29의 양 지수 기준일 일치. capture 및 tests 성공. 원본 artifact 18227475482, ZIP SHA256 c230772b915108ad7bd6c64e5c6cbd2d4ba78fb9653a194645fa66cfb1d22256 (GitHub digest 일치), JSON SHA256 56bfa1bd765942c4a0c484384a2a6238bd4a4bbfc0ce957f4d01ca66dbc62dd7 (로그 일치), ZIP CRC 정상. 원천 재수집/독립 KIS 대조 아님.
- bulk 30, exact 15 (KOSPI 7, KOSDAQ 8). sample_failed 0, mismatches 0. 개별 exact 미샘플 행도 포함되어 있으므로 전체 금액 검증 성공으로 해석하지 않음.
- 12개 집계 전부 OBSERVED_SUBSET_ONLY. 아래 분자/분모는 동일 관측일 시장 소속 안정 코호트에서 모든 일별 actor 값이 확인된 범위.

| 시장 | 기간 | 기관 확인/대상 | 외국인합계 확인/대상 |
|---|---:|---:|---:|
| KOSPI | 1 | 857/934 (91.8%) | 684/934 (73.2%) |
| KOSPI | 3 | 846/934 (90.6%) | 540/934 (57.8%) |
| KOSPI | 5 | 836/934 (89.5%) | 485/934 (51.9%) |
| KOSDAQ | 1 | 1535/1841 (83.4%) | 1427/1841 (77.5%) |
| KOSDAQ | 3 | 1421/1841 (77.2%) | 1069/1841 (58.1%) |
| KOSDAQ | 5 | 1351/1839 (73.5%) | 896/1839 (48.7%) |

12/29 KOSPI 외국인 882/934, 기타외국인 688/934, 교집합 684. KOSDAQ 1739/1841, 1427/1841, 교집합 1427. 기타외국인 누락을 0으로 간주하면 커버리지를 부풀릴 수 있어 금지. 누락이 실제 0 거래인지 공급자 응답 조건인지 미확인. 전시장 순위 화면/추천 승격 중단.

## 기간 누적 방식 보완 (이번 PR)
- 기존 daily 모드 보존. 새 range 모드 1/3/5일의 시작일~종료일을 직접 KRX 조회하여 같은 종목·날짜의 원천 일별 합산과 비교할 수 있도록 별개 artifact 생성. 각 기간/시장/actor 응답 coverage 및 raw foreign/other_foreign 교집합 보존. 18 bulk, 최대 38 exact + benchmark 2 + membership 10, 무 DB 호출.
- raw foreign 양수 상위 중 기타외국인 누락 후보 최대 2개/시장/기간을 exact_series 표본에 추가하여 실제 외국인합계(기타외국인 포함)를 직접 확인. 기존 range 기관/외국인합계 상위 2개/기간 및 비상위 고정 대조 1개/시장, 중복 제거. 비교 가능한 exact 합계와 range 값 불일치 또는 exact 수집 실패 시 해당 시장 순위/후보 풀 모두 보류.
- exact로 검증된 소규모 후보 풀의 1/3/5일 금액은 별도 표시하며 EXACT_VERIFIED_CANDIDATE_POOL_ONLY. 부분 범위 안에서의 순위이지 전시장 순위가 아니다. 선택된 flow 표본으로 전략 성과를 추정하지 않음.
- 모의 provider end-to-end 및 누락/금액 합산/데이터 불일치 차단 테스트 통과. 12/29 동일 기간 실제 range 응답 및 커버리지 개선은 미검증.
- 병합 뒤 동일 workflow, trade_day=2026-12-29, method=range. 기존 artifact/해시와 새 자료의 날짜·범위·겹치는 금액·커버리지 비교. 완전성 또는 의도적으로 제한된 후보 범위가 검증될 때만 읽기 전용 카드 연결. DB 프리티어 부하 없이 진행.


## 기간 누적 실데이터 감사 및 1차 검색 표시 연결 (run 52737476545)
- #606 병합 main 6b64ff4ece53383bb6cbf429195dd0d176a26ff6, capture/test 성공. 12/29 대상, 같은 5거래일 및 시장별 동일 모집단. ZIP SHA256 8a7a343601dfef0b801f88070ff3f9ccd62df2944785642620675921a13b98e6 (GitHub digest 일치), JSON SHA256 aea5a196f0a047921e53e669d7a00d2a4b394eebe52f1c0c9c2593ed188ebc1a (로그 일치), CRC 정상. 18 bulk, 25 exact(12+13), 127 동일 제공자 기간 합계 비교(61+66) 불일치 0, 실패 0.
- 기존 daily 12개 그룹과 range의 동일 actor/horizon/시장/기간/분모를 확인. 양수 상위 10개 x 12그룹의 종목코드 집합 및 금액 120/120 동일. 원천 전수 일치 또는 독립 타 공급자 검증 아님. 동일일 범위 증가로 새 상위 코드가 발견되지는 않음.

| 시장 | 기간 | 기관 기존→개선 | 외국인합계 기존→개선 |
|---|---:|---:|---:|
| KOSPI | 1 | 857→857/934 | 684→684/934 |
| KOSPI | 3 | 846→875/934 | 540→809/934 |
| KOSPI | 5 | 836→877/934 | 485→831/934 |
| KOSDAQ | 1 | 1535→1535/1841 | 1427→1427/1841 |
| KOSDAQ | 3 | 1421→1631/1841 | 1069→1627/1841 |
| KOSDAQ | 5 | 1351→1673/1839 | 896→1657/1839 |

외국인 5일 범위 51.9→89.0%, 48.7→90.1%; 전 그룹 여전히 관측 부분집합. 12/29 현재 확인 가능 금액만 표시, 미확인은 누락 유지.
- 12/29 artifact 18236275190을 생성자 검증 함수로 16KB 이하의 compact TS snapshot으로 변환. source run/sha/날짜/검산 및 coverage 보존, 검증용 원시 자료 복사 없음. MarketRotation에 시장별 1/3/5일 actor별 관측 상위/직접 검산 후보 풀 별도 선택. 종목코드 표시, 이름 임의 치환 금지.
- 검색 카드에서 동일 기준일의 **확정 신호**만, 시장 구분·코드가 정확 대응되는 직접 검산 양수 금액(관측 top 및 exact 후보 풀의 MATCH) 표시. 같은 기간 양쪽 검산 양수일 때만 동반 순매수; 미게시/다른 날짜/장중 잠정은 절대로 매수/매도/0으로 판정하지 않음. 1/3/5일 집계는 중첩 기간이고 연속 순매수/전환 증명 아님. D0 마감 이후 확인이므로 사후 근거, 종가 진입 당시 활용 가능하다는 뜻이 아님. 기존 검색/추천/순위/DB writes·API calls 무변경.
- 갱신: 기존 수동 workflow에서 최신 확정 trade_day, method=range, publish_reference=true(기본 false)를 사용하면 같은 실행 산출물의 검증 통과 후 작은 웹 snapshot만 main에 commit/push. 별도 자동 스케줄 없음. 날짜 후퇴·같은 날짜 원천 변경 거부, push 경쟁은 fail closed, 이전 게시본 보존. 실제 권한/배포 경로/모바일 화면은 검증 전. GitHub main commit이 실제 웹에 보이려면 기존 배포 흐름 확인 필요.
- 로컬 Python exporter 4/4 및 Node reference 4/4 통과. 이전 12/29 원본으로 export 성공. CI/운영 배포 및 외부 독립 수급 검증 미완, 시점 일치 업종/테마별 수급/순환매 성과·3/5일 연속매수 및 전환·보유 경로는 후속 연구. 순매수 단독 필터 또는 수익 예측 점수 승격 금지.


## #607 병합 후: 순환매 후보에 동일 거래일 검산 수급 연결
- main 04243f476089630b7e6ad8acc829069491c65269, #607 병합. 기존 stock-flow snapshot은 12/29 기준이며 장중 데이터 아님.
- RotationLeaders의 이미 조회한 READY/EXACT_BENCHMARK_DATES 자료와 compact stock-flow snapshot만 이용한다. 정확히 같은 일봉 기준일 및 시장, 코드, 개별 검산 양수 금액만 연결. 날짜 불일치/관측일 미검증/미게시 시 연결하지 않는다. 별도 API/DB/스케줄/검색 점수 변경 없음.
- 기존 가격/거래대금 대장·후발 분류와 각 1/3/5 거래일 기관·외국인 수급을 한 카드에서 대조. 각 그룹에서 검산 양수 관측 종목 수와 동일 기간 기관·외국인 동반 관측 수를 고유 코드 기준으로 표시. 미확인은 순매도나 0이 아님. KRX 기준일 구성 조회와 KIS 기타 매핑은 명시적 구별. 업종 전체 순매수, 시장 테마 분류, 대장→후발 확산, 미래 수익률을 입증하지 않는다. 실제 두 데이터의 동일일 교집합 및 모바일 표시 미검증. 가격 5일 수익률과 5일 누적 유입은 계산 시작시점 의미가 다를 수 있다.
- 로컬 Node 테스트 5/5 (기존 4개 + 동일일/시장/관측일 조건, 중복 제거, 검산 누락, 매핑 출처); 원천 재수집 아님. CI/실서비스 확인 필요. 다음에는 날짜 검증된 분류 전체 모집단 및 순매수 범위를 확보하여 섹터 수급 집중도/확산을 독립적으로 연구하고, 현재 관찰 후보 외 강세 업종 확대는 별도 검증한다.


## #608 병합 후: 섹터 수급 집중도 1차 연구용 수집 (운영 연결 전)
- #608 main db125a7103eeee35523120b446c90078540c04ae, PR CI 4개 성공. 실제 모바일 및 동일일 운영 교집합 미확인.
- 보존된 12/29 range artifact(기존 로그 및 SHA-256 감사 참조)는 12개 top10과 exact 후보만 보관. 각 시장 1/3/5일 기관·외국인 관측 상위 10개 교집합 KOSPI 2/3/0, KOSDAQ 3/2/1 코드. 양수 관측 상위 집합 비교일 뿐 실제 전시장 순위, 전수 검산, 연속 매수 또는 섹터 집계 아님. 포착된 상위 코드만으로 섹터 총액을 계산하지 않음.
- 기존 수동 BLUE Stock Flow Rank Pilot에 method=sector 추가. 기존 range 원천과 검산 절차를 그대로 실행하고 메모리 전체 관측값(양수/음수/0/미확인)으로 1/3/5 거래일별 집계. 대상일 KRX 업종 분류 요청 및 unadjusted EOD 교차 확인: 시장별 분류 bulk 1, EOD bulk 1(alternative=False), 고정 샘플 exact-date EOD 1(adjusted=False), 최대 추가 6 calls. 기준일 지수 관측일은 기존 양시장 calendar 사용. 샘플 exact 날짜·종가·거래량 및 대응 분류/일봉 종가 전체 일치, 시장 membership 80% 이상 대응 확인; 오류/불일치/원천 부족이면 해당 시장 섹터 집계 보류. 동일 공급자 별도 엔드포인트 점검이며 독립 공급자 검증 아님. 공식 업종은 기준일 분류에 불과하고 3/5일 중 과거 업종 변경이나 테마 소속을 입증하지 않음.
- 시장/기간별 stable cohort에 대해 미분류를 null 별도 bucket, 순매수 누락도 null, 적격 분모 보존. 업종별 순매수 확인 범위, 매수/매도/0 종목 수, 관측 순매수 총액, 양수/음수 합계, 최대 양수 종목 비중, 시장 관측 양수 금액 비중(미분류 포함 분모), 기관·외국인 공통 확인/동반 양수 수를 포함. 전체 적격·확인 수·관측 순금액을 동일 range 원천 map과 정합성 확인. 누락 시 전 섹터 순매수라고 단정하지 않음. 상위 1개 비중은 양수 합계 기준이며 순매수 총액 기준 아님. 테마(보안·로봇 등), 선후행, 연속 매수, 가격 강세/성과 검증 안 함.
- 새 artifact flow-rank-sector.json에 분류 대조 원천 해시, 매칭 종목명/업종/종가 등, 기간별 전체 코호트 정규화 rows 및 SHA, 집계, 기존 range JSON 링크 해시를 보존. 14일 artifact의 연구 전용 결과. 새로운 DB 쓰기·읽기, 별도 서비스, 자동 스케줄, 추천 또는 웹 게시 없음. sector 모드에서 publish_reference=true여도 기존 게시 job은 range에만 실행됨.
- 로컬 기존 daily/ range 테스트 및 신규 sector 가짜 공급자 테스트 PASS. 기존 range 결과 변화 없음, full range map 전달, 중복/누락/음수/0/동반/시장 비중, 400개 분류 샘플의 날짜/가격 불일치 차단 테스트. 실제 KRX 12/29 분류/가격/수급 재수집 및 이전 원천과 비교 전. 새 섹터 집계는 UI 적용/전략 승격 전 검증 필요.
- 병합 뒤 Run workflow, trade_day=2026-12-29, method=sector, publish_reference=false. 12/29 이전 run 52737476545의 거래일/모집단/커버리지/순위/공통 금액 일치 및 신규 원천 coverage, rows hash, 별도 합계 재현 확인. 통과하면 시점 일치한 가격 상대성과와 섹터 수급의 대조 및 동일한 코드 기준 후발 확산 사례를 별 기간에서 검증. 현재 테마를 공식 업종으로 대체하지 않음.


## 실제 12/29 섹터 연구 감사 및 읽기 전용 표시 (run 52756216863)
- main fb49d5da2a1bf33a700af818e90055eb6f18b5e1, tests/capture 성공, publish skipped. ZIP artifact 18243795504 SHA256 f8be25236517f9ac34f953bca9db55336bb54dfd87e9dd5696d414c81b1907cd, GitHub digest 일치/CRC 정상. range JSON SHA256 569a6af856a5feaf1339426871c8aa0c26bf6e6624e5fd2b3b57637cd71b07e6, sector JSON 4596edbee4e6ab88b4034181ae6aa10c7b64a05a6302b8eb860033bb45ab60d5, 양쪽 로그 및 range 링크 해시 일치. 대상일 2026-12-29, 수집 2026-12-30 22:08 KST. 이전 52737476545 range artifact와 수집시각 제외 모든 객체 동일(120/120 순위 및 금액 포함).
- KOSPI 분류-가격 대응 934/934, 분류 907, KOSDAQ 1841/1841, 분류 1747, 불일치 0. 1/3/5일 stable cohort 총 8323행; KOSPI horizon별 27 그룹, KOSDAQ 각 25 그룹(미분류 포함). SQLite 독립 집계로 156 그룹 공통 분모/동반 양수 수, 312 actor 그룹 3744 지표 전부 일치, 120 순위·경계 동률·분모 및 73 exact pool 공통 행 검산 일치, 21 exact pool 값은 bulk 미확인으로 비교 불가, 127 원천 sample overlaps 불일치 0. 원천 공급자 독립 검증 아님. 전체 분류 source 해시 원문은 미보관, matched records와 표본만 확인 가능. 업종 분류/가격 대조 통과가 미래 수익률 검증은 아님.
- 관측 양수 합계 기준 top1 비중: KOSPI 전기·전자 기관 5일 51.7%, 삼성전자 +14607.1억, SK하이닉스 +10814.9억(해당 업종 순매수 합 +24608.6억은 양수·음수 관측 합); KOSDAQ 전기·전자 외국인 5일 16.9%, 종목 분산 차이. KOSPI 제약 외국인 5일 +1254.7억, 셀트리온 최대 양수 비중 71.3%. 전체 sector net으로 단정하지 않음.
- 1일 및 5일 동일 관측 코드 교집합에서 D0 및 prior4=5일-D0 계산. 예 KOSPI 전기·전자 기관 72개 prior4 +27659.6억, 당일 -3051.0억; KOSDAQ 전기·전자 외국인 259개 prior4 -515.4억, 당일 +1016.5억; KOSDAQ 제약 기관·외국인 각 107개 prior4 -26.4/-25.8억, 당일 +164.1/+130.3억(두 actor 각자 기간 교집합, 기관·외국인 동일 코드 교집합이란 의미 아님). 4일 합계 vs 1일 합계이므로 속도 비교 아님, 연속 매수/가격 전환/미래 성과 입증 아님. KRX 공식 업종으로 시장 테마를 추정하지 않음.
- 별도 SQLite 검산 exporter scripts/blue_sector_flow_export.py: 기존 range/sector raw artifact SHA 및 날짜/표본 기준 검증, 원천 rows 해시, 그룹 합계, 전체 분모, 순위/동률, exact 공통 값 재계산. 이번에는 이전 동일일 range artifact와 전체 객체 대조도 실행. 현재 compact snapshot web/src/sector-flow-data.ts를 게시용으로 동결. 원천 전체 데이터는 GitHub artifact 보관 기간 내 접근, repo에는 집계와 최대 양수 종목만 저장(약 82KB/20KB gzip, 추가 DB/API 없음). UI는 시장/기간/actor 선택, 금액/확인된 양수 종목 비율 정렬, coverage, 대장 집중도, 관측 양수 금액 비중, 동반 양수, 동일 관측 종목 D0/직전4 합계 및 미분류를 표시. 날짜 후행/장중 자료 혼합 금지. 실전 순위·추천·검색식에 미적용.
- 재현: python scripts/blue_sector_flow_export.py --sector flow-rank-sector.json --range flow-rank-range.json --run-id 52756216863 --sector-sha 4596edbee4e6ab88b4034181ae6aa10c7b64a05a6302b8eb860033bb45ab60d5 --range-sha 569a6af856a5feaf1339426871c8aa0c26bf6e6624e5fd2b3b57637cd71b07e6 --baseline prior-12-29-range.json --output web/src/sector-flow-data.ts (baseline 파일은 이전 run 52737476545에서 확보). 로컬 SQL 검산 및 Node 2/2 PASS. 신규 날짜 자동 게시/실제 모바일은 미검증·미연동. 다음은 정확 날짜·공식 업종 identity 교차 확인한 가격 상대성과와 수급을 함께 관찰, 별도 날짜의 후발 상승 확산·손익 검증.


## #610 병합 이후: 가격·수급 동일 기간 비교 연구 (운영 전용 아님)
- #610 main dda5a2a3b7134d49edc597010c507ce4d818c06b, PR CI 4종 성공. 실제 모바일/자동 최신 갱신 미검증. 12/29 기준 기존 sector/range artifact 재검산 8323행/3744 지표/120 순위/73 exact 공통값 일치. 21 exact pool 값은 bulk 미확인. 해당 artifact 유효기간 내 재사용; 새 flow 요청이나 DB 조회 없음.
- 수동 BLUE Sector Flow Price Context (READ ONLY) workflow. 기본 inputs=52756216863 및 로그에 기록된 sector/range SHA. GitHub source run identity/main/dispatch/success 및 artifact 이름 검증 후 같은 repo에서 다운로드; 기존 exporter로 두 원천 해시, 날짜, 집계 및 순위 재현 방어. 1/3/5일 수급의 시작 직전 가격일부터 끝 날까지 양 지수 동일 6거래일 확보; KRX bulk 6일x2시장, benchmark 2, fixed sample exact 2, 최대 16 calls. D0 기존 동결 분류/종가/거래량 전체 일치, 고정 sample 전 6일 일자/종가/거래량 일치, 시장별 오류 시 보류. 원천 같은 공급자이며 독립 공급자 검증 아님.
- 공식 업종은 대상일 분류만 사용. 원래 기간별 stable flow cohort 전체 보존, 모든 경로 종가/거래량/거래대금이 양수일 때만 가격 관측. 비거래/가격누락/일간 raw 종가 급변(절대 30.5% 초과) 원인별 보류; 이는 기업행동 전수 검증이 아닌 보수적 이상치 격리. 수정주가 아닌 원천 종가 변화 관측, 실현수익률·매매 타점·기업행동 조정 확인 전. 시장 상대성과는 종목 raw 종가 변화율에서 동일 기간 지수 변화율 차감(%p). 1/3/5일 기간별 적격, 가격 확인, 평균·중앙·최소·최대 변화, 상승/시장 초과 종목수. 동일 price+flow 관측 코드의 actor별 순매수/순매도/0과 가격 성과 비교, 양 actor 관측·동반 양수 별도. D0 거래대금 / 앞선 5거래일 평균 비율은 동일 6일 정상 경로만. 공급자 거래대금 단위에 대한 독립 검증 아님. 미확인은 0 아님. 동시 기간 비교로 선행성, 미래 수익, 대장→후발 확산 인과를 입증하지 않음.
- 원천 집계/price rows 해시, 날짜별 benchmark, raw close/volume/amount (D0 cohort만 보관), 가격 관측 status 및 순매수별 group 통계 artifact(14일). 가격/수급 관측 intersection은 후보 전체가 아니라 일부로 해석. local tests: fake 400행 provider exact date/sample/frozen D0 mismatch, 기간 수익/상대강도·거래대금 비율·누락·극단값·순매수/순매도/0 분리 PASS; frozen 12/29 원천 exporter 재검산 PASS. 실제 KRX price 수집 및 CI 미완료. 운영 검색식·AI 추천·DB·웹 게시·자동 스케줄 무변경.
- 병합 이후 Actions > BLUE Sector Flow Price Context (READ ONLY) > Run workflow, 기본 입력값 그대로. 이전 artifact 보존 기한 2027-01-13 전 실행. 실행 후 로그와 산출물 SHA 검증, 동일 기간 가격·수급 재계산, 공식 업종별 상대강도와 순매수·분산·거래대금의 동시 관측 분리. 후속 다른 일자/미래 거래일 성과 및 독립 원천 확인 전 실전 선별 승격 금지.


## 12/29 가격·수급 실제 결합 검산 및 화면 표시 (run 52761575163)
- #611 main 5a8f93badfefaca95e77cba12b07bea6dc8611e0, tests/capture 성공. artifact 18245453393 ZIP SHA256 1bd82f6cc90aef4564111160b8d7f9b8260c941e903b4debfdad8c1153a2a9d3 GitHub digest 일치 CRC 정상. JSON 1e630ec067fc836d351c34085e8bf89da4a2dd2dea382940beaa19cf8e294487 로그 일치. flow run 52756216863 sector/range SHA와 기존 원천 일치. 12/21,22,23,24,28,29 양 benchmark 동일 거래일. 수집 12/30 22:40 KST. frozen D0 종가·거래량 2775쌍 일치, 보관 raw 12개 시장/일자 source hash 재구성 일치. 8323행 중 가격 정상 7949, 비거래/가격검증 제외 371, missing 2, raw 이상값 1. NumPy 독립 산술/통계 계산(일간 급변 기준 정수 비교 등), 156 그룹 14976 통계 항목 전부 일치. 수급 원천 동일 코드/금액 일치. 원천 동일 KRX 공급자이며 fixed ticker series 원문 별도 보관 안 됨, 기업행동/수정주가/독립 공급자 미검증.
- 시장 지수 12/29 KOSPI +1.9332%, KOSDAQ +3.2669%. 가격확인 10개 이상 공식 업종 중 당일 시장 초과 중앙값 KOSPI 1/21, KOSDAQ 0/17. 5일 지수 KOSPI -0.9810%, KOSDAQ +0.3438%, 5일 시장 초과 중앙값 각각 21/21, 3/17. 가격 종목 중앙값은 지수 가중 수익률과 다른 통계, 전체 시장의 모든 종목이 하락했다는 뜻 아님.
- D0 코스피 전기·전자 79개 가격 중앙 +2.79%, 상대 +0.86%p, 기관/외국인 price-flow 공통 관측 순매수 각각 -3051.0/-4673.7억. 코스닥 전기·전자 가격 중앙 +2.09%, 상대 -1.18%p, +203.6/+1016.5억; 코스닥 제약 +1.93%, 상대 -1.34%p, +164.1/+130.3억. 수급·가격은 다르게 움직일 수 있으며 미래 주도주 예측 아님. 가격·actor 동시 확인 분모 각자 다름. 5일 KOSPI 건설 중앙 상대 +4.04%p, 시장 초과 30/33, paired 순매수 +843.2/+153.3억, D0 거래대금 직전5일 평균 대비 업종 중앙 0.71배: 강세 이력과 당일 거래 활성도는 별개. 단일 날짜 설명이며 후발주 선행성/진입 효과 미검증.
- 신규 exporter scripts/blue_sector_price_export.py (NumPy 필요): 동일 source SHA/날짜, 기존 섹터 exporter 재검산, 원천 가격 행과 동결 수급 rows, 지표/업종별 actor 분포 재계산. compact sector-price-data.ts(약 74KB), 동일 거래일·flow run·sector/range hash·시장·기간·업종/적격 수 검증 후 기존 SectorFlowReference에 표시. 가격 중앙/시장 대비 중앙/시장 초과 종목수/거래대금 비율/확인 분모 및 price-flow 공통 관측 순매수·순매도 중앙값 세부를 추가. 상대강도 정렬 추가, 10개 미만 소표본 표시, 다른 원천/기간은 표시하지 않음. DB/API/스케줄/검색 점수 및 추천 변경 없음. 자동 갱신·실제 모바일 검증 전. Node 2/2, 기존 frozen source audit와 독립 통계 감사 성공. 실제 후속 가격 검증/미래 성과는 별도 연구.
- 재현: python scripts/blue_sector_price_export.py --price sector-flow-price.json --sector flow-rank-sector.json --range flow-rank-range.json --price-sha 1e630ec067fc836d351c34085e8bf89da4a2dd2dea382940beaa19cf8e294487 --sector-sha 4596edbee4e6ab88b4034181ae6aa10c7b64a05a6302b8eb860033bb45ab60d5 --range-sha 569a6af856a5feaf1339426871c8aa0c26bf6e6624e5fd2b3b57637cd71b07e6 --run-id 52761575163 --output web/src/sector-price-data.ts. 후속: 독립 기간 및 D+1/3/5/10/20 거래일 미래 결과, 동일 업종 내 대장/후발 분리와 가격 경로, 공식 업종과 별도 시장 테마 연결. 운영 기준 수정 전 out-of-sample 입증 필요.


## #612 병합 후: 12/29 동결 코호트 D+1/3/5/10/20 후속 관측
- main 2e23f53ee3db2dcadb8abab6c8dd1dc4a6959e07, PR CI 5개 성공. 기존 실제 12/29 price/flow 원천 audit 재실행 8323 rows, 14976 통계·120 순위 일치. v34 이전 11월 자료의 요약은 3775 기존 신호 및 개별 actor 방향/entry-lag 집계, 동일 업종×가격×수급 개별 raw 공동 관측 원천이 아님. 12/29 새 조건을 과거 성과라고 재구성하지 않음.
- scripts/blue_sector_outcome_freeze.py는 12/29 검산 가격·수급 원천만 사용하여 5일 stable 대상 KOSPI 934/KOSDAQ 1839 총 2773 codes의 종목·업종·D0 종가/거래량·5일 기관/외국인 값·5일 시장 대비 원시 종가 변화(%p)를 날짜 고정. research/data/sector-outcome-20261229.json SHA256 f8ff7634938a398b617d7e23cce6a941f9d58ee49c981704d061ce4112eef29b; source run 52761575163/52756216863 및 원천 SHA/rows hashes 보존. 실제 원천 artifact 14일 만료 이후에도 anchor 재사용, 미래 가격/성과 없음. 운영 DB 읽기/쓰기/검색/추천/스케줄 무변경. 원천 확보 12/30 22:40 KST로 D+1 이후이며 실시간 시그널 발생 당시 실제 이용 가능했다고 주장하지 않음; D+1 retrospective, 그 외도 관찰용 계산.
- 가설/고정 정의: 같은 대상일 공식 업종별 양 actor+5일 가격 모두 관측된 공통 구성종목에서 10종목 이상 및 적격의 80% 이상(보수적 연구 gate, 최적화/실전 조건 아님). 동일 공통 코드의 상대성과 중앙값>0 및 기관합계·외국인합계 각각 순매수>0을 두 축으로 PRICE_PLUS_FLOW/PRICE_ONLY/FLOW_ONLY/NEITHER. 미분류·부족·개별 3개 값 결측 UNKNOWN, 분모 보존. actor 합계가 양수인 것이 모든 구성종목 동반 매수라는 뜻 아님. KOSPI 업종 상태 7/12/0/0/8, 종목 상태 265/502/0/0/167; KOSDAQ 업종 0/3/7/6/9, 종목 0/71/888/539/341 (상태 순서 위 4개 + UNKNOWN). 시장별 상태 분포 상이하여 시장 혼합 통계 금지. 동일 업종 집단 내 종목은 독립 사건이 아니고 단일 날짜로 전략 효과 확정 금지.
- 새 수동 BLUE Sector Outcome Follow-up (READ ONLY): cutoff 기본 2026-12-30. 같은 양 시장 benchmark 실제 D0~cutoff 거래일 및 대상일 확인, 첫 20관측일까지. KRX bulk 일별 양시장(최대 40), index 2 + exact 고정 표본 2, 최대 44 요청. frozen D0 sample 종가/거래량, 각 D+일 OHLCV exact sample 일치 여부; 실패 시 시장 보류. no-trade/missing/30.5% 초과 raw 일간 close discontinuity 격리, 기업행동/수정주가 전수 미검증. 거래정지·상폐 등 누락 추적 분모 유지, 0으로 대체하지 않음. 같은 공급자 비교이며 독립 출처 아님.
- D+1/3/5/10/20 exact maturity 별로 D0 종가 대비 terminal, 시장 초과, 해당 기간 최고가/최저가 변화, 가상의 D+1 시가 대비 terminal 값을 기록. 가격 경로 하루라도 결측/비거래이면 해당 horizon 보류. 미성숙은 IMMATURE(거래일 계산), 수익값 null. 시장별 각 상태와 업종에 eligible/observed/status counts, 승률/평균/중앙/PF/최악/최고/최대 고가/최저가 중앙/시가 기준 중앙. D0 종가·D+1 시가 실제 진입 및 비용/체결 검증 아님. 업종 요약은 각 업종 전체 anchor 코드, 상태 요약은 공통 known 조건 분리; UNKNOWN 유지. 미래 자료를 이용한 분류 재계산 없음. Artifact 14일, 이후 cutoff로 다시 수집 가능. 현재 D1만 성숙 가능, D3/5/10/20은 날짜 확보 전 미검증. 결과를 연구 화면/추천에 자동 게시하지 않음.
- 로컬 frozen source 감사 및 fixture test PASS(maturity, 누락, extreme raw, fixed sample/date/parity, anchor hash, 집단 분모). 실제 KRX D1 capture 및 CI 미완료. 병합 후 BLUE Sector Outcome Follow-up (READ ONLY) 기본 cutoff 실행. 다른 날짜 시장별 동일 조건의 독립 고정 코호트를 추가해야 통계적 결론 가능; 오래된 11월 집계와 동일한 신호로 섞지 않음.


## 12/30 D+1 실제 후속 관측 및 독립 감사 (run 52773231715)
- #613 main fa12c4ba1c221738c43ff4e42dd0467bc1111033, tests/capture 성공. artifact 18250437790 ZIP SHA256 6a87c39e08df1d0318d4ef4bc40823953b8b2df401701a9e9027e71f241b8b06 digest 일치 CRC 정상. raw outcome JSON 5925b673e551b09fbe441b9b410772393067a9884efce41a299c234c8c96b910 로그 일치. frozen anchor SHA f8ff7634938a398b617d7e23cce6a941f9d58ee49c981704d061ce4112eef29b 일치. 날짜 12/29→12/30, 12/30 23:46 KST 수집. KOSPI bulk full hash 1, KOSDAQ target subset hash 1(전체 cross-section source hash 재구성 불가); same provider 정확 sample gate 원본 실행 성공, 별도 공급자/기업행동/실체결 미검증.
- 독립 NumPy 및 표준 라이브러리 산술 검산: 52 업종 동결 상태, 13865행(2773×5 horizons), D1 2648 관측(905 KOSPI/1743 KOSDAQ), D1 125 보류(기준일 비거래 121, raw 이상 변동 2, 비거래/가격 2), D3/5/10/20 immature 11092행, 가격 계산 13240개, 통계 4340개 일치. 이후 가격으로 과거 상태 변경 없음. D+1은 원래 수급/가격 수집 시점이 12/30 22:40 KST였으므로 retrospective 관찰이지 당시 실제 사용 가능했던 거래전략 아님.
- KOSPI D1 지수 -1.1576%; 동반 강세 265, 승률 70.19%, mean +1.1229%, median +0.7376%, PF 4.9114, 시장 대비 중앙 +1.8952%p, 최대고가 중앙 +1.8216%, 최저가 중앙 -1.0405%, 최악 terminal -12.2222%. 가격만 강세 501/502, 57.88%, +0.5124%, +0.2643%, PF 2.0304, 초과 +1.4219%p, 최고/최저 경로 중앙 +1.3072/-1.2806%, 최악 -6.0797%. 업종 균등 mean +0.862/+0.455, 상위 2종목 제외 +1.053/+0.453, 가상 next-open mean +1.322/+0.710, 당일 저가 -5% 이하 7/265 vs 21/501. 평균·중앙·분산 방향 유망하나 최악은 동반 강세가 더 나쁨. PRICE_ONLY는 relative+ 이나 양 actor 업종 공통 net 조건 미충족이지 개별 무수급 단정 아님.
- KOSDAQ D1 지수 +2.27225%; FLOW_ONLY 887/888, 71.03%, mean +2.2018%, median +1.0850%, PF 7.0664, 초과 중앙 -1.1873%p, 최저가 중앙 -1.5727%, 최악 terminal -11.0738%. PRICE_ONLY 71, 67.61%, +1.8274%, +1.1622%, PF 6.8130, 초과 중앙 -1.1101%p, 최저가 중앙 -1.1494%, 최악 -3.6827%. NEITHER 539, 66.23%, +1.2278%, +0.7392%, PF 3.5045, 초과 중앙 -1.5330%p, 최저가 중앙 -1.6820%, 최악 -11.1111%. 각각 업종 균등 mean +1.879/+1.809/+1.128, 상위2 제외 +2.139/+1.233/+1.157, 다음 시가 가상 mean +1.963/+1.215/+1.254, intraday low <=-5% 56/887,5/71,36/539. 전체 시장 초과 중앙 음수. 차이는 단일 관측일과 업종 cluster에 따른 것으로 통계적 우위/필터 검증 아님. 서로 다른 시장 비교 금지. PF는 gross positive return / absolute gross negative return, 평균 손익비 아님. -5%는 위험 꼬리 관찰용이며 고정 손절 제안 아님.
- 재현 자동 감사 scripts/blue_sector_outcome_audit.py: 고정 anchor/rows hash, 동일 code/industry/state, 동일 exact 기준일 및 horizon maturity, 가격 raw path 산식 재계산, 상태별/업종별 집계 전수 대조. 추가 equal-industry 평균(미분류 제외), top2 제거, 가상 next-open mean/win, terminal 및 path low -5% 관측. 미래 capture 직후 독립 audit, 실패하면 CI 실패 및 가능하면 raw artifact 보존. 로컬 fixture+실제 source+변조 median 차단 PASS. compact 실제 감사 결과 research/data/sector-outcome-audit-20261230.json SHA256 75d782046f25d11622d326241b7b0cff9f5e153fcd775ce28847acec6c257ded (D1 및 immature 포함, 원본 artifact hash 보존), 미래 신호/운영 UI/DB/추천 변경 없음. 추가 미래 날짜 및 독립 모집단 없이는 전략 채택 금지.
