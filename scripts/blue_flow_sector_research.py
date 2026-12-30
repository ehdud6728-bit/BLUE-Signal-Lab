"""Observation-only sector aggregation for audited KRX range flow. No DB or live scoring."""
import hashlib
import json
import time
from collections import defaultdict
from research_dated_classification import normalize
from blue_flow_rank_pilot import normal_code, need

SAMPLES={"KOSPI":"005930","KOSDAQ":"086520"}
ACTORS=("institution","foreign_total")
def digest(value):
    return hashlib.sha256(json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False).encode()).hexdigest()

def integer(v):
    n=int(v)
    need(n==v and n>=0,"PRICE_VALUE_INVALID")
    return n

def collect_classification(stock,day,market,members,wait=time.sleep):
    """Requested trading date validated by benchmark in caller, then bulk/sample EOD parity."""
    stage="INDUSTRY"
    try:
        stamp=day.replace("-","")
        wait(.65)
        rows=normalize(stock.get_market_sector_classifications(stamp,market),day,market)
        need(all(normal_code(r["code"]) for r in rows),"INDUSTRY_CODE")
        stage="BULK_EOD"
        wait(.65)
        f=stock.get_market_ohlcv_by_ticker(stamp,market=market,alternative=False)
        need(f is not None and 400<=len(f)<=5000 and {"종가","거래량"}<=set(f.columns),"EOD_SCHEMA")
        price={}
        for c,r in f.iterrows():
            c=str(c)
            need(normal_code(c) and c not in price,"EOD_CODE")
            price[c]=(integer(r["종가"]),integer(r["거래량"]))
        stage="SAMPLE_EXACT_DAY"
        sample=SAMPLES[market]
        need(sample in members and sample in price,"SAMPLE_MISSING")
        wait(.65)
        one=stock.get_market_ohlcv_by_date(stamp,stamp,sample,adjusted=False)
        need(one is not None and len(one)==1 and {"종가","거래량"}<=set(one.columns),"SAMPLE_SCHEMA")
        need(one.index[0].strftime("%Y-%m-%d")==day,"SAMPLE_DATE")
        r=one.iloc[0]
        need(price[sample]==(integer(r["종가"]),integer(r["거래량"])) and price[sample][0]>0 and price[sample][1]>0,"SAMPLE_PARITY")
        stage="CLASSIFICATION_PRICE_PARITY"
        matched={r["code"]:r for r in rows if r["code"] in members and r["code"] in price}
        mismatches=sum(r["close"]!=price[c][0] for c,r in matched.items())
        # Do not hide mismatched rows by dropping them; withhold whole market.
        if mismatches:
            return {"status":"WITHHELD_PRICE_MISMATCH","stage":stage,"members":len(members),"matched":len(matched),"mismatches":mismatches}
        need(sample in matched and 5*len(matched)>=4*len(members),"CLASSIFICATION_COVERAGE")
        # Zero-volume or zero-close rows remain in denominator, not assigned to sector.
        records={c:{"industry":r["industry"] if price[c][0]>0 and price[c][1]>0 else None,
                    "name":r["name"],"industry_close":r["close"],"eod_close":price[c][0],"eod_volume":price[c][1]}
                 for c,r in sorted(matched.items())}
        return {"status":"SAMPLE_DATE_AND_MATCHED_CLOSE_PARITY","members":len(members),"matched":len(matched),
                "classified":sum(r["industry"] is not None for r in records.values()),"mismatches":0,
                "industry_source_sha256":digest(rows),"bulk_price_sha256":digest(price),"sample_code":sample,
                "sample_close":price[sample][0],"sample_volume":price[sample][1],"records":records}
    except Exception:
        return {"status":"WITHHELD_SOURCE_UNVERIFIED","stage":stage,"members":len(members)}

def actor_stats(vals,eligible):
    observed=[v for v in vals if v is not None]
    pos=[v for v in observed if v>0];neg=[v for v in observed if v<0]
    positive=sum(pos)
    return {"known":len(observed),"missing":eligible-len(observed),"positive_count":len(pos),
            "negative_count":len(neg),"zero_count":len(observed)-len(pos)-len(neg),
            "observed_net_krw":sum(observed) if observed else None,
            "observed_positive_krw":positive if observed else None,
            "observed_negative_krw":sum(neg) if observed else None,
            "top1_positive_krw":max(pos) if pos else None,
            "top1_positive_share":max(pos)/positive if positive else None,
            "scope":"COMPLETE_GROUP_STABLE_COHORT" if eligible==len(observed) else "OBSERVED_SUBSET_ONLY" if observed else "UNAVAILABLE"}

def aggregate(rows):
    """Rows cover every eligible code; null is unknown, not zero."""
    seen=set();buckets=defaultdict(list)
    for r in rows:
        c=r["code"];need(normal_code(c) and c not in seen,"DUPLICATE_OR_BAD_CODE");seen.add(c)
        need(r["industry"] is None or isinstance(r["industry"],str) and bool(r["industry"].strip()),"BAD_INDUSTRY")
        need(all(r[a] is None or type(r[a]) is int for a in ACTORS),"NON_INTEGER_FLOW")
        buckets[r["industry"]].append(r)
    out=[]
    for industry,rs in sorted(buckets.items(),key=lambda kv:(kv[0] is None,kv[0] or "")):
        n=len(rs);common=[r for r in rs if all(r[a] is not None for a in ACTORS)]
        out.append({"industry":industry,"eligible":n,
                    "institution":actor_stats([r["institution"] for r in rs],n),
                    "foreign_total":actor_stats([r["foreign_total"] for r in rs],n),
                    "both_known":len(common),"both_positive":sum(all(r[a]>0 for a in ACTORS) for r in common)})
    for a in ACTORS:
        market_positive=sum(g[a]["observed_positive_krw"] or 0 for g in out)
        for g in out:
            pos=g[a]["observed_positive_krw"]
            g[a]["market_observed_positive_share"]=pos/market_positive if pos is not None and market_positive else None
    return out

