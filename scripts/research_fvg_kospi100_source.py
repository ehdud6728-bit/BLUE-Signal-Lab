"""Read-only KOSPI100 dated membership, traded closes and zero-volume exceptions.
No current membership/holiday fallback, no production DB or performance calculation.
"""
import argparse
import contextlib
import hashlib
import io
import json
import math
import re
import time
import unicodedata
from collections import Counter
from datetime import date
from pathlib import Path

CODE = re.compile(r"[0-9A-Z]{6}")
INDEX = "1034"

def need(ok, reason):
    if not ok:
        raise ValueError(reason)

def digest(obj):
    return hashlib.sha256(json.dumps(obj, ensure_ascii=False, sort_keys=True,
        separators=(",", ":"), allow_nan=False).encode()).hexdigest()

def norm(x):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", str(x))).upper()

def date_range(start, end):
    a, b = date.fromisoformat(start), date.fromisoformat(end)
    need(a.isoformat() == start and b.isoformat() == end, "BAD_DATE_FORMAT")
    need(date(2024,12,30) <= a <= b <= date(2026,11,27), "OUTSIDE_FROZEN_R8_RANGE")
    need((b-a).days <= 91, "RANGE_TOO_LONG")

def calendar(stock, start, end, wait):
    date_range(start, end)
    wait(1.1)
    need(norm(stock.get_index_ticker_name("1001")) in {"코스피","코스피지수","KOSPI"},
         "KOSPI_CALENDAR_IDENTITY")
    wait(1.1)
    df = stock.get_index_ohlcv(start.replace("-",""),end.replace("-",""),"1001")
    need("종가" in df.columns, "CALENDAR_CLOSE_MISSING")
    rows = []
    for stamp, value in df["종가"].items():
        day = stamp.strftime("%Y-%m-%d")
        close = float(value)
        need(start <= day <= end and date.fromisoformat(day).weekday()<5
             and math.isfinite(close) and close>0, "BAD_CALENDAR_ROW")
        rows.append({"day":day,"close":close})
    days = [r["day"] for r in rows]
    need(0<len(days)<=66 and days==sorted(set(days)), "CALENDAR_INVALID")
    return rows

def membership(codes):
    need(isinstance(codes,list) and len(codes)==100, "MEMBER_COUNT_NOT_100")
    need(all(isinstance(c,str) and CODE.fullmatch(c) for c in codes), "MEMBER_CODE_INVALID")
    need(len(set(codes))==100, "MEMBER_DUPLICATE")
    return sorted(codes)

def prices(df, members):
    # A positive provider close alone is not proof of a traded daily close.
    # Keep zero-volume rows as explicit NO_TRADE exceptions; never expose their
    # carried-forward provider close in the usable "close" field.
    need("종가" in df.columns and "거래량" in df.columns and 400<=len(df)<=3000,
         "MARKET_FRAME_INVALID")
    seen, found = set(), {}
    member_set = set(members)
    for code,row in df.iterrows():
        need(isinstance(code,str) and CODE.fullmatch(code) and code not in seen,
             "MARKET_CODE_INVALID")
        seen.add(code)
        if code not in member_set:
            continue
        volume = float(row["거래량"])
        need(math.isfinite(volume) and volume>=0 and volume.is_integer(),
             "MEMBER_VOLUME_INVALID")
        raw_close = float(row["종가"])
        if volume == 0:
            provider_close = (int(raw_close) if math.isfinite(raw_close)
                              and raw_close>0 and raw_close.is_integer() else None)
            found[code] = {"code":code,"close":None,"volume":0,
                           "price_status":"NO_TRADE","provider_close":provider_close}
        else:
            need(math.isfinite(raw_close) and raw_close>0 and raw_close.is_integer(),
                 "MEMBER_CLOSE_INVALID")
            found[code] = {"code":code,"close":int(raw_close),
                           "volume":int(volume),"price_status":"TRADED"}
    out=[]
    for code in members:
        out.append(found.get(code,{"code":code,"close":None,"volume":None,
                                   "price_status":"NO_MARKET_ROW"}))
    return out

