#!/usr/bin/env python3
"""BLUE Signal Lab R1.1 - verified same-day EOD scanner (RESEARCH_ONLY).

Additive wrapper around R0.8/R1.0 selection and chart logic. Does not write
orders, use intraday quotes, or mutate Stock-Hunter. For a request equal to
KST today the existing marcap snapshot is NOT accepted as proof of EOD.

Data provider selection: prefer the proven KRX-account/pykrx route if both
KRX_DATA_ID and KRX_DATA_PW are set in this repository; else use KRX Open API
with KRX_AUTH_KEY. These are independent credentials and must never be logged.
"""
from __future__ import annotations

import argparse
import contextlib
from datetime import date, datetime, time, timedelta, timezone
import hashlib
import io
import json
import os
from pathlib import Path
import re
import sys

import pandas as pd
import requests

from market_scan import load_marcap, normalise, enrich, export
from market_scan_r08 import SourcePending, krx_day, COLS
from turso_parallel_pattern_scan import scan_r08_parallel
from export_turso_indicator_snapshot import export_indicator_snapshot
from chart_research_r10 import (generate as generate_chart_research, chart_rows,
                                backtest)
from zone_reaction_r15111 import analyze_zone_reactions
from market_scan_r08_diagnostics import macd_metrics
from corporate_actions import (adjust_verified_actions, ADJUSTED, ALREADY_ADJUSTED,
                               REVIEW, VERIFIED_ACTIONS)
from turso_history_replay_source import (load_verified_day, can_reuse_verified_target,
                                         daily_legacy_source_label)

from turso_history_sessions import known_closed_weekday, repair_session_candidates

KST = timezone(timedelta(hours=9))
EOD_MIN_TIME_KST = time(15, 40)
MIN_MARKET_ROWS = {"KOSPI": 400, "KOSDAQ": 400}
SAMPLES = {"KOSPI": "005930", "KOSDAQ": "086520"}
REQUIRED_KRX_COLS = {"시가": "Open", "고가": "High", "저가": "Low",
                     "종가": "Close", "거래량": "Volume", "거래대금": "Amount"}


def ensure_eod_request(target: date, now: datetime) -> bool:
    """Return whether the target is KST today; reject incomplete/future days.

    15:40 is only the *earliest attempt*, not a guarantee of vendor readiness.
    Fail-closed provider proof must still pass after this gate.
    """
    if now.tzinfo is None:
        raise ValueError("Timezone-aware clock required")
    local = now.astimezone(KST)
    if target > local.date():
        raise SourcePending("SOURCE_PENDING: Future market date")
    if target == local.date() and local.time() < EOD_MIN_TIME_KST:
        raise SourcePending("SOURCE_PENDING: Current-day EOD not eligible before 15:40 KST; use separate intraday source")
    if target.weekday() >= 5:
        raise SourcePending("SOURCE_PENDING: Weekend is not a KRX regular trading day")
    if known_closed_weekday(target):
        raise SourcePending("SOURCE_PENDING: Documented KRX market closure")
    return target == local.date()


def _quiet(fn, *args, **kwargs):
    # KRX library may print login identities or HTML body text; keep them out of logs.
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        return fn(*args, **kwargs)


def _provider_exception(exc: Exception, market: str) -> SourcePending:
    return SourcePending(f"KRX_PROVIDER_UNAVAILABLE: {market} {type(exc).__name__}")


