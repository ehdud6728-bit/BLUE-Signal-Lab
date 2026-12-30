"""Independent standard-library audit of frozen-cohort outcome artifacts.
No provider access, DB, mutation, production ranking or publication.
"""
import argparse,hashlib,json,math
from collections import Counter,defaultdict
from datetime import date
from pathlib import Path

ANCHOR_SHA="f8ff7634938a398b617d7e23cce6a941f9d58ee49c981704d061ce4112eef29b"
STATES=("PRICE_PLUS_FLOW","PRICE_ONLY","FLOW_ONLY","NEITHER","UNKNOWN")
HORIZONS=(1,3,5,10,20)
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(v):return sha(json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False).encode())
def need(ok,msg):
    if not ok:raise ValueError(msg)
def med(xs):
    x=sorted(xs);n=len(x)
    return None if not n else (x[n//2] if n%2 else (x[n//2-1]+x[n//2])/2)
def avg(xs):return math.fsum(xs)/len(xs) if xs else None
def eq(x,y):
    if x is None or y is None:return x is y
    if isinstance(x,float) or isinstance(y,float):return math.isclose(x,y,rel_tol=1e-12,abs_tol=1e-9)
    return x==y
def verify_fields(expected,actual,counts):
    for k,v in expected.items():
        need(k in actual and eq(v,actual[k]),"AUDIT_FIELD_"+k)
        counts["stats_fields"]+=1

def base_stats(rows):
    valid=[r["outcome"] for r in rows if r["outcome"] is not None];v=[r["close_return_pct"] for r in valid];n=len(v)
    gross_win=math.fsum(x for x in v if x>0);gross_loss=-math.fsum(x for x in v if x<0)
    return dict(eligible=len(rows),observed=n,status_counts=dict(Counter(r["status"] for r in rows)),up=sum(x>0 for x in v),mean_pct=avg(v),median_pct=med(v),
           win_rate=sum(x>0 for x in v)/n if n else None,profit_factor=gross_win/gross_loss if gross_loss else None,
           min_pct=min(v) if n else None,max_pct=max(v) if n else None,median_relative_pp=med([x["relative_pp"] for x in valid]),
           median_max_high_pct=med([x["max_high_pct"] for x in valid]),median_min_low_pct=med([x["min_low_pct"] for x in valid]),
           median_next_open_reference_pct=med([x["next_open_reference_pct"] for x in valid]))
def extra_stats(rows):
    valid=[r for r in rows if r["outcome"] is not None];v=[r["outcome"]["close_return_pct"] for r in valid];n=len(v)
    opens=[r["outcome"]["next_open_reference_pct"] for r in valid]
    by=defaultdict(list)
    for r in valid:by[r["industry"]].append(r["outcome"]["close_return_pct"])
    named=[avg(v) for k,v in by.items() if k is not None]
    return {"named_industries_observed":len(named),"named_industries_positive_mean":sum(x>0 for x in named),
            "equal_industry_mean_pct":avg(named),"mean_excluding_top_two_pct":avg(sorted(v)[:-2]) if n>2 else None,
            "next_open_mean_pct":avg(opens),"next_open_win_rate":sum(x>0 for x in opens)/n if n else None,
            "terminal_loss_at_least_5pct":sum(x<=-5 for x in v),"intraperiod_low_at_least_5pct":sum(r["outcome"]["min_low_pct"]<=-5 for r in valid)}
def reconstruct(anchor_row,series,h,market_return,mature):
    if not mature:return None,"IMMATURE"
    close,volume=anchor_row[2:4];tail=series[:h]
    if close<=0 or volume<=0:return None,"ANCHOR_NO_TRADE"
    if None in tail:return None,"MISSING_PRICE"
    if any(min(x)<=0 for x in tail):return None,"NO_TRADE_OR_INVALID"
    prev=[close]+[x[3] for x in tail]
    if any(abs(y-x)*1000>305*x for x,y in zip(prev,prev[1:])):return None,"RAW_DISCONTINUITY"
    final=tail[-1][3];entry=tail[0][0];hi=max(x[1] for x in tail);lo=min(x[2] for x in tail)
    ret=(final-close)*100/close
    return {"close_return_pct":ret,"relative_pp":ret-market_return,"max_high_pct":(hi-close)*100/close,
            "min_low_pct":(lo-close)*100/close,"next_open_reference_pct":(final-entry)*100/entry},"OBSERVED"

def audit(anchor,report,anchor_sha,source_sha):
    need(anchor_sha==ANCHOR_SHA==report["anchor_sha256"] and anchor["day"]==report["anchor_day"]=="2026-12-29","ANCHOR_ID")
    need(anchor["schema"]=="BLUE_SECTOR_OUTCOME_ANCHOR_V1" and report["schema"]=="BLUE_SECTOR_OUTCOME_FOLLOWUP_V1","SCHEMA")
    days=report["observed_days"];need(1<=len(days)<=21 and days==sorted(set(days)) and days[0]==anchor["day"] and all(date.fromisoformat(d).isoformat()==d for d in days) and days[-1]<=report["requested_cutoff"],"DAY_SEQUENCE")
    need({m["market"] for m in anchor["markets"]}=={m["market"] for m in report["markets"]}=={"KOSPI","KOSDAQ"} and len(report["markets"])==len(anchor["markets"])==2,"MARKETS")
    counts=Counter();markets=[]
    for m in report["markets"]:
        market=m["market"];need(m["status"]=="OBSERVED_RESEARCH_ONLY","MARKET_WITHHELD_"+market)
        b=next(x for x in anchor["markets"] if x["market"]==market);need(digest(b["rows"])==b["rows_sha256"],"ANCHOR_ROWS_HASH")
        by={x[0]:x for x in b["rows"]};need(len(by)==len(b["rows"]),"ANCHOR_DUPLICATE")
        buckets=defaultdict(list)
        for x in by.values():buckets[x[1]].append(x)
        need(len(m["anchor_groups"])==len(buckets) and set(g["industry"] for g in m["anchor_groups"])==set(buckets),"GROUP_SET")
        labels={}
        for g in m["anchor_groups"]:
            rs=buckets[g["industry"]];common=[x for x in rs if None not in x[4:7]]
            i=sum(x[4] for x in common) if common else None;f=sum(x[5] for x in common) if common else None;rel=med([x[6] for x in common])
            state="UNKNOWN"
            if g["industry"] is not None and len(common)>=10 and 5*len(common)>=4*len(rs):
                state={ (True,True):"PRICE_PLUS_FLOW",(True,False):"PRICE_ONLY",(False,True):"FLOW_ONLY",(False,False):"NEITHER"}[(rel>0,i>0 and f>0)]
            need(g["state"]==state and g["eligible"]==len(rs) and g["common_known"]==len(common) and eq(g["common_relative_median_pp"],rel) and g["common_institution_krw"]==i and g["common_foreign_krw"]==f,"ANCHOR_GROUP")
            for x in rs:labels[x[0]]=state if None not in x[4:7] else "UNKNOWN"
            counts["anchor_groups"]+=1
        idx=m["index"];need(list(idx)==days and all(math.isfinite(v) and v>0 for v in idx.values()),"INDEX")
        need(set(m["prices"])==set(days[1:]) and [x["day"] for x in m["source_meta"]]==days[1:],"PRICE_DAY_SET")
        for meta in m["source_meta"]:
            prices=m["prices"][meta["day"]];need(meta["anchor_rows"]==len(prices) and len(prices)<=meta["rows"] and digest(prices)==meta["anchor_sha256"] and set(prices)<=set(by),"PRICE_SUBSET")
            for o,h,l,c,v in prices.values():
                need(all(type(x) is int and x>=0 for x in (o,h,l,c,v)) and (v==0 or min(o,h,l,c)>0 and l<=min(o,c)<=max(o,c)<=h),"OHLC")
            if len(prices)==meta["rows"]:
                need(digest(prices)==meta["sha256"],"PRICE_FULL_HASH");counts["full_hash"]+=1
            else:counts["subset_hash"]+=1
        need([w["horizon"] for w in m["horizons"]]==list(HORIZONS),"HORIZONS")
        summaries=[]
        for w in m["horizons"]:
            h=w["horizon"];mature=len(days)>h;market_ret=100*(idx[days[h]]-idx[days[0]])/idx[days[0]] if mature else None
            need(w["status"]==("MATURE_DATE_OBSERVED" if mature else "IMMATURE") and w["end_day"]==(days[h] if mature else None) and eq(w["market_return_pct"],market_ret),"HORIZON_STATUS")
            rows=w["rows"];need(len(rows)==len(by) and {x["code"] for x in rows}==set(by) and digest(rows)==w["rows_sha256"],"OUTCOME_ROWS")
            for x in rows:
                ar=by[x["code"]];need(x["industry"]==ar[1] and x["state"]==labels[x["code"]],"OUTCOME_IDENTITY")
                series=[m["prices"][d].get(x["code"]) for d in days[1:]]
                result,status=reconstruct(ar,series,h,market_ret,mature)
                need(x["status"]==status,"OUTCOME_STATUS")
                if result is None:need(x["outcome"] is None,"UNEXPECTED_OUTCOME")
                else:
                    need(set(x["outcome"])==set(result) and all(eq(x["outcome"][k],v) for k,v in result.items()),"OUTCOME_ARITHMETIC")
                    counts["price_fields"]+=len(result)
                counts["rows"]+=1;counts[status]+=1
            need([g["state"] for g in w["states"]]==list(STATES) and len(w["industries"])==len(buckets) and {g["industry"] for g in w["industries"]}==set(buckets),"SUMMARY_KEYS")
            state_summ=[]
            for key,summary_key in [("state","states"),("industry","industries")]:
                for g in w[summary_key]:
                    rs=[x for x in rows if x[key]==g[key]]
                    v=base_stats(rs);verify_fields(v,g,counts)
                    if key=="state":state_summ.append({"state":g["state"],**v,**extra_stats(rs)})
            summaries.append({"horizon":h,"status":w["status"],"end_day":w["end_day"],"market_return_pct":market_ret,"states":state_summ})
        markets.append({"market":market,"horizons":summaries})
    return {"schema":"BLUE_SECTOR_OUTCOME_AUDIT_V1","anchor_sha256":anchor_sha,"source_sha256":source_sha,"anchor_day":anchor["day"],"observed_days":days,"counts":dict(counts),"markets":markets,
        "limits":["same KRX source, not independent vendor","subset source hash not full cross-section where anchor subset","single-date clustered observational cohorts; no causal or prospective signal validation","equal-industry mean excludes unnamed group; top-two and -5% counts descriptive sensitivity not exit rules","D0 close and hypothetical next open only; no costs or confirmed fills"]}

def test():
    row=["000001","A",100,10,1,2,1.]
    assert reconstruct(row,[[101,105,99,103,10]],1,1.,True)[0]["close_return_pct"]==3
    assert reconstruct(row,[[101,105,99,103,10]],3,None,False)[1]=="IMMATURE"
    assert reconstruct(row,[None],1,1.,True)[1]=="MISSING_PRICE"
    assert reconstruct(row,[[100,201,100,201,10]],1,1.,True)[1]=="RAW_DISCONTINUITY"
    y,_=reconstruct(row,[[101,105,99,103,10]],1,1.,True)
    rows=[{"outcome":y,"status":"OBSERVED","industry":"A"},{"outcome":None,"status":"MISSING_PRICE","industry":"A"}]
    assert base_stats(rows)["eligible"]==2 and base_stats(rows)["observed"]==1 and base_stats(rows)["profit_factor"] is None
    assert extra_stats(rows)["equal_industry_mean_pct"]==3 and extra_stats(rows)["mean_excluding_top_two_pct"] is None
    try:verify_fields({"median_pct":2},{"median_pct":3},Counter())
    except ValueError:pass
    else:raise AssertionError("bad stats accepted")
    print("BLUE_SECTOR_OUTCOME_AUDIT_TEST PASS")

def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true");p.add_argument("--anchor",default="research/data/sector-outcome-20261229.json");p.add_argument("--input",default="output/sector-outcome-followup.json");p.add_argument("--output",default="output/sector-outcome-audit.json");a=p.parse_args()
    if a.test:test();return
    ab=Path(a.anchor).read_bytes();rb=Path(a.input).read_bytes()
    out=audit(json.loads(ab),json.loads(rb),sha(ab),sha(rb));b=json.dumps(out,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False).encode()
    target=Path(a.output);target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(b)
    print("BLUE_SECTOR_OUTCOME_AUDIT",json.dumps({"sha256":sha(b),"source_sha256":sha(rb),"counts":out["counts"]},ensure_ascii=False))
if __name__=="__main__":main()
