"""Frozen v50 cohort, pre-signal and EOD KRX context. Research only."""
import csv, json, hashlib, math, time, sys
from collections import defaultdict
from datetime import date, timedelta, datetime, timezone
from pathlib import Path
from statistics import median
from blue_direction_flow import exact_series
from blue_krx_flow_diagnostic import shape
from blue_flow_rank_pilot import normal_code, need, ACTORS
from research_dated_classification import normalize

FROZEN_SHA="cd034ab6f0ba2bff625865d280279fd7db6e7d74632cc4b149172e25b5015e16"
ACTOR_KEYS=("institution","foreign_total")
def hash_obj(x):
    return hashlib.sha256(json.dumps(x,sort_keys=True,ensure_ascii=False,allow_nan=False).encode()).hexdigest()
def load(path):
    need(hashlib.sha256(path.read_bytes()).hexdigest()==FROZEN_SHA,"COHORT_SHA")
    rows=list(csv.DictReader(path.open()))
    need(len(rows)==202 and len({(r["date"],r["code"]) for r in rows})==202,"COHORT_ID")
    need(sum(r["target"]=="True" for r in rows)==36 and len({r["date"] for r in rows})==12,"COHORT_COUNT")
    need(all(normal_code(r["code"]) and r["market"] in ("KOSPI","KOSDAQ") for r in rows),"COHORT_CODE")
    return rows
def request(fn,*a,**kw):
    time.sleep(.65)
    return fn(*a,**kw)
def stamp(d): return d.replace("-","")
def calendar(stock,d):
    start=(date.fromisoformat(d)-timedelta(days=35)).isoformat()
    out={}
    for m,i in (("KOSPI","1001"),("KOSDAQ","2001")):
        f=request(stock.get_index_ohlcv_by_date,stamp(start),stamp(d),i)
        keys=[x.strftime("%Y-%m-%d") for x in f.index]
        need(keys==sorted(set(keys)) and keys[-1]==d and len(keys)>=7,"CALENDAR")
        vals=[float(v) for v in f["종가"]]
        need(all(math.isfinite(v) and v>0 for v in vals),"INDEX_CLOSE")
        out[m]=dict(zip(keys[-7:],vals[-7:]))
    need(list(out["KOSPI"])==list(out["KOSDAQ"]),"INDEX_MISMATCH")
    return out
def prices(stock,d,m):
    f=request(stock.get_market_ohlcv_by_ticker,stamp(d),market=m,alternative=False)
    need(400<=len(f)<=5000 and f.index.is_unique,"PRICE_SCOPE")
    out={}
    for c,r in f.iterrows():
        c=str(c); p,v=int(r["종가"]),int(r["거래량"])
        need(normal_code(c) and p==r["종가"] and v==r["거래량"] and p>=0 and v>=0,"PRICE_ROW")
        out[c]=[p,v]
    return out
def cross_flow(raw,code):
    i=raw["institution"].get(code)
    f=raw["foreign"].get(code); o=raw["other_foreign"].get(code)
    return {"institution":i,"foreign_total":None if f is None or o is None else f+o}
def parity(exact,bulk):
    return {k:("MISSING_RANGE" if bulk[k] is None else "MATCH" if exact[k]==bulk[k] else "MISMATCH") for k in ACTOR_KEYS}
def rank(raw,code,eligible):
    value=cross_flow(raw,code)
    out={}
    for k in ACTOR_KEYS:
        vals=[cross_flow(raw,c)[k] for c in eligible]
        known=[v for v in vals if v is not None]
        v=value[k]
        out[k]={"known":len(known),"eligible":len(eligible),"observed_positive_rank":1+sum(x>v for x in known) if v is not None and v>0 and code in eligible else None}
    return out
def sector_context(code,industry,p0,p1):
    name=industry.get(code)
    peers=[c for c,v in industry.items() if c!=code and name is not None and v==name]
    moves=[100*(p1[c][0]/p0[c][0]-1) for c in peers if c in p0 and c in p1 and min(*p0[c],*p1[c])>0]
    return {"industry":name,"peers":len(peers),"observed":len(moves),"peer_median_raw_pct":median(moves) if len(moves)>=5 and len(moves)>=.8*len(peers) else None}
