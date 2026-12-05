#!/usr/bin/env python3
"""BLUE Signal Lab: fixed four-symbol 450-trading-bar research export.

RESEARCH_ONLY. Reads public FinanceData/marcap annual parquet snapshots,
uses only rows on or before each symbol's fixed as-of date, and writes local
CSV/JSON artifacts. It never connects to D1/Turso or changes scanner signals.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import requests

YEARS = (2022, 2023, 2024, 2025, 2026)
MIN_BARS = 450
BASE_URL = "https://raw.githubusercontent.com/FinanceData/marcap/master/data/marcap-{year}.parquet"

# Git blob SHA/size pinned from the public FinanceData/marcap data directory
# as inspected on 2026-12-05. The 2024-2026 SHA256 values are also pinned to
# the exact source bytes used by the four preceding BLUE R1.1.1 artifacts.
SOURCE_META = {
    2022: {"size": 23227185, "git_blob_sha": "60ee136c6309671fb112b32ff190f7b774c3fad8"},
    2023: {"size": 24029832, "git_blob_sha": "ecc188b0bad196701da3a0defded60c13b50ff43"},
    2024: {"size": 24572111, "git_blob_sha": "b69c5222d015c81f19f90f581faabe4dd1a919b4",
           "sha256": "b0c38943e67637d5faf88429880092cf0f46a394be39860dd3bcd0b04231bccb"},
    2025: {"size": 25153419, "git_blob_sha": "e817f0729b787fe03904982a37b1d84d26d70206",
           "sha256": "2bfd93c217eb74263bc5020b23fa6debb6b02531c11eaccc2826639bc191559e"},
    2026: {"size": 23803807, "git_blob_sha": "88b01936efb0e53c32da7a52b930d0907e5be336",
           "sha256": "00c161953c815bab74974f07e040150c20dfc8b93201d83cd912358f5744845d"},
}

TARGETS = (
    {"code": "371950", "name": "풍원정밀", "asof": "2024-07-31", "market": "KOSDAQ",
     "baseline": {"open": 10670, "high": 11370, "low": 10400, "close": 11350,
                  "volume": 102355, "amount": 1120717120}},
    {"code": "057680", "name": "티사이언티픽", "asof": "2024-12-30", "market": "KOSDAQ",
     "baseline": {"open": 1010, "high": 1016, "low": 982, "close": 1012,
                  "volume": 276584, "amount": 278129484}},
    {"code": "057540", "name": "옴니시스템", "asof": "2025-05-30", "market": "KOSDAQ",
     "baseline": {"open": 965, "high": 980, "low": 959, "close": 975,
                  "volume": 418467, "amount": 406900114}},
    {"code": "204320", "name": "HL만도", "asof": "2025-12-30", "market": "KOSPI",
     "baseline": {"open": 58400, "high": 59800, "low": 56200, "close": 58700,
                  "volume": 2381241, "amount": 139019076250}},
)

MA_PERIODS = (5, 10, 20, 40, 60, 112, 200, 224)
METHODS = ("종가배팅", "엔벨로프", "돌반지", "수박", "독사", "역매공파", "쌍바닥")


def _git_blob_sha(blob: bytes) -> str:
    header = f"blob {len(blob)}\\0".encode("ascii")
    return hashlib.sha1(header + blob).hexdigest()


def _json_safe(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, (np.bool_, bool)):
        return bool(value)
    if isinstance(value, (np.integer, int)):
        return int(value)
    if isinstance(value, (np.floating, float)):
        return float(value) if np.isfinite(value) else None
    if isinstance(value, pd.Timestamp):
        return value.strftime("%Y-%m-%d")
    return value


def fetch_source_frames(session=requests) -> tuple[pd.DataFrame, dict]:
    """Download pinned yearly sources; retain only four codes through max as-of."""
    codes = {x["code"] for x in TARGETS}
    max_asof = pd.Timestamp(max(x["asof"] for x in TARGETS))
    selected_frames: list[pd.DataFrame] = []
    manifest: dict[str, dict] = {}

    for year in YEARS:
        response = session.get(BASE_URL.format(year=year), timeout=(15, 180))
        response.raise_for_status()
        blob = response.content
        meta = SOURCE_META[year]
        if len(blob) != meta["size"]:
            raise ValueError(f"SOURCE_SIZE_MISMATCH_{year}: {len(blob)} != {meta['size']}")
        git_sha = _git_blob_sha(blob)
        if git_sha != meta["git_blob_sha"]:
            raise ValueError(f"SOURCE_GIT_BLOB_SHA_MISMATCH_{year}")
        sha256 = hashlib.sha256(blob).hexdigest()
        if meta.get("sha256") and sha256 != meta["sha256"]:
            raise ValueError(f"SOURCE_SHA256_MISMATCH_{year}")
        manifest[str(year)] = {
            "url": BASE_URL.format(year=year),
            "size_bytes": len(blob),
            "git_blob_sha": git_sha,
            "sha256": sha256,
            "included_in_price_history": year <= 2025,
        }

        # 2026 is downloaded and hashed to preserve the previous source
        # manifest, but its rows are not read or used: every target is <=2025.
        if year == 2026:
            continue

        frame = pd.read_parquet(io.BytesIO(blob))
        if "Date" not in frame.columns and frame.index.name == "Date":
            frame = frame.reset_index()
        required = {"Date", "Code", "Open", "High", "Low", "Close", "Volume", "Amount", "Market"}
        missing = sorted(required - set(frame.columns))
        if missing:
            raise ValueError(f"SOURCE_SCHEMA_MISSING_{year}: {missing}")

        frame["Code"] = (frame["Code"].astype(str).str.replace(r"\\.0$", "", regex=True)
                         .str.strip().str.upper().str.zfill(6))
        frame = frame.loc[frame["Code"].isin(codes)].copy()
        if frame.empty:
            continue
        frame["Date"] = pd.to_datetime(frame["Date"], errors="raise").dt.normalize()
        frame = frame.loc[frame["Date"].le(max_asof)].copy()
        frame["SourceYear"] = year
        selected_frames.append(frame)

    if not selected_frames:
        raise ValueError("NO_TARGET_SYMBOL_ROWS")
    raw = pd.concat(selected_frames, ignore_index=True)
    return raw, manifest


def normalise_selected(raw: pd.DataFrame) -> pd.DataFrame:
    d = raw.copy()
    d["Date"] = pd.to_datetime(d["Date"], errors="raise").dt.normalize()
    d["Code"] = (d["Code"].astype(str).str.replace(r"\\.0$", "", regex=True)
                 .str.strip().str.upper().str.zfill(6))
    d["Market"] = d["Market"].astype(str).str.upper()
    for col in ("Open", "High", "Low", "Close", "Volume", "Amount"):
        d[col] = pd.to_numeric(d[col], errors="coerce")

    if d.duplicated(["Code", "Date"]).any():
        dup = d.loc[d.duplicated(["Code", "Date"], keep=False), ["Code", "Date"]]
        raise ValueError(f"DUPLICATE_CODE_DATE: {dup.head(10).to_dict('records')}")

    numeric = d[["Open", "High", "Low", "Close", "Volume", "Amount"]]
    valid = numeric.notna().all(axis=1)
    valid &= d[["Open", "High", "Low", "Close"]].gt(0).all(axis=1)
    valid &= d[["Volume", "Amount"]].ge(0).all(axis=1)
    valid &= d["High"].ge(d[["Open", "Close", "Low"]].max(axis=1))
    valid &= d["Low"].le(d[["Open", "Close", "High"]].min(axis=1))
    valid &= d["Market"].isin(("KOSPI", "KOSDAQ"))
    if not bool(valid.all()):
        bad = d.loc[~valid, ["Code", "Date", "Open", "High", "Low", "Close", "Volume", "Amount", "Market"]]
        raise ValueError(f"INVALID_SELECTED_SOURCE_ROWS: {bad.head(10).to_dict('records')}")

    return d.sort_values(["Code", "Date"]).reset_index(drop=True)


def wilder_rsi(close: pd.Series, period: int = 14) -> pd.Series:
    change = close.diff()
    gain = change.clip(lower=0).ewm(alpha=1 / period, adjust=False, min_periods=period).mean()
    loss = (-change.clip(upper=0)).ewm(alpha=1 / period, adjust=False, min_periods=period).mean()
    rs = gain / loss.replace(0, np.nan)
    rsi = 100 - 100 / (1 + rs)
    rsi = rsi.where(loss.ne(0), 100)
    return rsi.where(~((loss.eq(0)) & (gain.eq(0))), 50)


def build_features(history: pd.DataFrame) -> pd.DataFrame:
    """Compute a reproducible as-of feature table; no future rows are accepted."""
    d = history.sort_values("Date").reset_index(drop=True).copy()
    d = d.rename(columns={"Date": "date", "Code": "code", "Market": "market",
                          "Open": "open", "High": "high", "Low": "low",
                          "Close": "close", "Volume": "volume", "Amount": "amount"})
    close, high, low, open_, volume, amount = (d[x].astype(float) for x in
                                                ("close", "high", "low", "open", "volume", "amount"))

    for n in MA_PERIODS:
        d[f"ma{n}"] = close.rolling(n, min_periods=n).mean()
        prior = d[f"ma{n}"].shift(3)
        d[f"ma{n}_slope3_pct"] = (d[f"ma{n}"].sub(prior).div(prior.replace(0, np.nan)) * 100)
    for n in (112, 224):
        d[f"ma{n}_slope5_krw"] = d[f"ma{n}"].sub(d[f"ma{n}"].shift(5))

    # Standard, unshifted 2-sigma Bollinger bands (sample standard deviation,
    # pandas ddof=1), plus the BLUE R1.1 shifted-26 reference as a separate field.
    for n in (20, 40):
        mid = close.rolling(n, min_periods=n).mean()
        std = close.rolling(n, min_periods=n).std(ddof=1)
        upper, lower = mid + 2 * std, mid - 2 * std
        d[f"bb{n}_mid"] = mid
        d[f"bb{n}_upper"] = upper
        d[f"bb{n}_lower"] = lower
        d[f"bb{n}_width_pct"] = (upper - lower) / mid.replace(0, np.nan) * 100
        d[f"bb{n}_percent_b"] = (close - lower) / (upper - lower).replace(0, np.nan)
        d[f"bb{n}_upper_shift26"] = upper.shift(26)
        d[f"bb{n}_lower_shift26"] = lower.shift(26)

    # Existing BLUE scanner convention: ENV20/40 are moving-average midlines;
    # its verified lower-touch predicate uses ENV20 lower at -20%.
    d["env20_mid"] = d["ma20"]
    d["env40_mid"] = d["ma40"]
    d["env20_lower_20pct"] = d["env20_mid"] * 0.8
    d["env20_upper_20pct"] = d["env20_mid"] * 1.2
    lower20 = d["env20_lower_20pct"]
    d["env20_lower_touch"] = (
        low.shift(1).gt(lower20.shift(1)) & low.le(lower20) & high.ge(lower20) & lower20.notna()
    ).fillna(False)

    d["rsi14"] = wilder_rsi(close, 14)
    typical = (high + low + close) / 3
    money_flow = typical * volume
    pos_flow = money_flow.where(typical.gt(typical.shift()), 0).rolling(14, min_periods=14).sum()
    neg_flow = money_flow.where(typical.lt(typical.shift()), 0).rolling(14, min_periods=14).sum()
    mfi_ratio = pos_flow / neg_flow.replace(0, np.nan)
    mfi = 100 - 100 / (1 + mfi_ratio)
    mfi = mfi.where(neg_flow.ne(0), 100)
    d["mfi14"] = mfi.where(~((neg_flow.eq(0)) & (pos_flow.eq(0))), 50)
    d["mfi14_above50"] = d["mfi14"].gt(50)

    d["obv"] = (np.sign(close.diff()) * volume).fillna(0).cumsum()
    obv_den = d["obv"].shift(5).abs().replace(0, np.nan)
    d["obv_slope5_pct"] = ((d["obv"] - d["obv"].shift(5)) / obv_den * 100).replace([np.inf, -np.inf], 0).fillna(0)
    volume10 = volume.rolling(10, min_periods=10).sum().replace(0, np.nan)
    d["obv_slope10_volume_norm_pct"] = ((d["obv"].diff(10) / volume10) * 100).replace([np.inf, -np.inf], np.nan).fillna(0)
    d["obv_ma10"] = d["obv"].rolling(10, min_periods=10).mean()
    d["obv_rising_vs_ma10"] = d["obv"].gt(d["obv_ma10"])

    d["volume_ma5"] = volume.rolling(5, min_periods=5).mean()
    d["volume_ma20"] = volume.rolling(20, min_periods=20).mean()
    d["volume_ma60"] = volume.rolling(60, min_periods=60).mean()
    d["volume_ratio_prior20"] = volume / volume.shift(1).rolling(20, min_periods=20).mean()
    d["amount_ma20"] = amount.rolling(20, min_periods=20).mean()
    d["amount_ratio_prior20"] = amount / amount.shift(1).rolling(20, min_periods=20).mean()
    d["disparity20"] = close / d["ma20"] * 100

    candle_range = (high - low).replace(0, np.nan)
    body_top = pd.concat([open_, close], axis=1).max(axis=1)
    body_bottom = pd.concat([open_, close], axis=1).min(axis=1)
    upper_wick = (high - body_top).clip(lower=0)
    lower_wick = (body_bottom - low).clip(lower=0)
    d["upper_wick_ratio"] = (upper_wick / candle_range).fillna(0)
    d["lower_wick_ratio"] = (lower_wick / candle_range).fillna(0)
    d["upper_wick_pct"] = d["upper_wick_ratio"] * 100
    d["lower_wick_pct"] = d["lower_wick_ratio"] * 100
    d["body_pct_of_open"] = (close - open_).abs() / open_.replace(0, np.nan) * 100
    d["bullish_candle"] = close.ge(open_)
    d["gap_abs_pct"] = (open_ / close.shift(1) - 1).abs() * 100
    d["close_change_pct"] = close.pct_change() * 100
    return d


def _last_value(row: pd.Series, key: str) -> Any:
    return _json_safe(row[key]) if key in row.index else None


def analyse_target(raw: pd.DataFrame, target: dict) -> tuple[pd.DataFrame, dict, dict]:
    asof = pd.Timestamp(target["asof"])
    all_code = raw.loc[raw["Code"].eq(target["code"])].copy()
    future_rows = int(all_code["Date"].gt(asof).sum())
    history = all_code.loc[all_code["Date"].le(asof)].sort_values("Date").copy()
    if history.empty or not bool(history["Date"].eq(asof).any()):
        raise ValueError(f"TARGET_CANDLE_MISSING_{target['code']}_{target['asof']}")
    if history["Date"].duplicated().any() or not history["Date"].is_monotonic_increasing:
        raise ValueError(f"TARGET_HISTORY_DATE_ORDER_{target['code']}")

    last = history.loc[history["Date"].eq(asof)].iloc[-1]
    for key, expected in target["baseline"].items():
        if float(last[key.capitalize()]) != float(expected):
            raise ValueError(f"BASELINE_OHLCV_MISMATCH_{target['code']}_{key}")
    if str(last["Market"]).upper() != target["market"]:
        raise ValueError(f"BASELINE_MARKET_MISMATCH_{target['code']}")

    features = build_features(history)
    latest = features.iloc[-1]
    bars = len(features)
    large_gaps = features.loc[features["gap_abs_pct"].ge(40), "date"].dt.strftime("%Y-%m-%d").tolist()
    if bars < MIN_BARS:
        status = "INSUFFICIENT_450_BARS"
    elif large_gaps:
        status = "HISTORY_GAP_REVIEW_REQUIRED"
    else:
        status = "READY_450_BARS_UNADJUSTED"

    summary: dict[str, Any] = {
        "code": target["code"], "name": target["name"], "market": target["market"],
        "asof": target["asof"], "status": status,
        "first_date": features["date"].iloc[0].strftime("%Y-%m-%d"),
        "last_date": features["date"].iloc[-1].strftime("%Y-%m-%d"),
        "history_bars": bars, "required_bars": MIN_BARS,
        "future_rows_excluded_in_loaded_2022_2025_rows": future_rows,
        "target_ohlcv": {k: _json_safe(last[k.capitalize()]) for k in target["baseline"]},
        "large_gap_dates_ge40pct": large_gaps,
        "corporate_action_status": "UNADJUSTED_RESEARCH_ONLY; NO_AUTOMATIC_ADJUSTMENT",
        "price_adjusted": False,
        "bullish_candle_counts": {
            str(n): int(features["bullish_candle"].tail(n).sum()) if bars >= n else None
            for n in (20, 60, 112, 224, 450)
        },
        "returns_pct": {
            str(n): round(float(latest["close"] / features["close"].iloc[-1 - n] - 1) * 100, 4)
            if bars > n and float(features["close"].iloc[-1 - n]) > 0 else None
            for n in (20, 60, 112, 224, 449)
        },
        "asof_indicators": {},
    }
    indicator_keys = [
        *(f"ma{n}" for n in MA_PERIODS),
        *(f"ma{n}_slope3_pct" for n in MA_PERIODS),
        "ma112_slope5_krw", "ma224_slope5_krw",
        "bb20_mid", "bb20_upper", "bb20_lower", "bb20_width_pct", "bb20_percent_b",
        "bb20_upper_shift26", "bb20_lower_shift26",
        "bb40_mid", "bb40_upper", "bb40_lower", "bb40_width_pct", "bb40_percent_b",
        "bb40_upper_shift26", "bb40_lower_shift26",
        "env20_mid", "env40_mid", "env20_lower_20pct", "env20_upper_20pct", "env20_lower_touch",
        "rsi14", "mfi14", "mfi14_above50", "obv", "obv_slope5_pct",
        "obv_slope10_volume_norm_pct", "obv_rising_vs_ma10",
        "volume_ma5", "volume_ma20", "volume_ma60", "volume_ratio_prior20",
        "amount_ma20", "amount_ratio_prior20", "disparity20",
        "upper_wick_ratio", "lower_wick_ratio", "upper_wick_pct", "lower_wick_pct",
        "body_pct_of_open", "bullish_candle", "gap_abs_pct",
    ]
    summary["asof_indicators"] = {k: _last_value(latest, k) for k in indicator_keys}
    summary["limitations"] = [
        "FinanceData/marcap is one source family; source hashes prove byte identity, not independent KRX price certification.",
        "OHLCV is unadjusted. Large gaps are flagged; no automatic split/corporate-action inference is performed.",
        "450 bars means 450 actual symbol daily rows on/before the as-of date, not 450 calendar days.",
        "BB20/40 standard fields are unshifted 2-sigma bands; *_shift26 fields separately preserve BLUE R1.1 shifted-26 reference.",
        "ENV20/40 are moving-average midlines; ENV20 lower -20% is the existing BLUE reference, its symmetric +20% upper is display-only. No ENV40 band width is assumed.",
        "Seven named strategy labels are not scored until an authoritative rule-version is locked.",
    ]

    features["asof"] = target["asof"]
    features["symbol_name"] = target["name"]
    features["market"] = target["market"]
    features["source_quality"] = "UNADJUSTED_RESEARCH_ONLY"
    bullish = features.loc[features["bullish_candle"], ["date", "code", "symbol_name", "close", "volume", "amount"]].copy()
    bullish["asof"] = target["asof"]
    return features, summary, bullish


def run(out_dir: Path, raw: pd.DataFrame, source_manifest: dict) -> dict:
    clean = normalise_selected(raw)
    all_features = []
    bullish_dates = []
    summaries = []
    for target in TARGETS:
        features, summary, bullish = analyse_target(clean, target)
        all_features.append(features)
        bullish_dates.append(bullish)
        summaries.append(summary)

    out_dir.mkdir(parents=True, exist_ok=True)
    feature_table = pd.concat(all_features, ignore_index=True)
    bullish_table = pd.concat(bullish_dates, ignore_index=True)
    feature_table.to_csv(out_dir / "SYMBOL_450DAY_HISTORY.csv", index=False, encoding="utf-8-sig", float_format="%.8f")
    bullish_table.to_csv(out_dir / "SYMBOL_450DAY_BULLISH_DATES.csv", index=False, encoding="utf-8-sig", float_format="%.8f")

    rules = {
        "schema": "BLUE_SYMBOL_450DAY_RULESET_STATUS_V1",
        "status": "NOT_EVALUATED_RULESET_NOT_LOCKED",
        "reason": "The available personal research files contain multiple patched strategy implementations; no user-designated authoritative version was identified. No version is silently selected.",
        "methods": {name: "NOT_EVALUATED_RULESET_NOT_LOCKED" for name in METHODS},
        "next_required_evidence": "User-designated source/version or commit SHA for the seven named methods; then exact rules can be replayed without changing the feature calculations.",
    }
    audit = {
        "schema": "BLUE_SYMBOL_450DAY_RESEARCH_AUDIT_V1",
        "mode": "RESEARCH_ONLY",
        "writes": 0,
        "database_connections": 0,
        "years_downloaded": list(YEARS),
        "years_used_for_prices": [2022, 2023, 2024, 2025],
        "source_manifest": source_manifest,
        "target_count": len(summaries),
        "target_status_counts": {
            key: sum(1 for x in summaries if x["status"] == key)
            for key in sorted({x["status"] for x in summaries})
        },
        "checks": {
            "pinned_source_size_git_blob_sha": "PASS",
            "2024_2026_source_sha256_parity_with_prior_r11_artifacts": "PASS",
            "target_day_exact_match": "PASS",
            "target_ohlcv_parity_with_prior_symbol_exports": "PASS",
            "duplicate_code_date": "PASS",
            "ohlc_numeric_market_validation": "PASS",
            "future_rows_excluded_before_feature_calculation": "PASS",
            "450_bar_eligibility": "REPORTED_PER_SYMBOL_NOT_FORCED",
            "corporate_action_adjustment": "NOT_PERFORMED",
            "seven_named_method_scoring": "BLOCKED_RULESET_NOT_LOCKED",
        },
    }
    (out_dir / "SYMBOL_450DAY_SUMMARY.json").write_text(json.dumps(summaries, ensure_ascii=False, indent=2), encoding="utf-8")
    (out_dir / "SYMBOL_450DAY_RULESET_STATUS.json").write_text(json.dumps(rules, ensure_ascii=False, indent=2), encoding="utf-8")
    (out_dir / "SYMBOL_450DAY_AUDIT.json").write_text(json.dumps(audit, ensure_ascii=False, indent=2), encoding="utf-8")
    return audit


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="output")
    args = parser.parse_args()
    raw, manifest = fetch_source_frames()
    audit = run(Path(args.out), raw, manifest)
    print(json.dumps(audit, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
