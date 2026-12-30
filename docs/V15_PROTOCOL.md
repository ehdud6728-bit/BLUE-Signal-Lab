# v15 development protocol (before replay)
Frozen 231 v10 events and v14 execution baseline; primary D15 close stop, intraday sensitivity. No new OOS claim.
Compare identical 50% first fills with cash or second 50% according to fixed branches, same terminal date S and 0.15% each-side cost:
- ALL v14, CASH (no second), FIRST100 reference.
- NONCHASE: actual next open <= first opening price (same S; lowers/equal average). Distinguish strict lower/equal in diagnostics.
- GAP5: next opening <105% of confirmation close, threshold inherited from v12, not fitted.
- CONTRACTION: pullback from v14 down day to day before confirmation, at least two days; median absolute body and median true range each smaller than median of five sessions immediately before down day. WICK_OK median wick share <= 0.5, separately. Missing/short histories do not qualify.
- NONCHASE_GAP5, NONCHASE_CONTRACTION, NONCHASE_ORDERLY (adds WICK_OK), NONCHASE_EMA (pullback low within one prior ATR14 of prior EMA112; >=224 prior contiguous observations), and NONCHASE_GAP5_CONTRACTION. Each fixed lane evaluated separately, no parameter searching.
- First-entry context exploratory: signal close below EMA224 (>=448 contiguous observations), EMA112 readiness separate; signal volume relative to prior 20 median only when archive exact OHLC matched and verified positive volume. No acquisition/accumulation inference; volume thresholds not fitted.
- Outcomes: planned capital net mean/median/positive fraction/worst vs cash-half; incremental contribution on added cases, full sample denominator, yearly split, symbol-cluster bootstrap CI descriptive (not independent). Report both winners and losers; no promotion from old data.
- Reentry unchanged; v11/v14 already tested 47, no retuning.