def pykrx_verified_day(day: date, stock_module=None) -> pd.DataFrame:
    """Read KRX daily cross-sections with exact-date ticker AND index parity.

    The cross-sectional API has no date index: never trust it by itself, as
    older-day fallback has occurred in market libraries. Independently request
    one-day sample ticker bars on each market plus one-day KOSPI index.
    """
    if stock_module is None:
        try:
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                from pykrx import stock as stock_module
        except Exception as exc:
            raise SourcePending(f"PYKRX_UNAVAILABLE: {type(exc).__name__}") from exc
    stamp = day.strftime("%Y%m%d")
    frames = []
    for market in ("KOSPI", "KOSDAQ"):
        try:
            # "alternative=False" ensures ordinary KRX shares, as in last passed audit.
            df = _quiet(stock_module.get_market_ohlcv_by_ticker, stamp, market=market, alternative=False)
            if not isinstance(df, pd.DataFrame) or len(df) < MIN_MARKET_ROWS[market]:
                raise SourcePending(f"KRX_DATE_NOT_AVAILABLE: {day} {market} incomplete")
            if not set(REQUIRED_KRX_COLS).issubset(df.columns):
                raise SourcePending(f"KRX_SCHEMA_INVALID: {market}")
            # KRX shares can have a 6-character alphanumeric short code,
            # e.g. preferred-share codes such as 00088K. Rejecting everything
            # outside \d{6} misclassifies valid exchange rows as corrupt.
            # Preserve leading zeroes; never coerce tickers to numbers.
            codes = pd.Index([str(v).strip().upper().zfill(6) for v in df.index])
            invalid_count = sum(not re.fullmatch(r"[0-9A-Z]{6}", code) for code in codes)
            duplicate_count = int(codes.duplicated().sum())
            if invalid_count or duplicate_count:
                # Counts only: no raw provider payloads or account details.
                raise SourcePending(f"KRX_TICKERS_INVALID: {market} invalid={invalid_count} duplicate={duplicate_count}")
            if SAMPLES[market] not in codes:
                raise SourcePending(f"KRX_SAMPLE_MISSING: {market}")
            values = df[list(REQUIRED_KRX_COLS)].apply(pd.to_numeric, errors="coerce")
            ohlc = values[["시가", "고가", "저가", "종가"]]
            if values.isna().any().any() or (values < 0).any().any():
                raise SourcePending(f"KRX_NUMERIC_INVALID: {market}")
            if (values["고가"] < values["저가"]).any():
                raise SourcePending(f"KRX_OHLC_INVALID: {market}")
            # The KRX official cross-section includes suspended/no-trade rows.
            # A zero-volume row is not a usable daily trading candle. Exclude
            # it explicitly; never allow invalid positive-volume candles.
            traded = values["거래량"] > 0
            if (values.loc[traded, "거래대금"] <= 0).any() or (values.loc[~traded, "거래대금"] != 0).any():
                raise SourcePending(f"KRX_AMOUNT_VOLUME_MISMATCH: {market}")
            if (ohlc.loc[traded] <= 0).any().any():
                raise SourcePending(f"KRX_TRADED_OHLC_INVALID: {market}")
            traded_count = int(traded.sum())
            if traded_count < MIN_MARKET_ROWS[market]:
                raise SourcePending(f"KRX_TRADED_MARKET_INCOMPLETE: {market} rows={traded_count}")
            alphanumeric_count = sum(any(ch.isalpha() for ch in code) for code in codes)
            no_trade_count = len(codes) - traded_count
            print(f"KRX_EOD_MARKET_METADATA market={market} total={len(codes)} "
                  f"traded={traded_count} no_trade={no_trade_count} alphanumeric={alphanumeric_count}")
            # Verify requested exact market date and independently consistent values.
            one = _quiet(stock_module.get_market_ohlcv_by_date, stamp, stamp,
                         SAMPLES[market], adjusted=False)
            if not isinstance(one, pd.DataFrame) or len(one) != 1:
                raise SourcePending(f"KRX_EXACT_DAY_UNVERIFIED: {market}")
            observed = pd.Timestamp(one.index[0]).strftime("%Y%m%d")
            if observed != stamp or not {"종가", "거래량"}.issubset(one.columns):
                raise SourcePending(f"KRX_EXACT_DAY_UNVERIFIED: {market}")
            frame_index = codes.get_loc(SAMPLES[market])
            source_row = values.iloc[frame_index]
            if (float(source_row["종가"]) != float(one.iloc[0]["종가"]) or
                    float(source_row["거래량"]) != float(one.iloc[0]["거래량"])):
                raise SourcePending(f"KRX_SAMPLE_PRICE_MISMATCH: {market}")
            # Keep only traded, structurally valid candles; preserve the
            # original short code (including official alphanumeric symbols).
            cleaned = values.loc[traded].rename(columns=REQUIRED_KRX_COLS).copy()
            cleaned.insert(0, "Code", list(codes[traded.to_numpy()]))
            cleaned.insert(0, "Date", pd.Timestamp(day))
            cleaned.insert(2, "Name", "")  # prior marcap names are attached later
            cleaned["Market"] = market
            frames.append(cleaned[COLS])
        except SourcePending:
            raise
        except Exception as exc:
            raise _provider_exception(exc, market) from exc

    try:
        index = _quiet(stock_module.get_index_ohlcv_by_date, stamp, stamp, "1001")
        if not isinstance(index, pd.DataFrame) or len(index) != 1 or pd.Timestamp(index.index[0]).strftime("%Y%m%d") != stamp:
            raise SourcePending("KRX_INDEX_DATE_UNVERIFIED")
    except SourcePending:
        raise
    except Exception as exc:
        raise _provider_exception(exc, "KOSPI_INDEX") from exc
    result = pd.concat(frames, ignore_index=True)
    if result.duplicated(["Code", "Date"]).any():
        raise SourcePending("KRX_DUPLICATE_TICKERS")
    return result


