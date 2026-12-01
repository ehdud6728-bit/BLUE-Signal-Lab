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

## 11. 실패 종목 확대 — 와이엔텍/애드포러스 장기 이력 (2026-11-30)
사용자 승인 범위: 해성디에스 외 실패 사례 와이엔텍(067900), 애드포러스(397810), STX그린로지스(465770) 소수 집중 비교. 기존 검색식 고도화 A, 별도 리듬 옵션 B 병행. 국일신동(060480)은 기존 성공 대조 사례이며 장기 자료 미확보. 선택된 사례는 전체 시장 무작위 표본 아님.
- [와이엔텍 실행 46403014926](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/46403014926) success, artifact 15370283191, ZIP SHA256 4797ea8a57101811288b1313378003577a5a045db653cd30e88dcf728224b74d, 내부 CSV fa975dded9fa7eceb41b52312966d11cd807dac054d76fb4aa6e38623bbd442e 일치. 708봉 2024-01-02~2026-11-27.
- [애드포러스 실행 46403128664](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/46403128664) success, artifact 15371603564, ZIP SHA256 6d2a8cc9a4150e82fd7943d02d6a21d736092ce19e9fc1bd48a9c00c804bae85, 내부 CSV 122904f30065a9a649295ecdd02187e794cafe6b5adbde14313bbbad1e6e3f3e 일치. 309봉 2025-08-22~2026-11-27. 448/480 MA 및 LONG/ALL 리본 미형성. 3/5/10/20회 순차 검증 표본 없음(250봉 이후 조건 동일 유지). 빈 walkforward 결과에서 groupby KeyError 발생하여 명시적 빈 열을 가진 DataFrame으로 수정, 재실행 완료.
- 두 종목 OHLC 양수/고저 관계, 날짜 정렬/중복 없음, 거래량/대금 비음수 확인. 16개 기존 기술 predicate 독립 계산 11328+4944=16272건 불일치0. 밴드폭·구름대 폭·사후 수익/고저 별도 직접 계산 와이엔텍9811, 애드포러스3996, 해성디에스 재대조9811건, 불일치0(같은 원천). 수정주가/독립 가격원 및 전체 거래일 모집단, 과거 전체 검색기 선별 재현 미확인. 운영 쓰기 없음.
### A — 기존 실패 사례 3개 비교
|종목|재검색일|BB폭5일 변화 20/30/40 pp|FAST/MID 두께 %|MA20 가속 pp|거래대금비|D+5 종가 수익률|
|---|---|---|---|---|---|---|
|해성디에스|2026-11-12|-11.23/+13.40/+13.03|13.24/16.04|-11.74|3.46|-7.20%|
|와이엔텍|2026-11-09|+3.44/+1.95/+0.65|3.23/4.25|+1.79|0.37|-6.61%|
|애드포러스|2026-11-17|+6.49/+0.97/-0.08|9.07/11.19|+4.17|4.23|-7.44%|
와이엔텍은 BB20_LOWER/BB30_LOWER/BB40_LOWER_ALT 동시 발생. FAST/MID 두께 5일 변화 -1.08/-1.09pp, 가속 양수에도 실패. 모든 BB폭 확장, 낮은 거래대금은 동시 관찰이지 원인 인증 아님. 애드포러스 BB30_UPPER_SIGNAL_ALT, 11/16 거래대금 12.48배, 11/17 4.23배, 11/18 2.70배, 이후 하락. D+5 최대 +0.86%, 최저 -12.45%. 거래대금 감소는 사후 설명이지 신호일 선행 예측 근거 아님. 해성디에스는 거래대금 증가에도 실패. 공통 단일 기준을 채택하지 않는다.
250봉 이후 5일 성숙 고유 날짜/패턴-날짜 memberships: 해성 38/59, 와이엔텍 43/62, 애드포러스 3/3. 와이엔텍 BB20_UPPER_ALT n5 평균 +3.08%, BB30_UPPER_ALT n5 +1.81%, ENV20 n14 -0.80%, BB20_LOWER n4 -1.70%, BB40_LOWER_ALT n4 -3.57%, BB30_LOWER n1 -6.61%. ENV20_LOWER_TOUCH는 전체 가용 봉 기술식 0건(애드포러스도 0건). 해성디에스 BB30_LOWER 2건과 와이엔텍 1건 합쳐 3건: 2025-09-09 +10%, 2026-11-12 -7.20%, 2026-11-09 -6.61%; n3으로 일반화 불가. 애드포러스 250봉 이후 5일 성숙 ENV20 n1 +1.61%, ENV40 n1 -3.38%, BB30_UPPER_ALT n1 -7.44%. 데이터 짧아 패턴 적합도 순위 불가.
### B — 동일 순차 검증
와이엔텍 D5 최근3 23건(18 고유 날짜) 평균절대오차 3.83pp vs 누적3.53pp, 최근5 10건 3.20 vs3.28, 최근10 4건 1.62 vs1.65. D10 최근3 21건 6.22 vs5.67, D20 최근3 12건 7.09 vs5.61. 해성 기존 결과와 같이 최근3 평균만으로 우위 미입증. 애드포러스 3회 순차 평가 없음. 종목별 리듬 조기 징후 검증 계속: 날짜별 BB/구름대/기울기/수급 등 상태의 선행 변화 및 비신호 대조 비교, 아직 실전 규칙 없음.
다음: STX그린로지스 장기 진단 결과 링크 미확보(이번까지). 4종목 완결 후 선정 실패 사례 외 동일 종목의 성공/비신호 날짜 비교 및 시점별 징후 검증; 이전 폐기 연구 금지. 추세선/매물대/수급 독립 원천은 아직 미통합. 실제 로컬 산출물 YENTEC_708_daily_research.csv, YENTEC_708_pattern_summary.csv, YENTEC_708_walkforward.csv, ADFORUS_309_daily_research.csv, ADFORUS_309_pattern_summary.csv, ADFORUS_309_walkforward.csv, BLUE_three_failure_long_comparison_20261130.csv. 분석 재현: YENTEC_708_reproduce.py와 ADFORUS_309_reproduce.py; 원본 250봉 이후 동일 기준, 5/10/20일 다음 시가 기준, 비용 미반영. 기술식과 실시간 원발견은 구분.
