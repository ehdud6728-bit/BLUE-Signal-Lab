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
def exact_series(stock,code,start,end,calendar):
    f=stock.get_market_trading_value_by_date(start.replace("-",""),end.replace("-",""),code,detail=False)
    need(f is not None and not f.empty and f.index.is_unique and {"기관합계","기타법인","개인","외국인합계"}<=set(f.columns),"FLOW_DATE_COLUMNS")
    out={}
    for dt,r in f.iterrows():
        day=dt.strftime("%Y-%m-%d")
        need(day in calendar and start<=day<=end and day not in out,"FLOW_DATE_PARITY")
        v={a:integer(r[b]) for a,b in (("institution","기관합계"),("corporation","기타법인"),("individual","개인"),("foreign_total","외국인합계"))}
        need(sum(v.values())==0,"FLOW_DATE_BALANCE")
        out[day]=v
    return out

def check_overlap(bulk,exact):
    known=[a for a in ("foreign_total","institution","individual","corporation") if a in bulk]
    need(all(bulk[a]==exact[a] for a in known),"FLOW_DATE_VALUE_PARITY")
    return known

def merge_partial(tables,eligible):
    rows={}
    coverage={a:len(set(v)&eligible) for a,v in tables.items()}
    # Original per-market 90% gate retained for core individually verified actors.
    usable={a for a in ("foreign","institution","individual") if coverage[a]>=.9*len(eligible)}
    for c in sorted(eligible):
        raw={a:t[c] for a,t in tables.items() if c in t}
        if len(raw)==5: need(sum(raw.values())==0,"FLOW_BALANCE")
        v={a:raw[a] for a in ("institution","individual") if a in raw and a in usable}
        if "foreign" in usable and "foreign" in raw and "other_foreign" in raw:
            v["foreign_total"]=raw["foreign"]+raw["other_foreign"]
        if "corporation" in raw:v["corporation"]=raw["corporation"]
        if v: rows[c]=v
    return rows,coverage