def openapi_verified_day(day: date, key: str, session=requests) -> pd.DataFrame:
    """Wrap existing KRX Open API adapter with strict returned BAS_DD proof."""
    if not key:
        raise SourcePending("KRX_AUTH_KEY_MISSING")

    class DateVerifiedSession:
        def get(self, url, params, headers, timeout):
            response = session.get(url, params=params, headers=headers, timeout=timeout)
            response.raise_for_status()
            payload = response.json()
            rows = payload.get("OutBlock_1") if isinstance(payload, dict) else None
            if isinstance(rows, list) and rows:
                stamp = day.strftime("%Y%m%d")
                if any(not isinstance(row, dict) or str(row.get("BAS_DD", "")).replace("-", "") != stamp for row in rows):
                    raise SourcePending("KRX_OPENAPI_DATE_MISMATCH_OR_MISSING")
            return response

    return krx_day(day, key, session=DateVerifiedSession())


def selected_provider(provider: str, key: str, has_account: bool) -> str:
    if provider not in {"auto", "openapi", "pykrx"}:
        raise ValueError("Bad KRX provider")
    if provider == "auto":
        provider = "pykrx" if has_account else "openapi"
    if provider == "openapi" and not key:
        raise SourcePending("KRX_AUTH_KEY_MISSING_IN_BLUE_REPO")
    if provider == "pykrx" and not has_account:
        raise SourcePending("KRX_ACCOUNT_SECRETS_MISSING_IN_BLUE_REPO")
    return provider


def merge_verified_days(raw: pd.DataFrame, target: date, additions: list[pd.DataFrame],
                        added_days: list[str]) -> pd.DataFrame:
    """Replace only proved EOD dates; preserve marcap as-of historical bars."""
    base = raw.reset_index() if "Date" not in raw.columns and raw.index.name == "Date" else raw.copy()
    if "Date" not in base.columns or "Code" not in base.columns:
        raise SourcePending("MARCAP_DATE_CODE_MISSING")
    dates_to_replace = {date.fromisoformat(v) for v in added_days}
    base = base.loc[~pd.to_datetime(base.Date).dt.date.isin(dates_to_replace)].copy()
    incoming = pd.concat(additions, ignore_index=True)
    # Preserve known names when the independently audited KRX provider has none.
    if "Name" in raw.columns:
        named = raw.copy()
        if "Date" not in named.columns and named.index.name == "Date":
            named = named.reset_index()
        named = named.loc[pd.to_datetime(named.Date).dt.date.lt(target)]
        if not named.empty:
            named["Code"] = named.Code.astype(str).str.replace(r"\.0$", "", regex=True).str.zfill(6)
            names = named.sort_values("Date").drop_duplicates("Code", keep="last").set_index("Code")["Name"]
            empty = incoming["Name"].astype(str).eq("")
            incoming.loc[empty, "Name"] = incoming.loc[empty, "Code"].map(names).fillna("")
    for col in base.columns:
        if col not in incoming.columns:
            incoming[col] = None
    return pd.concat([base, incoming[base.columns]], ignore_index=True)


def upgraded_history(raw: pd.DataFrame, target: date, today: bool, provider: str,
                     key: str, stock_module=None, session=requests, max_days: int = 45,
                     allow_verified_fallback: bool = False, force_exact_day: bool = False):
    """Replace incomplete/required target with proved daily rows; preserve history.

    On today, force KRX proof even if marcap already has >=1700 rows. On older
    days, preserve exact existing well-covered baseline dates and results.
    """
    if target.weekday() >= 5 or known_closed_weekday(target):
        raise SourcePending("KRX_TARGET_DATE_NOT_TRADING_CANDIDATE")
    prices = normalise(raw)
    if prices.empty:
        raise SourcePending("MARCAP_NO_VALID_RECORDS")
    latest = prices.date.max().date()
    current_rows = prices.loc[prices.date.dt.date.eq(target)]
    if not today and not force_exact_day and target <= latest and len(current_rows) >= 1700:
        return raw, [], "FinanceData/marcap daily"
    if target > latest:
        gap = (target - latest).days
        if gap > max_days:
            raise SourcePending(f"BACKFILL_TOO_LARGE: {gap} days; refresh marcap first")
        days = [date.fromisoformat(stamp) for stamp in repair_session_candidates(latest + timedelta(days=1), target)]
    else:
        days = [target]
    additions = []
    added_days = []
    used_openapi_fallback = False
    for d in days:
        try:
            if provider == "pykrx":
                try:
                    daily = pykrx_verified_day(d, stock_module=stock_module)
                except SourcePending as primary_error:
                    # KRX's pykrx cross-section and single-ticker check can
                    # disagree even after 15:40. Do not trust either value.
                    # A separately date-verified KRX Open API result is the
                    # only permitted fallback, never an older marcap candle.
                    if not (allow_verified_fallback and key and d == target):
                        raise
                    print("KRX_PRIMARY_PENDING", str(primary_error),
                          "trying independent exact-date KRX Open API")
                    try:
                        daily = openapi_verified_day(d, key, session=session)
                    except SourcePending as alternate_error:
                        raise SourcePending(
                            "KRX_BOTH_PROVIDERS_PENDING: "
                            f"primary={primary_error}; alternative={alternate_error}"
                        ) from alternate_error
                    used_openapi_fallback = True
            else:
                daily = openapi_verified_day(d, key, session=session)
        except SourcePending as exc:
            # Unknown empty weekdays are failures even when intermediate.
            # Documented closures were excluded before any provider request.
            raise
        additions.append(daily)
        added_days.append(d.isoformat())
    if target.isoformat() not in added_days:
        raise SourcePending("KRX_TARGET_DATE_NOT_PROVEN")
    combined = merge_verified_days(raw, target, additions, added_days)
    source = ("KRX Open API exact-date verified fallback"
              if used_openapi_fallback else
              "KRX pykrx verified account daily" if provider == "pykrx"
              else "KRX Open API verified daily")
    return combined, added_days, source


