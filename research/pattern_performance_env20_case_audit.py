"""Read-only continuation of the exact frozen ENV20 D5 cohort.

Public output is aggregate ONLY. Identifiable research rows and DART evidence
are sealed with an explicitly supplied RSA public key before artifact upload.
No search/ranking changes, no database writes, no wick research.
"""
import argparse
import base64
import hashlib
import json
import os
from collections import Counter
from datetime import date, timedelta
from pathlib import Path
from statistics import median

from pattern_performance_env20_risk_value import (
    extract, collect_finance, matched_pairs, distributions, RULES, need, summary,
)
from pattern_performance_env20_amount20_downside import load_index, KNOWN_SPECIAL
from pattern_performance_env20_trend import chart
from pattern_performance_env20_full_cohort import evaluate

SNAPSHOT_SHA = "02adc26b48fae6e134cf613e602c91ba1c4dbd7eea2af5dce581c49634776242"
F_REFERENCE = (17, 7, 7, 2)  # rejected events, winners, loss10, loss20
FORMAT = "BLUE_ENV20_CASE_AUDIT_RSA_OAEP_SHA256_AES256_GCM_V1"


def bytes_json(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, sort_keys=True, separators=(",", ":")).encode()


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(bytes_json(obj) + b"\n")


def seal(path, obj, public_key):
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding, rsa
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    pub = serialization.load_pem_public_key(public_key)
    need(isinstance(pub, rsa.RSAPublicKey) and pub.key_size >= 3072, "RSA_PUBLIC_KEY_3072_REQUIRED")
    fingerprint = digest(pub.public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo))
    key, nonce = AESGCM.generate_key(bit_length=256), os.urandom(12)
    raw = bytes_json(obj)
    aad = (FORMAT + "|" + fingerprint).encode()
    encrypted = AESGCM(key).encrypt(nonce, raw, aad)
    wrapped = pub.encrypt(key, padding.OAEP(mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None))
    enc = lambda value: base64.b64encode(value).decode("ascii")
    write_json(path, dict(schema=FORMAT, key_fingerprint=fingerprint, wrapped_key=enc(wrapped),
                          nonce=enc(nonce), ciphertext=enc(encrypted)))
    return fingerprint


def chart_and_flags(rows, source, index):
    calendar = list(index["KOSPI"])
    need(calendar == list(index["KOSDAQ"]) == sorted(set(calendar)), "INDEX_CALENDAR")
    bars = {(b["day"], b["code"]): b for b in source["bars"]}
    for x in rows:
        days = [d for d in calendar if d <= x["day"]][-41:]
        h = [bars.get((d, x["code"])) for d in days]
        c = chart(h) if len(h) == 41 and all(h) else {}
        x["chart41"] = c
        # Exact historical PR #568 definition. Missing values remain explicit.
        e, rr, m = c.get("efficiency20"), c.get("range_ratio"), x.get("index_pre5")
        rough = None if e is None or rr is None else e < .25 and rr > 1.2
        market = None if m is None else m >= 3
        x["chart_risk"] = rough
        x["market_risk"] = market
        x["f_risk"] = True if rough is True or market is True else False if rough is False and market is False else None
        interval = KNOWN_SPECIAL.get(x["code"])
        x["transaction_status"] = ("PREVIOUSLY_DOCUMENTED_LIQUIDATION"
                                  if interval and interval[0] <= x["day"] <= interval[1]
                                  else "OTHER_STATUS_UNVERIFIED")


def f_summary(rows):
    return evaluate(rows, lambda x: x["f_risk"] is True)


