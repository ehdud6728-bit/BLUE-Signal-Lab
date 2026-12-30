# BLUE 고점 이후 반복 장꼬리·대금·지지 집중 연구 결과 — 2026-12-20
RESEARCH_ONLY / NO_PROMOTION. Existing search, AI rank, F rule, stop, DB, orders unchanged. Prior frozen research replicated; no lower-wick-only study. The useful result is a narrower observation hypothesis, not a confirmed trade/filter.

## Data and validation
- [Frozen protocol](BLUE_POST_PEAK_WICK_CONTEXT_PROTOCOL_20261220_KO.md), SHA 0d5fc2375226983a0e3f772a9aa936a43d144c3c before execution.
- [Actions 50632073391](https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/50632073391) success, tested SHA e98e745afc14566f97d87de57671e086c09904cb. Artifact 17369036087 ZIP SHA256 e5b20ffa6d4f3ebe831544af3af9aac2be00160bac2f18d560f3b10e98ca82f4, CRC/AES authentication pass; decrypted SHA256 36473b34eeb2c0715bbafcf233d5c78323d644cbc657d3a31a1fd3e79aeea08f.
- Pinned archive manifest, hashes, segmentation, calendar and KRX same 14,813 OHLCV+amount reference rows match previous source. All 7,329 identities, market, first cross/peak, original prior upper/trend/duration and every available D3/5/10/20 path match. Within 7,329, postpeak OHLC checked against earlier raw ledger and exact date count; previous POST_PEAK label identical on all cases. Advance OHLC common portion matched. Independently recalculated ratios using Decimal, directional sets, tri-state rules, all aggregate groups and nonoverlap: **275,153 checks PASS**. New TypeScript context calculation vs authenticated Python real raw slices: 7,329 cases / 80,619 checks pass (volume unused; fixture placeholder not actual data). Full historical corporate actions/adjusted prices not verified.
- Water prior held completed 2,067/1,934 (2022–24/2025–26), narrow 53/16. Data ends 2026-12-03. D1 open→D20 close net cost .3 percentage points; MFE/MAE gross next-20-session high/low, not realized return/stop. ENV118 baseline remains unchanged, no exact first-wave peak available for this cohort, so no new context result there.

## 1. 거래대금 가설
고점 이후 신호 이전 최대 20봉 중 ≥5 observed, repeat definition (body>0, U or L individually >body, ≥max(3,ceil(n/4)), each side ≥max(2,ceil(.15n))). Advance = original confirmed upward-cross to peak-close inclusive. Money = archived actual amount, not price×volume. D0 candle is excluded from features. Compare medians of pullback vs advance (>=1 stronger), wick days vs other days (>=2 of each); body/range relative to own open. Unknown retained in virtual exclusion.

| repeated cohort only | 2022–24 n / MAE20 | 2025–26 n / MAE20 |
|---|---:|---:|
| pullback amount ≥ advance | 43 / 4 (9.30%) | 64 / 12 (18.75%) |
| pullback amount < advance | 258 / 38 (14.73%) | 235 / 39 (16.60%) |
| amount unknown | 55 / 8 | 45 / 12 |
| wick-day amount ≥ other days | 149 / 21 (14.09%) | 124 / 24 (19.35%) |
| wick-day amount < other days | 193 / 29 (15.03%) | 199 / 33 (16.58%) |
| body not contracted | 76 / 11 (14.47%) | 73 / 10 (13.70%) |
| body contracted | 225 / 31 (13.78%) | 226 / 41 (18.14%) |

No consistent risk discrimination from monetary increase, contraction, or their combinations. For narrow cohort, amount increase flags zero in both periods; do not turn this into a gateway.

## 2. 가장 중요한 추가 결과 — 돌파 종가 지지
Define R_SUPPORT = postpeak repeated mixed wicks AND at least one prior postpeak close < original upward-cross candle close. This is NOT a stop and is not a blue-line break; the prior research contact requires earlier bars remain above blue. The context describes structural retracement before the current touch.

| Water held, repeat only | 2022–24 | 2025–26 |
|---|---:|---:|
| repeat + breakout-close below | 186 | 152 |
| MAE20 | 30/186 (16.13%) | 29/152 (19.08%) |
| repeat + no breakout-close below | 170 | 192 |
| MAE20 | 20/170 (11.76%) | 34/192 (17.71%) |
| condition met: D20 mean / median | -1.21% / -4.39% | -4.27% / -5.27% |
| no failure: D20 mean / median | -0.35% / -2.54% | -1.30% / -3.45% |
| condition met max MFE | 101.82% | 68.62% |

Whole prior-held cohort virtual exclusion:
| metric | 2022–24 | 2025–26 |
|---|---:|---:|
| baseline n | 2067 | 1934 |
| exclude | 186 | 152 |
| positive preserved | 727/799 (90.99%) | 758/800 (94.75%) |
| +20 MFE preserved | 345/377 (91.51%) | 405/431 (93.97%) |
| severe MAE removed | 30/217 (13.82%) | 29/295 (9.83%) |
| severe MAE baseline → keep | 10.50% → 9.94% | 15.25% → 14.93% |
| retained mean / median | -1.22% / -2.37% | -0.46% / -1.66% |
| unknown due postpeak history | 1486 | 1350 |

Retention exceeds 90% but severe loss reduction fails preregistered targets. No hard exclusion. In non-prior-held control R_SUPPORT high vs low risk is 10.54/12.03% and 18.40/19.00%, opposite; not generalizable. Same direction across both overall time periods and nonoverlap, but year 2026 16/51=31.37% vs 53/149=35.57% reverses, 2025 13/101=12.87% vs 15/283=5.30%; age 10–14 in reference 7/48 vs 12/77 also reversed. Confounding / unknown coverage remains.

## 3. 좁은 224일선 아래 하락+수렴 5일 이상 
| metric | 2022–24 | 2025–26 |
|---|---:|---:|
| original cohort | 53 | 16 |
| previous repeat alone exclude | 7 | 2 |
| R_SUPPORT exclude | 4 | 1 |
| severe MAE20 | 1 → 0 | 1 → 0 |
| positive retained | 19/20 | 9/9 |
| MFE20 retained | 13/14 | 5/5 |
| retained mean / median | +1.46% / -2.97% | +21.83% / +4.44% |
| retained max MFE | +126.77% | +220.28% |
| UNKNOWN | 42 | 12 |

5 virtual exclusions in 69, 2 prior severe MAE events removed, total 28/29 positive &18/19 MFE20 retained. **Not independent confirmation** (same two tails as earlier; 54 of 69 unknown; reference max unverified corporate-action outlier). Down224 broader 248/114, 9/4 excluded, 13→11 MAE per period, positive 93/98 and48/48, MFE20 43/45 and24/24. Preserve observed evidence as shadow only. The condition must not be considered a fixed stop or automatic warning of guaranteed loss.

## 4. 적용 범위
Separate PR #576 on main-based branch, not the accumulated research branch. One opt-in confirmed EOD search detail observation, only when a specific symbol and date with actual verified G80+history can be read. Display repeated wick count, amount, body/range, breakout-close support, source/unknown; not rank or exclusion. D3/5/10/20 followup only from stored audited subsequent dates, separated after feature computation. No active trading or DB writes. A read-only view is not a first-observation immutable forward ledger, and exchange-calendar/corporate-action verification still needed. Provisional intraday intentionally not enabled because no audited matching D0 full candle; no live validation claims until actual read and CI checks. Full research reproduction: previous authorized raw archives via action plus independent `research/verify_post_peak_wick_context.py` with new artifact and previous bilateral/wick-repeat decrypted ledgers.
