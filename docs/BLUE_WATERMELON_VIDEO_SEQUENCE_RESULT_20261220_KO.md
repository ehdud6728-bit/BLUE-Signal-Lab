# 영상 기반 추세전환 순서 재검증 — 결과 (2026-12-20 KST)
**RESEARCH_ONLY / NO_PROMOTION / draft PR575 유지**
실행 https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/runs/50559507481 (synthetic + research success, head efba8ab6cc0d213df2195bc751905411cd6ec482).
Artifact 17339015646: ZIP SHA256 d4895442a4e110007109d5b0643a405d89ac547f6ae5c06e24918512d78af83f (downloaded and matched), aggregate SHA256 a20693ded9d4a3bde42c176e9ff08ae9e4ecfe8bd239c8d7f2fbd0bde8a794c0. Authenticated decryption and independent Decimal path check 13x4, independently recomputed case-level aggregate counts/mean/median/MFE across horizons and year subgroups (6217 observations, 13 legacy strict). Case identities remain encrypted; no claim prior identifier-by-identifier parity because previous artifact did not contain IDs.
## Data authority
Revised EOD 318507 (+83 vs earlier 318424). Exact archive 1839800, all new 83 rows reflected in archive-exact overlap (283934 vs 283851). OHLCV, market, amount conflicts 0, supplement 29219 unchanged in count; ledger-only 5354 unresolved. 120 verified sessions, 723 official market calendar sessions with same prior index hash (live KRX). G80 4288/4288, 67/67 exact member days (140595), 1888/1888 duration; 1,090,772 eligible stock-days, 185580 existing observations; 672 known contacts, 646 mature and 13 strict aggregate parity. 19181 emitted contact independent checks, 451 noncontact checks, 6217 cloud and 366 supply independent real checks. No DB writes. Previous run 50559165702 computed output but final log JSON int64 failed, artifact skipped; final regression fixed, successful artifact obtained.
## D+20 after D1 open (cost -0.3pp; MFE gross high)
|Cohort|Observed/mature|Winners|Mean|Median|MFE median|max MFE|MFE≥20|D20 loss≤-20|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|Legacy strict|13/13|8|25.08|4.44|11.89|220.28|5|0|
|Same DOWN224, BB contraction5+ context, no elapsed cutoffs|17/16|9|20.47|2.78|11.73|220.28|5|0|
|Broad prior-upper held, no elapsed gates or trend/compression hard filter|2002/1945|806|-0.73|-1.94|8.32|220.28|433|177|
|Broad first wave held without prior-upper criterion|1314/1298|538|0.01|-1.98|8.54|303.63|288|106|
|Broad prior-upper close below|1472/1436|576|-1.48|-2.54|8.09|215.95|342|152|
Broad year: 2025 1173 events +0.81 median -0.83, 2026 772 -3.08 median -4.13; audited subset 66 -8.29 median -14.61, 25 D20 losses <=-20. Legacy 13 max net close +214.79%; gross max high +220.28% D20. Remove one maximum net close case: combined mean +9.27%, 2026 4-event mean +49.77% -> -5.23% on remaining 3. Legacy horizons D3/D5/D10/D20 mean net +1.54/+1.54/+9.30/+25.08; median MFE +1.17/+1.33/+3.58/+11.89; max MFE +35.94/+63.88/+127.53/+220.28. 11/13 reached +5%, 8/13 +10%, 5/13 +20% by D20. Path extrema are not realized trade returns.
## Descriptive contexts, not filters
- Broad elapsed 1–9 / 10–20 / 21+ days: 1270/401/274, mean -0.81/-0.31/-1.02, median -1.84/-1.65/-3.40. No universal 9-day rule. Same legacy context expansion added 3 mature (mean +0.49, median -0.04; one additional immature event).
- Broad cloud before/same/after blue-cross: 1545/262/49, mean -0.44/-1.22/-3.08. Same legacy context before 13/16 (9 winners), +26.32 mean, other 3 all losses; tiny, outlier risk. 2025 before +1.10 vs same +0.07; 2026 before -2.73 vs same -3.25; both negative median. No rule approval.
- Broad overhead supply weak/mid/strong/none: 779/429/305/432, mean -0.23/-1.67/-0.37/-0.96. No stable monotonic order; current daily estimate not original rainbow.
- Broad pullback volume contraction vs no-contraction: 1566/379, mean -0.38/-2.21; 2025 +0.91/+0.42, 2026 -2.31/-6.32; median all -2.15/-1.09, severe D20 loss 141/1566 vs 36/379, MFE>=20 373/1566 vs 60/379. Not validated as a gate. Strong legacy context contraction 13 events only 6 positive; no contraction 3 all positive. 
- Current G111 upper colors both true for all mature broad prior-held; lower red candidate is c>blue, so colors not independent evidence. Original video indicator formula unconfirmed.
- Pre-cross BB compression 0, 1–4, 5+ sessions broad means -1.20, +0.27, -0.65; long compression does not monotonically improve. Actual triangle swing count not established by close direction changes. Existing failed/abandoned strategies not reopened.
No winner-preserving hard filter promoted. Future independent time window + corporate-action verification, chart context (actual trendline/pattern), execution, fundamental and market regime verification needed before promotion. Research source code/CI and docs only; search, rank, UI, DB and LIVE untouched.
