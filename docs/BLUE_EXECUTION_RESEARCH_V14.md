# BLUE Signal Lab v14 — execution research (not production)

Continuation of v9–v13 and merged PR #591. Base: a49b2a95a606ca41420e43b2e010daea228ca867. No scanner, AI ranking, G80, existing DB, deployment or existing workflow changes.

## Input & reproducibility
Use the extracted frozen v10 work archive, v10 output and v11 phase-2 comparison inputs. The CLI validates archived SHA-256 digests, 108,591 OHLC rows across 220 codes, dates and duplicate keys, price consistency and contiguous calendar segments; validates the 231 unique events against the v8 40-session cooldown, 231 floor/entry values, 693 original returns, 1,386 stopping/skip results and 141 R1 returns. This is a local archive replay, not a fresh KRX source audit or prospective OOS. Requires Python 3 and pandas/numpy.
```sh
python -m unittest discover -s tests -p 'test_blue_execution_research_v14.py' -v
python research/blue_execution_research_v14.py --work work --baseline output --phase2 v11_phase2 --out results
```
The input archives are not checked into the repo. The CLI exports detailed rows, summaries and source hashes. Unit tests use artificial bars, not a claim of market validation.

## Candidate implementation, not original proprietary formula
First at next open after existing signal, past 20-session repeated close/low cluster as frozen R1 support S. Second only after distinct impulse (close above signal high), later pullback (lower close), later confirmation (close above preceding high). Buy next open if above S, never add after stop breach. Compare first 100%, 50:50 fractions of planned capital, first 50% plus cash, second only; no add means residual cash. D5/10/15 common terminal date from original signal. Close breach next open vs intraday breach at S or lower gap open; terminal marks separate. Fractional shares, 0.15% cost each side assumed. No actual orders.

Reentry after R1 stop: first close above S within ten sessions from exit; B = minimum low from breach to reclaim. R1 uses S, WIDE uses B, SUPPORT adds low<=S<=close and positive candle. GAP5 blocks entry if next open at least 5% above confirmation close; RISK8 separately probes 8% maximum distance (not a production rule). RETEST waits until A+1 or later and disallows a B close break; HOLD variants compare next close and low hold. No-trigger is cash, censored is missing. Reentry horizon from each confirmation; thus dates may differ and compares strategies, not strict causal effects. Compound includes initial realized gross stop return. No water­fall rule is claimed proven.

## Local archive replay results
D15 close 229 eligible of 231 (2 initial opens <= S), second fill 108 of 229. Net mean per eligible planned capital: FIRST100 +0.36%, SPLIT50 -0.06%, FIRST50 +0.18%, SECOND100 -0.47%; positive fraction 34.93%, 32.31%, 34.93%, 18.34%. Worst -40.17%, -34.12%, -20.08%, -28.07%. Intraday sensitivity: 95 second fills, FIRST100 +0.03%, SPLIT50 -0.25%. Equal-money split is a candidate, not a recovered video rule. Do not promote.

D15 reentry, all 47 known:
| Lane | Executed | Executed gross mean | Full risk-set net mean | Compound gross mean incl. original stop |
|---|---:|---:|---:|---:|
| R1 | 22 | +1.74% | +0.67% | -9.28% |
| WIDE | 27 | +6.81% | +3.73% | -6.60% |
| SUPPORT | 27 | +6.75% | +3.69% | -6.64% |
| SUPPORT_GAP5 | 26 | +8.43% | +4.48% | -5.98% |
| SUPPORT_GAP5_RISK8 | 18 | -2.13% | -0.93% | -10.84% |
| RETEST | 12 | +5.81% | +1.40% | -8.81% |

SUPPORT_GAP5 median executed gross -1.70%; excluding R09/R38, remaining 24 execution gross mean +1.32%. WIDE vs SUPPORT does not establish additional benefit of support proxy. Compound remains negative; no strategy is validated for live promotion. These automatic rules differ from the manually frozen Gemini judgments. Do not overwrite v11 or retune these data as OOS.

## Real archive examples (simulated fills)
- 190510, 2026-10-27 signal: 10/28 19,270 first, 11/11 14,630 second, S 13,610, 11/17 17,340 end; net first -10.29%, split +3.94%.
- 002410, 2024-11-11 signal: 11/12 1,575 first, 11/22 3,640 second, S 1,013, 12/02 2,720 end; net first +72.18%, split +23.34%.
- R09 044490: 2025-05-21 reentry 15,080; S 14,650, B 13,370. R1 gross -3.85% (5/23 14,500), WIDE +118.50% (6/12 32,950). RETEST later 5/26 18,070, 6/17 30,100, +66.57%.
- R46 004540: 2026-11-06 reentry 1,708, gap +9.91%; S 1,200, B 1,090. R1 -37.24%, WIDE -36.94%, GAP5 blocked. Prior stop loss is not erased.

## Remaining uncertainty
No original watermelon/rainbow formula, volume threshold, period-symmetry formula, confirmed intraday-vs-close stop instruction, independent exchange verification of this archive, frozen live scanner hash or post-2026-12-26 OOS data. Costs, limit fills, halts and corporate-action behavior not independently validated. No live deployment or trading recommendation; do not modify existing frozen data or approve production promotion based on this replay.
