"""Manual, read-only KRX flow ranking pilot. Never publishes a trading signal."""
import argparse
import hashlib
import json
import re
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from blue_direction_flow import exact_series
from blue_krx_flow_diagnostic import shape

MARKETS=("KOSPI","KOSDAQ")
ACTORS={"institution":"기관합계","foreign":"외국인","other_foreign":"기타외국인"}
HORIZONS=(1,3,5)
TOP=10
def need(ok,msg):
    if not ok: raise ValueError(msg)
def normal_code(c):
    return isinstance(c,str) and re.fullmatch(r"[0-9A-Z]{6}",c) is not None and c!="000000"
def calendar(stock,day):
    end=date.fromisoformat(day);start=end-timedelta(days=24)
    observed=[]
    for code in ("1001","2001"):
        f=stock.get_index_ohlcv_by_date(start.strftime("%Y%m%d"),end.strftime("%Y%m%d"),code)
        need(f is not None and not f.empty and f.index.is_unique,"BENCHMARK_UNAVAILABLE")
        days=[x.strftime("%Y-%m-%d") for x in f.index]
        need(days==sorted(set(days)) and days[-1]==day and len(days)>=5,"TARGET_DAY_NOT_CONFIRMED")
        need(all(start.isoformat()<=d<=day for d in days),"BENCHMARK_DAY_RANGE")
        observed.append(days[-5:])
        time.sleep(.65)
    need(observed[0]==observed[1],"BENCHMARK_DATE_MISMATCH")
    return observed[0]
def rank(members, daily, days, actor):
    # Cohort is membership confirmed on each of the exact observation days.
    cohort=set.intersection(*(members[d] for d in days))
    union=set.union(*(members[d] for d in days))
    known={c:sum(daily[d][actor][c] for d in days) for c in cohort if all(c in daily[d][actor] for d in days)}
    positive=sorted(((c,v) for c,v in known.items() if v>0),key=lambda x:(-x[1],x[0]))
    rows=[{"code":c,"net_krw":v,"observed_rank":1+sum(a>v for _,a in positive),"exact_check":"NOT_SAMPLED"} for c,v in positive[:TOP]]
    return {"horizon":len(days),"days":days,"actor":actor,"eligible":len(cohort),"membership_changes_excluded":len(union-cohort),
        "known":len(known),"missing":len(cohort)-len(known),"positive":len(positive),"boundary_tie":len(positive)>TOP and positive[TOP-1][1]==positive[TOP][1],
        "scope":"COMPLETE_STABLE_MEMBERSHIP" if cohort and len(known)==len(cohort) else "OBSERVED_SUBSET_ONLY" if known else "UNAVAILABLE",
        "rows":rows}
def build(dates,members,daily):
    return [rank(members,daily,dates[-h:],a) for h in HORIZONS for a in ("institution","foreign_total")]
def validate_sample(groups,days,daily,exact):
    # Reject all market ranks on a failed exact-series comparison.
    mismatch=0
    for code,series in exact.items():
        for d in days:
            for a in ("institution","foreign_total"):
                if code in daily[d][a] and (d not in series or daily[d][a][code]!=series[d][a]):
                    mismatch+=1
    for g in groups:
        for row in g["rows"]:
            if row["code"] in exact:
                series=exact[row["code"]]
                if all(d in series for d in g["days"]) and sum(series[d][g["actor"]] for d in g["days"])==row["net_krw"]:
                    row["exact_check"]="MATCH"
                else:
                    row["exact_check"]="FAILED";mismatch+=1
    if mismatch or not exact:
        for g in groups:
            g["scope"]="WITHHELD_PARITY_FAILED";g["rows"]=[]
    else:
        for g in groups:
            if g["rows"] and g["rows"][0]["exact_check"]!="MATCH":
                g["scope"]="WITHHELD_PARITY_FAILED";g["rows"]=[]
    return mismatch

