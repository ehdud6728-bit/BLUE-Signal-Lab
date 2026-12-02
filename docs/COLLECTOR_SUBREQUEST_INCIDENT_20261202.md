# 2026-12-02 잠정 시세 수집 장애 기록
- PR 378: 기존 KIS token watchdog 활성화. 수동 dual vault 발급 19:56 KST, 유효성 확인 VALID_NOT_DUE 20:15/20:21. 자동 발급은 아직 미검증.
- PR 379: 실패 단계 진단, 운영 배포. 20:21 PACING_WRITE, 20:22 PROVISIONAL_SCHEMA.
- PR 380: 중복 schema 호출 제거 및 wrapped error 진단, 20:41 배포, 137/137 synthetic tests.
- 사용자 제공 Cloudflare 화면 20:42:36, 20:43:32, 20:44:26, 20:45:32 KST: BATCH_WRITE CF_SUBREQUEST_LIMIT, Workers Free 표시. 직접 원인 확인. attempted/valid는 화면 잘림으로 미확인.
- 조치: invocation-local HTTP budget 48, provisional persistence reserve 6, 경쟁 legacy lane 16 상한(예약 활성 동안만), redirect 차단. 실제 HTTP fetch를 계수. 별도 5분 cron으로 두 watchdog 분리, 원래 5/10분 게이트 유지. KIS rate-limit pacing/토큰 정책/확정일봉 검증/DB 스키마 유지. 수집 용량은 동적이며 고정 40종목 보장하지 않음.
- 근거: https://developers.cloudflare.com/workers/platform/limits/ (Free 50 external, 1000 internal); https://tursodatabase.github.io/libsql-client-ts/interfaces/Config.html (0.18.0 custom fetch).
- 검증 대기: synthetic CI, 배포 후 실제 cron 분리 및 budget 로그, 연속 SAVED와 DB coverage audit, 자동 재발급. GitHub 성공/저장 로그/실데이터 정확성 별개. 유료 전환 없음. 기존 A/B 연구 및 폐기 전략 변경 없음.

## PR 381 CI 후속 조치
- PR 381 merged 20:51:50 KST; safety CI 46875241218 failed at the pre-existing runtime-settings test because it expected exactly one cron. New collector tests and independent watchdog tests passed; downstream browser/bundle checks were skipped. Research safety CI 46875241083 passed.
- Update the exact cron assertion to require both the original market cron and the approved watchdog cron; keep all logging and collection flag assertions. Add an installed libsql HTTP custom-fetch integration regression using synthetic transport only. Extend CI path coverage for the new budget and basket files. No runtime logic or DB change in this follow-up. Do not deploy until all CI passes; operational verification remains pending.