def fetch_day(stock,day,eligible):
    date=day.replace("-","");tables={};eligible=set(eligible)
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
    rows,coverage=merge_partial(tables,eligible)
    need(bool(rows),"FLOW_NO_USABLE_ACTORS")
    common=set.intersection(eligible,*(set(x) for x in tables.values()))
    incomplete=sorted(eligible-common)
    complete=sorted(common)
    # Deterministic complete and sparse records, not selected by outcomes.
    samples=list(dict.fromkeys(([complete[len(complete)//2]] if complete else [])+([incomplete[len(incomplete)//2]] if incomplete else [])))
    checked=Counter()
    for c in samples:
        exact=exact_series(stock,c,day,day,[day])
        need(day in exact,"FLOW_DATE_PARITY")
        v=exact[day]
        for a in check_overlap(rows.get(c,{}),v): checked[a]+=1
        rows[c]=v
        time.sleep(.65)
    for a in ("foreign_total","institution","individual","corporation"):
        if not checked[a]:
            # No separate endpoint agreement for this actor: only exact-series rows are retained.
            for c in list(rows):
                if c not in samples:rows[c].pop(a,None)
    return rows,{"day":day,"status":"VERIFIED_PARTIAL_SAME_PROVIDER","eligible":len(eligible),"matched":len(common),"per_actor_returned":coverage,"crosscheck_counts":dict(checked),"verified_actor_counts":{a:sum(a in v for v in rows.values()) for a in ("foreign_total","institution","individual")},"digest":hashlib.sha256(json.dumps(rows,sort_keys=True,separators=(",",":")).encode()).hexdigest(),"checks":["buy_minus_sell","five_actor_net_zero_when_complete","exact_date_ticker_series","missing_not_zero"]}

def fill_missing(stock,plan,days,limit=200,prior=False):
    calendar=plan["calendar"];needed={};universe={d:set(codes) for d,codes in plan["universe"].items()}
    for e in plan["events"]:
        i=calendar.index(e["day"]);c=e["code"]
        for d in calendar[max(0,i-(20 if prior else 19)):i+1]:
            if c not in universe.get(d,set()):continue
            v=days.get(d,{}).get(c,{})
            if not all(a in v for a in ("foreign_total","institution","individual")):needed.setdefault(c,set()).add(d)
    candidates=sorted(needed,key=lambda c:(-len(needed[c]),c))
    proof={"candidates":len(candidates),"attempted":0,"verified_series":0,"added_values":0,"conflicts":0,"failures":0,"limit":limit}
    failures=0
    for c in candidates[:limit]:
        if failures>=3:break
        proof["attempted"]+=1
        try:
            # All requested sessions are exact KRX dates; never pad a missing date.
            first,last=min(needed[c]),max(needed[c])
            exact=exact_series(stock,c,first,last,calendar)
            for d,v in exact.items():check_overlap(days.get(d,{}).get(c,{}),v)
            for d in needed[c]:
                if d not in exact:continue
                v=days.setdefault(d,{}).setdefault(c,{})
                for a,x in exact[d].items():
                    if a not in v:proof["added_values"]+=1
                    v[a]=x
            proof["verified_series"]+=1;failures=0
        except Exception as e:
            proof["failures"]+=1;failures+=1
            if str(e)=="FLOW_DATE_VALUE_PARITY":
                proof["conflicts"]+=1
                # Quarantine the conflicting series, including existing bulk values.
                for d in calendar:
                    if first<=d<=last:days.get(d,{}).pop(c,None)
        time.sleep(.65)
    return proof

def features(event,calendar,days):
    out={};i=calendar.index(event["day"]); code=event["code"]; amounts=event.get("amounts")
    for actor in ("foreign_total","institution","individual"):
        def get(d):
            r=days.get(d,{}).get(code)
            if r is None: return None
            return r.get(actor) if actor!="foreign_total" or "foreign_total" in r else (r["foreign"]+r["other_foreign"] if "foreign" in r and "other_foreign" in r else None)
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
def prior_flow_features(event,calendar,days):
    """Strictly D-1 and earlier. Do not include discovery session in any feature."""
    i=calendar.index(event["day"]);code=event["code"];out={}
    for actor in ("foreign_total","institution","individual"):
        def window(n,offset=1):
            end=i-offset+1
            if end-n<0:return None
            vals=[days.get(d,{}).get(code,{}).get(actor) for d in calendar[end-n:end]]
            return vals if len(vals)==n and all(v is not None for v in vals) else None
        for n in (1,3,5,10,20):
            vals=window(n)
            out[f"prior_flow_{actor}_{n}_direction"]=categorical(sign(sum(vals)) if vals is not None else "UNKNOWN")
            if n>1:
                out[f"prior_flow_{actor}_{n}_positive_days"]=categorical(str(sum(x>0 for x in vals)) if vals is not None else "UNKNOWN")
        a,b=window(5,6),window(5)
        prefix=f"prior_flow_{actor}_"
        out[prefix+"two_5day_transition"]=categorical(sign(sum(a))+">"+sign(sum(b)) if a is not None and b is not None else "UNKNOWN")
        out[prefix+"selling_eases"]=categorical("YES" if sum(a)<sum(b)<0 else "NO") if a is not None and b is not None else categorical("UNKNOWN")
        out[prefix+"buy_turn"]=categorical("YES" if sum(a)<0<sum(b) else "NO") if a is not None and b is not None else categorical("UNKNOWN")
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
    combined="--combined" in __import__("sys").argv
    fill=fill_missing(stock,plan,days,limit=600 if combined else 200,prior=combined) if days else {"status":"NO_VERIFIED_BULK"}
    out={e["day"]+"|"+e["code"]:features(e,calendar,days) for e in plan["events"]}
    if combined:
        for e in plan["events"]:out[e["day"]+"|"+e["code"]].update(prior_flow_features(e,calendar,days))
    feature_coverage={k:sum(v[k]["v"]!="UNKNOWN" for v in out.values()) for k in next(iter(out.values()))}
    verified_days=sum(p["status"]=="VERIFIED_PARTIAL_SAME_PROVIDER" for p in proof)
    result={"schema":"BLUE_DIRECTION_FLOW_FEATURES_V1","source_digest":plan["source_digest"],"features":out,"proof":{"provider":"KRX_VIA_PYKRX","version":version("pykrx"),"unit":"KRW","status":"PARTIAL" if days else "UNAVAILABLE","days":proof,"verified_days":verified_days,"requested_days":len(proof),"fill":fill,"feature_coverage":feature_coverage,"bins":EDGES,"note":"Missing rows remain unknown; foreign_total includes other_foreign; validation within same provider, no independent vendor; not real-time pre-close data."}}
    (ROOT/"flow-features.json").write_text(json.dumps(result,separators=(",",":"),allow_nan=False),encoding="utf8")
    print("BLUE_FLOW_COVERAGE",json.dumps({"verified":verified_days,"requested":len(proof),"fill":fill,"feature_coverage":feature_coverage}))
def test():
    cal=[str(i).zfill(2) for i in range(20)]
    rows={d:{"A":{"foreign":3,"other_foreign":1,"institution":2,"individual":-6}} for d in cal}
    e={"day":cal[-1],"code":"A","amounts":[100]*20}
    a=features(e,cal,rows)
    need(a["flow_foreign_total_20_net_vs_turnover_pct"]["raw"]==4,"FLOW_TEST")
    need(a["flow_foreign_institution_20_joint_buy"]["v"]=="YES","FLOW_TEST")
    rows.pop(cal[0]);a=features(e,cal,rows)
    need(a["flow_foreign_total_20_direction"]["v"]=="UNKNOWN" and a["flow_foreign_total_5_direction"]["v"]=="BUY","FLOW_TEST")
    t={a:{"A":0,"B":0} for a in ACTORS};t["other_foreign"].pop("B")
    partial,cov=merge_partial(t,{"A","B"})
    need(partial["A"]["foreign_total"]==0 and "foreign_total" not in partial["B"] and partial["B"]["institution"]==0,"FLOW_TEST")
    need(cov["other_foreign"]==1,"FLOW_TEST")
    try:check_overlap({"individual":1},{"individual":2});raise AssertionError("FLOW_TEST")
    except ValueError as exc:need(str(exc)=="FLOW_DATE_VALUE_PARITY","FLOW_TEST")
    rows={d:{"A":{"institution":2,"individual":-2}} for d in cal}
    a=features(e,cal,rows)
    need(a["flow_foreign_total_20_direction"]["v"]=="UNKNOWN" and a["flow_institution_20_direction"]["v"]=="BUY","FLOW_TEST")
    prev={d:{"A":{"institution":-3 if j<14 else 2}} for j,d in enumerate(cal)}
    prior=prior_flow_features(e,cal,prev)
    need(prior["prior_flow_institution_buy_turn"]["v"]=="YES","FLOW_PRIOR_TEST")
    prev[cal[-1]]={"A":{"institution":999999}}
    need(prior_flow_features(e,cal,prev)==prior,"FLOW_PRIOR_LOOKAHEAD")
    prev.pop(cal[-2])
    need(prior_flow_features(e,cal,prev)["prior_flow_institution_buy_turn"]["v"]=="UNKNOWN","FLOW_PRIOR_MISSING")
    print("BLUE_DIRECTION_FLOW_TESTS 10")
if __name__=="__main__":
    import sys
    test() if "--test" in sys.argv else run()
