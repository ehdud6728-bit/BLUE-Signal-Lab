"""Fixed 110-code secondary adjusted series and historical ETF evidence.
Read-only; provider routing, as-of adjustment and official constituent status remain unverified."""
import argparse, contextlib, hashlib, inspect, io, json, math, time, unittest
from datetime import date,datetime,timezone
from pathlib import Path
from research_fvg_krx_supplement import digest, need

ROOT=Path(__file__).resolve().parents[1]
U=json.loads((ROOT/"research/fvg_final_gates/universe.json").read_text())
CODES=U["codes"]
need(len(CODES)==110 and CODES==sorted(set(CODES)) and digest(CODES)=="1662f064e55d122ec5638676e41041f4a986432b1191bdb19f0c7314c3c29e60","UNIVERSE")
START,END="20231201","20261127"
FIELDS={"시가":"open","고가":"high","저가":"low","종가":"close","거래량":"volume"}
# KOSPI100 ETF holdings are corroborating evidence only, never substituted for index constituents.
ETF_CODES=("237350","153270")
DATES=("20250307","20250310","20250612","20250613","20251211","20251212","20260611","20260612")

def normalize(row):
    v={}
    for k,f in FIELDS.items():
        x=float(row[k]);need(math.isfinite(x) and x>=0 and x.is_integer(),"INVALID_NUMERIC");v[f]=int(x)
    if v["volume"]==0:
        return {"status":"NO_TRADE","provider":v,"open":None,"high":None,"low":None,"close":None,"volume":0}
    need(min(v[f] for f in ("open","high","low","close"))>0 and v["high"]>=max(v["open"],v["low"],v["close"]) and v["low"]<=min(v["open"],v["high"],v["close"]),"OHLC_SHAPE")
    return {"status":"TRADED",**v}

def adjusted_rows(df,code):
    need(code in CODES and set(FIELDS)<=set(df.columns) and df.index.is_unique,"FRAME")
    days=[d.strftime("%Y%m%d") for d in df.index]
    need(days==sorted(set(days)) and all(START<=d<=END for d in days),"DATES")
    return [{"code":code,"date":d[:4]+"-"+d[4:6]+"-"+d[6:],**normalize(row)} for d,(_,row) in zip(days,df.iterrows())]

def collect(stock,pause=time.sleep):
    blocks=[]
    for c in CODES:
        try:
            pause(1.2)
            df=stock.get_market_ohlcv_by_date(START,END,c,freq="d",adjusted=True)
            rows=adjusted_rows(df,c)
            blocks.append({"code":c,"status":"CAPTURED" if rows else "NO_HISTORY","rows":rows,"sha256":digest(rows)})
        except Exception as e:
            blocks.append({"code":c,"status":"SOURCE_UNAVAILABLE","error_type":type(e).__name__,"rows":[]})
    etf=[]
    for c in ETF_CODES:
        for day in DATES:
            try:
                pause(1.2)
                df=stock.get_etf_portfolio_deposit_file(c,day)
                ids=sorted(str(x) for x in df.index)
                need(bool(ids) and len(ids)==len(set(ids)),"ETF_FRAME")
                etf.append({"etf_code":c,"requested_date":day,"status":"CAPTURED_DATE_NOT_INDEPENDENTLY_CERTIFIED","holdings_ids":ids,"sha256":digest(ids)})
            except Exception as e:
                etf.append({"etf_code":c,"requested_date":day,"status":"SOURCE_UNAVAILABLE","error_type":type(e).__name__})
    try: source=inspect.getsource(stock.get_market_ohlcv_by_date)
    except Exception:source=""
    return {"schema":"BLUE_FVG_FINAL_SECONDARY_ADJUSTED_V1","start":START,"end":END,"adjusted":True,"provider":"PYKRX_1_2_9_ADJUSTED_TRUE_BACKEND_NOT_CERTIFIED","wrapper_source_sha256":hashlib.sha256(source.encode()).hexdigest(),"universe_sha256":U["codes_sha256"],"blocks":blocks,"blocks_sha256":digest(blocks),"etf_evidence":etf,"etf_evidence_sha256":digest(etf),"writes":0,"captured_utc":datetime.now(timezone.utc).isoformat(),"limitations":["Adjusted prices captured retrospectively; not point-in-time certified.","ETF holdings may differ from index constituents and requested date may not be independently confirmed.","Compare actual data and corporate-action evidence before using adjusted prices."]}

def tests():
    class T(unittest.TestCase):
        def test_zero(self):
            row={"시가":0,"고가":0,"저가":0,"종가":100,"거래량":0}
            self.assertIsNone(normalize(row)["close"])
        def test_valid(self):
            row={"시가":100,"고가":110,"저가":90,"종가":105,"거래량":5}
            self.assertEqual(normalize(row)["close"],105)
        def test_invalid(self):
            with self.assertRaises(ValueError):normalize({"시가":100,"고가":90,"저가":90,"종가":105,"거래량":5})
        def test_scope(self): self.assertEqual(len(CODES),110)
    return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(T)).wasSuccessful() else 1

def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true");p.add_argument("--out",default="output/fvg-final/secondary/source.json");a=p.parse_args()
    if a.test:return tests()
    with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
        from pykrx import stock
        result=collect(stock)
    out=Path(a.out);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
    print("FVG_FINAL_SECONDARY",sum(b["status"]=="CAPTURED" for b in result["blocks"]),len(result["blocks"]),sum(b["status"].startswith("CAPTURED") for b in result["etf_evidence"]),len(result["etf_evidence"]),result["blocks_sha256"])
    return 0
if __name__=="__main__":raise SystemExit(main())
