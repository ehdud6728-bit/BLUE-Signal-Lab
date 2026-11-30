"""Optional read-only research export from existing R11 normalized history.
No new signal definitions, scanner ranking, or production writes.
"""
from pathlib import Path
import hashlib
import json
import pandas as pd
from market_scan import normalise, enrich
from corporate_actions import adjust_verified_actions

def export_symbol_history(raw, asof, code, diagnosis, source, hashes, out):
    clean = normalise(raw)
    history = clean[(clean.code == code) & (clean.date.le(pd.Timestamp(asof)))].copy()
    if not history.empty and "ActionAdjustmentStatus" not in history.columns:
        history, _ = adjust_verified_actions(history, asof)
    if history.empty or history.date.iloc[-1].strftime("%Y-%m-%d") != asof:
        raise ValueError("SYMBOL_HISTORY_MISSING_TARGET")
    if not history.date.is_monotonic_increasing or history.date.duplicated().any():
        raise ValueError("SYMBOL_HISTORY_DATE_ORDER")
    if len(history) != diagnosis["history_bars"]:
        raise ValueError("SYMBOL_HISTORY_COUNT_PARITY")
    d = enrich(history)
    for k in ["open","high","low","close"]:
        if float(d.iloc[-1][k]) != float(diagnosis[k]):
            raise ValueError("SYMBOL_HISTORY_OHLC_PARITY")
    for k,v in diagnosis["signal_predicates"].items():
        if bool(d.iloc[-1][k]) != bool(v):
            raise ValueError("SYMBOL_HISTORY_PREDICATE_PARITY")
    # Retain all computed existing indicator columns; do not label them as
    # full-market scanner selections, or assume historical eligibility.
    cols=["date","code","market","open","high","low","close","volume","amount"]
    cols += [k for k in d.columns if k.startswith(("BB","ENV","ma","rsi","macd","slow_","gap_abs","amount_ratio","volume_ratio","prior_high","headroom")) and k not in cols]
    for k in ["Name","ActionAdjustmentStatus"]:
        if k in d.columns: cols.append(k)
    table=d[cols].copy()
    table["date"]=table.date.dt.strftime("%Y-%m-%d")
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    path=out/"SYMBOL_RESEARCH_HISTORY.csv"
    table.to_csv(path,index=False,encoding="utf-8")
    audit={"schema":"BLUE_SYMBOL_RESEARCH_HISTORY_V1","code":code,"source":source,"asof":asof,
           "first":table.date.iloc[0],"last":table.date.iloc[-1],"bars":len(table),
           "source_sha256_by_year":hashes,"csv_sha256":hashlib.sha256(path.read_bytes()).hexdigest(),
           "quality_status":diagnosis.get("quality_status"),"price_adjusted":diagnosis.get("price_adjusted"),
           "target_ohlc_and_basic_predicates_match":True,"writes":0,
           "large_gap_dates":table.loc[table.gap_abs_pct.ge(40),"date"].tolist(),
           "limits":["Same-provider retrospective source; not independent historical KRX or corporate-action certification.",
                     "Existing per-day technical indicators only; full scanner eligibility and original discovery not reconstructed.",
                     "Do not treat missing indicators as false or use immature outcomes; no automatic strategy or live change."]}
    (out/"SYMBOL_RESEARCH_HISTORY_AUDIT.json").write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding="utf-8")
    print("BLUE_SYMBOL_RESEARCH_HISTORY",json.dumps(audit,ensure_ascii=False))
