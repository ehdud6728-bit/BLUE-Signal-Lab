# FVG 코스피100 2025 — KIS 원주가 OHLCV 수집·검증 설계

상태: **CODE_PREPARED_NOT_MERGED_NOT_CAPTURED** / RESEARCH_ONLY  
기준 원본: 2025 KOSPI100 일별 구성종목·종가·거래량 V2

## 1. 목적과 기존 원본

2025년 KOSPI100 V2 원본은 KRX via pykrx 1.2.9에서 수집한 242거래일, 24,200 종목-일 기록이다. 날짜별 100개 종목이며 연간 고유 종목코드는 107개다. 24,180건은 양수 거래량, 20건은 NO_TRADE로 처리됐다. 이 원본은 close/volume만 포함하므로 FVG의 OHLC 기하와 손절 구간 계산에는 사용할 수 없다.

고정 universe 파일은 연간 V2 원본에서 107개 고유 코드를 추출한 목록이다. 107개가 매 거래일 모두 KOSPI100 구성종목이라는 뜻이 아니다. 연구 분석 시에는 신호 발생일의 일별 구성종목을 기준으로 표본을 선택해야 한다.

원본 provenance:
- Annual V2 ZIP SHA256: \`614e42bcb1b5e44137f40c2a0f2b597e81977028b1365302765edc245072a01a\`
- source.json SHA256: \`9318495c9cc4c16a86b9d92dddea80113e031d289eac00846e7d8bbf9c511542\`
- calendar SHA256: \`3aff4627e5d1aea9d206563253d7b4aca15c621a0da48b373e2491f8430f23b3\`
- rows SHA256: \`adc57ae2bf504391a315a7fd512a203b70a8058e48d823c4de29c905fadc6300\`
- unique-code list SHA256: \`ebd466baeaeed77a7094b011e9dace49efbd56d7080dacedf973c13fb2a71ea2\`
- Source workflow runs: 47516960319 / 47518082698 / 47518120856 / 47508834710

## 2. KIS 수집 범위

| 항목 | 고정값 |
|---|---|
| universe | 2025 KOSPI100 연간 union 107 codes |
| KIS 시작일 | 2024-09-02 |
| KIS 종료일 | 2026-02-27 |
| 2025 신호 관측창 | 2025-01-02 ~ 2025-12-31 |
| 선행 이력 목표 | 신호창 이전 최소 60개 유효 거래봉 확인 |
| 후속 이력 목표 | 2025년 말 신호의 20거래일 결과를 위한 최소 20개 유효 거래봉 확인 |
| 시장 | J / KRX |
| 주기 | D / 일봉 |
| 원주가/수정주가 | FID_ORG_ADJ_PRC=1 / 원주가 |
| endpoint | \`inquire-daily-itemchartprice\` |
| TR ID | \`FHKST03010100\` |
| 페이지 상한 | 종목당 5페이지 × 최대 100봉 |
| 전체 GET 상한 | 535 |
| 호출 간격 | 최소 1.75초, 병렬 호출 없음 |

2024-09-02~2026-02-27 범위는 2025 신호 계산에 필요한 선행 이동평균/ATR 구간과 최대 20거래일 후속 관측을 확보하기 위한 완충 범위다. 종목별 실제 선행·후행 유효 봉 수는 manifest에서 따로 확인한다. 신규 상장/거래정지/자료 누락 종목을 임의로 채우거나 대체하지 않는다.

KIS 공식 예제는 이 API가 한 번의 호출에 최대 100건을 반환하며 FID_ORG_ADJ_PRC=0은 수정주가, 1은 원주가라고 명시한다:
https://github.com/koreainvestment/open-trading-api/blob/main/examples_llm/domestic_stock/inquire_daily_itemchartprice/inquire_daily_itemchartprice.py

## 3. 인증·안전 경계

- BLUE의 기존 암호화 Turso 토큰을 SELECT 최대 1회로 읽는 R9 bridge만 재사용한다.
- 새 tokenP 발급/갱신은 금지한다.
- KIS는 GET 일봉 조회만 한다.
- Turso/D1 쓰기 0, 주문 0, 운영 검색기·PWA·DB·Worker 변경 0.
- KIS 429/EGW00201 및 401/403은 전체 수집을 즉시 중단한다. 부분 데이터를 완전 수집처럼 게시하지 않는다.
- 일반 종목별 데이터 오류는 해당 종목을 SOURCE_UNAVAILABLE로 기록하고 다음 종목을 계속한다.
- API 응답 원문, 키, 토큰, DB 연결정보는 저장하거나 로그에 남기지 않는다.
- 기본 dry_run은 네트워크·비밀키·DB 접근이 없다. token_check는 기존 토큰 SELECT만 하며 KIS GET은 0회다. capture는 main에서만, confirm_fixed_scope=true가 있어야 실행한다.

## 4. 데이터 처리

- 거래량 > 0: OHLCV 유효성(양수 OHLC, high/low 관계, 정수·범위, 날짜·코드·중복·페이지 순서)을 확인해 TRADED로 저장한다.
- 거래량 = 0: NO_TRADE로 분류하고 사용 가능한 OHLC는 모두 null로 둔다. 공급자가 반환한 OHLC는 provider_* 필드에만 보존한다. 이월 가격을 거래 종가/봉으로 사용하지 않는다.
- 페이지는 날짜 내림차순, 최대 100행이어야 한다. 다음 페이지 종료일은 직전 페이지의 가장 오래된 날짜 전날로 이동한다.
- 종목별 최초/최종 날짜, 전체 행, 유효 거래봉, 무거래봉, 선행 60봉, 후행 20봉 여부, 페이지별 응답 SHA256을 기록한다.
- 5페이지로 기간을 완성하지 못하면 해당 종목은 불완전으로 처리한다.

## 5. 교차검증 계획과 한계

KIS 원주가 OHLCV capture 이후 기존 KRX V2의 일별 구성종목과 날짜를 결합해 비교한다.
- 2025 KRX V2의 24,180 TRADED 종목-일에 대해 KIS 거래봉 존재, 종가, 거래량을 비교한다.
- KRX V2의 20 NO_TRADE는 KIS의 NO_TRADE 또는 미수신으로 구분한다. KIS에서 거래봉으로 나타나면 충돌로 기록한다.
- 날짜별 KOSPI100 구성 밖의 선행/후행 KIS 행은 보존하되 2025 구성원 parity 분모에 넣지 않는다.
- 종가/거래량이 일치해도 두 공급원의 upstream 원천이 완전히 독립이라는 뜻은 아니다.
- KRX V2에는 시가·고가·저가가 없으므로 KIS open/high/low는 이 대조로 독립 검증되지 않는다. OHLC의 제2 원천 검증과 수정주가/기업행위 검증은 별도 미완료 항목이다.

KRX OPEN API에는 2010년 이후 유가증권 일별매매정보 서비스가 존재하며 별도 API 인증키가 필요하다. 다만 이 PR에서 해당 API의 세부 출력 필드, 이용 승인, 실제 접근 가능 여부는 확인하지 않았으므로 OHLC 검증 원천으로 간주하지 않는다:
https://openapi.krx.co.kr/contents/OPP/USES/service/OPPUSES002_S2.cmd?BO_ID=JvJFzlAENzZlPBDNGAWC

## 6. 지정학 위험기간과 매매 규칙

사용자 요구는 지정학적 위험 시기를 연구 표본에서 제외하는 것이다. raw OHLCV는 전체 기간을 보존하고 분석 단계에서만 제외한다. 이전 대화에서 제안된 2025-06-01~2025-06-30 및 2026-02-28~2026-04-30 기간은 아직 GPR 원본으로 독립 검증된 날짜 정의가 아니다. 최종 연구 전에 사전 정의·근거를 별도 고정해야 하며, 신호 형성부터 20거래일 관측 종료까지 제외기간과 겹치는 사례를 어떻게 처리할지도 기록한다.

이 PR은 FVG 정의, BOS 조건, 진입/손절/목표, 1:3 손익비, ATR14, 보유기간, 거래비용을 새로 확정하지 않는다. 기존 FVG Pilot 및 Risk/Reward V1은 탐색 결과로 유지하며 본 KIS 원본 수집만으로 기존 결과를 재검증·승격하지 않는다.

## 7. 재현과 실행

GitHub Actions:
\`.github/workflows/blue_fvg_kospi100_kis_ohlcv_2025.yml\`

실행 순서:
1. PR CI의 Node/Python 오프라인 테스트 통과 및 코드 검토
2. PR 병합
3. workflow_dispatch 기본 dry_run
4. mode=token_check로 기존 암호화 토큰 상태 확인(시세 GET 0회)
5. 실제 수집을 진행할 때만 mode=capture와 confirm_fixed_scope=true 지정
6. 산출물 \`FVG_KOSPI100_KIS_2025_RAW_OHLCV.csv\`, \`FVG_KOSPI100_KIS_2025_SOURCE_MANIFEST.json\`, \`FVG_KOSPI100_KIS_2025_RUN_SUMMARY.json\` 다운로드
7. 기존 KRX V2 ZIP의 source.json을 추출한 뒤 다음 감사 스크립트 실행:

\`\`\`bash
python scripts/research_fvg_kospi100_kis_audit.py \\
  --krx-source-json /path/to/source.json \\
  --kis-csv /path/to/FVG_KOSPI100_KIS_2025_RAW_OHLCV.csv \\
  --kis-manifest /path/to/FVG_KOSPI100_KIS_2025_SOURCE_MANIFEST.json \\
  --out output/FVG_KOSPI100_KIS_2025_AUDIT.json
\`\`\`

현재 상태는 코드 작성 및 오프라인 CI 대기다. 실제 token_check, KIS GET, KIS 원본 수집, KRX/KIS parity는 실행 전이다. CI 성공도 실데이터 확보·정확성·독립성 검증 성공을 뜻하지 않는다.

## 8. PR CI 실제 결과 — 2026-12-05
- PR #452 CI run 47522292246: **success**.
- Node collector tests: 14/14 통과.
- Python KRX/KIS audit tests: 7/7 통과.
- Offline dry_run: `DRY_RUN_NO_REMOTE_REQUESTS`.
- Manual token_check/capture job: skipped. 실제 Turso SELECT 및 KIS GET은 0회.
- 초기 CI에서 테스트용 미선택 종목 코드가 실제 frozen universe 안에 있었던 문제와, 엄격한 감사 조건에 mock manifest가 불완전했던 문제가 발견되어 수정했다. 최종 실행은 모두 통과했다.
- PR #452는 문서·연구 코드 전용으로 main 병합 대기 상태다. 병합 후에도 기본 dry_run 및 token_check를 먼저 거쳐야 하며, 실제 capture는 고정 107종목/기간과 최대 535 GET을 확인한 수동 실행으로 분리한다.