def capture(stock,day):
    dates=calendar(stock,day);markets=[];bulk_calls=0;exact_calls=0
    member_by_market={m:{} for m in MARKETS}
    for d in dates:
        for m in MARKETS:
            raw=stock.get_market_ticker_list(d.replace("-",""),market=m)
            codes=set(raw)
            need(bool(codes) and len(raw)==len(codes) and all(normal_code(c) for c in codes),"MEMBERSHIP_INVALID")
            member_by_market[m][d]=codes
            time.sleep(.65)
        need(not (member_by_market["KOSPI"][d]&member_by_market["KOSDAQ"][d]),"MARKET_MEMBERSHIP_OVERLAP")
    for m in MARKETS:
        members=member_by_market[m];daily={};coverage=[]
        for d in dates:
            raw={};stat={}
            for key,actor in ACTORS.items():
                try:
                    rows,status=shape(stock.get_market_net_purchases_of_equities(d.replace("-",""),d.replace("-",""),m,actor))
                    if not all(normal_code(c) for c in rows):rows,status={},"BAD_TICKER"
                except Exception:rows,status={},"PROVIDER_OR_PARSE_FAILURE"
                bulk_calls+=1;time.sleep(.65)
                raw[key]={c:v for c,v in rows.items() if c in members[d]}
                stat[key]={"status":status,"returned":len(rows),"eligible_matched":len(raw[key])}
            daily[d]={"institution":raw["institution"],"foreign_total":{c:raw["foreign"][c]+raw["other_foreign"][c] for c in raw["foreign"].keys()&raw["other_foreign"].keys()}}
            coverage.append({"day":d,"eligible":len(members[d]),"actors":stat,"foreign_total_known":len(daily[d]["foreign_total"])})
        groups=build(dates,members,daily)
        candidates=sorted({x["code"] for g in groups for x in g["rows"][:2]})
        # Add a deterministic non-top control, not chosen on returns.
        common=set.intersection(*(members[d] for d in dates))
        control=sorted(common-set(candidates))
        if control:candidates.append(control[len(control)//2])
        exact={};failed=[]
        for c in candidates:
            try:
                series=exact_series(stock,c,dates[0],dates[-1],dates)
                need({d for d in dates if c in members[d]}<=set(series),"EXACT_SERIES_INCOMPLETE")
                exact[c]=series
            except Exception:failed.append(c)
            exact_calls+=1;time.sleep(.65)
        mismatches=validate_sample(groups,dates,daily,exact)
        if failed:
            for g in groups:g["scope"]="WITHHELD_PARITY_FAILED";g["rows"]=[]
        markets.append({"market":m,"daily_coverage":coverage,"groups":groups,"sample_count":len(candidates),"sample_complete":len(exact),"sample_failed":failed,"mismatches":mismatches})
    return {"schema":"BLUE_FLOW_RANK_PILOT_V1","source":"KRX_VIA_PYKRX_1_2_9","target_day":day,"days":dates,
        "observed_at_utc":datetime.now(timezone.utc).isoformat(),"mode":"AFTER_CLOSE_RESEARCH_ONLY","markets":markets,"bulk_calls":bulk_calls,"exact_calls":exact_calls,
        "limits":["same-provider sample parity, not independent source","market membership from provider for each date, not corporate-action verified","missing is not zero","rank only among complete observed stable members","foreign_total includes other_foreign","end-of-day flow cannot prove pre-close availability","no recommendation, no database writes"]}

def test():
    ds=["2026-12-23","2026-12-24","2026-12-28","2026-12-29","2026-12-30"]
    a,b,c="000001","000002","000003"
    members={d:{a,b,c} for d in ds};daily={d:{"institution":{a:2,b:3,c:-4},"foreign_total":{a:5,b:-1,c:6}} for d in ds}
    daily[ds[1]]["institution"].pop(b)
    g=build(ds,members,daily)
    assert g[0]["scope"]=="COMPLETE_STABLE_MEMBERSHIP" and g[0]["rows"][0]["code"]==b
    assert g[4]["scope"]=="OBSERVED_SUBSET_ONLY" and g[4]["known"]==2 and g[4]["rows"][0]["net_krw"]==10
    assert g[5]["rows"][0]["code"]==c and g[5]["rows"][0]["net_krw"]==30
    assert g[4]["missing"]==1
    members[ds[0]].remove(c)
    assert rank(members,daily,ds,"foreign_total")["membership_changes_excluded"]==1
    assert rank(members,daily,ds,"foreign_total")["eligible"]==2
    exact={a:{d:{"institution":2,"foreign_total":5} for d in ds},b:{d:{"institution":3,"foreign_total":-1} for d in ds},c:{d:{"institution":-4,"foreign_total":6} for d in ds}}
    assert validate_sample(g,ds,daily,exact)==0 and all(x["rows"][0]["exact_check"]=="MATCH" for x in g)
    exact[a][ds[0]]["institution"]=200
    assert validate_sample(g,ds,daily,exact)>0 and all(not x["rows"] for x in g)
    tied={d:{"institution":{f"{i:06d}":1 for i in range(1,12)}} for d in ds}
    tie_members={d:set(tied[d]["institution"]) for d in ds}
    tie=rank(tie_members,tied,ds,"institution")
    assert tie["boundary_tie"] and len(tie["rows"])==10 and all(r["observed_rank"]==1 for r in tie["rows"])
    assert normal_code("0091L0") and not normal_code("bad") and not normal_code("000000")
    # End-to-end provider mock (no external calls and no pandas dependency).
    class Index(list):
        @property
        def is_unique(self):return len(set(self))==len(self)
    class Frame:
        def __init__(self,keys,records):
            self.index=Index(keys);self.records=records;self.empty=not records
            self.columns=set(records[0]) if records else set()
        def __getitem__(self,k):return [r[k] for r in self.records]
        def iterrows(self):return iter(zip(self.index,self.records))
    class Provider:
        def get_index_ohlcv_by_date(self,start,end,code):
            return Frame([date.fromisoformat(d) for d in ds],[{} for d in ds])
        def get_market_ticker_list(self,stamp,market):
            return [a,b] if market=="KOSPI" else [c,"000004"]
        def get_market_net_purchases_of_equities(self,start,end,market,actor):
            codes=self.get_market_ticker_list(start,market)
            vals={"기관합계":[2,1],"외국인":[3,0],"기타외국인":[1,2]}[actor]
            return Frame(codes,[{"매도거래대금":0,"매수거래대금":v,"순매수거래대금":v} for v in vals])
        def get_market_trading_value_by_date(self,start,end,code,detail=False):
            i=0 if code in [a,c] else 1
            inst,foreign=[2,1][i],[4,2][i]
            return Frame([date.fromisoformat(d) for d in ds],[{"기관합계":inst,"기타법인":0,"개인":-inst-foreign,"외국인합계":foreign} for d in ds])
    sleep=time.sleep
    try:
        time.sleep=lambda _:None
        result=capture(Provider(),ds[-1])
        assert result["bulk_calls"]==30 and result["exact_calls"]==4
        assert all(m["mismatches"]==0 and all(g["scope"]=="COMPLETE_STABLE_MEMBERSHIP" for g in m["groups"]) for m in result["markets"])
        assert result["markets"][0]["groups"][5]["rows"][0]["net_krw"]==20
        try:calendar(Provider(),"2026-12-27")
        except ValueError:pass
        else:raise AssertionError("non-trading day accepted")
    finally:time.sleep=sleep
    print("BLUE_FLOW_RANK_PILOT_TESTS PASS")
def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true");p.add_argument("--day");p.add_argument("--out",default="output/flow-rank-pilot.json");args=p.parse_args()
    if args.test:test();return
    need(args.day and re.fullmatch(r"20\d{2}-\d{2}-\d{2}",args.day),"TARGET_DAY_REQUIRED")
    target=date.fromisoformat(args.day)
    kst=datetime.now(timezone(timedelta(hours=9)))
    need(target<kst.date() or target==kst.date() and kst.hour>=18,"AFTER_CLOSE_ONLY")
    from pykrx import stock
    result=capture(stock,args.day)
    out=Path(args.out);out.parent.mkdir(parents=True,exist_ok=True)
    raw=json.dumps(result,ensure_ascii=False,sort_keys=True,indent=2)
    out.write_text(raw,encoding="utf-8")
    print("BLUE_FLOW_RANK_PILOT",json.dumps({"target_day":args.day,"sha256":hashlib.sha256(raw.encode()).hexdigest(),"bulk_calls":result["bulk_calls"],"exact_calls":result["exact_calls"],"markets":[{"market":m["market"],"samples":m["sample_complete"],"mismatches":m["mismatches"],"groups":[{k:g[k] for k in ("actor","horizon","eligible","known","scope")} for g in m["groups"]]} for m in result["markets"]]},ensure_ascii=False))
if __name__=="__main__":main()
