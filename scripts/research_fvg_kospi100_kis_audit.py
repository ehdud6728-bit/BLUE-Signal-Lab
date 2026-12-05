#!/usr/bin/env python3
"""Read-only audit of KIS original OHLCV against frozen 2025 KOSPI100 KRX close/volume.
No price filling, no DB access, no strategy or FVG performance calculation.
"""
from __future__ import annotations
import argparse
import csv
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

EXPECTED_SOURCE_JSON_SHA256 = "9318495c9cc4c16a86b9d92dddea80113e031d289eac00846e7d8bbf9c511542"
EXPECTED_SOURCE_ZIP_SHA256 = "614e42bcb1b5e44137f40c2a0f2b597e81977028b1365302765edc245072a01a"
EXPECTED_CODES_SHA256 = "ebd466baeaeed77a7094b011e9dace49efbd56d7080dacedf973c13fb2a71ea2"
EXPECTED_ROWS_SHA256 = "adc57ae2bf504391a315a7fd512a203b70a8058e48d823c4de29c905fadc6300"
EXPECTED_CALENDAR_SHA256 = "3aff4627e5d1aea9d206563253d7b4aca15c621a0da48b373e2491f8430f23b3"
EXPECTED_FIELDS = ["date","code","status","open","high","low","close","volume","amount",
                   "provider_open","provider_high","provider_low","provider_close"]
KIS_START = "2024-09-02"
KIS_END = "2026-02-27"
CODE_RE = re.compile(r"[0-9A-Z]{6}\Z")

def canonical_sha(value):
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True,
                     separators=(",", ":"), allow_nan=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()

def file_sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def as_int(value, field, allow_zero=False):
    if value is None or str(value) == "":
        raise ValueError("KIS_" + field.upper() + "_MISSING")
    raw = str(value)
    if not raw.isdigit():
        raise ValueError("KIS_" + field.upper() + "_INVALID")
    number = int(raw)
    if number < (0 if allow_zero else 1):
        raise ValueError("KIS_" + field.upper() + "_INVALID")
    return number

def validate_kis_rows(path, codes):
    rows = {}
    counts = Counter()
    with Path(path).open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != EXPECTED_FIELDS:
            raise ValueError("KIS_CSV_SCHEMA_INVALID")
        for row in reader:
            code, day, status = row["code"], row["date"], row["status"]
            if code not in codes or not CODE_RE.fullmatch(code):
                raise ValueError("KIS_CODE_OUTSIDE_UNIVERSE")
            if not re.fullmatch(r"20\d{2}-\d{2}-\d{2}", day) or not KIS_START <= day <= KIS_END:
                raise ValueError("KIS_DATE_INVALID_OR_OUTSIDE_SCOPE")
            key = (code, day)
            if key in rows:
                raise ValueError("KIS_DUPLICATE_CODE_DATE")
            if status == "TRADED":
                o = as_int(row["open"], "open")
                h = as_int(row["high"], "high")
                l = as_int(row["low"], "low")
                c = as_int(row["close"], "close")
                v = as_int(row["volume"], "volume")
                as_int(row["amount"], "amount", allow_zero=True)
                if h < max(o, l, c) or l > min(o, h, c):
                    raise ValueError("KIS_OHLC_SHAPE_INVALID")
                if any(row[k] == "" for k in ("provider_open","provider_high","provider_low","provider_close")):
                    raise ValueError("KIS_PROVIDER_OHLC_MISSING")
                counts["TRADED"] += 1
            elif status == "NO_TRADE":
                if as_int(row["volume"], "volume", allow_zero=True) != 0:
                    raise ValueError("KIS_NO_TRADE_VOLUME_NOT_ZERO")
                if any(row[k] != "" for k in ("open","high","low","close","amount")):
                    raise ValueError("KIS_NO_TRADE_USABLE_OHLC_NOT_NULL")
                counts["NO_TRADE"] += 1
            else:
                raise ValueError("KIS_STATUS_INVALID")
            rows[key] = row
    return rows, counts

