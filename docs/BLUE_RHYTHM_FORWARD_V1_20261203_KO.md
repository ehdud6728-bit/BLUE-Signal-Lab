# B축 5차 독립 날짜 관찰 원장 V1
사용자 승인 2026-12-03. 기존 PR389의 동결 정의를 별도 읽기 전용 workflow로 연결. R10이나 검색기, DB, 시세 호출, 기존 A/E/F, 폐기 전략 변경 없음.
- 원천은 성공한 main R10의 BLUE_R10_FORWARD_EVIDENCE artifact. 원본 4파일 고정 SHA 및 모든 manifest SHA, 550 종목·일자·시장·가격·대금·캘린더·저장 coverage 검증. 이전 원장에 기록한 누적 원본 일별 해시/달력 불일치 중단. 독립 공급원 검증은 아님.
- 12/03 이후 모든 고정 종목×감사 거래일을 기록(결측/250봉 부족/30억 미충족/anchor 미확정 별도). 기존 stage5 기준선 9개, R102 5개 구름대, strict 3/3 종가 pivot 확인일 기준 anchor, BOTH/BASE_ONLY/CLOUD_ONLY/NEITHER. LONG/ALL 부족 별도 cloud_known; 없음을 전체 구름 반응 없음으로 확대 해석 금지. 같은 방향과 반대 방향 반응/기존 단일선 이탈도 날짜별 기록. 실제 pivot 발생일 t+1은 t+4 확정, 최초 미래 반대 pivot은 이후 3봉 확보해야 확정, 자료 끝 및 구간 단절 검열. 현재 자료 없이 미래 예측 결과 생성하지 않음.
- 기존 관측/발행시각 및 확정 결과 불변. 같은 날 종가 확정 이후 최초 발행만 SAME_DAY_EOD, 누락 후 재현은 REPLAY. 동일 모집단/시장/날짜/anchor 경과/가격 변동 구간 BOTH 대 BASE_ONLY 주 비교, CLOUD_ONLY/NEITHER 보조. 유지기간 survival, 표본/미성숙/검열과 분리. 기존 기준선별 상세 순서 재구성은 일별 기록 축적 후 별도 분석; 이 구현은 전체 파동 수익 예측/매매 기준 아님.
- 별도 workflow blue_rhythm_forward_v1.yml: R10 main 성공 완료에 연동, 수동 Run workflow도 지원. 최근 유효 prior 자동 선택, 만료·손실 실패 차단. 90일 artifact 보존, 새 날짜 없으면 no-op; 초기 12/02 원천이면 0개 원장만 초기화. 권한 contents/actions read, 비밀값 불필요. R10 실패/원천 미확보 시 신규 관측 없음.
- 테스트: 실제 고정 12/02 R10 artifact 다운로드 및 127,334개 역사 관찰의 16개 그룹 수/다음 실제 pivot 발생수 대조, prefix 및 4봉 확인 지연, 검열, 시각/불변성, prior 선택 가드. CI 실제 결과와 신규 운영 실행은 별도 확인 후 기록. 사용자가 병합 후 수동 최초 초기화 가능; R10 정상 연동은 다음 EOD 이후 실제 확인. 전략 변경 및 배포 없음.