def capture(stock,rows):
    report=[]; audits=[]
    days=sorted({r["date"] for r in rows})
    for d in days:
        subset=[r for r in rows if r["date"]==d]
        try: idx=calendar(stock,d); dates=list(idx["KOSPI"]); prior=dates[1:-1]
        except Exception as e:
            report.extend(dict(r,status="CALENDAR_UNAVAILABLE") for r in subset);continue
        for m in sorted({r["market"] for r in subset}):
            group=[r for r in subset if r["market"]==m]
            try:
                p0,p1,p2=[prices(stock,k,m) for k in (dates[0],dates[-2],d)]
                # Independent endpoint check of dated prices, predetermined by code.
                sample=sorted(c for c in p0.keys()&p1.keys()&p2.keys() if all(min(p[c])>0 for p in (p0,p1,p2)))[0]
                f=request(stock.get_market_ohlcv_by_date,stamp(dates[0]),stamp(d),sample,adjusted=False)
                exact={t.strftime("%Y-%m-%d"):[int(r["종가"]),int(r["거래량"])] for t,r in f.iterrows()}
                need(all(exact.get(k)==p[sample] for k,p in ((dates[0],p0),(dates[-2],p1),(d,p2))),"PRICE_SAMPLE_MISMATCH")
            except Exception:
                report.extend(dict(r,status="PRICE_SOURCE_UNVERIFIED") for r in group);continue
            industry={}; classifications=[]; classification_status="UNVERIFIED"
            try:
                classifications=normalize(request(stock.get_market_sector_classifications,stamp(dates[-2]),m),dates[-2],m)
                matched=[r for r in classifications if r["code"] in p1]
                need(len(matched)>=.8*len(p1) and all(r["close"]==p1[r["code"]][0] for r in matched),"CLASSIFICATION_PRICE_PARITY")
                industry={r["code"]:r["industry"] for r in matched if min(p1[r["code"]])>0}
                classification_status="MATCHED_CLOSE_PARITY"
            except Exception:
                pass
            raws={}; fstats={}
            for k,a in ACTORS.items():
                try: raw,s=shape(request(stock.get_market_net_purchases_of_equities,stamp(prior[0]),stamp(prior[-1]),m,a))
                except Exception: raw,s={},"UNAVAILABLE"
                if not all(normal_code(c) for c in raw): raw,s={},"CODE_INVALID"
                raws[k]=raw;fstats[k]={"status":s,"count":len(raw),"sha256":hash_obj(raw)}
            # Eligibility by both endpoint membership; intervening membership is not verified.
            eligible=p0.keys()&p1.keys()
            audits.append({"date":d,"market":m,"calendar":dates,"index":idx[m],"price_hashes":[hash_obj(p) for p in (p0,p1,p2)],"classification_hash":hash_obj(classifications),"classification_status":classification_status,"price_sample":sample,"flow_range":fstats})
            for r in group:
                c=r["code"]; row=dict(r,status="CONTEXT_PARTIAL",market_prior5_pct=100*(idx[m][dates[-2]]/idx[m][dates[0]]-1),market_d0_pct=100*(idx[m][d]/idx[m][dates[-2]]-1),sector=sector_context(c,industry,p0,p1))
                row["archive_close_parity"]=c in p2 and p2[c][0]==float(r["close"]) and p2[c][1]>0
                try:
                    series=request(exact_series,stock,c,prior[0],d,set(prior+[d]))
                    need(set(series)==set(prior+[d]),"FLOW_CALENDAR_MISSING")
                    totals={k:sum(series[t][k] for t in prior) for k in ACTOR_KEYS}
                    checks=parity(totals,cross_flow(raws,c))
                    row.update(prior5_net_krw=totals,d0_net_krw={k:series[d][k] for k in ACTOR_KEYS},range_parity=checks,rank=rank(raws,c,eligible))
                    if row["archive_close_parity"] and all(v=="MATCH" for v in checks.values()) and row["sector"]["peer_median_raw_pct"] is not None:row["status"]="SOURCE_ENDPOINT_PARITY"
                    elif "MISMATCH" in checks.values():row["status"]="FLOW_MISMATCH"
                except Exception: row["flow_status"]="EXACT_FLOW_UNAVAILABLE"
                report.append(row)
        print("V51_DAY",d,"rows",len(subset),"processed",len(report),flush=True)
    need(len(report)==len(rows),"REPORT_COUNT")
    return {"schema":"BLUE_V51_CONTEXT_V1","generated_utc":datetime.now(timezone.utc).isoformat(),"frozen_sha":FROZEN_SHA,"audits":audits,"rows":report,"limitations":["KRX via pykrx 1.2.9; endpoint parity not independent vendor verification","prior 5 completed sessions separated from D0 post-close","industry prior-date classification; endpoint membership only; raw-price peers may include corporate actions","observed ranks not exhaustive and not trading recommendations","no outcomes, no DB writes"]}
def test():
    rows=load(Path(__file__).with_name("blue_v51_cohort.csv"))
    assert len(rows)==202
    assert cross_flow({"institution":{"a":2},"foreign":{"a":3},"other_foreign":{}},"a")=={"institution":2,"foreign_total":None}
    assert parity({"institution":2,"foreign_total":3},{"institution":2,"foreign_total":None})=={"institution":"MATCH","foreign_total":"MISSING_RANGE"}
    assert sector_context("a",{"a":"x","b":"x"},{"b":[1,1]},{"b":[2,1]})["peer_median_raw_pct"] is None
    print("V51_LOCAL_TEST_PASS")
if __name__=="__main__":
    if "--test" in sys.argv: test()
    else:
        from pykrx import stock
        rows=load(Path(__file__).with_name("blue_v51_cohort.csv"))
        result=capture(stock,rows)
        out=Path("output/v51-context.json");out.parent.mkdir(exist_ok=True);out.write_text(json.dumps(result,ensure_ascii=False,allow_nan=False))
        print("V51_CONTEXT",len(result["rows"]),"parity",sum(r["status"]=="SOURCE_ENDPOINT_PARITY" for r in result["rows"]),hashlib.sha256(out.read_bytes()).hexdigest())
