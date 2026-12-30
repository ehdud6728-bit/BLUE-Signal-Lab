# BLUE Signal Lab — 글로벌 시황·종가베팅 예비검증 (2026-12-21)
RESEARCH_ONLY / 실전 검색식, AI 순위, 손절선, F 등급, API/UI 변경 없음. 기존 국내 강약 파일은 글로벌 위험 검증으로 해석하지 않는다. 기존 ENV20 하단 동결 118건만 사용, 아래꼬리 연구 재개 없음.

## 범위와 데이터
- 검색 2026-11-09~12-08, 118건/15일. 확정 D0 종가를 가상 진입가로 사용, 다음 거래일 실제 시가 기준 갭수익률=(D1 시가/D0 종가−1)×100. -3% 이하 갭은 설명용 경계(실전 손절 아님). 거래비용 0.3%p 가정은 D5 순수익률에만 반영. 실제 체결 및 매수 전 검색 신호 재현 여부 미검증.
- 기존 시장 예비검증 ZIP의 market_cases.csv와 동결 표본 원본의 SHA256을 강제 검증. 118건 고유 키(날짜, 코드)와 가격 경로 일치. 수정주가/기업행위의 신규 독립 원천 검증은 하지 않았으므로 확정 전략 검증 아님.
- 수집일 2026-12-21(KST). FRED SP500, NASDAQCOM, NASDAQSOX, VIXCLS, DGS2, DGS10 일별 관측치; Yahoo Finance ESZ26.CME, NQZ26.CME, GCZ26.CMX 고정 월물 일별 종가. 종가 기준 수익률 %, 금리 %, 변동 bp, VIX 지수. 출처별 날짜 및 원시 숫자는 source_prices.json 참조.
- 직전 완료된 미국 현물 거래일만 사전 변수로 사용. 금리 관측일 별도 표시(11/12 검색은 미국 휴일로 11/10 금리가 최신). 11/26 미국 현물 휴장일의 VIX 기록은 공통 달력에서 제외. 미국 거래일 기준 원자료와 KST 종가베팅 컷오프를 분리. 11/19 수능일 정규장 16:30 종료 → 평소 15:15 대신 연구 기준 16:15. 금리 실제 과거 수신시간 미검증(통상 미국 동부 오후 발표). 고정 월물 일별 데이터는 과거 완료 세션 대용이며 정확한 한국 장중 시분초 선물 또는 공식 정산가 아님; 12월 만기 접근 GCZ26 유동성 유의.
- 독립 출처 일부 중복 검증: 미국 현물 종가와 국채금리 35개 숫자 일치, 118개 종목별 갭수익률 원장 비교 일치(총 153). 별도 CSV 계산기 512개 체크 통과. 512개는 동일 입력의 별도 산식/집계 확인이지 512개 독립 시장 관측치가 아니다.

## 관측 결과
전체 평균 갭 +1.29%, 중앙값 +1.06%, 날짜 균등 평균 -0.04%, 음의 갭 31건, -3% 이하 14건(3일).

| 구분 | 건수 / 날짜 | -3% 이하 | 평균 갭 | 중앙 갭 | 날짜 균등 평균 갭 |
|---|---:|---:|---:|---:|---:|
| 사전: 직전 S&P500/나스닥 모두 하락 | 102 / 9 | 10 (9.8%) | +1.58% | +1.22% | +0.37% |
| 사전: 그 외 | 16 / 6 | 4 (25.0%) | -0.57% | -0.68% | -0.65% |
| 사전: 직전 VIX 상승 | 80 / 7 | 10 (12.5%) | +1.58% | +1.15% | -0.44% |
| 사전: 그 외 | 38 / 8 | 4 (10.5%) | +0.68% | +0.79% | +0.32% |
| 사후: 매수 이후~D1 전 S&P500/나스닥 모두 하락 | 49 / 8 | 14 (28.6%) | -1.23% | -0.53% | -1.54% |
| 사후: 그 외 | 69 / 7 | 0 (0%) | +3.08% | +2.66% | +1.68% |

직전 미국 지수 하락과 VIX 상승을 단순 제외 조건으로 채택할 근거 없음. 사후 그룹은 미래정보이며 결코 진입 변수로 사용하지 않음. 14건 모두 사후 동반 하락 그룹이지만 3개 날짜에 집중되어 예측력/인과 추정 불가.