def diagnose_symbol(raw: pd.DataFrame, asof: str, code: str, matches: list[dict]) -> dict:
    """Auditable as-of-only reason a ticker was or was not selected."""
    if not re.fullmatch(r"[0-9A-Z]{6}", code):
        raise ValueError("Invalid diagnostic stock code")
    selected = next((r for r in matches if r.get("code") == code), None)
    clean = normalise(raw)
    history = clean[(clean.code == code) & (clean.date.le(pd.Timestamp(asof)))]
    # Standalone diagnostics, including tests and manual calls, use the same
    # verified corporate-action normalization as the full-market pipeline.
    if not history.empty and "ActionAdjustmentStatus" not in history.columns:
        history, _ = adjust_verified_actions(history, asof)
    name = ''
    if 'Name' in history.columns:
        known = history['Name'].dropna().astype(str).str.strip()
        known = known[known.ne('') & known.ne('nan')]
        if not known.empty:
            name = known.iloc[-1][:100]
    result: dict = {"code": code, "asof": asof, "matched": selected is not None,
                    "name": name,
                    "selected_signals": selected.get("signals", "") if selected else ""}
    if history.empty or history.date.iloc[-1].strftime("%Y-%m-%d") != asof:
        return {**result, "reason": "MISSING_VERIFIED_TARGET_CANDLE"}
    d = enrich(history)
    now = d.iloc[-1]
    prev = d.iloc[-2] if len(d) > 1 else None
    action_status = (str(history.ActionAdjustmentStatus.iloc[-1])
                     if "ActionAdjustmentStatus" in history.columns else "")
    price_adjusted = action_status in (ADJUSTED, ALREADY_ADJUSTED)
    action_info = next((action for action in VERIFIED_ACTIONS
                        if action['code'] == code and action['first_session'] <= asof), None)

    def value(key: str):
        n = now.get(key)
        return round(float(n), 5) if pd.notna(n) else None

    flags = ["BB20_UPPER_SIGNAL", "BB30_UPPER_SIGNAL", "BB40_UPPER_SIGNAL",
             "BB20_LOWER_SIGNAL", "BB30_LOWER_SIGNAL", "BB40_LOWER_SIGNAL",
             "ENV20_SIGNAL", "ENV40_SIGNAL", "ENV20_LOWER_TOUCH_SIGNAL"]
    result.update({"history_bars": len(d),
                   "open": value("open"), "high": value("high"),
                   "low": value("low"), "close": value("close"),
                   "ma20": value("ma20"), "ma40": value("ma40"),
                   "ma60": value("ma60"), "ma112": value("ma112"),
                   "ma224": value("ma224"),
                   "amount_krw": value("amount"),
                   "env20_mid": value("ENV20_MID"),
                   "env20_lower_20pct": value("ENV20_LOWER_20PCT"),
                   "previous_low": round(float(prev.low), 5) if prev is not None else None,
                   "previous_env20_lower_20pct":
                       round(float(prev.ENV20_LOWER_20PCT), 5) if prev is not None
                       and pd.notna(prev.ENV20_LOWER_20PCT) else None,
                   "gap_abs_pct": value("gap_abs_pct"),
                   "signal_predicates": {k: bool(now[k]) for k in flags},
                   "non_adjusted_history": not price_adjusted,
                   "price_adjusted": price_adjusted,
                   "corporate_action_status": action_status,
                   "corporate_action": {
                       'first_session': action_info['first_session'],
                       'old_shares_per_new_share': action_info['old_shares_per_new_share'],
                       'source': action_info['source']}
                       if action_info is not None else None})
    if len(d) < 250 or pd.isna(now.get("ma224")):
        result["reason"] = "INSUFFICIENT_224_DAY_HISTORY"
    elif pd.notna(now.gap_abs_pct) and float(now.gap_abs_pct) >= 40:
        result["reason"] = "DAY_GAP_REVIEW_REQUIRED"
    else:
        result["reason"] = "MATCHED" if selected else "NO_ENABLED_SIGNAL_ON_TARGET_DAY"
    # Review genuinely unexplained jumps, never infer an adjustment ratio from
    # the jump. Registered events must independently pass raw price-parity.
    recent=d.tail(224)
    result["large_historical_gap_review"] = bool(recent.gap_abs_pct.ge(40).any()) or action_status == REVIEW
    result["quality_status"] = (REVIEW if result["large_historical_gap_review"]
        else ADJUSTED if price_adjusted else "UNADJUSTED_RESEARCH_ONLY")
    if result["large_historical_gap_review"]:
        result["reason"] = REVIEW
        # The values calculated from incomparable pre/post action prices must
        # not be shown as plausible long-term reference levels.
        result["ma112"] = result["ma224"] = None
    prev112 = float(prev.ma112) if prev is not None and pd.notna(prev.ma112) else None
    prev224 = float(prev.ma224) if prev is not None and pd.notna(prev.ma224) else None
    macd = macd_metrics(d)
    # Hypotheses for the closing-auction / breakout research track, NOT verified
    # entry rules. High breakouts use only the prior 45/55 completed sessions.
    prior45 = d.high.shift(1).rolling(45,min_periods=45).max().iloc[-1]
    prior55 = d.high.shift(1).rolling(55,min_periods=55).max().iloc[-1]
    prior_amount20 = d.amount.shift(1).rolling(20,min_periods=20).mean().iloc[-1]
    range_today = float(now.high-now.low)
    close_position = ((float(now.close-now.low)/range_today)
                      if range_today>0 else None)
    result['research_features'] = {
        'prior_45_day_high': round(float(prior45),5) if pd.notna(prior45) else None,
        'prior_55_day_high': round(float(prior55),5) if pd.notna(prior55) else None,
        'amount_ratio_prior20': (round(float(now.amount/prior_amount20),3)
             if pd.notna(prior_amount20) and prior_amount20>0 and pd.notna(now.amount) else None),
        'close_position_in_day_range': round(close_position,3) if close_position is not None else None,
    }
    result["additional_predicates"] = {
        "MA_INVERSE": bool(now.ma20 < now.ma40 < now.ma60)
            if all(pd.notna(now.get(f"ma{n}")) for n in (20,40,60)) else None,
        "MA112_CROSS": bool(prev.close <= prev112 and now.close > now.ma112)
            if prev112 is not None and pd.notna(now.ma112) else None,
        "MA224_CROSS": bool(prev.close <= prev224 and now.close > now.ma224)
            if prev224 is not None and pd.notna(now.ma224) else None,
        "AMOUNT_500_EOK": bool(now.amount >= 50_000_000_000)
            if pd.notna(now.amount) else None,
        "RSI_GC": bool(now.rsi_gc) if pd.notna(now.rsi) and pd.notna(now.rsi_signal) else None,
        "SLOW_14_3_3_GC": bool(now.slow_14_3_3_gc)
            if pd.notna(now.slow_14_3_3_k) and pd.notna(now.slow_14_3_3_d) else None,
        "MACD_GC": macd['macd_gc'] if macd['macd_12_26_9'] != '' else None,
        "BREAK_45_PRIOR_HIGH": bool(now.close>prior45) if pd.notna(prior45) else None,
        "BREAK_55_PRIOR_HIGH": bool(now.close>prior55) if pd.notna(prior55) else None,
        "CLOSE_IN_TOP_20PCT": bool(close_position>=.8) if close_position is not None else None,
        "AMOUNT_OVER_2X_PRIOR20": bool(now.amount>=2*prior_amount20)
            if pd.notna(prior_amount20) and prior_amount20>0 and pd.notna(now.amount) else None,
    }
    if result["large_historical_gap_review"]:
        # Turnover is denominated in KRW and remains comparable across a share
        # consolidation; technical price/volume predicates do not.
        result["signal_predicates"] = {key: None for key in flags}
        for key in result["additional_predicates"]:
            if key not in ("AMOUNT_500_EOK", "AMOUNT_OVER_2X_PRIOR20"):
                result["additional_predicates"][key] = None
        result["research_features"]["prior_45_day_high"] = None
        result["research_features"]["prior_55_day_high"] = None
    return result


