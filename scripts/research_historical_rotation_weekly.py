"""Frozen weekly historical KRX industry source, read only.
Dates chosen from R8 exchange-session list before industry/outcome comparisons.
Never substitute latest classification. No DB, no production signals.
"""
import argparse
import contextlib
import hashlib
import io
import json
import time
from pathlib import Path
from research_dated_classification import normalize, canonical, MARKETS

DAYS=tuple("""2025-01-02 2025-01-06 2025-01-13 2025-01-20 2025-01-31
2025-02-03 2025-02-10 2025-02-17 2025-02-24 2025-03-04 2025-03-10 2025-03-17 2025-03-24 2025-03-31
2025-04-07 2025-04-14 2025-04-21 2025-04-28 2025-05-07 2025-05-12 2025-05-19 2025-05-26
2025-06-02 2025-06-09 2025-06-16 2025-06-23 2025-06-30 2025-07-07 2025-07-14 2025-07-21 2025-07-28
2025-08-04 2025-08-11 2025-08-18 2025-08-25 2025-09-01 2025-09-08 2025-09-15 2025-09-22 2025-09-29
2025-10-10 2025-10-13 2025-10-20 2025-10-27 2025-11-03 2025-11-10 2025-11-17 2025-11-24
2025-12-01 2025-12-08 2025-12-15 2025-12-22 2025-12-29
2026-01-05 2026-01-12 2026-01-19 2026-01-26 2026-02-02 2026-02-09 2026-02-19 2026-02-23
2026-03-03 2026-03-09 2026-03-16 2026-03-23 2026-03-30 2026-04-06 2026-04-13 2026-04-20 2026-04-27
2026-05-04 2026-05-11 2026-05-18 2026-05-26 2026-06-01 2026-06-08 2026-06-15 2026-06-22 2026-06-29
2026-07-06 2026-07-13 2026-07-20 2026-07-27 2026-08-03 2026-08-10 2026-08-18 2026-08-24 2026-08-31""".split())
def collect(stock,days=DAYS,wait=time.sleep,progress=lambda x:None):
    rows=[];coverage=[]
    for day in days:
        for market in MARKETS:
            wait(1.1)
            try:
                a=normalize(stock.get_market_sector_classifications(day.replace("-",""),market),day,market)
                item=dict(day=day,market=market,status="RECEIVED_NOT_PRICE_VERIFIED",rows=len(a),classified=sum(x["industry"] is not None for x in a),sha256=hashlib.sha256(canonical(a)).hexdigest())
                rows.extend(a)
            except Exception as exc:
                item=dict(day=day,market=market,status="UNAVAILABLE",rows=0,exception_type=type(exc).__name__)
            coverage.append(item);progress(item)
    return dict(schema="BLUE_HISTORICAL_ROTATION_WEEKLY_V1",source="KRX_VIA_PYKRX_1_2_9",requested_days=list(days),coverage=coverage,rows=rows,writes=0,limits=["Requested-date classification is not independently certified membership. Compare exact market/code/date close against frozen R8 before use.","Only first exchange session of each week, not all trading dates.","No historical theme membership, no current master fallback, no investment recommendation."])
def test():
    import pandas as pd
    from datetime import date
    assert len(DAYS)==88 and DAYS==tuple(sorted(set(DAYS)))
    assert len({date.fromisoformat(d).isocalendar()[:2] for d in DAYS})==88
    a=pd.DataFrame({"종목명":["fixture"]*400,"업종명":["sector"]*399+["미분류"],"종가":[100]*400},index=[str(i).zfill(6) for i in range(400)])
    class Fake:
        def get_market_sector_classifications(self,d,m):
            assert d=="20250102"
            if m=="KOSDAQ":raise RuntimeError("private")
            return a
    r=collect(Fake(),days=DAYS[:1],wait=lambda _:None)
    assert r["writes"]==0 and len(r["rows"])==400 and len(r["coverage"])==2
    assert r["coverage"][0]["classified"]==399 and r["coverage"][1]["status"]=="UNAVAILABLE"
    assert hashlib.sha256(canonical(r["rows"])).hexdigest()==r["coverage"][0]["sha256"]
    assert "private" not in json.dumps(r)
    print("BLUE_HISTORICAL_ROTATION_WEEKLY_FIXTURES_PASS")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true");p.add_argument("--output",type=Path);a=p.parse_args()
    if a.test:test()
    else:
        if not a.output:raise ValueError("OUTPUT_REQUIRED")
        def progress(x):
            print("BLUE_WEEKLY_INDUSTRY_SCOPE",json.dumps(x,ensure_ascii=False),flush=True)
        # Silence provider bodies/errors; progress includes only sanitized metadata.
        import sys
        dest=sys.stdout
        with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
            from pykrx import stock
            result=collect(stock,progress=lambda x:print("BLUE_WEEKLY_INDUSTRY_SCOPE",json.dumps(x,ensure_ascii=False),file=dest,flush=True))
        a.output.parent.mkdir(parents=True,exist_ok=True)
        a.output.write_bytes(canonical(result)+b"\n")
        print("BLUE_WEEKLY_INDUSTRY_RESULT",json.dumps(dict(requested_days=len(DAYS),scopes=len(result["coverage"]),received=sum(x["status"]=="RECEIVED_NOT_PRICE_VERIFIED" for x in result["coverage"]),rows=len(result["rows"]),sha256=hashlib.sha256(a.output.read_bytes()).hexdigest(),writes=0)))