def audit_data(source, kis_rows, kis_counts, manifest):
    if source.get("schema") != "BLUE_FVG_KOSPI100_SOURCE_V2_ANNUAL":
        raise ValueError("KRX_SOURCE_SCHEMA_INVALID")
    if source.get("source") != "KRX_VIA_PYKRX_1_2_9":
        raise ValueError("KRX_SOURCE_PROVIDER_INVALID")
    if (source.get("start"), source.get("end"), source.get("requested_sessions"),
        source.get("member_day_rows"), source.get("annual_unique_codes")) != (
        "2025-01-02", "2025-12-31", 242, 24200, 107):
        raise ValueError("KRX_SOURCE_SCOPE_INVALID")
    if canonical_sha(source["calendar"]) != EXPECTED_CALENDAR_SHA256:
        raise ValueError("KRX_CALENDAR_HASH_INVALID")
    if canonical_sha(source["rows"]) != EXPECTED_ROWS_SHA256:
        raise ValueError("KRX_ROWS_HASH_INVALID")
    codes = sorted({m["code"] for day in source["rows"] for m in day["members"]})
    if len(codes) != 107 or hashlib.sha256(
        json.dumps(codes, separators=(",", ":")).encode()).hexdigest() != EXPECTED_CODES_SHA256:
        raise ValueError("KRX_UNIVERSE_HASH_INVALID")
    if manifest.get("revision") != "BLUE_FVG_KOSPI100_2025_KIS_OHLCV_RESEARCH_ONLY":
        raise ValueError("KIS_MANIFEST_SCHEMA_INVALID")
    if manifest.get("fid_org_adj_prc") != "1" or manifest.get("price_basis") != "ORIGINAL_UNADJUSTED":
        raise ValueError("KIS_PRICE_BASIS_INVALID")
    if (manifest.get("status") != "CAPTURE_COMPLETE_AUDIT_REQUIRED" or
        manifest.get("attempted_code_count") != 107 or manifest.get("captured_code_count") != 107 or
        manifest.get("unavailable_code_count") != 0 or manifest.get("no_history_code_count") != 0 or
        not isinstance(manifest.get("api_get_count"), int) or
        not 1 <= manifest["api_get_count"] <= 535):
        raise ValueError("KIS_CAPTURE_NOT_COMPLETE")
    if manifest.get("universe_codes_sha256") != EXPECTED_CODES_SHA256:
        raise ValueError("KIS_UNIVERSE_HASH_INVALID")
    if manifest.get("universe_source_zip_sha256") != EXPECTED_SOURCE_ZIP_SHA256:
        raise ValueError("KIS_KRX_SOURCE_HASH_INVALID")
    if manifest.get("turso_writes") != 0 or manifest.get("d1_writes") != 0 or manifest.get("writes") != 0:
        raise ValueError("KIS_WRITE_GUARD_INVALID")
    if manifest.get("kis_token_issuance_count") != 0 or manifest.get("orders_placed") != 0:
        raise ValueError("KIS_TOKEN_OR_ORDER_GUARD_INVALID")
    if manifest.get("csv_sha256") is None:
        raise ValueError("KIS_CSV_HASH_MISSING")

    expected = Counter()
    matched = Counter()
    missing = Counter()
    mismatch = Counter()
    no_trade = Counter()
    membership_keys = set()
    for day in source["rows"]:
        stamp = day["day"]
        for member in day["members"]:
            code = member["code"]
            key = (code, stamp)
            membership_keys.add(key)
            status = member["price_status"]
            expected[status] += 1
            got = kis_rows.get(key)
            if status == "TRADED":
                if got is None:
                    missing["KRX_TRADED_KIS_BAR_MISSING"] += 1
                    continue
                if got["status"] != "TRADED":
                    mismatch["KRX_TRADED_KIS_STATUS_NOT_TRADED"] += 1
                    continue
                if int(got["close"]) != int(member["close"]):
                    mismatch["CLOSE"] += 1
                if int(got["volume"]) != int(member["volume"]):
                    mismatch["VOLUME"] += 1
                if int(got["close"]) == int(member["close"]) and int(got["volume"]) == int(member["volume"]):
                    matched["CLOSE_AND_VOLUME_EXACT"] += 1
            elif status == "NO_TRADE":
                no_trade["KRX_NO_TRADE"] += 1
                if got is None:
                    no_trade["KIS_ROW_ABSENT"] += 1
                elif got["status"] != "NO_TRADE" or int(got["volume"]) != 0:
                    mismatch["KRX_NO_TRADE_KIS_TRADE_CONFLICT"] += 1
                else:
                    no_trade["KIS_NO_TRADE_CONFIRMED"] += 1
            elif status == "NO_MARKET_ROW":
                no_trade["KRX_NO_MARKET_ROW"] += 1
    outside = sum(1 for key in kis_rows if key not in membership_keys)
    traded_expected = expected["TRADED"]
    traded_matched = matched["CLOSE_AND_VOLUME_EXACT"]
    blocking = sum(mismatch.values()) + missing["KRX_TRADED_KIS_BAR_MISSING"]
    status = ("KIS_CLOSE_VOLUME_PARITY_PASS_OHLC_SECOND_SOURCE_UNVERIFIED"
              if blocking == 0 and traded_matched == traded_expected
              else "BLOCKED_KIS_CLOSE_VOLUME_PARITY")
    return {
        "schema":"BLUE_FVG_KOSPI100_KIS_OHLCV_AUDIT_V1",
        "status":status,
        "source":{"provider":"KRX_VIA_PYKRX_1_2_9","source_json_sha256":EXPECTED_SOURCE_JSON_SHA256,
                  "source_zip_sha256":EXPECTED_SOURCE_ZIP_SHA256,
                  "calendar_sha256":EXPECTED_CALENDAR_SHA256,"rows_sha256":EXPECTED_ROWS_SHA256},
        "kis":{"provider":"KIS_REST","price_basis":"ORIGINAL_UNADJUSTED",
               "csv_sha256":manifest["csv_sha256"],"codes":len(codes),
               "rows":len(kis_rows),"traded_rows":kis_counts["TRADED"],
               "no_trade_rows":kis_counts["NO_TRADE"]},
        "membership":{"sessions":242,"member_day_rows":24200,
                      "traded_expected":traded_expected,"no_trade_expected":expected["NO_TRADE"]},
        "parity":{"close_and_volume_exact":traded_matched,
                  "close_or_volume_mismatch":dict(mismatch),
                  "missing_kis_for_krx_traded":missing["KRX_TRADED_KIS_BAR_MISSING"],
                  "no_trade_observations":dict(no_trade),
                  "kis_rows_outside_2025_daily_membership":outside},
        "limitations":[
            "KIS is a second provider relative to KRX-via-pykrx, not an independent exchange authority; upstream source lineage may overlap.",
            "The KRX annual V2 source contains close and volume only. KIS open/high/low are structurally checked but not cross-checked against a second OHLC provider.",
            "Original unadjusted bars are compared. Corporate actions, adjusted prices and point-in-time adjustment treatment are not certified.",
            "The KRX membership rows are requested-date historical membership, not independently certified official effective-date constituents.",
            "This audit does not calculate FVG signals, R multiples, win rates, or trading performance."
        ],
    }

