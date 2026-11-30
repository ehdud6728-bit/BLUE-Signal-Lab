"""Recompute long MAs from pinned MARCAP + audited KRX overlap. Runner only."""
import hashlib
import json
import math
from pathlib import Path
from collections import Counter
from market_scan import load_marcap, normalise

ROOT=Path("output/early-nov-gc")
PINS={2025:"2bfd93c217eb74263bc5020b23fa6debb6b02531c11eaccc2826639bc191559e",2026:"9d5fb93ca4d9d5527e5b15a10b0289e7b15be65353636cb62fd1a01d442536d8"}
def need(ok,why):
    if not ok: raise ValueError(why)
def sha(b): return hashlib.sha256(b).hexdigest()
def read(p): return json.loads(p.read_text(encoding="utf8"))
def evaluate(rows,chart,day,market,calendar):
    if chart.get("price_adjusted") is True or chart.get("corporate_action_status")=="CORPORATE_ACTION_REVIEW_REQUIRED":
        return {"status":"CORPORATE_ACTION_REVIEW"}
    i=calendar.index(day); days=calendar[max(0,i-243):i+1]
    if len(days)!=244: return {"status":"INSUFFICIENT_SESSIONS"}
    bars=[rows.get(d) for d in days]
    if any(b is None or b[0]!=market or not all(math.isfinite(x) and x>0 for x in b[1:5]) or b[3]>min(b[1],b[4]) or b[2]<max(b[1],b[4]) for b in bars):
        return {"status":"MISSING_OR_INVALID_LONG_BAR"}
    if any(abs(b[1]/a[4]-1)>=.4 for a,b in zip(bars,bars[1:])):
        return {"status":"PRICE_DISCONTINUITY"}
    by=dict(zip(days,bars))
    chart_bars=chart.get("bars",[])
    if len(chart_bars)<132 or chart.get("asof")!=day or [b.get("t") for b in chart_bars]!=days[-len(chart_bars):]:
        return {"status":"CHART_DATE_MISMATCH"}
    if any([b.get(k) for k in ("o","h","l","c")]!=list(by[b["t"]][1:5]) for b in chart_bars):
        return {"status":"CHART_OHLC_MISMATCH"}
    values={}
    for n in (112,224):
        values[str(n)]={}
        for offset in (0,5,10,20):
            last=len(bars)-offset
            m=sum(b[4] for b in bars[last-n:last])/n
            stored=chart_bars[-1-offset].get("ma"+str(n))
            if not isinstance(stored,(int,float)) or not math.isfinite(stored) or abs(stored-m)>.011:
                return {"status":"SCANNER_MA_MISMATCH"}
            values[str(n)][str(offset)]=m
    return {"status":"PINNED_LONG_MARCAP_KRX_OVERLAP_AND_SCANNER_MATCH","values":values}

def run():
    plan=read(ROOT/"calendar.json");calendar=plan["calendar"];proof=set(plan["proof_days"])
    need(calendar==sorted(set(calendar)) and calendar[-1]=="2026-11-27","LONG_CALENDAR")
    for y,h in PINS.items(): need(sha((ROOT/"marcap"/f"marcap-{y}.parquet").read_bytes())==h,"LONG_PIN")
    snapshots=sorted(ROOT.glob("2026-11-*/snapshot/records.jsonl"))
    need(len(snapshots)==19,"LONG_SNAPSHOT_DAYS")
    records=[json.loads(l) for p in snapshots for l in p.read_text(encoding="utf8").splitlines()]
    need(len(records)==3775 and len({(r["trade_day"],r["code"]) for r in records})==3775,"LONG_COHORT")
    codes={r["code"] for r in records}
    raw,_=load_marcap([2025,2026],str(ROOT/"marcap"));d=normalise(raw)
    d=d[d.code.isin(codes)].copy();d["day"]=d.date.dt.strftime("%Y-%m-%d")
    # Audited sessions replace the entire source day, not only matching rows.
    d=d[~d.day.isin(proof)]
    histories={c:{} for c in codes}
    for r in d[["code","day","market","open","high","low","close"]].itertuples(index=False,name=None):
        c,day,m,*ohlc=r
        need(day not in histories[c],"LONG_DUP")
        histories[c][day]=(m,*map(float,ohlc))
    audited={}
    for day in sorted(proof):
        p=Path("output/global-preflight/private-eod")/day if day>="2026-10-12" else ROOT/"extra-eod"/day
        m=read(p/"manifest.json");b=(p/"daily.jsonl").read_bytes()
        need(sha(b)==m["data_sha256"] and m["start_day"]==day and m["end_day"]==day,"LONG_EOD_HASH")
        ls=[json.loads(l) for l in b.splitlines()]
        need(len(ls)==m["total_rows"] and len({r["code"] for r in ls})==len(ls) and all(r["trade_day"]==day for r in ls),"LONG_EOD_ROWS")
        for r in ls:
            c=r["code"]
            if c not in codes: continue
            histories[c][day]=(r["market"],*[float(r[k]) for k in ("open","high","low","close")])
            audited[(day,c)]=r["market"]
    out={};status=Counter()
    for r in records:
        day,c=r["trade_day"],r["code"];m=audited.get((day,c))
        need(m in ("KOSPI","KOSDAQ"),"LONG_DISCOVERY_EOD")
        i=calendar.index(day)
        if not all(audited.get((x,c))==m for x in calendar[i-20:i+1]):
            z={"status":"INSUFFICIENT_KRX_OVERLAP"}
        else: z=evaluate(histories[c],r["chart"],day,m,calendar)
        out[day+"|"+c]=z;status[z["status"]]+=1
    (ROOT/"direction-long.json").write_text(json.dumps({"schema":"BLUE_DIRECTION_LONG_MA_V1","rows":out,"coverage":dict(status)},allow_nan=False,separators=(",",":")),encoding="utf8")
    print("BLUE_DIRECTION_LONG_COVERAGE",json.dumps(status,sort_keys=True))

def test():
    days=[str(i) for i in range(244)];r={d:("KOSPI",100,101,99,100) for d in days}
    c={"asof":days[-1],"bars":[{"t":d,"o":100,"h":101,"l":99,"c":100,"ma112":100,"ma224":100} for d in days[-180:]]}
    need(evaluate(r,c,days[-1],"KOSPI",days)["values"]["224"]["20"]==100,"LONG_TEST")
    c["bars"][-1]["ma224"]=102;need(evaluate(r,c,days[-1],"KOSPI",days)["status"]=="SCANNER_MA_MISMATCH","LONG_TEST")
    c["bars"][-1]["ma224"]=100;r.pop(days[0]);need(evaluate(r,c,days[-1],"KOSPI",days)["status"]=="MISSING_OR_INVALID_LONG_BAR","LONG_TEST")
    print("BLUE_DIRECTION_LONG_TESTS 3")
if __name__=="__main__":
    import sys
    test() if "--test" in sys.argv else run()
