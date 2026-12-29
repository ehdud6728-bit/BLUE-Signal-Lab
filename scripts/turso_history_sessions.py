#!/usr/bin/env python3
"""Generate weekday *candidates* for later KRX exact-day EOD proof.

Never treat weekdays as confirmed sessions: each candidate must pass KRX
full-market verification before it counts or may be written. No KIS token.
"""
from __future__ import annotations

import argparse
from datetime import date, timedelta
import json
import hashlib
from pathlib import Path


def weekday_candidates(start: date, end: date) -> list[str]:
    if start > end or (end - start).days > 760:
        raise ValueError('HISTORY_CALENDAR_RANGE_INVALID')
    days = [start + timedelta(days=i) for i in range((end-start).days+1)]
    return [day.isoformat() for day in days if day.weekday() < 5]


# Exact historical index-session reference already audited in the frozen R8 study.
# Source: BLUE_REBOUND_INDEX_HISTORY.zip SHA256
# e018cbfec1c8d77f8ba4e0746ac5575c967f495c98d3b755087ab65772c279ea
# audit.calendar_sha256=86931e03d6fff4ee6b11ad082f67c71c44b7a696b4d6f5829cca2147b1605340
# This is archived KRX index-calendar evidence, not independent official holiday proof.
# Do not extend exclusions beyond its exact covered range.
FROZEN_START = date(2024, 1, 2)
FROZEN_END = date(2026, 11, 30)
FROZEN_CLOSED = frozenset("""2024-02-09 2024-02-12 2024-03-01 2024-04-10 2024-05-01 2024-05-06 2024-05-15 2024-06-06 2024-08-15 2024-09-16 2024-09-17 2024-09-18 2024-10-01 2024-10-03 2024-10-09 2024-12-25 2024-12-31 2025-01-01 2025-01-27 2025-01-28 2025-01-29 2025-01-30 2025-03-03 2025-05-01 2025-05-05 2025-05-06 2025-06-03 2025-06-06 2025-08-15 2025-10-03 2025-10-06 2025-10-07 2025-10-08 2025-10-09 2025-12-25 2025-12-31 2026-01-01 2026-02-16 2026-02-17 2026-02-18 2026-03-02 2026-05-01 2026-05-05 2026-05-25 2026-06-03 2026-07-17 2026-08-17 2026-09-24 2026-09-25 2026-10-05 2026-10-09""".split())
FROZEN_SESSION_LINES_SHA = '5676e3fbcb883f5e8b7e7c3dc5ec5b4bb9bdd4192e6cf0ba52a998479d72e5b8'

def frozen_sessions():
    # Reference range exceeds the backfill 760-day request bound; reconstruct
    # the full archived calendar independently of the bounded request helper.
    result = []
    for i in range((FROZEN_END - FROZEN_START).days + 1):
        d = FROZEN_START + timedelta(days=i)
        if d.weekday() < 5 and d.isoformat() not in FROZEN_CLOSED:
            result.append(d.isoformat())
    if len(result) != 709 or len(FROZEN_CLOSED) != 51 or hashlib.sha256(
            ('\n'.join(result) + '\n').encode('ascii')).hexdigest() != FROZEN_SESSION_LINES_SHA:
        raise ValueError('HISTORY_FROZEN_CALENDAR_HASH_MISMATCH')
    return result

# Exact late-2026 closures separately documented; do not alter the frozen
# historical index-calendar hash. The KRX calendar and Kiwoom weekly schedule
# corroborate 2026-12-25; KRX lists 2026-12-31 as year-end market closure.
ANNOUNCED_CLOSED = frozenset(("2026-12-25", "2026-12-31"))
ANNOUNCED_CLOSED_SOURCES = (
    "https://kind.krx.co.kr/external/dst/reference/11625/2026%20%EC%BD%94%EC%8A%A4%EB%8B%A5%EC%8B%9C%EC%9E%A5%20%EA%B3%B5%EC%8B%9C%EC%9D%BC%EC%A0%95%20%EC%BA%98%EB%A6%B0%EB%8D%94_vF.pdf#page=25",
    "https://invest.kiwoom.com/inv/resource/202612/UploadFile_20261221074725000477.pdf#page=3",
    "https://www.bntnews.co.kr/article/view/bnt202612250037",
)

def known_closed_weekday(day: date) -> bool:
    """Only explicitly documented dates; missing market data is not proof."""
    stamp = day.isoformat()
    if FROZEN_START <= day <= FROZEN_END:
        frozen_sessions()
        return stamp in FROZEN_CLOSED
    return stamp in ANNOUNCED_CLOSED

def repair_session_candidates(start: date, end: date) -> list[str]:
    """Exclude known closures, leave every other weekday subject to exact proof."""
    return [stamp for stamp in weekday_candidates(start, end)
            if not known_closed_weekday(date.fromisoformat(stamp))]

def history_candidates(start: date, end: date):
    frozen_sessions()
    weekdays = weekday_candidates(start, end)
    excluded = [d for d in weekdays if d in FROZEN_CLOSED]
    return {
        'format': 'BLUE_KRX_DAY_PROOF_CANDIDATES_V1',
        'start': start.isoformat(), 'end': end.isoformat(),
        'sessions': [d for d in weekdays if d not in FROZEN_CLOSED],
        'source_proof': 'PENDING_KRX_EXACT_DAY',
        'calendar_basis': 'FROZEN_KRX_INDEX_20240102_20261130_PLUS_UNVERIFIED_WEEKDAYS',
        'excluded_weekdays': excluded,
        'frozen_session_lines_sha256': FROZEN_SESSION_LINES_SHA,
        'outside_frozen_weekdays': sum(not (FROZEN_START.isoformat() <= d <= FROZEN_END.isoformat()) for d in weekdays),
    }

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--start', required=True)
    parser.add_argument('--end', required=True)
    parser.add_argument('--out', required=True)
    args = parser.parse_args()
    try:
        result = history_candidates(date.fromisoformat(args.start),date.fromisoformat(args.end))
        sessions = result['sessions']
        if not sessions:
            raise ValueError('HISTORY_CALENDAR_NO_CANDIDATES')
    except ValueError as exc:
        print('BLUE_MISSING_HISTORY_CALENDAR_BLOCKED',
              str(exc) if str(exc).startswith('HISTORY_') else 'HISTORY_CALENDAR_RANGE_INVALID')
        raise SystemExit(1) from None
    path = Path(args.out)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
    print('BLUE_MISSING_HISTORY_CANDIDATES weekdays=' + str(len(sessions)),
          'start=' + sessions[0], 'end=' + sessions[-1], 'KRX_PROOF=PENDING',
          'frozen_excluded=' + str(len(result['excluded_weekdays'])),
          'outside_frozen_weekdays=' + str(result['outside_frozen_weekdays']))


if __name__ == '__main__':
    main()