| D0 | 직전 S&P | 직전 나스닥 | 직전 SOX | 직전 VIX | 직전 10y | 이후 나스닥 | 심각갭 | 평균 갭 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 11/19 | -0.23% | +0.42% | +0.10% | 24.56 | 5.07% | -2.25% | 3/5 | -4.84% |
| 11/20 | -2.02% | -2.25% | -2.41% | 28.44 | 5.04% | -5.28% | 10/17 | -3.20% |
| 11/23 | -3.70% | -5.28% | -10.73% | 35.89 | 4.92% | +6.51% | 0/50 | +3.49% |
| 11/24 | +4.73% | +6.51% | +14.03% | 26.62 | 4.92% | -1.48% | 1/2 | -1.97% |

## 시간 명시 보도 대조 (실제 15:15 호가 아님)
- 11/20 04:39 GMT = 13:39 KST investingLive 보도: 아시아 AI/반도체 투자심리 악화, 현물 금 약 -2.6%. 주식과 금이 함께 내릴 수 있음. 당일 미국장 나스닥 -5.28%, SOX -10.73%, VIX 35.89는 한국 매수 후 결과다. https://investinglive.com/news/investinglive-asia-pacific-market-news-red-friday-as-asia-s-ai-trade-unravels/
- 11/23 01:28 GMT = 10:28 KST 보도: 미국 ES 약 +2%, NQ 약 +3%, 금 +2% 이상, 코스피 약 -4% 약세(당시 보도 관측, 종가 아님). 04:31 GMT = 13:31 KST 후속 보도도 ES 약 +2.2%, NQ 약 +3%의 반등 유지. 직전 미국장 급락이라는 단일 변수만 적용하면 이날 50건 기회가 모두 제외된다는 점이 중요. 이 사례는 시각별 선물 원장의 필요성을 뒷받침할 뿐 반등 조건을 검증하지 않는다. https://images.investinglive.com/stock-market-update/us-stock-futures-jump-over-2-in-relief-bounce-gold-rallies-but-kospi-slides-nearly-4/
  https://images.investinglive.com/news/investinglive-asia-pacific-market-news-us-futures-hold-2-bounce/
- 수능 거래시간 공지: https://www.trueelw.com/main/customer/notice/Notice.jsp?cmd=TF04ga000002&num=48007
- FRED series: https://fred.stlouisfed.org/data/SP500 ; https://fred.stlouisfed.org/data/NASDAQCOM ; https://fred.stlouisfed.org/data/NASDAQSOX ; https://fred.stlouisfed.org/data/VIXCLS ; https://fred.stlouisfed.org/data/DGS2 ; https://fred.stlouisfed.org/data/DGS10
- 선물 일별: https://finance.yahoo.com/quote/ESZ26.CME/history/ ; https://finance.yahoo.com/quote/NQZ26.CME/history/ ; https://finance.yahoo.com/quote/GCZ26.CMX/history/

## 핵심 한계와 후속 검증
현재 15일 모두 직전 완료 세션 글로벌 데이터 연결, 그러나 실제 15:15/16:15 기준 미국/한국 선물, 금, 금리, 달러, 유가 등 동시점 시세 및 테마별 거래대금/등락률 원장은 미확보. 보도는 해당 시간의 일부 사례만 보완. 미국 시장 급락/반등은 국내 지수 강약과 분리. 종가베팅 시점의 실제 검색 종목, 당시 정보와 확정 종가/시가 결과를 별도 저장하고 거래일 기준 분할 검증 필요. 11월 23일 50건이 동일 시황의 반복 관측이므로 날짜 균등 집계도 보고. 이번 표본은 이미 관찰된 선택 표본이며 사전 등록한 새로운 기간의 OOS 아님. 2026년 5월 이후 확장 검증 및 테마별 point-in-time 연결 필요. 실전 필터 승격 금지, 수치로 배제 조건 확정하지 않음.

## 재현
기존 개인 보관 자료: BLUE_시장강약_종가베팅_예비검증_20261221.zip 의 market_cases.csv, BLUE_ENV20_118건_동결표본_20261219.json. 아래는 이 ZIP을 해제한 폴더에서 실행(두 입력의 실제 위치를 대입).
```sh
python study.py --prices source_prices.json --cases /path/to/market_cases.csv --frozen /path/to/BLUE_ENV20_118건_동결표본_20261219.json --protocol PROTOCOL.md --out reproduced.json --dates reproduced-dates.csv --evidence reproduced-cases.csv
python verify.py reproduced-cases.csv reproduced.json
```
원본 동결 데이터/개별 종목 장부는 GitHub에 업로드하지 않음. 개인 Library 검증 ZIP에는 분석된 118개 개별 행을 포함. 이 자료는 결론의 재검토 목적이며 실전 매수 권유가 아님.