def cohort_report(rows):
    base = summary(rows)
    need((base["n"], base["stocks"], base["dates"], base["wins"], base["losses"], base["loss10"], base["loss20"])
         == (118, 104, 15, 94, 24, 12, 2), "FROZEN_BASELINE_COUNT")
    result = f_summary(rows)
    ex = result["excluded"]
    observed = tuple(ex.get(k, 0) for k in ("n", "wins", "loss10", "loss20"))
    # Do not fit these rules; fixed prior geometry tests and the existing F control only.
    bear, draw = RULES[0][1], RULES[1][1]
    groups = {
        "WIN": lambda x: x["ret"] > 0,
        "LOSS": lambda x: x["ret"] < 0,
        "LOSS10": lambda x: x["ret"] <= -10,
        "LOSS10_F_MISSED": lambda x: x["ret"] <= -10 and x["f_risk"] is not True,
    }
    def feature_group(sub):
        fields = ("efficiency20", "range_ratio", "move_ratio", "efficiency5", "efficiency10", "efficiency40")
        c = {k: {"n": len(v), "median": median(v) if v else None}
             for k in fields for v in [[x["chart41"][k] for x in sub if x["chart41"].get(k) is not None]]}
        return dict(outcomes=summary(sub), prior_geometry=distributions(sub), chart41=c)
    return dict(status="RESEARCH_ONLY" if observed == F_REFERENCE else "BLOCKED_F_PARITY",
                baseline=base, f_reference=list(F_REFERENCE), f_observed=list(observed),
                f_missing=sum(x["f_risk"] is None for x in rows), f=result,
                rules={"F_OR_BEAR_FIXED": evaluate(rows, lambda x: x["f_risk"] is True or bear(x)),
                       "F_OR_DRAWDOWN_FIXED": evaluate(rows, lambda x: x["f_risk"] is True or draw(x))},
                groups={k: feature_group([x for x in rows if p(x)]) for k, p in groups.items()},
                limitations=["IN_SAMPLE_ONLY", "NO_THRESHOLD_OPTIMIZATION", "UNKNOWN_RETAIN",
                             "RAW_CLOSE_NOT_EXECUTION", "CORPORATE_ACTION_UNVERIFIED",
                             "NO_PUBLIC_IDENTITIES", "NO_PROMOTION"])


def prepare(source_raw, snapshot_raw):
    need(digest(snapshot_raw) == SNAPSHOT_SHA, "FROZEN_SNAPSHOT_HASH")
    source, snapshot = json.loads(source_raw), json.loads(snapshot_raw)
    # The original extractor independently checks frozen published returns (Decimal),
    # exact D5 KRX calendar, all endpoints and 6 consecutive OHLC paths.
    start = (date.fromisoformat(snapshot["window_start"]) - timedelta(days=100)).isoformat()
    index = load_index(start, snapshot["asof"])
    def slice_index(start, end):
        return {m: {d: v for d, v in points.items() if start <= d <= end} for m, points in index.items()}
    rows, baseline, bundle, ih = extract(source, snapshot, index_loader=slice_index)
    chart_and_flags(rows, source, index)
    report = cohort_report(rows)
    pairs = matched_pairs(rows)
    keys = [{"loss": [a["day"], a["code"]], "control": [b["day"], b["code"]] if b else None}
            for a, b in pairs]
    need(len(keys) == 12, "SEVERE_CASE_COUNT")
    proof = dict(source_sha256=digest(source_raw), snapshot_sha256=digest(snapshot_raw), index_sha256=ih)
    report.update(proof, matched_controls=sum(b is not None for _, b in pairs))
    private = dict(schema="BLUE_ENV20_CASE_AUDIT_PRIVATE_V1", **proof, rows=rows,
                   exact_paths=bundle, severe_pairs=keys)
    return report, private


