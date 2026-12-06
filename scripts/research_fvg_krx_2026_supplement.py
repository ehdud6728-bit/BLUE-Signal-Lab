"""Fixed two-symbol KRX OHLCV supplement. Research only."""
import argparse, contextlib, io, json, time, unittest
from collections import Counter
from pathlib import Path
from research_fvg_krx_supplement import normalize, calendar, digest, need, FIELDS

START, END = "2026-02-27", "2026-11-27"
CODES = ("004990", "0126Z0")
SOURCE_SHA = "a1bfac1b8b4759bcd3917eeff8e6102ac78ad9574c93e76d22b7dd59b2dd1f6c"

def history_rows(df, code, days):
    need(code in CODES, "OUTSIDE_SCOPE")
    need(set(FIELDS)<=set(df.columns) and df.index.is_unique, "HISTORY_FRAME")
    got = [d.strftime("%Y-%m-%d") for d in df.index]
    need(bool(got) and got==sorted(set(got)) and set(got)<=set(days), "HISTORY_DATES")
    by = {d:normalize(row) for d,(_,row) in zip(got,df.iterrows())}
    return [{"code":code,"date":d,**by.get(d,{"status":"NO_MARKET_ROW"})} for d in days]

def collect(stock, pause=time.sleep):
    days=calendar(stock,START,END,pause)
    need(days[0]==START and days[-1]==END, "CALENDAR_BOUNDARY")
    blocks=[]
    for code in CODES:
        pause(1.2)
        df=stock.get_market_ohlcv_by_date(START.replace("-",""),END.replace("-",""),code,freq="d",adjusted=False)
        rows=history_rows(df,code,days)
        blocks.append({"code":code,"rows":rows,"sha256":digest(rows)})
    return {"schema":"BLUE_FVG_KRX_2026_TWO_SYMBOL_SUPPLEMENT_V1","source":"KRX_VIA_PYKRX_1_2_9","membership_source_sha256":SOURCE_SHA,"start":START,"end":END,"adjusted":False,"calendar":days,"calendar_sha256":digest(days),"blocks":blocks,"blocks_sha256":digest(blocks),"status_counts":dict(Counter(x["status"] for b in blocks for x in b["rows"])),"writes":0,"limitations":["Missing row remains unknown; amount may be unavailable.","External calendar and KIS parity required; no FVG performance."]}

def tests():
    from datetime import date
    class Frame:
        columns=list(FIELDS)+["거래대금"]
        class Index(list):
            @property
            def is_unique(self):return len(self)==len(set(self))
        def __init__(self, days, rows):
            self.index=self.Index([date.fromisoformat(d) for d in days]);self.rows=rows
        def iterrows(self):return iter(zip(self.index,self.rows))
    raw={"시가":100,"고가":110,"저가":90,"종가":105,"거래량":5,"거래대금":515}
    class T(unittest.TestCase):
        def test_scope(self):
            with self.assertRaisesRegex(ValueError,"OUTSIDE_SCOPE"):history_rows(Frame([START],[raw]),"005930",[START])
        def test_gap_remains_missing(self):
            r=history_rows(Frame([START],[raw]),CODES[0],[START,END])
            self.assertEqual([x["status"] for x in r],["TRADED","NO_MARKET_ROW"])
        def test_outside_date_rejected(self):
            with self.assertRaisesRegex(ValueError,"HISTORY_DATES"):history_rows(Frame(["2026-02-26"],[raw]),CODES[0],[START,END])
        def test_zero_volume(self):
            r=history_rows(Frame([START],[dict(raw,거래량=0)]),CODES[1],[START])
            self.assertEqual(r[0]["status"],"NO_TRADE");self.assertIsNone(r[0]["close"])
    return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(T)).wasSuccessful() else 1

def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true");p.add_argument("--out",default="output/fvg-2026-krx/source.json");a=p.parse_args()
    if a.test:return tests()
    try:
        with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
            from pykrx import stock
            data=collect(stock)
    except Exception as e:
        print("FVG_KRX_2026_SOURCE_FAILED",type(e).__name__);return 1
    out=Path(a.out);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("FVG_KRX_2026_SUPPLEMENT",len(data["calendar"]),data["status_counts"],data["blocks_sha256"])
    return 0
if __name__=="__main__":raise SystemExit(main())
