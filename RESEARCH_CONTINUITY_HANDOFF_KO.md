# BLUE Signal Lab — 기존 검색식 고도화 / 종목별 리듬 병행 연구 인계서
기준일 2026-11-30 KST. 버전 V1.0. 연구 전용(RESEARCH_ONLY).
## 1. 사용자 결정 — 변경 금지
- A축(주 연구): 기존 검색식 고도화. 기존 조건식을 유지한 채 좋은 검색 시점, 성공/실패 특징, 눌림·추세전환 포착 지연을 개선한다. 밴드폭·이평선·구름대·추세선·파동·수급 등 이전 연구 자산을 계승한다.
- B축(별도 신규 옵션): 종목별 동적 리듬/패턴 적합도 변화의 초기 징후 감지. 해성디에스(195870)부터 시작. 기존 검색식 필수 필터나 전제조건이 아니다. 신규 지표 설정 최적화나 고정 주기 주장 금지. 탐색 표본 최근 3·5·10·20회; 3회도 탐색하되 신뢰도 구분. 각 의사결정 당시 이미 확정된 성과만 사용하고 다음 발생에 고정 적용. A/B는 병행하고 성과를 분리한다.
- 사용자가 폐기/중단한 전략은 재개 금지. 개별 과거 결정의 정확한 목록은 아직 전수 확인되지 않았으므로 과거 전략 활성화, 이름변경 재연구, 신호 결합 금지. 이번 구조 손절·임의 재진입 조건 추가 연구는 중단. 55일 돌파 전략은 Stock-Hunter 별도 트랙으로 남기며 임의로 BLUE에 옮기지 않음. 거래대금 500억은 필수 매수 기준으로 강제하지 않음.
- 기존 LIVE/SEARCH/WATCH, DB, UI, 주문/청산, 랭킹, 운영 배포 불변. 기존 검색식 고도화는 연구 목표이며 검증 및 승인 전 운영 반영 금지. 두 저장소의 원본을 수정/덮어쓰기 금지.
- 연구 결과는 실제 사례 종목명/코드와 원본 가격 경로, 날짜/성과, 성공·실패 모두 제공. 사용 가능한 독립 시세 및 기업행위/수정주가, PIT 분모, 데이터 누락/중복/정확성 검증. 미검증은 미검증으로 기록.
## 2. 확인된 기존 연구 원천 및 상태
- Stock-Hunter 고정 commit f42a8f592e1b2dd4689d1f78142f766ffb106db3 (전체 tree 1568개 항목, truncated=false); BLUE 고정 commit 08eae655703b21f0945a6e14761550f387f15bee (전체 tree 843개 항목, truncated=false). 아래 인덱스는 파일/디렉터리 존재 조사이지 전체 수익성 인증이 아니다.
- Stock-Hunter 루트 STOCK_HUNTER_RESEARCH_HANDOFF_KO.md(2026-11-19): ENV10/20, 추세선 트랙 분리. 고정 300건 ENV10_ONLY 37건 D+20 평균 +1.851956%, 최고 한 건 제외 -0.437111%라고 기록. R5 3종목 선 사건 506건, 고유 종목·날짜 368건, D+20 완비 500건; 독립 시세/PIT/OOS 미완. 인계서 기록 인용이며 이번 독립 재검산 아님. R1-D27A의 비이동 BB BREAK/RECLAIM과 BLUE 운영의 26일 이동 BB는 다른 식. R1-D27C 고정 300건 수급 계획, 공식 독립 KRX export PENDING.
- R1-D100 band_structure.py: BB20/30/40 K=2, ddof=0, 미이동, 상대/절대폭과 5/20일 변화(pp), 상하단 기울기. ENV20/40 ±10%, 상대폭 20% 고정. BLUE ENV20_LOWER_TOUCH는 ±20% 하단 최초 터치, ENV20/40은 중심선 몸통 교차. 혼용 금지.
- R1-D101 모든 13 MA(3,5,10,20,30,40,60,112,120,224,240,448,480), 선행 D-20/-10/-5/-1/0. R1-D102 MA 리본 FAST/MID/LONG/ALL 두께·높이·가속도, 일목 9/26/52, 표시 시프트26; README에 단위/합성 검증 기록, 3종목 실제 GitHub 실행 미검증으로 명시. R103 MA 역할 가설, R104 동시 평가, R105 전체 사건·사례, R106~109 변곡·추세선·캔들, R110 시간 순서, R111~112 활성선/다중 스케일, R113~114 구조형, R115 독립 비교, R116~117 추세선 생명주기, R118 BB/ENV×거래대금×추세선. 각 README 확인. R118 README는 3종목 부분 스모크, 200~500종목 미실행, GitHub 미적용 상태라고 기록(현재 파일은 존재; 실행 여부 추가 대조). 이들 결과를 승자 전략으로 채택하지 않는다.
- blue20 계열 포함 나머지 항목은 존재 인덱스 작성 완료, 원본 산출물·사용자 중단 결정·검증 결과 매핑은 미완. 이름이 비슷하다는 이유로 새로 실행하지 않는다.
## 3. 최근 BLUE 실행/실제 원본 확인
- 46364488847 confirmed structure: success, ZIP SHA256 7d92ee0ad044279eeeedb8d61f69bb070a769eab7cf70c71dbf19f1746ab8998 일치. 3775 복원 신호, 4977 기존 정책 parity(log), 40일, 46 사례. 중단 연구 참고 보존.
- 46366714697 existing pattern pullback: success, ZIP SHA256 2d2194065fe6f611228d2f294d19932a43a0796e7fbb7e56f04253753ee429d4 일치. 3775 복원 신호(실시간 원발견 아님), 1512 연결, 중복제거 1337 재검색; 5일 EARLY 473(82 hit15/166 down10, 평균 -1.8274%, 중앙 -2.5699%), LATE 422(54/176, -2.9244%, -2.9636%); EARLY 10일 472(104/252, -4.3352%, -4.8136%), LATE 10일 성숙 0. 전체 30 사례. 같은 기간 기술통계, +15/-10 비배타. 재검색이 없는 구간 미분석. 기존 밴드폭·구름대 등 누락은 보완 대상. 종목별 적합도나 수익성의 검증 아님.
- 46377088357 해성디에스 2026-11-09 진단 success, ZIP SHA256 9f9ea92d1684240c4ef85e9640e305d7ae10ad97ebc23263d55b61e730c3e636 일치. 실제 진단명 해성디에스, NO_ENABLED_SIGNAL_ON_TARGET_DAY. OHLC 33700/37100/33700/35750, 전일 저가 31700<전일 ENV 하단38388, 당일 고가37100<당일 ENV 하단37326. 9개 기본 진단 predicate 모두 false, 진단 리스트에는 ALT/RECLAIM 개별값 없음. FinanceData/marcap 비수정주가, 전체 종목 2610·155 검색, 원복원 KRX 범위와 동일성 추가 확인 필요.
## 4. 이번 세션 병행 예비 분석(실제 ZIP을 열어 계산)
입력: 46377088357 SYMBOL_ANALYSIS.json chart.bars 180개(2026-02-11~11-09), OHLC 양수/날짜 순서·중복·고저 무결성 확인. 이 데이터에는 224/448/480일 독립 재계산 이력 및 일별 거래대금·수급 전체가 부족. A/B 동일 입력 재사용. pandas rolling ddof=0 vs Python statistics.pstdev/mean 전 유효 폭 항목 대조(오차 <1e-8). 기존 R1-D100 계산과 동일한 미이동 폭; 운영 신호의 이동 밴드와 별개. 데이터 공급자 독립 검증 아님.
### A — 밴드폭 재연결
| 날짜 | 종가 | BB20폭% | BB30폭% | BB40폭% |
|---|---:|---:|---:|---:|
| 11/5 | 37400 | 57.71 | 64.11 | 57.66 |
| 11/6 | 33700 | 57.63 | 70.40 | 62.54 |
| 11/9 | 35750 | 56.39 | 74.68 | 66.11 |
11/9의 5거래일 폭 변화: BB20 -4.62pp, BB30 +19.98pp, BB40 +14.54pp. 단기 수축/중기 확장 동시 관찰, 방향 예측/반복성은 미입증. 날짜별 기존 신호 미충족 상세 및 구름대/변곡 등과 결합한 비교는 다음 단계(새 조건식 아님).
### B — 최근 성과가 알려진 시점 기준의 리듬 예비 검토
기존 ENV20_LOWER_TOUCH 기술식 재현(180봉 내 rolling20, 전일 low>전일 하단, 당일 low<=하단<=high). 전체 선별 필터 검증 아님. 5일 결과 완비 6개: 6/8 +23.1988%, 7/3 -1.6556%, 7/14 -11.0197%, 7/29 +36.8283%, 10/19 -16.9000%, 10/22 +16.9897%; 11/5 미성숙(11/9 cutoff). 다음 시가→D+5 종가, 비용 미반영. 7/29 평가 직전 성숙 최근3 평균 +3.5078%; 10/19 및 10/22 당일 확정된 최근3 평균 +8.0510% 동일(10/19 결과는 10/22 아직 미확정, 사용 금지). 성과 급변 및 미확정 표본 처리 예시; 6건만으로 리듬 예측력 판단 불가. 11/5 결과를 당일 자료에 역주입 금지.
## 5. 병행 로드맵 및 상태
| 작업 | 축 | 상태 |
|---|---|---|
| 전체 Git tree 인덱스 및 인계서 | 공통 | 완료(파일 존재, 주요 README) |
| 각 연구 원본·실행·검증·사용자 중단 결정 연결 | 공통 | 진행 필요; 이번 전체 산출물 내용 검증 아님 |
| 밴드폭 정의 차이/해성디에스 예비 계산 | A | 실제 180봉 완료 |
| 11/9 기존 조건 미충족 진단 | A | 기본 진단 확인; ALT/RECLAIM 개별·동일 scanner scope 미확인 |
| 해성디에스 전체 거래일 기존 패턴 시점 복원/폭·구름·변곡·수급·파동 비교 | A | 장기 원본 및 동일 스캐너 검증 필요 |
| 6개 기존 ENV 발생, 확정 최근3 예비 비교 | B | 실제 180봉 완료, 예측력 미확인 |
| 3/5/10/20회 walk-forward, 반응 시차/변화 조기 감지와 오탐 평가 | B | 장기 원본, 날짜별 기존 패턴 기록 확보 후 |
| 기존 패턴 고도화 vs B 추가 정보 비교(동일 날짜/대상/비용) | 공통 | 미실행; 독립 기간에서 검증 후 사용자 승인 |
두 축을 분리해 결과 보고. A: 기존 검색 성과/시점 개선 가능성, B: 별도 신규 선택형 리듬의 증분 가치. 최근 표본 소수도 포함, 미성숙/미관측 UNKNOWN. 중복 관측/겹친 보유 기간·변동성/업종·시장 상태/데이터 누락·시도 횟수 및 다중비교를 기록. 평가 지표 n, 고유 종목·날짜, +15/-10, 평균/중앙, 반응 시차, 오탐/누락, 비용 가정; 선행 정보/사후 라벨 분리. B의 선행 징후를 과거 저점 확정값으로 만들지 않는다. 실제 체결/독립 OOS 미확인 시 실전 전략 승격 금지.
## 6. 현재 실행 인덱스(재현)
- [기존 눌림](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/46366714697), [구조 재진입 참고](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/46364488847), [해성디에스 진단](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/46377088357)
- [기존 방향 연구 workflow](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/workflows/blue_direction_features.yml), [기존 종목 진단 workflow](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/workflows/blue_market_scan_research_only.yml).
- 기존 동결 원본 digest 48e936147d4bb560f36c62545bccae3b48aa1a185ff41b3ff81740fc7be5e3cf; flow cache run 46356851636. 새 데이터가 확보되면 동일 정의를 적용하고 원본 hash/거래일/수정주가 여부를 기록한다.
- 진행 보고는 A/B 분리, 실제 수행 작업·증거 링크/해시·검증 완료·미검증/실패·다음 업무·사용자 개입 필요 여부 포함. 실행 성공과 투자 성과를 구분. 변경이 있을 때마다 인계서 갱신; 자동 보고는 읽기 전용이며 코드 작성/병합/실행/배포를 자율적으로 완료했다는 의미가 아님.
## 7. 전수 파일 인덱스 1차
Stock-Hunter 연구 디렉터리 71개, 루트 계획/인계 문서 40개, BLUE 연구 관련 파일 34개(경로·이름 기반 분류; 기타 scripts/workflows/archive도 실제 내용 감사 필요). 각 링크는 고정 커밋. 이름만으로 재사용 가능·성과·중단 여부 확정하지 않음.
### Stock-Hunter research_projects
- [blue20_bb_pullback_resistance_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_bb_pullback_resistance_research)
- [blue20_candle_exhaustion_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_candle_exhaustion_research)
- [blue20_early_wave_pullback_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_early_wave_pullback_research)
- [blue20_effective_lines_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_effective_lines_research)
- [blue20_eight_variants_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_eight_variants_research)
- [blue20_investor_accumulation_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_investor_accumulation_research)
- [blue20_ma_structure_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_ma_structure_research)
- [blue20_multifactor_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_multifactor_research)
- [blue20_price_interaction_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_price_interaction_research)
- [blue20_profile_cloud_avwap_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_profile_cloud_avwap_research)
- [blue20_pullback_reset_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_pullback_reset_research)
- [blue20_repeated_resistance_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_repeated_resistance_research)
- [blue20_rsi_delay_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_rsi_delay_research)
- [blue20_structure_validation_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_structure_validation_research)
- [blue20_trend_stop_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_trend_stop_research)
- [blue20_trendline_change_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_trendline_change_research)
- [blue20_vp_signal_audit_research](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/blue20_vp_signal_audit_research)
- [closebet_env_ab_20261118](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/closebet_env_ab_20261118)
- [closebet_env_ab_20261119](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/closebet_env_ab_20261119)
- [closebet_env_context_20261119](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/closebet_env_context_20261119)
- [closebet_env_year_audit_20261119](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/closebet_env_year_audit_20261119)
- [closebet_source_parity_20261117](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/closebet_source_parity_20261117)
- [data](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/data)
- [r1d100](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d100)
- [r1d101](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d101)
- [r1d102](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d102)
- [r1d103](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d103)
- [r1d104](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d104)
- [r1d105](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d105)
- [r1d106](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d106)
- [r1d107](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d107)
- [r1d108](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d108)
- [r1d109](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d109)
- [r1d110](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d110)
- [r1d111](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d111)
- [r1d112](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d112)
- [r1d113](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d113)
- [r1d114](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d114)
- [r1d115](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d115)
- [r1d116](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d116)
- [r1d117](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d117)
- [r1d118](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d118)
- [r1d96](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d96)
- [r1d97](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d97)
- [r1d98](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d98)
- [r1d99](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/r1d99)
- [trendline_breakout_quality_20261119](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_breakout_quality_20261119)
- [trendline_exit_capture_r15_20261121](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_exit_capture_r15_20261121)
- [trendline_exit_timing_r6_20261119](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_exit_timing_r6_20261119)
- [trendline_failure_screen_r13_20261121](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_failure_screen_r13_20261121)
- [trendline_kis_failure_r17_20261122](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_kis_failure_r17_20261122)
- [trendline_multifactor_exit_r7_20261119](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_multifactor_exit_r7_20261119)
- [trendline_price_lineage_r8_20261119](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_price_lineage_r8_20261119)
- [trendline_resistance_exit_diagnostics_r11_20261120](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_resistance_exit_diagnostics_r11_20261120)
- [trendline_resistance_targets_r10_20261120](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_resistance_targets_r10_20261120)
- [trendline_signal_expectancy_r12_20261121](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_signal_expectancy_r12_20261121)
- [trendline_structure_exits_r14_20261121](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_structure_exits_r14_20261121)
- [trendline_true55_r19_20261122](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r19_20261122)
- [trendline_true55_r20_ma_exit_20261123](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r20_ma_exit_20261123)
- [trendline_true55_r21_phase_exit_20261123](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r21_phase_exit_20261123)
- [trendline_true55_r22_level_reclaim_20261123](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r22_level_reclaim_20261123)
- [trendline_true55_r23_entry_quality_20261123](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r23_entry_quality_20261123)
- [trendline_true55_r24_entry_risk_20261123](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r24_entry_risk_20261123)
- [trendline_true55_r25_big30_20261123](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r25_big30_20261123)
- [trendline_true55_r26_tail_guard_20261123](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r26_tail_guard_20261123)
- [trendline_true55_r27_early_phase_20261123](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r27_early_phase_20261123)
- [trendline_true55_r28_2026_oos_20261124](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r28_2026_oos_20261124)
- [trendline_true55_r29_frozen_d0_20261124](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r29_frozen_d0_20261124)
- [trendline_true55_r30_winner_anatomy_20261124](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r30_winner_anatomy_20261124)
- [trendline_true55_r31_locked_unseen_cohort_20261124](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_true55_r31_locked_unseen_cohort_20261124)
- [trendline_unseen_tickers_r16_20261121](https://github.com/ehdud6728-bit/Stock-Hunter/tree/f42a8f592e1b2dd4689d1f78142f766ffb106db3/research_projects/trendline_unseen_tickers_r16_20261121)
### Stock-Hunter 루트 프로토콜/인계
- [R1D10_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D10_PREDECLARED_PROTOCOL.json)
- [R1D11_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D11_PREDECLARED_PROTOCOL.json)
- [R1D12_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D12_PREDECLARED_PROTOCOL.json)
- [R1D13_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D13_PREDECLARED_PROTOCOL.json)
- [R1D14_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D14_PREDECLARED_PROTOCOL.json)
- [R1D15_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D15_PREDECLARED_PROTOCOL.json)
- [R1D16_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D16_PREDECLARED_PROTOCOL.json)
- [R1D17_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D17_PREDECLARED_PROTOCOL.json)
- [R1D18_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D18_PREDECLARED_PROTOCOL.json)
- [R1D19_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D19_PREDECLARED_PROTOCOL.json)
- [R1D20_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D20_PREDECLARED_PROTOCOL.json)
- [R1D22_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D22_PREDECLARED_PROTOCOL.json)
- [R1D23_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D23_PREDECLARED_PROTOCOL.json)
- [R1D24_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D24_PREDECLARED_PROTOCOL.json)
- [R1D25_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D25_PREDECLARED_PROTOCOL.json)
- [R1D26C_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26C_PREDECLARED_PROTOCOL.json)
- [R1D26D_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26D_PREDECLARED_PROTOCOL.json)
- [R1D26E_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26E_PREDECLARED_PROTOCOL.json)
- [R1D26F_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26F_PREDECLARED_PROTOCOL.json)
- [R1D26G_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26G_PREDECLARED_PROTOCOL.json)
- [R1D26H_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26H_PREDECLARED_PROTOCOL.json)
- [R1D26I_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26I_PREDECLARED_PROTOCOL.json)
- [R1D26K_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26K_PREDECLARED_PROTOCOL.json)
- [R1D26L_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26L_PREDECLARED_PROTOCOL.json)
- [R1D26M_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26M_PREDECLARED_PROTOCOL.json)
- [R1D26N_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26N_PREDECLARED_PROTOCOL.json)
- [R1D26O_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26O_PREDECLARED_PROTOCOL.json)
- [R1D26P_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26P_PREDECLARED_PROTOCOL.json)
- [R1D26Q_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26Q_PREDECLARED_PROTOCOL.json)
- [R1D26R_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26R_PREDECLARED_PROTOCOL.json)
- [R1D26U_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26U_PREDECLARED_PROTOCOL.json)
- [R1D26V_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26V_PREDECLARED_PROTOCOL.json)
- [R1D26_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D26_PREDECLARED_PROTOCOL.json)
- [R1D27A_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D27A_PREDECLARED_PROTOCOL.json)
- [R1D27B_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D27B_PREDECLARED_PROTOCOL.json)
- [R1D27C_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D27C_PREDECLARED_PROTOCOL.json)
- [R1D27D_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D27D_PREDECLARED_PROTOCOL.json)
- [R1D9_PREDECLARED_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/R1D9_PREDECLARED_PROTOCOL.json)
- [RESEARCH_LAB_CONSOLIDATION_PROTOCOL.json](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/RESEARCH_LAB_CONSOLIDATION_PROTOCOL.json)
- [STOCK_HUNTER_RESEARCH_HANDOFF_KO.md](https://github.com/ehdud6728-bit/Stock-Hunter/blob/f42a8f592e1b2dd4689d1f78142f766ffb106db3/STOCK_HUNTER_RESEARCH_HANDOFF_KO.md)
### BLUE 관련 tools/turso 후보
- [ai-pattern-horizons-audit.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/ai-pattern-horizons-audit.mjs)
- [combined-pattern-factors.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/combined-pattern-factors.mjs)
- [confirmed-structure-reentry.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/confirmed-structure-reentry.mjs)
- [direction-research.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/direction-research.mjs)
- [discovery-high15-case-seal.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/discovery-high15-case-seal.mjs)
- [discovery-high15-case-study.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/discovery-high15-case-study.mjs)
- [discovery-high15-conditional.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/discovery-high15-conditional.mjs)
- [discovery-high15-within-signal.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/discovery-high15-within-signal.mjs)
- [discovery-high15.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/discovery-high15.mjs)
- [env20-pullback-factors.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/env20-pullback-factors.mjs)
- [existing-pattern-pullback.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/existing-pattern-pullback.mjs)
- [global-corrected-high15-replay.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/global-corrected-high15-replay.mjs)
- [joint-flow-cache.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/joint-flow-cache.mjs)
- [joint-path-flow.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/joint-path-flow.mjs)
- [kis-flow-source-probe.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/kis-flow-source-probe.mjs)
- [pattern-exit-export.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/pattern-exit-export.mjs)
- [pattern-exit-publish.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/pattern-exit-publish.mjs)
- [post-target-dynamic-exit.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/post-target-dynamic-exit.mjs)
- [price-structure-10-20.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/price-structure-10-20.mjs)
- [private-pattern-charts.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/private-pattern-charts.mjs)
- [provisional-pattern-publish.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/provisional-pattern-publish.mjs)
- [research-universe-gap-export.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/research-universe-gap-export.mjs)
- [research-v2-eod-export.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/research-v2-eod-export.mjs)
- [research-v2-history-runner.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/research-v2-history-runner.mjs)
- [research-v2-signal-import.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/research-v2-signal-import.mjs)
- [run-price-structure-10-20.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/run-price-structure-10-20.mjs)
- [sector-turnover-context.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/sector-turnover-context.mjs)
- [stockhunter-r16-kis-history.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/stockhunter-r16-kis-history.mjs)
- [stockhunter-r28-unseen2026-kis-capture.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/stockhunter-r28-unseen2026-kis-capture.mjs)
- [stockhunter-r31-new30-kis-capture.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/stockhunter-r31-new30-kis-capture.mjs)
- [stockhunter-r9-kis-bridge.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/stockhunter-r9-kis-bridge.mjs)
- [structural-stop-reentry.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/structural-stop-reentry.mjs)
- [target-market-context.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/target-market-context.mjs)
- [target-research-reuse.mjs](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/blob/08eae655703b21f0945a6e14761550f387f15bee/tools/turso/target-research-reuse.mjs)
## 8. 다음 채팅에 전달할 문장
BLUE Signal Lab의 RESEARCH_CONTINUITY_HANDOFF_KO.md 최신본을 먼저 읽고 A(기존 검색식 고도화)와 B(해성디에스 중심 종목별 리듬 신규 선택형 옵션)를 병행하십시오. 기존 연구 자산·중단 결정·실데이터 검증 기록을 계승하고, 운영 검색식/DB/배포는 승인 없이 변경하지 마십시오. A/B의 실제 성공·실패 종목 차트와 미검증 항목을 함께 보고하십시오.

## 9. 2026-11-30 후속 A/B 실제 예비 검산 (PR #309 예정, 번호는 실제 PR 확인)
PR #308 병합 831923d61d16c00a5d9179d34fbb823284de2340. 46377088357 ZIP 해시 재확인, 실제 180봉 날짜·OHLC 무결성, BB20/30/40 폭·FAST/MID 리본 두께·일목 현재 구름 폭을 pandas와 Python statistics/고저 직접 계산으로 778개 대조(오차 <1e-8).
A: 11/5,11/6,11/9 BB20 폭 5일변화 -3.517,-4.588,-4.624pp; BB30 +10.646,+16.337,+19.979pp; BB40 +8.073,+12.040,+14.543pp. FAST 구름 높이 21.992,28.242,15.069%; FAST 폭 5일변화 +1.827,+8.585,+14.466pp. MA5 일간 -5.998,-6.036,-5.032%; MACD 히스토그램 -900.171,-1287.624,-1303.665. 단기 하락 감속과 구름 높이 하락에도 단기 MA 폭 확장/중기 BB폭 확장/MACD 악화 공존. 방향 예측 미확인. 기존 R102 정의에서 MID는 61일, FAST 161일, 일목 현재 구름 103일 유효; LONG/ALL 0일. 독립 가격원·수급·동적 추세선 미검증.
B: 6개 성숙 ENV20_LOWER_TOUCH 신호 중 최근 3개 확정 결과 평균을 다음 신호에 참조 가능한 사례는 7/29(+3.508%, 실제 D+5 +36.828%), 10/19(+8.051%, 실제 -16.900%), 10/22(+8.051%, 실제 +16.990%). 10/19 성과는 10/22 미성숙으로 제외. 최근 평균 양수라도 다음 실패 발생. 11/5 당시 최근3 +12.306%, 11/9 cutoff에서 D+5 미성숙. 3회 예측력 검증 아님; 새 임계값 선정 없음.
다음 공통 입력 확보를 위한 기존 R11 진단 workflow 선택형 research_history_export 추가(2024~2026, 195870, asof 2026-11-27, publish=false/off). 원본 OHLCV/거래대금 및 기존 기술 지표·신호 predicate 전체를 CSV로 보존하고 진단 당일 OHLC/기본 predicate/봉 수 대조. 현재 변경은 코드 작성 단계, CI/실데이터 실행 미검증. 기존 정상 실행 분기 변경 없음; 원본 소스 수정주가/독립성 검증은 별도. 이력 확보 후 A: 기존 연구 지표 연결·모든 날짜 비교, B: 확정 시점 기준 3/5/10/20 walk-forward. 실전 적용/폐기 조건 재실행 금지.

## 10. 장기 708봉 A/B 실제 분석 — 2026-11-30
원천: [Actions 46395203453](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/46395203453), artifact 15366190919. 실제 ZIP SHA256 00624e69164b178f25da17489d7d18bee8dd650f46098cff030eb8ffdbefd05c, 내부 SYMBOL_RESEARCH_HISTORY.csv SHA256 389042a9c837bca155eb62bce3b36bac97493ea9a53ea5e69b2f8d287c3a4a54 일치. 708봉/75열, 2024-01-02~2026-11-27, 날짜 중복0, OHLC 무결성·양수/거래량·대금 비음수 확인. 이전 두 180봉 진단 chart 각각 OHLCV 900개 값 일치. MARCAP baseline + 마지막 날짜 KRX pykrx; 전 기간 독립 시세/수정주가/거래일 완전성 인증 아님. 동일 날짜 2025~26 입력 run46387058088 시장 599검색, 2024~26 입력 604검색: 이력 길이 차이로 시장 전역 동일성 미확인. 이번 분석 해성디에스 한 종목, 기술 predicate 복원만. 기존 검색기 전체 선별/실시간 원발견 아님. 전체 16개 기존 BB/ENV predicate 708×16=11,328개 Python statistics 기반 독립 계산 일치(동일 원천). 기존 R100 BB폭, R102 MA 구름대 폭/높이 및 사후수익 직접 슬라이스 추가 대조 11,776개 일치. 장기 구름대 유효 229봉(2025-12-19 이후), FAST 689, MID 589, 일목 현재 631. 추세선/매물대/수급은 이번 계산에 미통합. 
### A 기존 검색식 개선
250봉 이상 이력(2025-01-09 이후), 다음 거래일 시가→D+h 종가, 수수료 미반영, 5/10/20일 성숙 사례만. 기존 기술 predicate 중 ENV20_LOWER_TOUCH 5일 n9, +15% 4, -10% 3, 수익 6, 평균 +10.46%, 중앙 +4.19%; 10일 n9 평균 +6.00%, 중앙 +6.39%; 20일 n8 평균 -2.74%, 중앙 -9.40%, -10% 7. BB30_LOWER 2건: 2025-09-09 D5 +10.00%, D10 +23.47%, D20 +65.71%; 2026-11-12 D5 -7.20%, D10 -15.59%, D20 미성숙. 9/9 BB20/30/40 폭5일 변화 +0.20/+0.35/-5.68pp, FAST 폭2.09%, MID7.02%, MA20 기울기 가속(20일기울기 5일 차) +2.16pp; 11/12 -11.23/+13.40/+13.03pp, FAST13.24%, MID16.04%, 가속 -11.74pp. 2개 사례 차이일 뿐 폐기/필터 근거 아님. 
2026-11-09 기존 16개 기술 predicate 전부 false, 11/5 ENV 하단 터치 D5 +39.91%, 11/12 BB30 하단 실패. 11/24와 11/27 BB30_LOWER_ALT, BB40_LOWER_ALT, ENV20 동시 발생(성과 미성숙). 11/27 FAST 폭0.50%, MID24.31%, LONG29.51%, MA20 기울기 가속 +1.64pp; BB폭5일 -11.58/-17.19/-0.52pp. 11/9 FAST26.84%, MID14.14%, LONG32.03%, 가속 -17.22pp; BB폭5일 -4.62/+19.98/+14.54pp. 차이 기술통계이며 방향 예측 검증 전.
### B 별도 리듬 옵션
사전 합의 3/5/10/20 최근 발생 평균과 당시 성숙한 누적 전체 평균을 동일 다음 사건에서 비교. 동일 패턴별 h일 성숙 결과만 사용, j+h<=i, 당일 종가 확정 시점; 다음 D+h 실제 수익과 절대오차, 수익 방향 일치. 5일 최근3: 24 패턴-날짜(21 고유 날짜), 평균 절대오차 15.32pp vs 누적14.46pp, 방향 13/24 vs11/24; 최근5 17(15 고유 날짜), 15.96 vs15.29; 최근10 4, 13.05 vs12.76; 최근20 표본 없음. 10일 최근3 23, 24.92 vs25.32; 20일 최근3 21, 34.17 vs30.69. 중복 신호·겹친 기간, 탐색적 동일 종목 비교, 독립 OOS 아님. 단순 최근 평균 우월성 미입증. 최근 ENV 터치 성숙 9건, 간격 3~219거래일(250봉 이후), 고정 주기 근거 없음. 리듬 연구 다음 단계: 기존 밴드폭/MA구름대/모멘텀의 변화 시점과 패턴 결과 관계를 고정 정의로 순차 비교, 비발생 거래일 포함하여 오탐/미탐 평가. 단순 평균만으로 추천 금지. 새 필터·운영 변경 없음.
재현: 원본 CSV에서 미이동 BB폭=400*population std/MA; 리본 각 군 전체 MA가 존재할 때 100*(max-min)/mid, height=100*(mid/close-1); 시그널은 실제 export의 16 bool. 수익/고저는 다음 시가 대비 D+1..D+h. 250봉 이후 성숙 신호를 대상으로 비교. 로컬 산출물 HAESUNG_708_daily_research.csv, HAESUNG_708_pattern_summary.csv, HAESUNG_708_walkforward.csv, HAESUNG_708_reproduce.py 이번 세션 작성. 저장소에는 원시 가격 파일 미업로드. 
다음 A: 기존 동결 3775신호의 재검색 없는 날짜 포함, 전수 선행 BB/MA 구름대/변곡/파동/수급 자산 연결에 필요한 원본 범위 검증. 기존 R100/R102 기술식 재사용, 480봉 필요 항목은 부족 시 UNKNOWN. B: A와 독립, 해성디에스의 성공/실패 반응 시차와 징후를 순차 평가하고 다음 성숙 사례에서 확인. 11/27 신호 D+5/10/20 미성숙. 과거 전략의 중단 상태 유지.

## 2026-12-01 사용자 추가 우선순위 — 리듬 조기 감지·시황·주간 강세 카드
A/B 분리 유지. B는 종목별 리듬 변화 초기 감지와 시황 연계(동일 시점 KOSPI/KOSDAQ, 시장 breadth/패턴 빈도, 업종 및 수급은 검증 가능할 때) 우선. 빈도는 승률 아님. 확정 시점 기준, 미래 결과 누출 금지, 변화 시차/오탐/미탐 및 독립 표본 검증 후 표시 정책 결정. 기존 A 상승 연구 최근 5거래일 성과 우수 패턴은 정확히 일치하는 종목 카드 상단에 표시. 기존 골드/토마토 테두리 유지, 기존 필터/랭킹 변경 금지. docs/BLUE_WEEKLY_PATTERN_CARD_20261201_KO.md 및 WeeklyPatternCard, weekly-pattern-match 실제 존재 확인; weekly-pattern-data.ts main은 null. 기존 기준(D0→D3, 성숙 최근 5감사 신호일, 기존 28일 후보, 강세 n>=30/5일/10종목/70% 이상/평균 중앙 양수) 변경 금지. 기존 자동연구 workflow 최초 실행과 검증 및 web 배포 필요. research/pattern_adaptive_market.py 기존 시황·빈도·성과 분리 연구 재사용. 이번 작업은 코드 확인/요구사항 기록만; 주간 실제 수치 및 B 신규 예측 검증/운영 화면 미검증. 폐기 전략 재개 금지.

## 영상 참고자료 심사 — 77628.mp4 (2026-12-01 사용자 제공)
76.736초 영상의 3초 간격 프레임 및 화면 자막을 확인. 10/23 실리콘투 하락채널, 십자캔들, 추세선 돌파 가능성(미확정), 실적 성장/주가 하락 언급 및 11/26 목표가 도달 주장 편집. 전체 음성 전사, 독립 시세/실적/원방송 검증 없음. 성공 사례 편집에 따른 선택편향, 객관적 추세선 산식/전수 표본/실패 자료 없음. 기존 추세선·캔들·변곡 연구 중복으로 신규 매매기법 채택하지 않음; 기존 B 리듬 조기감지의 참고 설명으로만 분류(하락 가속도 변화, 시장 대비 상대강도 등 기존 승인 범위), 신규 조건 추가/폐기 전략 재개/운영 적용 금지. 현행 Stock-Hunter 관련 README 재조회 404로 세부 중단 결정 독립 확인 불가; 공식 인계서 수준 비교. 영상 자체의 재검증/별도 백테스트 보류, 추가 자원 투입 없음. 원본 파일 삭제 없음.

## 11. 최신 인수인계 체크포인트 — 2026-12-02 KST (이 절 우선)
- A 기존 검색식 고도화, B 별도 종목별 리듬 조기 감지/시황 연계 유지. 기존 폐기 전략 재개 금지. 사용자가 승인한 실전 운영 방향: KIS 장중 잠정 검색과 종가 진입 후보 발굴(마감 전), 오후 22:20 KST KRX 확정 일봉/연구 분리. KRX 실패 시 KIS 보조 잠정 수집 기존 코드 존재; 자동 수집/장중 검색/확정 복구 실제 연속 동작 미확인. 14:30/15:10은 제안 시간, 아직 구현/실측 아님. 잠정 신호와 최종 종가의 차이, 시점별 실제 관측·체결 가능성 연구, 미래참조 금지. 시황 breadth/빈도와 승률 구분.
- run46668514075 compact batch: 시작 원본 검색 감사 46일, published3, missing43. 11/25(183),24(302),23(192),20(89),19(243),18(189) 6일 실제 성공, 11/17 140행 읽은 뒤 EOD_CROSSCHECK_FAILED, 이후 중단. 총 9일 생성 성공, 37일 미완료(당시 기준). 운영 compact routing은 여전히 11/27·30만 확인, 추가 날짜 배포 및 실제 PWA 검증 미완. 상세 docs/BLUE_COMPACT_SEARCH_CUTOVER_20261201_KO.md.
- run46671539779 11/1~30 apply: 21평일 후보, 17 감사 건수 일치, 4 충돌, 신규 저장0. run46669533498 실제 연구: asof 11/30, EOD 60일, 신호 56일, 10,558 종목-날짜, bars144,709; 제외 11/10 2612/2662, 11/13 2613/2663, 11/16 2611/2661, 11/17 2611/2661. 네 날짜 모두 50종목 차이. 기존 docs/WORK_LOG.md 11/21 연구에서 MARCAP KOSDAQ GLOBAL 분류 누락 재현 및 기존 보정 코드 확인; 당시 저장 원본 해시 부재로 실제 제외 코드 전수 인증 아님. 기존 v2 복구/일일 GLOBAL scope 및 운영 적용 상태부터 조사, 원본 삭제/감사 수치 강제 변경 금지. 해당 4일 복구 및 다른 연구 영향 재검증 미완.
- run46669533498 연구/게시 jobs 성공, 독립 계산(동일 원본) high return 259, profitability 1035건 대조 실패0, 미지원 각각3939/9132. 주간 READY strong0/watch0, WEEKLY_SNAPSHOT_NOT_ACCEPTED, 주간 data.ts null 당시 확인. 기존 28일 후보 제한과 동일일 archive 불일치 확인. 0건을 시장에 강세 없음으로 해석 금지. 실제 새 주간 결과 미확인.
- 사용자 승인 후 PR #366 병합(ada16d3920f8d6f220cab56275722b84be014d70, 12/2 00:02:22 KST). 주간 5성숙 신호일 D0 종가→D3 감사봉 종가 독립 평가, 28일 추천 필터 제거(이전 절의 제한 폐기), 동일 실행 28일 비교만, 기존 70%/평균 중앙 양수/n30/5일/10종목 기준 유지, WATCH 구분. 동일 asof 주간 게시 허용 및 기존 28일 archive 보존. PC/모바일 기본 ENV/BB 등 단독 강세 블록만 골드 배경/테두리와 관측률, 복합 성과를 단독 신호에 소급 금지. 모바일 블록 4개 내 강세 우선(검색 정렬 불변). KIS 잠정은 연구 asof 일치/이후 날짜에 기본 신호만 표시. 기존 카드 골드/토마토 및 검색/DB/정렬 불변. 신규 테스트 작성; 최신 CI/실데이터/배포 미확인. RSI/MACD/Slow/MA 독립 전수 발생 모집단 검증과 성과 강조, 시장 연계, 리듬 조기감지 아직 미완. 기존 source.json signal_names만 있어 전수 indicator 원천부터 확인. docs/BLUE_WEEKLY_PATTERN_CARD_20261201_KO.md 참조.
- 다음 즉시 실행: blue_pattern_performance_audited.yml main / sessions=60 / private_charts_mode=off, study/publish 및 주간 후보/강세/관찰 수, data.ts 게시 확인 후 기존 deploy_web 및 실제 화면 검증. 사용자 모바일 GitHub workflow 구성 조회 오류(12/2 00:03:27 KST), PR 병합 및 main 수동 설정 존재 확인, 원인 미확정, 브라우저 재시도 안내. 실행 링크 아직 미수신. 다음 병행: 네 날짜 기존 복구 경로 확인, 정상 날짜 경량화 격리, KIS 마감 전 검색/22:20 EOD 실제 실행 증빙, A/B 데이터 검증 및 연구 계속. 새 전략/기준 임의 변경 금지.

## 12. PR366 실제 주간 독립 연구 성공 — run46674739882 (2026-12-02 KST)
study/publish success, weekly fixture 5/5, source SHA 694d570a1beec20de6d1e40fdd33f366f6815476646d75981e37d97284c1b474 unchanged, asof 11/30, EOD60/신호56/10558 events/144709 bars, 기존 4일 제외 유지. 주간 신호일 11/19,20,23,24,25, 지원 후보154, strong0/watch24. WEEKLY_SNAPSHOT_ACCEPTED SAME_RUN_BASELINE SAME_DAY_ARCHIVE_PRESERVED; main publish 438f6b3; 실제 weekly-pattern-data.ts blob d5efe1a4ac682ed6815e6fa3e49974fb088e2f4d 확인. 24개 모두 복합 조건, 단독 gold chip 대상0. 최대 n21 BB30_LOWER_ALT|BULL|CLOSE_MID 16/21(76.19%), 5일/21종목, 평균4.306 중앙3.493, 같은 실행 28일43.59%(n78); BB30_LOWER_ALT|BULL|BODY_10_30 8/9(88.89%), 5일/9종목, 평균6.223 중앙5.306, baseline46.67%(n30). 기준 n30 유지, WATCH를 강세 확정으로 승격 금지. 기존 28일과 기간 중복, 거래일/기업행위/체결 및 독립 예측력 미검증. 다음 기존 deploy_web 및 실제 카드 확인; RSI/MACD/MA 독립 모집단 연구, 시황/B축, 4일 복구 및 compact 격리 미완. 이번 실행 연구/게시 성공이지 운영 웹 배포 아님.

## 13. 주간 카드 운영 웹 배포 — run46678522745 (2026-12-02 KST)
verify_and_deploy job142753047535 success. Gateway Node tests17/17, API dry-run, web build13.36s, gateway dry-run, existing named binding EXACT VERIFIED_SETTINGS, KEEP_EXISTING, frontend deploy success 00:24:54 KST. blue-signal-lab version 1e52ab61-c4dc-4784-9f0c-f49cdbd69951; previous web rollback42bacd50-9524-47e9-89ac-54cbc16f77e0; observed existing API3d5c7cfb-4cdb-4f51-973f-4340e0090a5b, API deploy skipped (do not infer exact current compact routing from this run; version differs from earlier compact deployment). DB unchanged by release. Actual authenticated UI, weekly matcher runtime/card visibility and search latency not independently tested. 24 compound WATCH, zero standalone strong: no gold chip expected. Next verify matching cards, then existing 4-day GLOBAL recovery state and unaffected compact batch, independent indicator cohort source and A/B research. No new strategy or threshold changes.

## 14. 사용자 승인: 기존 연구 통합 병렬 실행 — 2026-12-02 KST
한 번의 실행에서 기존 연구 자산과 공통 원본 재사용, 독립 과제 병행, 개별 실패/미검증 명시. A/B·폐기/중단·동결 기준 및 운영 검색/랭킹/DB/추천 불변. 우선 기존 blue_pattern_performance_audited.yml의 7개 독립 Python 분석(price-path readiness, patterns, windows, market-regime, price-structure, discovery, high-return)을 동일 audited source SHA에서 최대2 worker 병행, high-return 독립 검산은 선행 결과 이후 실행. 실패한 과제 외 나머지 계산 지속, 필수 결과 실패 시 기존 운영용 publish 중단. 기존 28일 report/snapshot을 같은 실행 landmark 선택에서 재사용. 기존 자동/수동 설정 유지(전체 지표 추가 연구는 수동만), 과제 결과 SHA와 상태 및 집계 artifact BLUE_PARALLEL_RESEARCH 추가, 원시 source 미게시.
신규 읽기 전용 독립 기술 신호 연구 tools/turso/independent-tech-study.mjs: 기존 전체종목 indicator 테이블/원장 및 verifyIndicatorSnapshot 재사용. 최신 최대28 감사 EOD 날짜, 매일 전수 코드·시장·종가 및 개별 row SHA/전체 payload SHA 재현, 원장 재조회. source_audit SHA는 기존 metadata, 당시 원본 감사 파일 독립 재현 아님. eligibility=ELIGIBLE 전체 종목(비검색 종목 포함); BB/ENV 16개 기존 signal_names, RSI/MACD/Slow 3종 GC, 112/224 돌파, 역배열 기존 flag/값, 정배열전환 저장되지 않아 제외. H=1/3/5/10/20 정확 감사봉 종가 성과 및 종목/날짜/상승·하락/평균·중앙, 시장·기존 5봉 breadth 국면 분리. 최근 성숙5일/직전5일은 정확 날짜 모두 필요, 누락 날짜 대체 금지; 전체 성숙 가능 구간은 관측 날짜만 별도 PARTIAL. 미관측·비적격·결측 결과 제외 및 건수 공개. 장중 체결/수정주가/공식 거래일 연속성/지표 독립 계산/독립 OOS 미검증. 전수 indicator coverage 실제 확인 전 강세칩/검색/추천 적용 금지. 기존 table 부재/감사 부족은 status로 보고, 독립 과제 실패는 기존 연구와 분리. 추가 SQL 읽기만, 신규 쓰기 없음.
실제 새 연구 실행 전: 코드/단위시험 3+3 작성, PR/CI/실DB 검증 필요. 아직 통합되지 않은 작업: 동결 3775 전체에 R100/R102 등 장기 구조·비발생일 원본 연결, 추세선/변곡/매물대/수급, B 동결 R10 forward 독립 검증 및 신규 조기 감지, KIS 장중 관측. 46366714697의 BLUE_DIRECTION_INPUT_ENCRYPTED artifact15352174144 (만료 12/30) 존재 확인, 동결 digest 48e936... 유지; 현재 암호문에는 feature snapshots/40일 universe와 결과가 있으며 480봉 원본 전체 포함 아님. B의 기존 blue_wave_r10_forward.yml은 이전 성공 원장 기반 별도 연속 실행 구조이므로 임의 호출로 원장 분기/소급하지 않음. 기존 연구 중단/보류 전략 실행 금지. 다음 기존 audited workflow main sessions60 private_charts_mode off, BLUE_PARALLEL_RESEARCH manifest/coverage/실제 결과 확인 후 장기 원본/리듬 트랙 연결. PR367 경량화 오류 격리 병합 확인, 실제 신규 batch 결과 미확인.

## 경량화 배치 오류 격리 실제 검증 — run46683356405 (2026-12-02 KST)
PR367 적용 후 verify job142770523143 12/12 통과. batch job142770807568: 초기46일, published9, missing33, blocked4(11/10,13,16,17 각각 관측수50 불일치). 정상 10일 11/12(122),11/11(283),11/09(155),11/06(302),11/05(176),11/04(212),11/03(104),11/02(235),10/30(128),10/29(116) 모두 PILOT_PARITY_AND_SPEED_PASSED 및 day_complete, failed=[], fatal=null. 누적19/46, 정상 미처리23, 격리4. blocked 존재에 따른 의도된 exit1, 신규 실패 아님. 결과 artifact15507961587 SHA256 e5a3c2c611f004ba633ba7a78703e224babad7cf36905949e81f4e07151fc135 업로드 로그 확인(내부 ZIP 별도 열람 없음). 운영 routing 변경 없음. 동일 설정 batch 10 재실행(정상23일은 최소3회 필요), 4일 원본 복구 별도. 이번 링크는 PR368 통합 연구 실행이 아님. 연구 결과 별도 확인 필요.

## 경량화 후속 배치 — run46685426925 (2026-12-02 KST)
verify142777973767 12/12 pass. batch142778220834: 시작 published19/missing23/blocked4, 10/28,27,26,23,22,21,20,19,16,15 모두 PILOT_PARITY_AND_SPEED_PASSED (1833 아닌 이번 1908행), 원본144441909 bytes→12553915 bytes, 300억 검색453~682ms, 전체 첫 페이지593~808ms, 각 20개 조건 검증. 누적29/46, 정상 미처리13, 기존 4일 격리 유지, failed=[] fatal=null. blocked에 따른 의도된 exit1. artifact15508731845 SHA256 71de9ea287f312362f13a31980b1e3fc5fa368445103c9037963b18cdde56640 (metadata 확인, ZIP 내부 미열람). 운영 routing 변경 없음. 동일 배치 최대10으로 2회 더 실행하면 현재 정상 후보13일 처리 가능(새 오류 없을 경우). 통합 연구 별도 실행 확인 필요.

## 통합 병렬 연구 실제 실행 — run46685117320 (2026-12-02 KST)
study142776872447/publish142781852162 success, 신규 회귀 시험 step 통과. 8/8 computed, source SHA694d570a1beec20de6d1e40fdd33f366f6815476646d75981e37d97284c1b474 unchanged, EOD60/신호56/10558 events/144709 bars, D1_SQL=0 TURSO_WRITES=0. high-return audit259 checked/3939 unsupported/0 failed, profitability1035/9132/0, 동일 원본 계산 검산. weekly154 candidates/0 strong/24 watch, accepted same-day archive preserved. Independent technical study NO_INDICATOR_TABLES, 10/22~11/30 28일 전체 INDICATOR_TABLES_UNAVAILABLE, windows=[]: 실제 전수 신호 성과 없음. 적어도 필요한 두 테이블 중 하나 부재, 기존 importer 및 include_indicators 옵션 재사용 필요. 과거 전수 지표 확보 전 신규 골드칩 적용 금지. BLUE_PARALLEL_RESEARCH artifact15506057729 로그 확인, 내부 ZIP 미열람. 동결3775 장기 구조/R10 별도 연결 및 독립 시세/기업행위/연속 거래일/체결 검증 미완. 다음 기존 일일 EOD workflow include_indicators=true 검증 및 과거 지표 누락분 확보 계획, 정상 연구와 분리. 운영 검색/DB 변경 이번 연구 실행 없음.

## 전체 종목 지표 실물 확인 — run46771203107 (2026-12-02 08:40 KST)
daily_eod143084858463 success, date2026-11-30 apply/include_indicators=true, KRX2658, GLOBAL copy correction target_ohlcva_exact/unaffected_history_exact true, matched506. EOD OK2658, signal OK506, indicator safety5/5, DRY_RUN2658, BLUE_TURSO_ALL_INDICATORS_OK rows2658 written=0: 이전 저장분 전수 코드/종가 및 기존 record/hash/readback/audit 검증 성공, 이번 신규 지표 삽입0. 기존 run46685117320에서 테이블 미확인과 현재 확보 상태를 구분; 최초 실제 저장 run 및 기타 날짜 coverage 미확인. Artifact15552432723 metadata SHA256 d0a4e04d22cb06a80b42114395f088aa43667e506f11b3e77c9bc132ddfa044d, 내부 미열람. AUTO_INDICATORS_ENABLED blank in run; 예약 자동 저장 opt-in 확인 필요. 기존 blue_turso_history_research_batch.yml 7일 calendar 범위 include_indicators 옵션 존재하나 EOD/signal 재처리와 GLOBAL 보정 미연결로 현 상태 apply 권장하지 않음. 안전한 후속: 기존 research-v2-eod-export.mjs reconstructVerifiedDay로 감사 원본 해시 일치 확인, 기존 market_scan_r11 --reuse-target-eod-dir 및 --daily-global-scope, indicator importer만 사용하여 미확보 날짜 채우기(원본 EOD/기존 signal 불변). 신규 배치 미구현/미검증. 우선 기존 parallel study로 indicator coverage 실물 재확인, 실제 성숙 5일 성과 확인 전 gold chip 확대 금지. 다른 채팅에서 진행된 후속 compact/연구 작업은 별도 최신 확인 필요.

## 전체종목 지표 전용 누락 배치 (2026-12-02 KST)
사용자 양 자동 저장 변수 true 확인(사용자 확인이며 예약 실행 로그 재검증 필요). 기존 11/30 지표2658 전수 검증 성공 이후, 새 일봉/검색 snapshot 쓰기 없이 기술지표만 추가하는 수동 workflow blue_indicator_only_backfill.yml 준비. inventory/dry_run/apply, 과거 최대62달력일/최대5 감사 거래일, apply confirm blue-turso-indicator-backfill. 기존 EOD/indicator audit/실물 count 및 payload reference 검사, 감사+행수 일치 날짜는 재계산 제외(기존 데이터 전수 hash 확인은 별도 연구), 부분 저장·감사 충돌·orphan 격리. 최신 누락부터, EOD 원래 해시 재현(reconstructVerifiedDay), 동일 실행 MARCAP 연도별 bytes 1회 내려받아 해시 동결 및 scanner audit 대조, 기존 daily GLOBAL 보정 및 원본 전체 코드·시장·종가 대조. scanner의 과거 history 보완 공급원 호출 가능, 원본 EOD/signal/DB 삭제·갱신 없음. 기존 immutable indicator importer만 apply. 명시적 pre-write 날짜 검증 오류는 건너뛰고, 연결/미확인/쓰기 단계 오류는 중단. report artifact에는 날짜별 결과, 실패, 원본 해시만(원시 데이터 미게시). 기존 EOD writer concurrency 동일. 새 테스트4개 작성; CI/실DB 미실행. 병합 후 우선 inventory 2026-10-22~11-30, batch_limit5, 이후 실제 inventory 확인하고 dry_run 또는 apply. 기존 자동 저장 변수/스케줄 변경 없음. A/B 연구 결과 미성숙 및 원본 검증 보류 유지. 3775 동결 원본에 기존 MA spread/기울기·거래대금·시황 feature 이미 포함 확인, 단순 재실행 금지; R100/R102 정식 정의와 장기 원본 필요. 별도 B R10 원장 분기 금지. 추가 실데이터 A/B 계산 이번 단계 미수행.

## 기술지표 전용 inventory 실제 검증 — run46776752703 (2026-12-02 09:12 KST)
verify143104115081 4/4 pass, batch143104218528 success. 2026-10-22~11-30 기존 감사 EOD28일: AUDIT_COUNT_MATCH 1일(11/30 2658), MISSING27일, 충돌/부분/고아0. inventory writes0, completed=[] failed=[] fatal=null. 선정 최신5일 11/27 2656,11/26 2658,11/25 2659,11/24 2660,11/23 2657 합13290행 예정. artifact15555391964 업로드 확인, ZIP 내부 미열람. 기존 11/30은 별도 run46771203107 검증, 이번 inventory는 전체 저장 감사·count·payload reference 검사로 실제 지표 내용 전수 검증 아님. 다음 기존 blue_indicator_only_backfill.yml main 동일 기간 mode apply batch_limit5 confirm_write blue-turso-indicator-backfill, 신규 저장 후 실제 readback 및 원본 해시 확인. 27일이면 최대5 기준 최소6회(실패/새 후보 없을 때). 4일 기존 검색 신호 불일치와 독립 지표 배치 구분, 원본 변경 금지. 최근 D3 성숙5일 모두 확보 후 통합 연구 재실행, asof11/30 기준 11/19,20,23,24,25가 필요. 이번 실행은 조회만, 신규 A/B 성과 없음.

## 2026-12-02 연구 목록 누락 정정 — 기존 E 순환매 연구 병행 유지
사용자가 순환매 누락 지적. docs/BLUE_MASTER_ROADMAP.md E01~E06 및 docs/WORK_LOG.md 11/29 사용자 합의 재확인. A 기존 검색식/B 종목별 리듬은 유지하고 E 순환매·F 시황을 독립 병행 목록에 반드시 포함. E01 시점별 업종/테마 소속 정확성, E02 업종 거래대금 비중·상대강도·상승 확산(순매수와 구분), E03 선행 가격 리더/후발주 및 업종 간 순서·지속, E04 기존 RRG 참고 사분면, E05 새 주도 업종 조기 발견 및 실제 전진 성과, E06 검증 기술패턴 결합. 기존 코드 collector/src/{market-trends,rotation-leaders,rotation-outcomes,rotation-forward-export}.mjs, worker/src/turso-rotation-leaders.ts, tools/turso/sector-turnover-context.mjs, web/src/{MarketRotation,MarketTrends,RotationLeaders}.tsx 존재 확인. WORK_LOG 기록 run46158809757 14일37253 EOD 업종/시장/종가 일치, 28시장일,450업종일 중342 비교 가능; 1676개 cohort 선행342/상승후발838/미상승322/양수리더없음11/미확인163, 당시 10일 성숙0. D5 참고 선행153 평균-0.9619%, 후발364 -2.5054%, 미상승143 -1.8225%, 시장/날짜/기술 통제 및 독립 기간 미완. 원본 artifact 12/05 만료 경고 기록, 실제 현재 유효기간/최신 실행 및 운영 DB/분류 coverage 추가 확인 필요. 기존 forward workflow의 실제 prospective rotation receipt/outcomes 및 보존 원본부터 확인, 기존 연구 반복/임의 소급 금지. 신규 성과 계산은 이번에 수행하지 않음. 다음: 기존 E 기록/원본 확보, 10/20일 성숙 시 동일 정의 검증, 업종 사분면 전환과 실제 대장/후발 성과, 기술 신호 결합 증분 및 독립 검증; A/B와 병행. MASTER ROADMAP A~I 전체도 후속 상태 점검 기준으로 사용. 기존 중단·동결·운영 변경 금지 유지.

## 2026-12-02 후속 연구 등록 — 실리콘투(257720) 하락 채널·기간대칭·장중 캔들
상태: DEFERRED_RESEARCH / 가설 보존, 백테스트 및 운영 반영 미실행. 사용자 요청으로 나중에 연구할 과제로 기록. 기존 A(검색식 고도화), B(종목별 리듬), E(순환매) 병행 유지. B의 기존 반등 조기감지 및 A의 추세선 포착 지연 연구와 연계 검토하되, 새로운 매매조건/필터를 채택하지 않음. 기존 구조 손절·임의 재진입 중단, 55일 돌파 별도 트랙, 기존 R10 동결 정의/원장 불변. 이전 영상 참고자료 심사(이 문서 77628.mp4)와 모순되는 경우 아래 날짜 구분을 우선하여 검토. 과거 중단 결정 및 유사 연구 실제 원본 확인 전 새 실험 착수 금지.
### 연구 질문
오래 하락한 종목의 직전 상승 기간과 현재 조정 기간이 비슷해질 때 장중 작은 몸통·아래꼬리가 나타나면 기존 반등 연구보다 이후 하락 추세선 돌파/반등을 잘 구별하는가? 기간대칭 자체와 캔들 자체 및 결합의 증분 가치 비교. 고정 주기 주장이나 1.25배 맞춤 최적화 금지.
### 원본 및 사용자 제공 관찰(이번 독립 재확인 아님)
- 영상: https://chatgpt.com/library?file_id=libfile_475a7ce2905c81918572ca3c8671d379&account_id=personal . 상단 자막 '2026년 10월 23일 공개 방송', 캔들 설명 장면 마지막 봉 표기 '26/11/23'. 차트 재현 관찰 기준일 2026-11-23, 10/23은 별도 가격 재접근일. 19~29초 십자 캔들 언급, '아직 튀지는 못했는데', 오른쪽 큰 빨간 양봉은 발표자가 그린 예상 봉(실제 돌파 증거 아님). '기간 대칭이 거의 끝났다'의 실제 상승 시작점 설명 없음. 이번 Library 검색 0건으로 영상 재열람 못함; 사용자 관찰 및 기존 심사 기록을 구분. 추후 원본 영상 프레임/관찰시각 확인.
- 일봉 원자료: https://api.finance.naver.com/siseJson.naver?symbol=257720&requestType=1&startTime=20260601&endTime=20261126&timeframe=day . 이번 URL 원본 다운로드·해시·독립 시세 대조 미실행. 아래 가격/거래일 간격은 사용자 제공이며 시작 봉 제외 기준.
- 6/29 저가 29,850원(연구자 선택 출발점 후보, 발표자 지정 아님) → 9/1 고가 55,900원: 상승44거래일. 10/23 저가30,000원, 6/29 대비 약+0.5%, 고점 이후34거래일, 기간비34/44=0.7727. 11/23 저가22,700원, 6/29 대비 약-24.0%, 고점 이후55거래일, 기간비55/44=1.25. 10/23의 가격 재접근과 11/23의 캔들 관찰을 동일 사건으로 합치지 않음.
- 11/23 사용자 제공 네이버 최종 OHLC 22,950/24,250/22,700/23,600원; 몸통650원/고저폭1550원=41.94%, 아래꼬리250원(16.13%), 위꼬리650원(41.94%). 확정 일봉 기준 전형적 긴 아래꼬리 십자봉으로 보기 어려움. 영상 중 거래량 약39.8만 주 변화 vs 네이버 최종813,892주. 장중 봉 가능성은 가설, 거래시장(KRX/NXT/통합 등)·집계 범위·관찰시각 미확인. 동시각 실제 OHLCV 복원 불가 시 INTRADAY_SIGNAL_UNKNOWN; 확정 일봉 십자형 성공으로 집계 금지. 영상 예상 양봉을 실제 시세로 사용 금지.
### 재개 시 순서 및 검증 설계
1. 기존 연구 이력 대조: Stock-Hunter 고정 commit f42a8f592e1b2dd4689d1f78142f766ffb106db3의 R106~118 변곡/추세선/캔들/시간 순서와 blue20_early_wave_pullback_research, blue20_candle_exhaustion_research, blue20_trendline_change_research 등 실제 산식·결과·중단 기록. BLUE RESEARCH_PRICE_BAND_FOUR_SYMBOLS_20261130_KO.md의 기존 3/3 확정 피벗/완료 L-H-L 파동/속도/깊이, R10 고정 550종목 및 R11 기준 고점 정정 확인. 이름/README 존재만으로 재개 가능 판정 금지. 기존 R10 연구 정의를 바꾸지 않고 별도 관찰 비교, 폐기 전략에 해당하면 사용자 재승인 전 중단.
2. 원본 일봉 다운로드·해시, 종목코드/시장/수정주가/기업행위/거래일 달력/누락·중복·OHLC 검증 및 KRX/KIS 독립 대조. 영상과 일봉의 시장·시간대·집계 범위 구분. 11/23 장중 캔들은 해당 시점의 실제 자료만 허용. 불명확하면 UNKNOWN 별도.
3. 고저점 선택/확정 시차, 장기 하락 모집단, 기간대칭 허용 범위 및 작은 몸통/아래꼬리 정의, 하락 추세선 산식과 돌파 기준, 후보시점/중복 사건 처리 사전 고정. 기존 사용 가능한 정의 우선; 새 수치 임계값은 이번에 정하지 않음. 기간비=고점 이후 경과 거래일/직전 상승 거래일. 1.25는 사례 관측값 한 건, 저점/범위 역설계 금지. 확정 피벗은 확인봉 이후만 사용. 사후 확정 저점·미래 캔들 사용 금지.
4. 동일 장기 하락 모집단에서 2×2 비교: 기간대칭만/캔들만/둘 다/둘 다 없음. 미확인 별도. 반등하지 않고 계속 하락한 종목 포함, 비신호 거래일 포함, 동일 시장·날짜/변동성/하락 깊이 비교, 중복 보유기간 및 종목 상관 고려. 독립 시간순 검증. D+5/10 돌파율, 발견가 대비 관측 최고·최저수익률, 종가 평균·중앙, 표본·고유 종목·날짜 수, 오탐·미탐, 반응 시차. 후보일 종가 관측 연구와 실제 장중 진입/익일 시가 체결은 분리. 표본 부족/미성숙/결측을 0으로 대체 금지. 11/26까지의 사용자 링크는 11/23 이후 D+5/10 완전 경로를 제공하지 않으므로 추가 원자료 필요. 현재 날짜에 성숙하지 않은 결과는 PENDING.
5. 실리콘투 실제 차트에 6/29 출발점 후보, 9/1 고점, 10/23 가격 재접근, 11/23 관찰 봉 및 객관적 사전 고정 추세선 기준으로 확인된 실제 돌파일(있을 경우) 구분 표시. 가상 경로 대신 실제 OHLC, 성공·실패 사례 모두 제시. 돌파일 미확인 시 미표시.
6. 기존 반등/리듬 기준 대비 결합의 추가 가치 및 독립 기간 재현성을 보고. 실제 체결/비용/기업행위 한계 명시. 기준 미정 및 데이터 미검증 상태에서 성과 주장 금지. 본 등록은 기존 연구의 연속성 보존을 위한 문서 변경만; 코드/검색/랭킹/추천/DB/배포/자동화 변경 없음. 사용자가 연구 재개 지시할 때 이 항목부터 확인.

## 2026-12-02 11시 KST — 원본 보존 및 A/B/E 병행 실측 체크포인트
PR372 병합 81977e77e9e03ac25e3159a768efcd8e8ad6b3c8 확인. 46787312641 web safety/PWA, 46787312745 KIS safety, 46787313005 provisional CI success. 운영 API+Web 배포 및 모바일 재확인 미수행. 검색 데이터 압축 공식 마지막 29/46일(정상 미처리13, 기존 오류4); 추가 실행 상태 미조회. 기술지표 1/28일 마지막 inventory 이후 신규 apply 미확인. 이번 연구는 운영 코드/DB/추천/검색/전진 원장 불변.
### 원본 보존(실제 다운로드, 해시 및 ZIP CRC 검사 일치, 개인 Library 업로드 성공)
Library /BLUE Signal Lab/2026-12-02 frozen research 폴더. 개인 연구용 원본으로 보존, 저장소에 원시 가격/분류/암호문/개별 주식 자료 커밋하지 않음. 기존 GitHub 만료일 변경 없음. 암호문 복호화 키 및 별도 복구 실행은 미검증.
- 46152265700 artifact15265364083 BLUE_DATED_CLASSIFICATION_SOURCE.zip SHA256 8b4ac3750754826758a58980f984e7e7c56ce627209017adbad75a24f3c4610e, libfile_58e0f725b994819186ac1ba7ad71ef1b.
- 46157432878 artifact15267619871 BLUE_MARKET_CONTEXT_SOURCE.zip SHA256 e3ba44932814a3a6e70527b9a1ddb38cb1966bbbb04f4e044d4117e45d611cfc, libfile_7e1f86111e70819192c9eb49fdae829c.
- 46158809757 artifact15268083548 BLUE_SECTOR_TURNOVER_CONTEXT.zip SHA256 ef4bd08c248d5fecbc6eb5d4cdc3f5b64916e0e59d079c993eebe829c2e87834, libfile_8de1eb53c13081918663f457bec79eb2. report.json만 포함; 별도 concentration.json 및 새 forward receipts 미확보.
- 46366714697 artifact15352174144 BLUE_DIRECTION_INPUT_ENCRYPTED.zip SHA256 cbe099b9e3affb1f0cfd0ec1e65fc8f8ee2b4124510ec471670f5e6dcd540806, libfile_d11affc8452481919dcaee10577bf956; artifact15352552864 BLUE_DIRECTION_EXISTING_PATTERN_PULLBACK.zip SHA256 2d2194065fe6f611228d2f294d19932a43a0796e7fbb7e56f04253753ee429d4, libfile_53f86ad0a38c819181dde34e09dba6f6. 실제 report source_events3775, pair_candidates1512, unique_second_events1337, coverage4, rows150, transition_rows587, cases30 확인. 새 3775 전수 장기구조 원본 연결 및 복호화 미수행.
- 46395203453 artifact15366190919 BLUE_R11_EOD_VERIFIED_46395203453.zip SHA256 00624e69164b178f25da17489d7d18bee8dd650f46098cff030eb8ffdbefd05c, libfile_e784bcf4f96c819189bf388adacc27f9. 46541897428 artifact15436533509 BLUE_WAVE_R8_FIXED_COHORT.zip SHA256 8913c9fc016301966b09a78660771044a19f85e77468f8b1377f418e8a267204, libfile_ff233994a1c8819184b0f1efa6c42d3f. 46458897948 artifact15395639294 BLUE_REBOUND_INDEX_HISTORY.zip SHA256 e018cbfec1c8d77f8ba4e0746ac5575c967f495c98d3b755087ab65772c279ea, libfile_2e03e6fa35588191a9b26f4a03ed8f76.
### E 순환매 기존 E02/E05 후속 진단(실제 계산, 동일 원천)
기존 sector-turnover-context.mjs 산식/threshold 유지: 직전5일 대비 amount>=1.5, share ratio>=1.2 EXPANSION_WATCH. 원본 classification 내부 파일2개 SHA, 날짜/시장별 canonical hash28, 38,788 분류행 키 중복0, 기존 감사 보고서700 업종별 합계/비중 검산, 342 적격 상태 재현(27 expansion/315 other). KRX 지수 별도 저장 원본68 값 일치(동일 공급원). 11/09~26 정확 달력14일, 신호일 구성 종목 고정, 매일 동일 시장/업종 및 양수 종가 경로, 40% 종가 단절 제외, 최소10/80% coverage. D0 종가→Dh 종가 등가중 업종 평균 및 시장 초과성과. 신규로 원시 EOD 금액 전수 재검증한 것은 아님. 분류 원본 모집단과 기존 거래대금 적격 분모가 다름. 1일 expansion23/other281 평균 +0.32668/-0.52940%, 3일17/211 -1.26599/-1.48409%, 5일11/141 -3.28321/-3.61886%; 10일 성숙0. 5일 시장 초과성과 각각 -0.89944/+0.53855%. 날짜·시장 양쪽 존재 비교: 1일 n13 평균+0.52362pp 중앙+0.11642, 3일 n10 +0.09987/-0.52588, 5일 n7 +0.40488/-0.09613. 표본 적고 날짜/종목 중첩, 평균 차이 우위 확정 불가. 단독 거래대금 확대 추천 금지. 기존 대장/후발·집중도 및 독립 forward 자료와 다음 성숙 구간 비교 필요.
### B 해성디에스 및 R8 동결 코호트 기술 구조/시점 진단
해성 CSV SHA389042a9c837bca155eb62bce3b36bac97493ea9a53ea5e69b2f8d287c3a4a54, 708봉 날짜 달력 및 OHLC 검사, 250봉 이후459일 기존 ENV20 하단 접촉9일 parity. R100 비이동 BB20/30/40 ddof0 폭, R102 FAST/MID/LONG width, MA20 slope acceleration5 정의 재사용. BB 폭2037개 statistics.pstdev 별도 수식 검산 일치. 사전 선택한 설명용 변화시점은 해당 5봉 변화값의 <=0→>0 전환이 관찰일 포함 직전5봉에 존재(이번 진단 정의, 최적화 아님). 해성 TP/FP/FN/TN BB20 5/120/4/330, BB30 1/86/8/364, BB40 1/88/8/362, FAST 7/148/2/302, MID 4/61/5/389, MA20 acceleration 0/65/9/385. LONG known219/unknown240, TP0 FP5 FN8 TN206. 양성/음성은 ENV 최초접촉 여부이지 주가 상승 성공 여부 아님. 당일 포함, 순수 사전 예측 아님. 같은 데이터/겹친 날, 독립 공급원/기업행위 미검증. 
R8 550종목 374255봉, 8 CSV 원장 SHA 일치, calendar/중복/OHLC/market/volume/amount/anchor manifest 검증. 기존 날짜 간격·시장 변경·시가 40% 갭 세그먼트 및 250봉·30억 기준 고정. 223529 전체 적격 관찰, 기존 1254 ENV 신호 code/day 일치, 성숙1214개 D1 open→D5 close/high/low 및 성공·위험 플래그 독립 재계산 일치. 신규 B 기술변화 진단: 동일 해성 정의, 유동성 적격 비신호일 포함, 2025/2026 분리. BB20 전환 2025 성숙92 평균+1.2660 중앙-0.2819 vs 무전환120 평균+2.4716 중앙+1.5875; 2026 전환458 평균+5.0571 중앙+2.8433 vs544 +1.6468/-0.3148. FAST 전환 2025 n108 평균+0.1387 중앙-0.7622 vs104 +3.8277/+2.8204; 2026 n589 +4.5454/+3.5202 vs413 +1.2948/-1.8414. MA20 가속전환 2025 n16 +0.1491/+3.7110 vs196 +2.0953/+0.6073; 2026 n115 +12.5202/+7.8341 vs887 +1.9980/+0.8163. 2026 유동성 적격61005일, FAST TP615/FP24133/FN426/TN35831, BB20 TP481/FP16608/FN560/TN43356. 2025 FAST TP109/FP26305/FN104/TN40894. 의미: 동일 전환의 성과 기간별 불안정, 비접촉일 다수. 새로운 검색 기준/실전 예측 우위 주장 금지. B 후속은 전환의 실제 선행 시차(당일 제외), 성숙 성공/실패와 비사건 대비, 독립 전진 R10 별도 원장. R8과 R10 정의/분모 혼합 금지.
### A 기존 3775 연구 연결 준비
R100/R102 고정 commit Stock-Hunter f42a8f592e1b2dd4689d1f78142f766ffb106db3 실제 소스 재확인(blob acd0668c21f792acf9a35aeff583752d898b6e32, 678b948cfb2a198fbc81bb33780b582a3a8d3aba). R8 장기 원본에서 480MA+25봉 acceleration 사용 가능성 실측: 223529 관찰 중88281(39.49%), 1254 사건 중929(74.08%), 550 중495 종목. 장기 지표가 부족한 날짜 UNKNOWN 유지. 이 결과는 R8 cohort의 구조 데이터 readiness이지 A 동결3775 전수 분석 아님. 3775 encrypted source 및 기존 report 보존, 원본 복호화와 exact symbol/date join, non-event 및 장기 history 연결 미완. 기존 폐기 연구 재개 금지. 실리콘투 기간대칭 DEFERRED 유지.
### 재현 파일 및 다음 작업
개인 Library 동일 폴더: blue_parallel_research_20261202.py (libfile_117fdfa9ddc081918098e24172251428), blue_parallel_research_result_20261202.json (libfile_7729188025cc8191a49cbd4438b068b9), blue_r8_structure_readiness_20261202.py (libfile_a5fd6374f9c881919505b998586f44d8), blue_r8_structure_readiness_20261202.json (libfile_db202162cbb0819194cae1242e07dddc), blue_haesung_rhythm_transition_cases_20261202.csv (libfile_94f9eb4556b881919a92f898cd19b225), blue_rotation_existing_expansion_observations_20261202.csv (libfile_201250cc31f48191b745cf49511cb2ad), blue_r8_rhythm_transition_counts_20261202.csv (libfile_0247d53cc43481918a47153655be86c6), blue_r8_rhythm_transition_outcomes_20261202.csv (libfile_5207b6a5bf94819191f720fc09353762). 원본 ZIP과 동일 디렉터리에서 Python pandas/numpy로 실행; 두 스크립트 실제 실행 성공. Library 업로드 성공, Library에서 재다운로드/재실행은 미검증. 개인 원본은 GitHub에서 자동 다운로드 가능한 보존 artifact와 다름. 별도 future workflow 입력 복구 경로가 필요할 경우 승인된 보안 방식 사용. 다음 A 원본 범위·정합성 및 exact 3775 구조 연결, B 동결 원장과 실제 기술지표 선행 시차·오탐/미탐, E 성숙 10/20일 자료 및 매핑·후발주 성과, 과거 경량화/지표 누락 배치 계속. 이번 세션 live GitHub 수동 workflow dispatch 권한 도구 없음; 사용자가 기존 Action 실행해야 함. 신규 실전 후보 승격 없음.