def build_market(stock,day,market,members,windows,mismatches,checked,failed,wait=time.sleep):
    if mismatches or failed or checked<=0:
        return {"market":market,"status":"WITHHELD_FLOW_PARITY","windows":[]}
    cls=collect_classification(stock,day,market,members,wait)
    if cls["status"]!="SAMPLE_DATE_AND_MATCHED_CLOSE_PARITY":
        return {"market":market,"status":cls["status"],"classification":cls,"windows":[]}
    results=[]
    for w in windows:
        rows=[{"code":c,"industry":cls["records"].get(c,{}).get("industry"),
               **{a:w["values"][a].get(c) for a in ACTORS}} for c in sorted(w["cohort"])]
        groups=aggregate(rows)
        # Reconcile denominators and observed sums with the original range maps.
        need(sum(g["eligible"] for g in groups)==len(w["cohort"]),"SECTOR_ELIGIBLE_RECONCILIATION")
        for a in ACTORS:
            need(sum(g[a]["known"] for g in groups)==len(w["values"][a]),"SECTOR_KNOWN_RECONCILIATION")
            need(sum(g[a]["observed_net_krw"] or 0 for g in groups)==sum(w["values"][a].values()),"SECTOR_NET_RECONCILIATION")
        results.append({"days":w["days"],"horizon":len(w["days"]),"eligible":len(rows),
                        "rows_sha256":digest(rows),"rows":rows,"groups":groups})
    return {"market":market,"status":"OBSERVED_RESEARCH_ONLY","classification":cls,"flow_overlap_checks":checked,"windows":results}

def test():
    def row(c,industry,a,b):
        return {"code":c,"industry":industry,"institution":a,"foreign_total":b}
    rows=[row("000001","A",100,10),row("000002","A",-90,None),row("000003","A",0,-5),
          row("000004","A",None,20),row("000005","B",None,None),row("000006",None,1,2)]
    a,b,u=aggregate(rows)
    assert a["eligible"]==4 and a["institution"]["observed_net_krw"]==10 and a["institution"]["known"]==3
    assert a["institution"]["zero_count"]==1 and a["institution"]["negative_count"]==1
    assert a["foreign_total"]["observed_net_krw"]==25 and a["foreign_total"]["top1_positive_share"]==2/3
    assert a["both_known"]==2 and a["both_positive"]==1
    assert b["institution"]["observed_net_krw"] is None and b["institution"]["scope"]=="UNAVAILABLE"
    assert u["industry"] is None and u["both_positive"]==1
    assert a["institution"]["market_observed_positive_share"]==100/101
    try: aggregate(rows+[rows[0]])
    except ValueError: pass
    else: raise AssertionError("duplicate accepted")
    assert build_market(None,"2026-12-29","KOSPI",set(),[],1,10,[])["status"]=="WITHHELD_FLOW_PARITY"
    # Real collector contract using a fake 400-row provider, no external source access.
    from datetime import date
    day="2026-12-29";sample=SAMPLES["KOSPI"];codes=[sample]+[f"{i:06d}" for i in range(1,400)]
    class Frame:
        def __init__(self,keys,records):
            self.index=keys;self.records=records;self.columns=list(records[0]);self.iloc=records
        def __len__(self):return len(self.records)
        def iterrows(self):return iter(zip(self.index,self.records))
    class Provider:
        wrong_date=False;wrong_price=False;bad_class=False
        def get_market_sector_classifications(self,stamp,market):
            return Frame(codes,[{"종목명":c,"업종명":"A" if c==sample else "미분류","종가":101 if self.bad_class and c==sample else 100} for c in codes])
        def get_market_ohlcv_by_ticker(self,stamp,market,alternative):
            assert alternative is False
            return Frame(codes,[{"종가":100,"거래량":10} for c in codes])
        def get_market_ohlcv_by_date(self,start,end,code,adjusted):
            assert start==end and adjusted is False
            return Frame([date.fromisoformat("2026-12-28" if self.wrong_date else day)],[{"종가":99 if self.wrong_price else 100,"거래량":10}])
    p=Provider();m=set(codes);w={"days":[day],"cohort":m,"values":{"institution":{sample:10},"foreign_total":{sample:20}}}
    good=build_market(p,day,"KOSPI",m,[w],0,1,[],lambda _:None)
    assert good["status"]=="OBSERVED_RESEARCH_ONLY" and good["windows"][0]["groups"][0]["both_positive"]==1
    assert good["windows"][0]["groups"][1]["eligible"]==399
    p.wrong_date=True;assert not build_market(p,day,"KOSPI",m,[w],0,1,[],lambda _:None)["windows"]
    p.wrong_date=False;p.wrong_price=True;assert not build_market(p,day,"KOSPI",m,[w],0,1,[],lambda _:None)["windows"]
    p.wrong_price=False;p.bad_class=True;assert build_market(p,day,"KOSPI",m,[w],0,1,[],lambda _:None)["status"]=="WITHHELD_PRICE_MISMATCH"
    print("BLUE_FLOW_SECTOR_RESEARCH_TESTS PASS")
if __name__=="__main__":test()
