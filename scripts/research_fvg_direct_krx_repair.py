"""Research-only KRX direct adjusted backend and exact raw exceptions.

Avoid the public adjusted=True wrapper's potential Naver session mismatch.
The direct backend and comparable regular-session price basis must be audited,
not inferred from the module name. Never replace original or rejected prices.
"""
import argparse, contextlib, hashlib, inspect, io, json, math, time, unittest
from collections import Counter
from datetime import datetime, timezone, date
from importlib.metadata import version
from pathlib import Path
from research_fvg_krx_supplement import digest, need, normalize, FIELDS

ROOT=Path(__file__).resolve().parents[1]
U=json.loads((ROOT/"research/fvg_final_gates/universe.json").read_text())
CODES=U["codes"]
need(len(CODES)==110 and CODES==sorted(set(CODES)) and digest(CODES)=="1662f064e55d122ec5638676e41041f4a986432b1191bdb19f0c7314c3c29e60","UNIVERSE")
START,END="2023-12-01","2026-11-27"
RAW={
    "022100":("2023-12-01","2023-12-28"),
    "039490":("2023-12-01","2023-12-28"),
    "307950":("2023-12-01","2023-12-28"),
    "066970":("2023-12-01","2024-01-26"),
}
CONTROL=("000100","000150","278470","012450","034220")
TASKS=tuple([(c,"DIRECT_ADJUSTED",START,END,True) for c in CODES]+
    [(c,"RAW_EXCEPTION",a,b,False) for c,(a,b) in RAW.items()]+
    [(c,"RAW_SESSION_CONTROL","2026-09-11","2026-11-27",False) for c in CONTROL])
assert len(TASKS)==119
def stamp(d):return d.replace("-","")
def parse(df,task):
    c,kind,a,b,adjusted=task
    need(task in TASKS,"SCOPE")
    need(set(FIELDS)<=set(df.columns) and df.index.is_unique,"FRAME")
    days=[d.strftime("%Y-%m-%d") for d in df.index]
    need(bool(days) and days==sorted(set(days)) and all(a<=d<=b and date.fromisoformat(d).weekday()<5 for d in days),"DATES")
    rows=[]
    for d,(_,row) in zip(days,df.iterrows()):
        base={"code":c,"date":d}
        try:
            rows.append({**base,**normalize(row)})
        except (ValueError,OverflowError,TypeError):
            # Retain exactly the offending provider fields as text for diagnosis.
            observed={v:str(row[k]) for k,v in FIELDS.items()}
            if "거래대금" in row:observed["amount"]=str(row["거래대금"])
            rows.append({**base,"status":"INVALID_PROVIDER_ROW","provider_fields":observed})
    return rows
def verify_backend(backend):
    # v1.2.9 dataframe_empty_handler does not use functools.wraps.
    # Validate the original callable through its named closure; continue to
    # CALL the decorated backend, never substitute the public stock wrapper.
    original=inspect.unwrap(backend)
    if original.__module__=="pykrx.website.comm.util":
        original=inspect.getclosurevars(original).nonlocals.get("func")
    need(inspect.isfunction(original),"DIRECT_KRX_BACKEND_NOT_AVAILABLE")
    need(original.__module__=="pykrx.website.krx.market.wrap" and
         original.__name__=="get_market_ohlcv_by_date","DIRECT_KRX_BACKEND_NOT_AVAILABLE")
    need("adjusted" in inspect.signature(original).parameters,"DIRECT_ADJUSTMENT_PARAM_MISSING")
    src=inspect.getsource(original)
    need("개별종목시세().fetch" in src and "adjusted = 2 if adjusted else 1" in src,
         "DIRECT_KRX_BACKEND_SOURCE_CHANGED")
    return original,src