def run(krx_json, kis_csv, kis_manifest, out):
    source_bytes = Path(krx_json).read_bytes()
    if hashlib.sha256(source_bytes).hexdigest() != EXPECTED_SOURCE_JSON_SHA256:
        raise ValueError("KRX_SOURCE_JSON_FILE_HASH_INVALID")
    source = json.loads(source_bytes)
    manifest = json.loads(Path(kis_manifest).read_text(encoding="utf-8"))
    if file_sha(kis_csv) != manifest.get("csv_sha256"):
        raise ValueError("KIS_CSV_FILE_HASH_INVALID")
    codes = {m["code"] for day in source["rows"] for m in day["members"]}
    kis_rows, kis_counts = validate_kis_rows(kis_csv, codes)
    report = audit_data(source, kis_rows, kis_counts, manifest)
    report["input_files"] = {
        "krx_source_json_sha256": hashlib.sha256(source_bytes).hexdigest(),
        "kis_csv_sha256": file_sha(kis_csv),
        "kis_manifest_sha256": file_sha(kis_manifest),
    }
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    Path(out).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("BLUE_FVG_KIS_AUDIT", report["status"],
          "exact_close_volume", report["parity"]["close_and_volume_exact"],
          "of", report["membership"]["traded_expected"])
    return report

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--krx-source-json", required=True)
    parser.add_argument("--kis-csv", required=True)
    parser.add_argument("--kis-manifest", required=True)
    parser.add_argument("--out", default="output/fvg_kospi100_kis_ohlcv_2025/AUDIT.json")
    args = parser.parse_args()
    run(args.krx_source_json, args.kis_csv, args.kis_manifest, args.out)

if __name__ == "__main__":
    main()