def build_symbol_directory(raw: pd.DataFrame, asof: str) -> dict:
    """Names available on the proven target date, no later-date survivorship.

    Published independently of matched signals for Korean-name autocomplete.
    """
    if 'Name' not in raw.columns:
        raise ValueError('Stock names missing from directory source')
    base = raw.reset_index() if 'Date' not in raw.columns and raw.index.name == 'Date' else raw.copy()
    dates = pd.to_datetime(base['Date']).dt.normalize()
    target = base.loc[dates.eq(pd.Timestamp(asof))].copy()
    target['Code'] = target['Code'].astype(str).str.replace(r'\.0$', '', regex=True).str.upper().str.zfill(6)
    target['Market'] = target['Market'].astype(str).str.upper()
    target = target.loc[target['Market'].isin(['KOSPI', 'KOSDAQ'])]
    if target.Code.duplicated().any():
        raise ValueError('Duplicate as-of stock code in directory source')
    items = []
    for row in target.itertuples(index=False):
        code = str(row.Code)
        name = str(row.Name).strip() if pd.notna(row.Name) else ''
        if re.fullmatch(r'[0-9A-Z]{6}', code) and 0 < len(name) <= 100 and name.lower() != 'nan':
            items.append({'code': code, 'name': name, 'market': str(row.Market)})
    if len(items) < 1200:
        raise ValueError(f'Incomplete stock name directory: {len(items)}')
    return {'asof': asof, 'symbols': sorted(items, key=lambda item: item['code'])}