def collect(backend,wrapper,pause=time.sleep):
    original,src=verify_backend(backend)
    decorator_src=inspect.getsource(backend)
    wrapper_src=inspect.getsource(wrapper)
    blocks=[]
    for task in TASKS:
        c,kind,a,b,adjusted=task
        result={"code":c,"kind":kind,"start":a,"end":b,"adjusted":adjusted}
        try:
            pause(1.2)
            df=backend(stamp(a),stamp(b),c,adjusted=adjusted)
            rows=parse(df,task)
            counts=dict(Counter(x["status"] for x in rows))
            result.update(status="CAPTURED_REVIEW_REQUIRED" if counts.get("INVALID_PROVIDER_ROW") else "CAPTURED",
                rows=rows,rows_sha256=digest(rows),status_counts=counts)
        except Exception as e:
            result.update(status="SOURCE_UNAVAILABLE",error_type=type(e).__name__,rows=[],rows_sha256=digest([]))
        blocks.append(result)
    return {"schema":"BLUE_FVG_DIRECT_KRX_REPAIR_V1","provider":"PYKRX_DIRECT_KRX_BACKEND",
        "pykrx_version":version("pykrx"),"universe_sha256":U["codes_sha256"],"backend_module":original.__module__,"backend_callable_module":backend.__module__,
        "backend_callable_source":decorator_src,"backend_callable_source_sha256":hashlib.sha256(decorator_src.encode()).hexdigest(),
        "backend_source":src,"backend_source_sha256":hashlib.sha256(src.encode()).hexdigest(),
        "public_wrapper_source":wrapper_src,"public_wrapper_source_sha256":hashlib.sha256(wrapper_src.encode()).hexdigest(),
        "blocks":blocks,"blocks_sha256":digest(blocks),"tasks":len(TASKS),"writes":0,
        "captured_utc":datetime.now(timezone.utc).isoformat(),
        "limitations":["Historical adjusted prices are retrospective, not actual transaction prices.",
        "Direct backend is not proof of regular-session equivalence. Audit raw control and all adjusted overlaps before using.",
        "Missing and malformed rows remain unknown; no fill or silent substitution."]}
def tests():
    class Frame:
        columns=list(FIELDS)+["거래대금"]
        class Index(list):
            @property
            def is_unique(self):return len(self)==len(set(self))
        def __init__(self,days,rows):self.index=self.Index([date.fromisoformat(d) for d in days]);self.rows=rows
        def iterrows(self):return iter(zip(self.index,self.rows))
    raw={"시가":100,"고가":110,"저가":90,"종가":105,"거래량":5,"거래대금":515}
    class T(unittest.TestCase):
        def test_scope(self):
            self.assertEqual(len(TASKS),119)
            self.assertEqual(len([t for t in TASKS if t[-1]]),110)
            self.assertEqual(len([t for t in TASKS if t[1]=="RAW_EXCEPTION"]),4)
        def test_invalid_row_retained(self):
            t=TASKS[0];r=parse(Frame([START,"2023-12-04"],[raw,dict(raw,고가=80)]),t)
            self.assertEqual(r[0]["close"],105);self.assertEqual(r[1]["status"],"INVALID_PROVIDER_ROW");self.assertEqual(r[1]["provider_fields"]["high"],"80")
        def test_no_trade(self):
            r=parse(Frame([START],[dict(raw,거래량=0)]),TASKS[0])[0]
            self.assertEqual(r["status"],"NO_TRADE");self.assertIsNone(r["close"])
        def test_date_outside_scope(self):
            with self.assertRaisesRegex(ValueError,"DATES"):parse(Frame(["2023-11-30"],[raw]),TASKS[0])
        def test_reject_non_krx_backend(self):
            with self.assertRaisesRegex(ValueError,"DIRECT_KRX_BACKEND_NOT_AVAILABLE"):verify_backend(lambda *a,**kw:None)
        def test_no_arbitrary_task(self):
            with self.assertRaisesRegex(ValueError,"SCOPE"):parse(Frame([START],[raw]),("999999","DIRECT_ADJUSTED",START,END,True))
    return 0 if unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(T)).wasSuccessful() else 1
def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true");p.add_argument("--check-backend",action="store_true");p.add_argument("--out",default="output/fvg-repair/krx/source.json");a=p.parse_args()
    if a.test:return tests()
    with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
        from pykrx import stock
        from pykrx.website.krx.market import wrap
        if a.check_backend:
            need(version("pykrx")=="1.2.9","PYKRX_VERSION")
            original,src=verify_backend(wrap.get_market_ohlcv_by_date)
            need(wrap.get_market_ohlcv_by_date is not stock.get_market_ohlcv_by_date,"PUBLIC_WRAPPER_REJECTED")
            need(original.__module__=="pykrx.website.krx.market.wrap","BACKEND_MODULE")
            need("naver.get_market_ohlcv_by_date" in inspect.getsource(stock.get_market_ohlcv_by_date),"PUBLIC_WRAPPER_SOURCE_CHANGED")
        else:
            result=collect(wrap.get_market_ohlcv_by_date,stock.get_market_ohlcv_by_date)
    if a.check_backend:
        print("FVG_DIRECT_KRX_BACKEND_OK",original.__module__,hashlib.sha256(src.encode()).hexdigest())
        return 0
    out=Path(a.out);out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("FVG_DIRECT_KRX",Counter(b["status"] for b in result["blocks"]),result["blocks_sha256"])
    return 0
if __name__=="__main__":raise SystemExit(main())
