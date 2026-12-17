# 자동 특징 발견 V1 원본 동결 및 달력 교정 (2026-12-17)
원본 run 50077159920, main 6ec9c4e7c00231420464356e370cef9797ff8c70, artifact 17126873709, ZIP SHA256 7af00de9ccc173b7e008f5fac9be37bbad476c5c7ee8f3dcbbebfad0456aacc4, CRC 정상. report source SHA256 3996e67e2c760be7651a316e6be17c6ac5e4600c0774da17ef7cf9276e855845. asof 2026-12-16, 원본 window 06-25~12-16 split 10-28. 연구 결과 70행, 64 COVERAGE_LIMITED/6 INSUFFICIENT_HOLDOUT, 정식 통과0. 원본 불변. 원시 source 미확보, 독립 전체 재현 아님.
## 달력 오류
원본 53 missing EOD 중 07-17은 휴장. 거래소 발표를 전한 연합뉴스 https://www.yna.co.kr/amp/view/AKR20260520064200008 및 기존 frozen KRX reference scripts/turso_history_sessions.py 일치. 기존 XKRX 4.13.3만 쓰는 exact_calendar가 틀린 원인. 2024-01-02~2026-11-30 hash 검증한 기존 709일 원장 범위에서 라이브러리 대신 해당 날짜 사용, 범위 밖은 기존 라이브러리(독립 확인 안 됨), 추가/제거 날짜 기록, 관측 저장일과 충돌하면 중단. 이전 구간에서 실제 누락 후보 52일, 교정 120거래일은 시작 날짜도 바뀌므로 재실행 필요. 11일 미감사 중 실제 원장 충돌/누락은 기존 plan 확인. 동일 helper를 쓰는 도지 연구도 영향 범위이며 최근28은 해당 휴장일을 포함하지 않음. 다른 과거 연구의 저장일 오프셋/달력 오류까지 일괄 교정했다고 주장하지 않음.
## 기존 탐색 후보 동결 (모두 ENV20_LOWER_TOUCH, 자동 적용 금지)
다음은 오류 교정 전 결과에서 고정한 **가설**이며 현재 검증 통과 조건이 아님. 미래 추적 시작 2026-12-17. 재학습 결과와 혼합 금지.
- BEAR, open_gap LT -3.812824956672445 (%), D2 UPSIDE. 후속 n63/up76.19047619047619/median4.210526315789465.
- LONG_BEAR, lower_wick_ratio LT 0.11785714285714285, D1 DOWNSIDE. n91/up26.373626373626372/median-4.23728813559322. close_position 동일 조건은 음봉에서 수학적으로 같은 값이므로 별개 발견 아님.
- BEAR, prior_return_10 LT -22.357019064124785 (%), D2 DOWNSIDE. n33/up30.303030303030305/median-3.367346938775506.
- LONG_BEAR, prior_day_return GE -9.440559440559436 (%), D2/D3 DOWNSIDE. n68, D2 up32.35294117647059/median-2.417822290703647, D3 up27.941176470588236/median-3.955246397344825.
## 특수 거래 증거
001527 동양2우B 2026-12-09 종가2700, 12-10 시2485 종1410, -47.7778%. 공시 2026-11-26 https://invest.kiwoom.com/inv/disclosure_detail?code=01&date=2026.11.26&keyword=%EB%8F%99%EC%96%91&seq=00117910&stockCode=&tp=&type=02 : 정리매매 12-02~12-10, 상폐 12-11. KRX 11-11 투자유의 https://kind.krx.co.kr/external/2026/11/11/000670/20261111001105/99813.htm, 외부 시세 https://themeknow.com/stock-detail.php?market=KR&ticker=001527 일치. 실제 위험이며 오류로 삭제하지 않는다. 원본 전체 보존, 향후 신호일 이미 알려진 거래상태로 일반/정리매매/미확인 분리하고 사후 상폐 종목 일괄 제외 금지. 이 사례만 삭제하여 재집계하지 않음. 현재 모든 종목의 시점별 상태 원천 미확보; 추가 성과 연구 차단.
## 복구 절차
기존 blue_turso_missing_history_backfill.yml 사용. 우선 audit (read-only) start_day=2026-08-11,end_day=2026-09-10,lookback_days=760,batch_size=5,study_after=false,confirm_write 빈값. 나머지 범위 07-11~08-10,06-24~07-10 및 09-11~10-10,11-01~11-30 감사 충돌 점검. audit 결과에서 실제 누락/충돌 구분, 기존 불변 importer 및 승인 문자열 유지. DB write/자동 예약 변경 없음. 새 workflow dispatch 도구 권한 없음. 정식 백필 전 기존 감사 행 덮어쓰기 금지. CI/교정 실데이터 미검증. 신규 조건의 미래 평가 기능은 원본 검증 후 별도 구현.