def build_symbol_snapshot(raw: pd.DataFrame, asof: str, code: str,
                          matches: list[dict], source: str) -> dict:
    """Independent as-of snapshot, including symbols that failed the scanner.

    Historical statistics are not shown when an unadjusted corporate action
    may have contaminated long moving averages and prior event returns.
    """
    diagnosis = diagnose_symbol(raw, asof, code, matches)
    clean = normalise(raw)
    history = clean[(clean.code == code) & (clean.date.le(pd.Timestamp(asof)))]
    if not history.empty and "ActionAdjustmentStatus" not in history.columns:
        history, _ = adjust_verified_actions(history, asof)
    chart = None
    stats = None
    if not history.empty and history.date.iloc[-1].strftime('%Y-%m-%d') == asof:
        chart = chart_rows(history, asof)
        if diagnosis.get('large_historical_gap_review'):
            # Do not render unverified long moving averages as usable levels.
            for bar in chart['bars']:
                bar['ma112'] = bar['ma224'] = None
                bar.pop('ema224_v1', None)
        if not diagnosis.get('large_historical_gap_review'):
            stats = backtest(history, asof)
            stats['zone_reaction'] = analyze_zone_reactions(history, asof)
            if diagnosis.get('price_adjusted'):
                stats['price_adjusted'] = True
                stats['limitations'] = [
                    'Documented corporate action normalized; other corporate actions may remain unverified'
                    if 'Unadjusted EOD OHLCV' in note else note
                    for note in stats.get('limitations', [])]
    return {'code':code,'day':asof,'diagnosis':diagnosis,'chart':chart,'stats':stats,
            'source':source,'price_adjusted':bool(diagnosis.get('price_adjusted')),
            'quality_status':diagnosis.get('quality_status', 'UNADJUSTED_RESEARCH_ONLY')}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--date", default="latest")
    p.add_argument("--years", default="2025,2026")
    p.add_argument("--out", default="output")
    p.add_argument("--local-data-dir")
    p.add_argument("--verified-eod-dir", default="",
                   help="Use the already audited KRX EOD range for the selected historical day")
    p.add_argument("--targeted-history-dir", default="",
                   help="Byte-verified historical bars for only 36 missing v2 symbols (research only)")
    p.add_argument("--prior-eod-root", default="",
                   help="Reuse original byte-verified previous v2 KRX days, no new provider calls")
    p.add_argument("--research-v2-global-scope", action="store_true",
                   help="V2 only: include the 50 pinned KOSDAQ GLOBAL histories")
    p.add_argument("--daily-global-scope", action="store_true",
                   help="Verified daily target only: project KOSDAQ GLOBAL history in analysis copy")
    p.add_argument("--reuse-target-eod-dir", default="",
                   help="Reuse the already verified daily KRX target if history needs no other missing weekdays")
    p.add_argument("--daily-provider", choices=["auto", "openapi", "pykrx"], default="auto")
    p.add_argument("--turso-indicators-out", default="",
                   help="Optional full-market indicator snapshot files; never writes databases")
    p.add_argument("--scan-workers", type=int, choices=(1, 2, 3, 4), default=1,
                   help="Bounded full-market research processes; 1 preserves legacy serial scan")
    p.add_argument("--scan-chunk-size", type=int, default=500,
                   help="Active KRX symbols per parallel research partition (1..1000)")
    p.add_argument("--diagnose-code", default="", help="optional six-character ticker; research-only as-of signal audit")
    p.add_argument("--research-history-export", action="store_true", help="Read-only chosen-symbol history with existing technical predicates; not scanner history")
    p.add_argument("--watermelon-only-out", default="", help="G79 isolated frozen research snapshot; no legacy scan or DB writes")
    args = p.parse_args()
    if args.research_history_export and (not re.fullmatch(r"[0-9A-Z]{6}", args.diagnose_code.upper()) or args.date == "latest"):
        raise ValueError("RESEARCH_HISTORY_REQUIRES_CODE_AND_EXACT_DATE")
    if args.daily_global_scope and (not args.reuse_target_eod_dir or args.verified_eod_dir or args.research_v2_global_scope or args.targeted_history_dir or args.prior_eod_root or args.date == "latest"):
        raise ValueError("GLOBAL_SCOPE_REQUIRES_EXACT_DAILY_TARGET")
    raw, hashes = load_marcap([int(x) for x in args.years.split(",")], args.local_data_dir)
    targeted_history_sha = None
    if args.targeted_history_dir:
        if not args.verified_eod_dir or args.date not in ('2026-11-10','2026-11-13','2026-11-16','2026-11-17'):
            raise ValueError('TARGETED_HISTORY_ONLY_VERIFIED_V2_REPLAY')
        from research_v2_targeted_history import load_and_merge
        raw, targeted_history_sha = load_and_merge(raw,args.targeted_history_dir,date.fromisoformat(args.date))
    prior_eod_sha={}
    if args.prior_eod_root:
        if not args.targeted_history_dir:
            raise ValueError('TARGETED_HISTORY_PRIOR_EOD_REQUIRES_TARGETED_HISTORY')
        from research_v2_targeted_history import reuse_prior_exact_eod
        raw,prior_eod_sha=reuse_prior_exact_eod(raw,args.prior_eod_root,date.fromisoformat(args.date))
    if args.research_v2_global_scope and (
            not args.verified_eod_dir or args.date not in ('2026-11-10','2026-11-13','2026-11-16','2026-11-17')):
        raise ValueError('V2_GLOBAL_SCOPE_ONLY_VERIFIED_REPLAY')
    latest = normalise(raw).date.max().date()
    target = latest if args.date == "latest" else date.fromisoformat(args.date)
    today = ensure_eod_request(target, datetime.now(timezone.utc))
    key = os.getenv("KRX_AUTH_KEY", "").strip()
    has_account = bool((os.getenv("KRX_DATA_ID") or os.getenv("KRX_ID")) and
                       (os.getenv("KRX_DATA_PW") or os.getenv("KRX_PW")))
    prices = normalise(raw)
    requires_fetch = bool(args.turso_indicators_out) or today or target > prices.date.max().date() or len(prices.loc[prices.date.dt.date.eq(target)]) < 1700
    verified_count = None
    market_scope = {}
    if args.verified_eod_dir:
        verified_day, target_source = load_verified_day(args.verified_eod_dir, target)
        verified_count = len(verified_day)
        if args.research_v2_global_scope:
            from research_v2_market_scope import project_v2_market
            raw,market_scope=project_v2_market(raw,verified_day,target,hashes)
        upgraded = merge_verified_days(raw, target, [verified_day], [target.isoformat()])
        days = [target.isoformat()]
    elif args.reuse_target_eod_dir and can_reuse_verified_target(latest, target):
        # Daily EOD and research share one independently audited KRX payload.
        # Keep historical workflow's --verified-eod-dir contract unchanged.
        # If the baseline is too stale, upgraded_history must repair every
        # intervening weekday; a target-only replacement would hide gaps.
        verified_day, canonical_source = load_verified_day(args.reuse_target_eod_dir, target)
        target_source = daily_legacy_source_label(canonical_source, has_account)
        verified_count = len(verified_day)
        upgraded = merge_verified_days(raw, target, [verified_day], [target.isoformat()])
        days = [target.isoformat()]
    elif requires_fetch:
        provider = selected_provider(args.daily_provider, key, has_account)
        upgraded, days, target_source = upgraded_history(
            raw, target, today, provider, key,
            allow_verified_fallback=args.daily_provider == "auto",
            force_exact_day=bool(args.turso_indicators_out))
    else:
        upgraded, days, target_source = raw, [], "FinanceData/marcap daily"
    if args.daily_global_scope:
        from daily_global_history_scope import prepare_verified_daily_scope
        daily_verified, _ = load_verified_day(args.reuse_target_eod_dir, target)
        upgraded, market_scope = prepare_verified_daily_scope(upgraded, daily_verified, target)
        verified_count = len(daily_verified)
        print("BLUE_DAILY_GLOBAL_SCOPE", json.dumps(market_scope), flush=True)
    if args.watermelon_only_out:
        if not args.reuse_target_eod_dir or args.date == "latest":
            raise ValueError("G79_EXACT_EOD_REQUIRED")
        from watermelon_research import export_research
        verified, _ = load_verified_day(args.reuse_target_eod_dir, target)
        manifest = json.loads((Path(args.reuse_target_eod_dir) / "manifest.json").read_text())
        export_research(upgraded, verified, target.isoformat(), hashes, manifest, args.watermelon_only_out)
        return
    # Keep the independently date-verified raw candles intact. Adjust only
    # the analysis working copy, with a traceable company-IR event registry.
    analysis_raw, corporate_actions_audit = adjust_verified_actions(upgraded, target)
    all_indicators = [] if args.turso_indicators_out else None
    rows, audit = scan_r08_parallel(analysis_raw, target.isoformat(),
        workers=args.scan_workers, chunk_size=args.scan_chunk_size,
        indicator_sink=all_indicators)
    if verified_count is not None and audit['observed_stocks'] != verified_count:
        raise ValueError('HISTORY_KRX_RESEARCH_UNIVERSE_MISMATCH')
    for row in rows:
        row["source"] = target_source
        row["data_frequency"] = "EOD_DAILY"
        row["intraday_verified"] = False
        if args.daily_global_scope:
            row["history_scope"] = market_scope["scope"]
    audit.update({
        "target_day_source": target_source,
        "supplemental_dates": days,
        "same_day_eod": today,
        "data_phase": "SAME_DAY_EOD_VERIFIED" if today else "HISTORICAL_EOD",
        "intraday_verified": False,
        "source_policy": "MARCAP_BASELINE_PLUS_EXACT_DATE_KRX; NEVER_INTRADAY; NO_SILENT_FALLBACK",
        "source_verified_at_kst": datetime.now(KST).isoformat(timespec="seconds"),
        "corporate_actions": corporate_actions_audit,
    })
    audit.update(market_scope)
    if targeted_history_sha:
        audit['targeted_history_sha256']=targeted_history_sha
        audit['historical_source_policy']='UNADJUSTED_TICKER_KRX_FIRST_KIS_SECONDARY_RESEARCH_ONLY'
        audit['prior_exact_eod_sha256_by_day']=prior_eod_sha
    if days:
        supplement = upgraded.loc[pd.to_datetime(upgraded.Date).dt.date.isin(
            {date.fromisoformat(d) for d in days})].sort_values(["Date", "Code"])
        audit["supplemental_rows"] = len(supplement)
        audit["supplemental_sha256"] = hashlib.sha256(
            supplement[COLS].to_csv(index=False).encode("utf-8")).hexdigest()
    export(rows, audit, args.out, hashes)
    if all_indicators is not None:
        # export() attaches the complete immutable year-source hashes to audit.
        manifest = export_indicator_snapshot(all_indicators, audit, args.turso_indicators_out)
        print('BLUE_TURSO_ALL_MARKET_INDICATORS_READY', manifest['day'], manifest['row_count'])
    # Keep the searchable stock-name catalog current on every successful
    # full-market EOD run, not only when one ticker is diagnosed. An incomplete
    # name catalog must never invalidate otherwise verified EOD candles.
    directory = None
    try:
        directory = build_symbol_directory(upgraded, target.isoformat())
        (Path(args.out)/'SYMBOL_DIRECTORY.json').write_text(
            json.dumps(directory, ensure_ascii=False, separators=(',', ':')),
            encoding='utf-8')
        print('BLUE_SYMBOL_DIRECTORY_READY', target.isoformat(), len(directory['symbols']))
    except (ValueError, KeyError, TypeError) as exc:
        print('BLUE_SYMBOL_DIRECTORY_PENDING', type(exc).__name__)
    if args.diagnose_code:
        diagnostic=diagnose_symbol(analysis_raw,target.isoformat(),args.diagnose_code.upper(),rows)
        (Path(args.out)/'SYMBOL_DIAGNOSE.json').write_text(
            json.dumps(diagnostic,ensure_ascii=False,indent=2),encoding='utf-8')
        snapshot=build_symbol_snapshot(analysis_raw,target.isoformat(),args.diagnose_code.upper(),rows,target_source)
        (Path(args.out)/'SYMBOL_ANALYSIS.json').write_text(
            json.dumps(snapshot,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf-8')
        print('BLUE_SYMBOL_ASOF_DIAGNOSTIC',json.dumps(diagnostic,ensure_ascii=False))
        if args.research_history_export:
            # Exact same normalized input and adjustment handling as diagnosis.
            from symbol_research_history import export_symbol_history
            export_symbol_history(analysis_raw,target.isoformat(),args.diagnose_code.upper(),
                                  diagnostic,target_source,hashes,Path(args.out))
    count = generate_chart_research(analysis_raw, rows, target.isoformat(),
                                    str(Path(args.out) / "chart_snapshots.jsonl"))
    if count != len(rows):
        raise ValueError("Incomplete chart snapshots: refusing partial publish")
    print("BLUE_R11_EOD_STATUS", json.dumps({
        "asof": target.isoformat(), "data_phase": audit["data_phase"],
        "source": target_source, "observed": audit["observed_stocks"],
        "signals": len(rows), "intraday_verified": False,
    }, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except SourcePending as exc:
        # No credentials, provider URLs or raw response bodies in exception type.
        print("SOURCE_PENDING:", str(exc), file=sys.stderr)
        sys.exit(20)
