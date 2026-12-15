# AI 단기 추천 정확 코호트 × 실제 청산 연구 (2026-12-15)
RESEARCH_ONLY. 사용자 승인: 기존 AI 추천과 손절선 연구 연결. 기존 UI·운영 매칭·검색식·순위·DB·주문·배포·동결 일정 변경 없음.
## 고정 원본
- research/adaptive-history/2026-12-10.json blob 655400305c8ee09bf14540957ee2a33f7bf025c2, 2026-11-03~12-10 28 감사 세션, SHORT_RECOMMENDATION 107 기간별 행/64 고유 조건.
- 별도 기존 scanner_path run49418765775 artifact16821977881 ZIP SHA256 0b45edc600d607cac46efbc3109d7dd6b02dd0fb24066eca7dcb49ed546666a9, JSON SHA256 dbd014c30d036a54ec2778d40241b9b55a6a7c4ae8fe8e465be6cbdf80334ae3, CRC 통과. 6638 유일 사건. 이 원장에는 거래대금, 전체 시장 breadth, 모든 발견 이전 일봉이 없어 정확 복합 조건을 복원할 수 없음. 같은 28일 D3 연속 경로 ENV20_LOWER_TOUCH 920건/24일/57.50%/중앙1.837 vs 게시본765건/21일/61.96%/중앙2.716. BULL169 vs 게시163. 서로 다른 모집단과 성숙/경로 정의, 차이 원인 세부 미확인. 이 원장으로 31건 추천을 대체하거나 종목 카드 매칭하지 않음.
## 신규 읽기 전용 단계
기존 pattern_performance_audited.analyze의 cohort_sink와 recent_source, 기존 convert 재사용. 원천을 12/10까지 절단, 28일 및 이전 거래대금 warmup 유지. 원래 web snapshot 전체 rows/recommendations/policy/기간 완전 일치해야 execution 계산. 불일치 시 BLOCKED 및 실패 종료, 결과 행 없음. 합계가 아닌 기존 정확 group/pattern/period별 실제 사건 재구성. D0~Dh 완전 OHLC·시장·연속성·종가 일치 검사. 가격선 4종(신호봉 저가, MA20, 확정 pivot 저가, 최대 거래대금 양봉 저가), 확인 저항선은 D0 종가보다 높은 직전 20봉 확정 pivot. 진입 D1 시가/위험3% 이내/최대 D3 반등 확인 후 다음 시가. 손절만 vs 확인 저항 목표. 고정 D+h 종료, 비용0.3/0.5pp, 비체결 포함, 날짜 동일가중, 11/6 제외, 고정5/보유 동일표본, 실현R, 장중 순서 민감도. 3%/3일은 사전 고정 비교용 가정, 최적값 아님. 이론적 호가·유동성·기업행위·독립 시세·OOS 미검증. 집계만 공개 artifact; 개별 사건 및 원천은 기존 private 경로로 보존, 자동 저장 안 함.
## 실행
기존 blue_pattern_performance_audited.yml에 opt-in exact_short_execution=false 추가. 일반 schedule/default/운영 게시 로직 그대로. main 수동 sessions=120, private_charts_mode=off, exact_short_execution=true. 60 선택은 차단하여 기존 단기 게시 불가. 별도 artifact BLUE_EXACT_SHORT_EXECUTION. 기존 원천이 변경되어 frozen snapshot 재현 실패하면 분석 중단; 정확 매칭 UI 보류. 신규 합성검사11 작성, 실제 CI/인증 원천 실행 확인 전.
