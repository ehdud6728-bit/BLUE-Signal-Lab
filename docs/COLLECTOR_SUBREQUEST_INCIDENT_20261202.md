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

## 21:53 KST 운영 회귀
- PR 382 CI 46875651855 passed; deploy run 46876750296 passed 141 tests, deployed at 21:01 KST. Uploaded 100 Cloudflare events 21:40:01–21:52:00 KST, one worker version; 13 market events, 3 independent watchdog events, 12 CURRENT_EOD_AUDIT UNCLASSIFIED attempted=0 valid=0, 3 token WATCHDOG_UNAVAILABLE, no SAVED or CF_SUBREQUEST_LIMIT. Counted HTTP spent=1. Basket processed success 8 rows (not proof of live quotes). Cron separation verified; request saturation prevention under load unverified.
- Suspected runtime regression: PR 381 captured native fetch into default parameter and invoked bare reference; Cloudflare documents receiver-dependent Illegal invocation. No raw production exception available; cannot establish precise cause yet. Call globalThis.fetch explicitly; retain 48/6/16 budget and fail-closed redirects. Fixed-code transport diagnostics and actual workerd success-path test with local mock POST, headers, body, normal and reserved lane. Prior SDK test deliberately threw, so it did not establish successful communication. CI/workerd test and production verification pending. No token issuance or database schema changes.
- https://developers.cloudflare.com/workers/observability/errors/#illegal-invocation-errors

## PR 383 CI 회귀
- CI 46886117575 research passed; 46886117609 safety failed at Miniflare constructor ERR_VALIDATION (flat v4 options rejected; workers array required), before executing workerd transport. Shared collector safety passed; later checks skipped. PR 383 merged 22:20:19 KST; do not deploy until safety CI passes.
- Correct the fixture with official convertV4MiniflareOptions export; preserve all assertions and production logic. Reference: https://github.com/cloudflare/workers-sdk/pull/14994. Actual workerd success remains unverified until CI runs.

## PR 384 second CI failure
- Safety CI 46890660005: constructor conversion succeeded, but runtime startup rejected MARKET_CRON string export in the synthetic entrypoint (ERR_RUNTIME_FAILURE). Previously concatenating the production module source into the entrypoint exposed its named exports as Worker entrypoints. No HTTP assertions executed. Earlier shared collector tests passed; subsequent tests skipped.
- Keep production request-budget.mjs byte-for-byte as a separately loaded ESModule dependency; fixture entry module only exports default handler. Explicit module list and root, official converter retained. Update existing PR 384; no production change, no weakened assertion. CI and live recovery pending.

## PR 384 third CI failure — transport compatibility
- CI 46891144468 reached actual workerd HTTP test; HTTP 500 with sanitized HTTP_REDIRECT_REJECTED, rather than setup failure. Cloudflare official 2026-11-28 changelog and compatibility flags confirm redirect:'error' requires fetch_redirect_error or compatibility date >=2026-12-22; production and fixture use 2026-11-01 with no flag. Disabled mode fails before network. This is a verified code/config incompatibility matching the production spent=1 symptom; exact historical raw production exception still unknown.
- Change real request-budget transport to supported redirect:'manual' and explicitly reject 301/302/303/307/308 or opaque redirect, never follow destination. 304 allowed. Retain budget 48/6/16, native receiver wrapper, no date/flag/token/schema change. Distinguish unsupported mode from actual redirect in sanitized diagnostics. Node and workerd tests cover successful POST, bounded requests, reserved storage, all five redirects, 304, and no destination contact. Prior tests asserting 'error' updated to 'manual' with equivalent security behavior verified by stronger assertions. CI and actual DB recovery still pending.
- https://developers.cloudflare.com/changelog/post/2026-11-28-fetch-redirect-error/
- https://developers.cloudflare.com/workers/configuration/compatibility-flags/