def collect_targeted(private):
    rows = private["rows"]
    lookup = {(x["day"], x["code"]): x for x in rows}
    need(len(lookup) == 118 and len(private["severe_pairs"]) == 12, "CASE_IDENTITY")
    # DART goes only to all severe cases and predeclared same-day same-market
    # winner controls; standalone financial rules on this selected subset are invalid.
    targets = []
    for pair in private["severe_pairs"]:
        a, b = lookup[tuple(pair["loss"])], lookup[tuple(pair["control"])] if pair["control"] else None
        need(a["ret"] <= -10 and (b is None or (b["ret"] > 0 and a["day"] == b["day"] and a["market"] == b["market"])), "MATCH_PARITY")
        targets.extend([x for x in (a, b) if x is not None])
    need(len({(x["day"], x["code"]) for x in targets}) == len(targets), "DUPLICATE_TARGET")
    records, batches = [], []
    for i in range(0, len(targets), 8):
        sub = targets[i:i+8]
        report, found = collect_finance([(x, None) for x in sub])
        records.extend(found)
        batches.append(dict(requested=len(sub), returned=len(found), calls=report["calls"], status=report["status"]))
        if report["status"] != "COLLECTED":
            break
    by_key = {(x["day"], x["code"]): x for x in records}
    need(len(by_key) == len(records), "DUPLICATE_FINANCE")
    for x in targets:
        key = (x["day"], x["code"])
        if key not in by_key:
            records.append(dict(day=x["day"], code=x["code"], name=x["name"], status="NOT_COLLECTED"))
    coverage = {}
    for label, pred in (("LOSS10", lambda x: x["ret"] <= -10), ("CONTROL", lambda x: x["ret"] > 0),
                        ("LOSS10_F_MISSED", lambda x: x["ret"] <= -10 and x["f_risk"] is not True)):
        data = [r for r in records if pred(lookup[r["day"], r["code"]])]
        coverage[label] = dict(requested=len(data), financial=sum("financial" in r for r in data),
                               business_source=sum(r.get("business_review") == "HUMAN_REVIEW_REQUIRED" for r in data),
                               statuses=dict(Counter(r["status"] for r in data)))
    # Evidence excerpts are inspection leads, not proof of technology quality or commercial success.
    public = dict(status="EVIDENCE_COLLECTED_REVIEW_REQUIRED" if all(b["status"] == "COLLECTED" for b in batches)
                  else "PARTIAL_OR_BLOCKED_REVIEW_REQUIRED",
                  coverage=coverage, batches=batches, technology_status="MANUAL_REVIEW_REQUIRED",
                  commercialization_status="MANUAL_REVIEW_REQUIRED", financial_rule_test="NOT_VALID_SELECTED_SUBSET")
    return public, dict(schema="BLUE_ENV20_CASE_DART_PRIVATE_V1", source_sha256=private["source_sha256"],
                        snapshot_sha256=private["snapshot_sha256"], records=records)


def self_test():
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding, rsa
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from tempfile import TemporaryDirectory
    # Missing chart evidence must never be turned into a safe classification.
    rows = [dict(code="000001", day="2026-12-10", index_pre5=3.0), dict(code="000002", day="2026-12-10", index_pre5=0)]
    chart_and_flags(rows, {"bars": []}, {"KOSPI": {"2026-12-10": 100}, "KOSDAQ": {"2026-12-10": 100}})
    assert rows[0]["f_risk"] is True and rows[1]["f_risk"] is None
    with TemporaryDirectory() as d:
        key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
        pub = key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
        path = Path(d)/"case.sealed.json"
        original = {"rows": [{"code": "000001", "name": "synthetic-sensitive"}]}
        seal(path, original, pub)
        raw = path.read_bytes()
        assert b"synthetic-sensitive" not in raw and b'"code"' not in raw
        o = json.loads(raw)
        dec = base64.b64decode
        aes = key.decrypt(dec(o["wrapped_key"]), padding.OAEP(mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None))
        aad = (FORMAT + "|" + o["key_fingerprint"]).encode()
        assert json.loads(AESGCM(aes).decrypt(dec(o["nonce"]), dec(o["ciphertext"]), aad)) == original
        from cryptography.exceptions import InvalidTag
        c = bytearray(dec(o["ciphertext"])); c[-1] ^= 1
        try:
            AESGCM(aes).decrypt(dec(o["nonce"]), bytes(c), aad)
        except InvalidTag:
            pass
        else:
            raise AssertionError("modified ciphertext accepted")
    print("BLUE_ENV20_CASE_AUDIT_SYNTHETIC_OK")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--test", action="store_true")
    p.add_argument("--stage", choices=["cohort", "dart"])
    for k in ("source", "snapshot", "public-key", "private", "aggregate", "sealed"):
        p.add_argument("--"+k, type=Path)
    a = p.parse_args()
    if a.test:
        self_test()
        return
    os.umask(0o077)
    need(a.stage and all((a.public_key, a.private, a.aggregate, a.sealed)), "ARGS")
    pub = a.public_key.read_bytes()
    if a.stage == "cohort":
        report, private = prepare(a.source.read_bytes(), a.snapshot.read_bytes())
        report["key_fingerprint"] = seal(a.sealed, private, pub)
        write_json(a.private, private)
        write_json(a.aggregate, report)
        print("CASE_COHORT", report["status"], report["baseline"]["n"], report["f_observed"])
    else:
        private = json.loads(a.private.read_bytes())
        report, evidence = collect_targeted(private)
        report["key_fingerprint"] = seal(a.sealed, evidence, pub)
        write_json(a.aggregate, report)
        print("CASE_DART", report["status"], report["coverage"])


if __name__ == "__main__":
    main()
