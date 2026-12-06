"""Read-only targeted KRX supplement for frozen 2025 KOSPI100 research.
No DB, no signal calculation, no replacement/fill of missing prices.
"""
import argparse, contextlib, hashlib, io, json, time, unittest
from collections import Counter
from datetime import date
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
UNIVERSE=json.loads((ROOT/"research/fvg_kospi100_2025/universe.json").read_text())
CODES=UNIVERSE["codes"]
LONG={"002790":("2024-01-02","2026-02-27"),
      "004990":("2024-01-02","2026-02-27"),
      "0126Z0":("2025-11-24","2026-02-27")}
FIELDS={"시가":"open","고가":"high","저가":"low","종가":"close","거래량":"volume"}
def need(ok, reason):
    if not ok: raise ValueError(reason)
def digest(x):
    return hashlib.sha256(json.dumps(x,sort_keys=True,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode()).hexdigest()
need(len(CODES)==107 and CODES==sorted(set(CODES)) and digest(CODES)=="ebd466baeaeed77a7094b011e9dace49efbd56d7080dacedf973c13fb2a71ea2","UNIVERSE")
def integer(x):
    n=int(x); need(n==x and n>=0,"INVALID_NUMERIC"); return n
def normalize(row):
    raw={v:integer(row[k]) for k,v in FIELDS.items()}
    vol=raw["volume"]
    amount=integer(row["거래대금"]) if "거래대금" in row else None
    if vol==0:
        return dict(status="NO_TRADE",open=None,high=None,low=None,close=None,volume=0,amount=None,provider_ohlc=raw,provider_amount=amount)
    o,h,l,c=[raw[f] for f in ("open","high","low","close")]
    need(min(o,h,l,c)>0 and h>=max(o,l,c) and l<=min(o,h,c),"OHLC_SHAPE")
    return dict(status="TRADED",**raw,amount=amount)
def calendar(stock,start,end,pause):
    pause(1.2)
    df=stock.get_index_ohlcv(start.replace("-",""),end.replace("-",""),"1001")
    need("종가" in df.columns,"CALENDAR_COLUMNS")
    days=[d.strftime("%Y-%m-%d") for d in df.index]
    need(bool(days) and days==sorted(set(days)) and all(start<=d<=end and date.fromisoformat(d).weekday()<5 for d in days),"CALENDAR_INVALID")
    need(all(float(v)>0 for v in df["종가"]),"CALENDAR_INDEX_CLOSE")
    return days
def collect(stock,pause=time.sleep):
    cal=calendar(stock,"2023-12-01","2026-02-27",pause)
    warm=[d for d in cal if d<="2024-01-02"]
    need(len(warm)>=6 and warm[-1]=="2024-01-02","WARMUP_CALENDAR")
    blocks=[]
    for day in warm:
        pause(1.2)
        df=stock.get_market_ohlcv_by_ticker(day.replace("-",""),market="KOSPI",alternative=False)
        need(set(FIELDS)<=set(df.columns) and 400<=len(df)<=3000 and df.index.is_unique,"DAILY_FRAME")
        rows=[]
        for c in CODES:
            if c in df.index: rows.append({"code":c,"date":day,**normalize(df.loc[c])})
            else: rows.append({"code":c,"date":day,"status":"NO_MARKET_ROW"})
        blocks.append({"type":"DEC2023_SNAPSHOT","date":day,"rows":rows,"sha256":digest(rows)})
    for c,(start,end) in LONG.items():
        pause(1.2)
        df=stock.get_market_ohlcv_by_date(start.replace("-",""),end.replace("-",""),c,freq="d",adjusted=False)
        need(set(FIELDS)<=set(df.columns) and df.index.is_unique,"HISTORY_FRAME")
        days=[d.strftime("%Y-%m-%d") for d in df.index]
        expected=[d for d in cal if start<=d<=end]
        need(bool(days) and days==sorted(set(days)) and set(days)<=set(expected),"HISTORY_DATES")
        by={d:normalize(row) for d,(_,row) in zip(days,df.iterrows())}
        rows=[{"code":c,"date":d,**by.get(d,{"status":"NO_MARKET_ROW"})} for d in expected]
        blocks.append({"type":"TARGETED_HISTORY","code":c,"start":start,"end":end,"rows":rows,"sha256":digest(rows)})
    return {"schema":"BLUE_FVG_KRX_TARGETED_SUPPLEMENT_V1","source":"KRX_VIA_PYKRX_1_2_9","calendar":cal,"calendar_sha256":digest(cal),
            "universe_sha256":digest(CODES),"blocks":blocks,"blocks_sha256":digest(blocks),
            "status_counts":dict(Counter(x["status"] for b in blocks for x in b["rows"])),
            "writes":0,"limitations":["Requested historical dates, no holiday fallback; actual effective membership not certified.",
            "Unadjusted prices; amount may be absent in per-code history. NO_MARKET_ROW is unknown, not a zero price.",
            "Dec 2023 records and missing earlier history are not independently certified. Compare overlaps before combining.",
            "No corporate-action certification or FVG performance calculation."]}
def tests():
    class T(unittest.TestCase):
        def test_universe(self): self.assertEqual(len(CODES),107)
        def test_trade(self): self.assertEqual(normalize({"시가":100,"고가":110,"저가":90,"종가":105,"거래량":5})["close"],105)
        def test_no_trade(self):
            r=normalize({"시가":0,"고가":0,"저가":0,"종가":105,"거래량":0})
            self.assertIsNone(r["close"]); self.assertEqual(r["provider_ohlc"]["close"],105)
        def test_bad_ohlc(self):
            with self.assertRaises(ValueError): normalize({"시가":100,"고가":99,"저가":90,"종가":105,"거래량":5})
        def test_invalid_volume(self):
            with self.assertRaises(ValueError): normalize({"시가":100,"고가":110,"저가":90,"종가":105,"거래량":-1})
        def test_amount_preserved(self): self.assertEqual(normalize({"시가":100,"고가":110,"저가":90,"종가":105,"거래량":5,"거래대금":515})["amount"],515)
    return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(T)).wasSuccessful() else 1
def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true");p.add_argument("--output",default="output/fvg-krx-supplement/source.json");a=p.parse_args()
    if a.test:return tests()
    try:
        with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
            from pykrx import stock
            result=collect(stock)
    except Exception as e:
        print("SUPPLEMENT_FAILED",type(e).__name__);return 1
    out=Path(a.output);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
    print("FVG_KRX_SUPPLEMENT",len(result["calendar"]),len(result["blocks"]),result["status_counts"],result["blocks_sha256"])
    return 0
if __name__=="__main__":raise SystemExit(main())