def collect(stock,start,end,wait=time.sleep):
    cal=calendar(stock,start,end,wait)
    wait(1.1)
    need(norm(stock.get_index_ticker_name(INDEX)) in {"코스피100","KOSPI100"},"INDEX_NAME_MISMATCH")
    rows=[]
    for d in cal:
        day=d["day"]; stamp=day.replace("-","")
        row={"day":day,"status":"UNAVAILABLE","members":[]}
        stage="CATALOG"
        try:
            wait(1.1)
            ids=stock.get_index_ticker_list(stamp,market="KOSPI")
            need(isinstance(ids,list) and INDEX in ids and len(ids)==len(set(ids)),"INDEX_NOT_IN_DATED_CATALOG")
            stage="MEMBERS"
            wait(1.1)
            members=membership(stock.get_index_portfolio_deposit_file(INDEX,stamp,alternative=False))
            stage="PRICES"
            wait(1.1)
            values=prices(stock.get_market_ohlcv_by_ticker(stamp,market="KOSPI",alternative=False),members)
            exceptions=[m for m in values if m["price_status"]!="TRADED"]
            row.update(status="REQUESTED_DATE_RECEIVED_NOT_INDEPENDENTLY_VERIFIED",
                       members=values,member_count=100,
                       priced_member_count=100-len(exceptions),
                       unpriced_member_count=len(exceptions),
                       unpriced_codes=[m["code"] for m in exceptions],
                       sha256=digest(values))
        except Exception as exc:
            row.update(stage=stage,error_type=type(exc).__name__)
            if isinstance(exc,ValueError) and str(exc) in {
                "INDEX_NOT_IN_DATED_CATALOG","MEMBER_COUNT_NOT_100","MEMBER_CODE_INVALID",
                "MEMBER_DUPLICATE","MARKET_FRAME_INVALID","MARKET_CODE_INVALID",
                "MEMBER_VOLUME_INVALID","MEMBER_CLOSE_INVALID"}:
                row["reason"]=str(exc)
        rows.append(row)
    received=sum(r["status"].startswith("REQUESTED_DATE_RECEIVED") for r in rows)
    fully_priced=sum(r["status"].startswith("REQUESTED_DATE_RECEIVED")
                     and r.get("unpriced_member_count")==0 for r in rows)
    valid_prices=sum(r.get("priced_member_count",0) for r in rows)
    unpriced_prices=sum(r.get("unpriced_member_count",0) for r in rows)
    exceptions=Counter(m["price_status"] for r in rows for m in r.get("members",[])
                       if m["price_status"]!="TRADED")
    return {"schema":"BLUE_FVG_KOSPI100_SOURCE_V2","index":INDEX,
            "source":"KRX_VIA_PYKRX_1_2_9","start":start,"end":end,
            "calendar":cal,"calendar_sha256":digest(cal),"rows":rows,
            "rows_sha256":digest(rows),"requested_sessions":len(cal),
            "received_sessions":received,"fully_priced_sessions":fully_priced,
            "member_day_rows":sum(r.get("member_count",0) for r in rows),
            "valid_price_rows":valid_prices,"unpriced_price_rows":unpriced_prices,
            "price_exception_counts":dict(sorted(exceptions.items())),
            "writes":0,
            "limitations":["Requested date is not independently verified effective membership.",
            "Same KRX provider prices are not an independent supplier.",
            "A positive close is usable only when same-day volume is positive; zero-volume provider closes are retained separately as provider_close and close is null.",
            "Positive volume does not independently certify adjusted prices or corporate-action treatment.",
            "Strict 100-member count remains required; unavailable member prices are explicit exceptions, not filled values.",
            "Compare with frozen R8 calendar and price rows before analysis; absent day is UNKNOWN.",
            "No performance, live strategy or database change."]}

