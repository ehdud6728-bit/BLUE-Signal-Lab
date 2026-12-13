# G158 — 순환매 실제 관측 원장 연속성 복구 (2026-12-13)
## 실제 확인 결과
- G157 PR502 main 병합 482088503b28dae5a2dd0433517cf62196f381cb. PR CI49073498257 7/7 통과. 실제 run49079761234 job150971872636, 7/7 통과, Turso reads9/writes0, 2026-11-25 receipt 1개/9후보, 기준일 불일치 9 제외, 동일일 cohort 0, asof 2026-12-11. D20 연구 성과 없음.
- 12/11 leaders run48710018774는 inspect, source 12/09, PARTIAL, KOSPI 7 mapped groups/18 leader+3 follower, KOSDAQ mapped 0. outcomes run48710205523 inspect, today snapshot false. 기존 한 receipt의 leader6/follower3 다음 감사일 종가 진입 D1/D3/D5/D10 평균 각각 5.5817/8.9513/11.7908/7.3806 및 9.9884/15.5395/18.6075/12.9344%, D20 미성숙. 한 날짜 표본, G157 시가·최고가 방식과 혼합 금지.
- 기존 수집/추적 workflow 수동 실행만 존재, inspect는 의도대로 저장하지 않음. 최신 EOD 자동 실행은 지연될 수 있음(예: 48942549591은 12/12 15:37 KST 시작). 기존 원장 한 날짜를 임의 복제/소급하지 않음.
## 변경
- G157 동일일 결과를 유지, 기록일과 원천일이 다른 원장을 별도 delayed_cohort로 집계. 실제 기록일 다음 거래일 시가부터 관찰; 원천일 종가부터 기록일까지 연속 OHLC bridge와 40% 갭 의심 검사. 기록 전 상승은 결과에 포함하지 않음. source_delay_sessions는 원천일 다음부터 기록 날짜까지의 달력상 거래일 수, 장중 기록 시 완료 세션 수 의미 아님. 이전 원장 원본 그대로, 신규 과거 관측 아님. D20 미도래/결측 별도. 동일일·지연 집계 합산 금지.
- 기존 leader/track 수동 실행의 기본 동작 유지. 신규 optional expectedDay guard는 실제 최신 업종 지수 기준일/정확 benchmark dates/감사 신호 일치 강제. archiveOnly는 기존 최초 receipt의 원본 hash·실제 기록 시각 확인 저장만; 성과 report 테이블 추가/갱신 없음. 날짜별 원장 1개 보존, 이미 동일 receipt 또는 source_day 기록 있으면 중복 저장하지 않음(최근60 receipt 확인). 오래된 원장 조회 한도 유지.
- 별도 workflow blue_g158_rotation_archive.yml: 기본 manual inspect는 SELECT만. apply는 confirm_write=blue-rotation-archive. 기존 EOD 성공 완료 후 자동 연결은 repository variable BLUE_ROTATION_AUTO_ARCHIVE_ENABLED=true 명시적으로 활성화할 때만. cron 추가 없음. 기존 EOD 및 연구 스케줄/설정 유지. 자동 실행은 actual main workflow 완료·동일 저장소·성공만. 단 성공 실행만으로 EOD 확정하지 않고 독립 XKRX 라이브러리의 마지막 완료 세션 및 실제 원장의 일봉 출처/건수/감사 검색 출처·건수 일치 확인, 없으면 skip; 실시간 공식 거래소 달력 독립 검증은 별도.
- apply는 기존 market-trends apply 및 KIS 공식 master/leader apply를 재사용하여 기존 시장/대장주 표시 스냅샷을 갱신할 수 있음. 기존 API/DB schema/추천·검색 수식 변경 없음. 실제 KIS 호출/데이터 갱신은 명시 승인 apply/변수 설정 이후만. 원장 쓰기 최소화, outcome report 크기 증가 회피. 기존 동일일 이미 기록되면 그날 두 번째 원장 생성하지 않음. 시장/업종 원천 지연·KOSDAQ 매핑 누락·권한/할당량 해결 여부는 실제 실행 전 미확인. 대장주/후발 분류·폐기 전략 불변. 역사적 테마 편입 소급 금지.
## 실행 순서
1. PR CI 확인 후 병합. 새 workflow main inspect로 latest closed session/eod/signal/archive preflight 확인.
2. READY일 경우 manual apply + confirmation. 자동 누적 원하면 repository Actions variable을 true로 등록. 기존 daily EOD 완료 후 별도 실행; 단 EOD job이 과도하게 늦거나 원천 기준일이 틀리면 저장하지 않음. 동일 관측일 중복 불가.
3. G157 main workflow 재실행하여 기존 9건 delayed_cohort 및 성숙 상태 확인. 실제 D20 0건이어도 성공으로 해석하지 않음. CI synthetic와 실제 저장/조회 구분. 미확정 지표·시장 점유율·기업행위·독립 OOS·실제 거래 검증 전 추천 금지.
