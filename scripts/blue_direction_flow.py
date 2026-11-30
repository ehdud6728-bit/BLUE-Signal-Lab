"""Bounded exact-day KRX investor-flow evidence; no DB writes, no raw artifacts."""
import json
import hashlib
import math
import time
from collections import Counter
from pathlib import Path
from datetime import datetime
from importlib.metadata import version

ROOT=Path("output/direction")
ACTORS={"foreign":"외국인","institution":"기관합계","individual":"개인","corporation":"기타법인","other_foreign":"기타외국인"}
EDGES=[-10,-5,-2,0,2,5,10]
def need(ok,msg):
    if not ok: raise ValueError(msg)
def sign(v): return "BUY" if v>0 else "SELL" if v<0 else "FLAT"
def categorical(v): return {"v":v,"raw":None}
def number(v): return {"v":str(sum(v>=x for x in EDGES)),"raw":v} if v is not None else categorical("UNKNOWN")
def integer(x):
    v=int(x)
    need(math.isfinite(float(x)) and x==v and abs(v)<=2**53-1,"FLOW_NON_INTEGER")
    return v
def fetch_day(stock,day,eligible):
    date=day.replace("-",""); tables={}
    # ALL is the KRX listed-equity market selector. Verify every eligible ticker join.
    for key,actor in ACTORS.items():
        f=stock.get_market_net_purchases_of_equities(date,date,"ALL",actor)
        need(f is not None and not f.empty and f.index.is_unique and {"매도거래대금","매수거래대금","순매수거래대금"}<=set(f.columns),"FLOW_FRAME")
        d={}
        for code,sell,buy,net in zip(f.index,f["매도거래대금"],f["매수거래대금"],f["순매수거래대금"]):
            c=str(code).zfill(6)
            need(c not in d,"FLOW_DUP_TICKER")
            a,b,v=integer(sell),integer(buy),integer(net)
            need(a>=0 and b>=0 and b-a==v,"FLOW_NET_ARITHMETIC")
            d[c]=v
        tables[key]=d
        time.sleep(.65)
    common=set(eligible).intersection(*(set(x) for x in tables.values()))
    need(len(common)>=.9*len(eligible),"FLOW_COVERAGE")
    # Total net purchase of the five mutually exclusive KRX investor groups is zero.
    rows={c:{a:tables[a][c] for a in ACTORS} for c in sorted(common)}
    need(all(sum(v.values())==0 for v in rows.values()),"FLOW_BALANCE")
    # Cross-check one deterministic stock using the separate date-series endpoint.
    # Same KRX source, not independent provider evidence.
    c=sorted(common)[len(common)//2]
    f=stock.get_market_trading_value_by_date(date,date,c,detail=False)
    need(f is not None and len(f)==1 and f.index[0].strftime("%Y-%m-%d")==day,"FLOW_DATE_PARITY")
    need({"기관합계","기타법인","개인","외국인합계"}<=set(f.columns),"FLOW_DATE_COLUMNS")
    v=rows[c]; r=f.iloc[0]
    need(integer(r["기관합계"])==v["institution"] and integer(r["기타법인"])==v["corporation"] and integer(r["개인"])==v["individual"] and integer(r["외국인합계"])==v["foreign"]+v["other_foreign"],"FLOW_DATE_VALUE_PARITY")
    return rows,{"day":day,"status":"VERIFIED_SAME_PROVIDER","eligible":len(eligible),"matched":len(rows),"digest":hashlib.sha256(json.dumps(rows,sort_keys=True,separators=(",",":")).encode()).hexdigest(),"checks":["buy_minus_sell","five_actor_net_zero","exact_date_ticker_series"]}
def features(event,calendar,days):
    out={};i=calendar.index(event["day"]); code=event["code"]; amounts=event.get("amounts")
    for actor in ("foreign_total","institution","individual"):
        def get(d):
            r=days.get(d,{}).get(code)
            if r is None: return None
            return r["foreign"]+r["other_foreign"] if actor=="foreign_total" else r[actor]
        for n in (1,3,5,10,20):
            ds=calendar[max(0,i-n+1):i+1]; vals=[get(d) for d in ds]
            known=len(vals)==n and all(v is not None for v in vals)
            total=sum(vals) if known else None
            out[f"flow_{actor}_{n}_direction"]=categorical(sign(total) if known else "UNKNOWN")
            denom=sum(amounts[-n:]) if amounts and len(amounts)==20 else None
            out[f"flow_{actor}_{n}_net_vs_turnover_pct"]=number(100*total/denom if known and denom and denom>0 else None)
            if n>1:
                out[f"flow_{actor}_{n}_positive_days"]=categorical(str(sum(v>0 for v in vals)) if known else "UNKNOWN")
        prior=calendar[max(0,i-5):i];before=[get(d) for d in prior];now=get(event["day"])
        out[f"flow_{actor}_turn_to_buy"]=categorical("YES" if now>0 and sum(before)<0 else "NO") if now is not None and len(before)==5 and all(v is not None for v in before) else categorical("UNKNOWN")
    for n in (1,3,5,10,20):
        a=out[f"flow_foreign_total_{n}_direction"]["v"];b=out[f"flow_institution_{n}_direction"]["v"]
        out[f"flow_foreign_institution_{n}_joint_buy"]=categorical("UNKNOWN" if "UNKNOWN" in (a,b) else "YES" if a==b=="BUY" else "NO")
    return out
def run():
    from pykrx import stock
    plan=json.loads((ROOT/"flow-plan.json").read_text(encoding="utf8"))
    need(plan["schema"]=="BLUE_DIRECTION_FLOW_PLAN_V1" and len(plan["events"])==3775 and len(plan["calendar"])==40,"FLOW_PLAN")
    calendar=plan["calendar"]; max_day=max(e["day"] for e in plan["events"]); days={};proof=[];failures=0
    need(calendar==sorted(set(calendar)) and max_day=="2026-11-26","FLOW_CALENDAR")
    for d in [d for d in calendar if d<=max_day]:
        if failures>=3:
            proof.append({"day":d,"status":"NOT_ATTEMPTED_PROVIDER_STALLED"});continue
        try:
            rows,p=fetch_day(stock,d,plan["universe"][d]);days[d]=rows;proof.append(p);failures=0
        except Exception as e:
            # Do not print network errors, credentials, ticker-level data or raw responses.
            msg=str(e);reason=msg if msg.startswith("FLOW_") and msg.replace("_","").isalnum() else "FLOW_PROVIDER_UNAVAILABLE"
            proof.append({"day":d,"status":"UNKNOWN","reason":reason});failures+=1
            time.sleep(2)
        print("BLUE_FLOW_DAY",d,proof[-1]["status"],flush=True)
    out={e["day"]+"|"+e["code"]:features(e,calendar,days) for e in plan["events"]}
    result={"schema":"BLUE_DIRECTION_FLOW_FEATURES_V1","source_digest":plan["source_digest"],"features":out,"proof":{"provider":"KRX_VIA_PYKRX","version":version("pykrx"),"unit":"KRW","status":"FULL" if len(days)==len(proof) else "PARTIAL" if days else "UNAVAILABLE","days":proof,"verified_days":len(days),"requested_days":len(proof),"bins":EDGES,"note":"Missing rows remain unknown; foreign_total includes other_foreign; validation within same provider, no independent vendor; not real-time pre-close data."}}
    (ROOT/"flow-features.json").write_text(json.dumps(result,separators=(",",":"),allow_nan=False),encoding="utf8")
    print("BLUE_FLOW_COVERAGE",json.dumps({"verified":len(days),"requested":len(proof)}))
def test():
    cal=[str(i).zfill(2) for i in range(20)]
    rows={d:{"A":{"foreign":3,"other_foreign":1,"institution":2,"individual":-6}} for d in cal}
    e={"day":cal[-1],"code":"A","amounts":[100]*20}
    a=features(e,cal,rows)
    need(a["flow_foreign_total_20_net_vs_turnover_pct"]["raw"]==4,"FLOW_TEST")
    need(a["flow_foreign_institution_20_joint_buy"]["v"]=="YES","FLOW_TEST")
    rows.pop(cal[0]);a=features(e,cal,rows)
    need(a["flow_foreign_total_20_direction"]["v"]=="UNKNOWN" and a["flow_foreign_total_5_direction"]["v"]=="BUY","FLOW_TEST")
    print("BLUE_DIRECTION_FLOW_TESTS 3")
if __name__=="__main__":
    import sys
    test() if "--test" in sys.argv else run()