def test():
    import unittest
    from datetime import datetime
    class Frame:
        def __init__(self, rows, columns=None):
            self.rows=rows
            self.columns=columns or ["종가","거래량"]
        def __len__(self): return len(self.rows)
        def iterrows(self): return iter(self.rows)
        def __getitem__(self,k): return dict(self.rows)
    members=[f"{i:06d}" for i in range(100)]
    class Stock:
        def get_index_ticker_name(self,c): return {"1001":"코스피","1034":"코스피 100"}[c]
        def get_index_ohlcv(self,a,b,c): return Frame([(datetime(2025,1,2),2500)],["종가"])
        def get_index_ticker_list(self,stamp,market):
            assert stamp=="20250102" and market=="KOSPI"
            return ["1001","1034"]
        def get_index_portfolio_deposit_file(self,ticker,stamp,alternative):
            assert ticker=="1034" and stamp=="20250102" and alternative is False
            return members
        def get_market_ohlcv_by_ticker(self,stamp,market,alternative):
            assert stamp=="20250102" and market=="KOSPI" and alternative is False
            return Frame([(f"{i:06d}",{"종가":1000,"거래량":100}) for i in range(400)])
    class Tests(unittest.TestCase):
        def test_exact(self):
            r=collect(Stock(),"2025-01-02","2025-01-02",lambda _:None)
            self.assertEqual(r["received_sessions"],1)
            self.assertEqual(r["fully_priced_sessions"],1)
            self.assertEqual(r["valid_price_rows"],100)
            self.assertEqual(r["unpriced_price_rows"],0)
            self.assertEqual(r["rows"][0]["members"][0]["price_status"],"TRADED")
            self.assertEqual(r["rows"][0]["sha256"],digest(r["rows"][0]["members"]))
            self.assertEqual(r["writes"],0)
        def test_duplicate(self):
            with self.assertRaises(ValueError): membership(members[:-1]+members[:1])
        def test_count(self):
            with self.assertRaises(ValueError): membership(members[:-1])
        def test_missing(self):
            s=Stock();s.get_index_portfolio_deposit_file=lambda *a,**k:[]
            r=collect(s,"2025-01-02","2025-01-02",lambda _:None)
            self.assertEqual(r["received_sessions"],0)
            self.assertEqual(r["rows"][0]["members"],[])
        def test_bad_identity(self):
            s=Stock();s.get_index_ticker_name=lambda c:"코스피" if c=="1001" else "코스피200"
            with self.assertRaises(ValueError): collect(s,"2025-01-02","2025-01-02",lambda _:None)
        def test_no_trade(self):
            s=Stock()
            s.get_market_ohlcv_by_ticker=lambda *a,**k:Frame([
                (f"{i:06d}",{"종가":1000,"거래량":0 if i==0 else 100}) for i in range(400)])
            r=collect(s,"2025-01-02","2025-01-02",lambda _:None)
            m=r["rows"][0]["members"][0]
            self.assertEqual(m["price_status"],"NO_TRADE")
            self.assertIsNone(m["close"])
            self.assertEqual(m["provider_close"],1000)
            self.assertEqual(r["valid_price_rows"],99)
            self.assertEqual(r["unpriced_price_rows"],1)
            self.assertEqual(r["fully_priced_sessions"],0)
        def test_missing_price(self):
            s=Stock()
            codes=list(range(1,400))+[400]
            s.get_market_ohlcv_by_ticker=lambda *a,**k:Frame([
                (f"{i:06d}",{"종가":1000,"거래량":100}) for i in codes])
            r=collect(s,"2025-01-02","2025-01-02",lambda _:None)
            m=r["rows"][0]["members"][0]
            self.assertEqual(m["price_status"],"NO_MARKET_ROW")
            self.assertIsNone(m["close"])
            self.assertEqual(r["unpriced_price_rows"],1)
        def test_missing_volume(self):
            s=Stock()
            s.get_market_ohlcv_by_ticker=lambda *a,**k:Frame([
                (f"{i:06d}",{"종가":1000}) for i in range(400)],["종가"])
            r=collect(s,"2025-01-02","2025-01-02",lambda _:None)
            self.assertEqual(r["rows"][0]["reason"],"MARKET_FRAME_INVALID")
            self.assertEqual(r["received_sessions"],0)
        def test_invalid_volume(self):
            s=Stock()
            s.get_market_ohlcv_by_ticker=lambda *a,**k:Frame([
                (f"{i:06d}",{"종가":1000,"거래량":-1 if i==0 else 100}) for i in range(400)])
            r=collect(s,"2025-01-02","2025-01-02",lambda _:None)
            self.assertEqual(r["rows"][0]["reason"],"MEMBER_VOLUME_INVALID")
            self.assertEqual(r["received_sessions"],0)
        def test_range(self):
            with self.assertRaises(ValueError): date_range("2025-01-01","2026-01-01")
    result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Tests))
    return 0 if result.wasSuccessful() else 1

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--test",action="store_true")
    p.add_argument("--start",default="2025-01-02")
    p.add_argument("--end",default="2025-01-08")
    p.add_argument("--output",default="output/fvg-kospi100/source.json")
    a=p.parse_args()
    if a.test: return test()
    try:
        with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
            from pykrx import stock
            r=collect(stock,a.start,a.end)
    except Exception as exc:
        print("SOURCE_FAILED",type(exc).__name__)
        return 1
    out=Path(a.output);out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(r,ensure_ascii=False,indent=2),encoding="utf-8")
    print("KOSPI100_SOURCE",r["requested_sessions"],r["received_sessions"],
          r["fully_priced_sessions"],r["valid_price_rows"],r["unpriced_price_rows"],
          r["rows_sha256"])
    return 0 if r["requested_sessions"]==r["received_sessions"] else 1

if __name__=="__main__":
    raise SystemExit(main())
