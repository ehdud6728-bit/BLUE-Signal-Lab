"""Read-only same-period price context for previously audited sector flow.
No post-signal outcomes, database, trading signal or production publication.
"""
import argparse
import hashlib
import json
import math
import time
from collections import defaultdict,Counter
from datetime import date,datetime,timedelta,timezone
from pathlib import Path
from statistics import median,mean
from blue_sector_flow_export import export
from blue_flow_sector_research import integer,digest,SAMPLES
from blue_flow_rank_pilot import normal_code,need

ACTORS=("institution","foreign_total")
INDEX={"KOSPI":"1001","KOSDAQ":"2001"}
def positive_float(v):
    v=float(v);need(math.isfinite(v) and v>0,"INDEX_VALUE_INVALID");return v

def exact_index_days(stock,flow_days,wait=time.sleep):
    end=date.fromisoformat(flow_days[-1]);start=end-timedelta(days=30)
    result={}
    for market,code in INDEX.items():
        wait(.65)
        f=stock.get_index_ohlcv_by_date(start.strftime("%Y%m%d"),end.strftime("%Y%m%d"),code)
        need(f is not None and "종가" in f.columns and len(f)>=6,"INDEX_UNAVAILABLE")
        keys=[d.strftime("%Y-%m-%d") for d in f.index]
        need(keys==sorted(set(keys)) and keys[-1]==end.isoformat() and all(start.isoformat()<=d<=end.isoformat() for d in keys),"INDEX_DATE_INVALID")
        need(keys[-5:]==flow_days,"FLOW_DATE_MISMATCH")
        result[market]=dict(zip(keys[-6:],[positive_float(x) for x in list(f["종가"])[-6:]]))
    need(list(result["KOSPI"])==list(result["KOSDAQ"]),"INDEX_CALENDAR_MISMATCH")
    return result

def bulk_rows(frame):
    need(frame is not None and 400<=len(frame)<=5000 and {"종가","거래량","거래대금"}<=set(frame.columns),"BULK_PRICE_SCHEMA")
    rows={}
    for c,r in frame.iterrows():
        c=str(c);need(normal_code(c) and c not in rows,"BULK_PRICE_CODE")
        p,v,a=(integer(r[k]) for k in ("종가","거래량","거래대금"))
        need((v==0 and a==0) or (v>0 and p>0 and a>0),"BULK_PRICE_INVALID")
        rows[c]=[p,v,a]
    return rows

def collect_prices(stock,market,days,classification,wait=time.sleep):
    """Recheck D0 ticker closes and volumes, then exact sample across all six dates."""
    sample=SAMPLES[market];prices={};meta=[]
    for d in days:
        wait(.65)
        data=bulk_rows(stock.get_market_ohlcv_by_ticker(d.replace("-",""),market=market,alternative=False))
        need(sample in data,"BULK_SAMPLE_MISSING")
        prices[d]=data;meta.append({"day":d,"rows":len(data),"sha256":digest(data)})
    now=prices[days[-1]]
    need(all(c in now and now[c][:2]==[r["eod_close"],r["eod_volume"]] for c,r in classification.items()),"FROZEN_D0_PRICE_MISMATCH")
    wait(.65)
    f=stock.get_market_ohlcv_by_date(days[0].replace("-",""),days[-1].replace("-",""),sample,adjusted=False)
    need(f is not None and {"종가","거래량"}<=set(f.columns) and [d.strftime("%Y-%m-%d") for d in f.index]==days,"SAMPLE_PRICE_DATES")
    for d,(_,r) in zip(days,f.iterrows()):
        need(prices[d][sample][:2]==[integer(r["종가"]),integer(r["거래량"])] and prices[d][sample][0]>0 and prices[d][sample][1]>0,"SAMPLE_PRICE_PARITY")
    # Only target-day cohort stored for reproducibility; full source digests retained.
    compact={d:{c:prices[d][c] for c in sorted(classification) if c in prices[d]} for d in days}
    return compact,meta

def path_metrics(path,h,benchmark):
    tail=path[-(h+1):]
    if any(x is None for x in tail):return None,"MISSING_PRICE"
    if any(x[0]<=0 or x[1]<=0 or x[2]<=0 for x in tail):return None,"NO_TRADE_OR_INVALID"
    # Quarantine extreme raw close discontinuities; NOT full corporate action verification.
    if any(abs(b[0]/a[0]-1)>.305 for a,b in zip(tail,tail[1:])):return None,"RAW_PRICE_DISCONTINUITY"
    r=(tail[-1][0]/tail[0][0]-1)*100
    relative=r-benchmark
    return {"return_pct":r,"relative_pp":relative},"OK"

def stats(rows):
    p=[r for r in rows if r["price"] is not None]
    returns=[r["price"]["return_pct"] for r in p];rel=[r["price"]["relative_pp"] for r in p]
    return {"eligible":len(rows),"price_known":len(p),"missing_price":len(rows)-len(p),
            "mean_return_pct":mean(returns) if returns else None,"median_return_pct":median(returns) if returns else None,
            "median_relative_pp":median(rel) if rel else None,"up":sum(x>0 for x in returns),"outperform":sum(x>0 for x in rel),
            "min_return_pct":min(returns) if returns else None,"max_return_pct":max(returns) if returns else None,
            "amount_ratio_known":sum(r["amount_ratio_d0_prev5"] is not None for r in rows),
            "median_amount_ratio_d0_prev5":median(a) if (a:=[r["amount_ratio_d0_prev5"] for r in rows if r["amount_ratio_d0_prev5"] is not None]) else None}

def build_windows(market_source,prices,index):
    days=list(index);out=[]
    for w in market_source["windows"]:
        h=w["horizon"];need(h in (1,3,5) and w["days"]==days[-h:],"WINDOW_DATE_MISMATCH")
        start=days[-h-1];end=days[-1];benchmark=(index[end]/index[start]-1)*100
        rows=[]
        for row in w["rows"]:
            c=row["code"];path=[prices[d].get(c) for d in days]
            price,reason=path_metrics(path,h,benchmark)
            ratio=None
            # D0 amount divided by preceding 5-session mean, independent of horizon.
            if all(x is not None and x[0]>0 and x[1]>0 and x[2]>0 for x in path) and all(abs(b[0]/a[0]-1)<=.305 for a,b in zip(path,path[1:])):
                ratio=path[-1][2]*5/sum(x[2] for x in path[:-1])
            rows.append({**row,"price":price,"price_status":reason,"amount_ratio_d0_prev5":ratio})
        groups=defaultdict(list)
        for row in rows:groups[row["industry"]].append(row)
        summaries=[]
        for industry,rs in sorted(groups.items(),key=lambda kv:(kv[0] is None,kv[0] or "")):
            all_stats=stats(rs);actors={}
            for actor in ACTORS:
                paired=[r for r in rs if r[actor] is not None and r["price"] is not None]
                actors[actor]={"paired":len(paired),"flow_known":sum(r[actor] is not None for r in rs),
                    "paired_net_krw":sum(r[actor] for r in paired) if paired else None,
                    "buy":stats([r for r in paired if r[actor]>0]),"sell":stats([r for r in paired if r[actor]<0]),"zero":stats([r for r in paired if r[actor]==0]),
                    "buy_outperform":sum(r[actor]>0 and r["price"]["relative_pp"]>0 for r in paired)}
            joint=[r for r in rs if r["price"] is not None and all(r[a] is not None for a in ACTORS)]
            summaries.append({"industry":industry,"price":all_stats,"actors":actors,"both_known_price":len(joint),
                              "both_positive":stats([r for r in joint if all(r[a]>0 for a in ACTORS)]),
                              "price_missing_reasons":dict(Counter(r["price_status"] for r in rs if r["price"] is None))})
        need(sum(g["price"]["eligible"] for g in summaries)==w["eligible"],"PRICE_ELIGIBLE_RECONCILIATION")
        out.append({"horizon":h,"start_price_day":start,"end_day":end,"flow_days":w["days"],"market_return_pct":benchmark,
                    "rows_sha256":digest(rows),"rows":rows,"groups":summaries})
    return out

def capture(stock,source,wait=time.sleep):
    indices=exact_index_days(stock,source["days"],wait);markets=[]
    for m in source["markets"]:
        market=m["market"];index=indices[market];days=list(index)
        try:
            prices,meta=collect_prices(stock,market,days,m["classification"]["records"],wait)
            windows=build_windows(m,prices,index)
            markets.append({"market":market,"status":"OBSERVED_PRICE_FLOW_CONTEXT_ONLY","price_source":meta,"index":index,
                            "price_rows_sha256":digest(prices),"price_rows":prices,"windows":windows})
        except Exception as exc:
            # Known gate failures may be shown without provider response/auth details.
            code=str(exc) if isinstance(exc,ValueError) and str(exc) in {"BULK_PRICE_SCHEMA","BULK_PRICE_CODE","BULK_PRICE_INVALID","BULK_SAMPLE_MISSING","FROZEN_D0_PRICE_MISMATCH","SAMPLE_PRICE_DATES","SAMPLE_PRICE_PARITY","PRICE_VALUE_INVALID","WINDOW_DATE_MISMATCH","PRICE_ELIGIBLE_RECONCILIATION"} else "SOURCE_OR_PARSE_FAILURE"
            markets.append({"market":market,"status":"WITHHELD_PRICE_UNVERIFIED","reason":code,"windows":[]})
    return {"schema":"BLUE_SECTOR_FLOW_PRICE_CONTEXT_V1","source":"KRX_VIA_PYKRX_1_2_9","target_day":source["target_day"],
            "flow_days":source["days"],"price_days":list(indices["KOSPI"]),"observed_at_utc":datetime.now(timezone.utc).isoformat(),"markets":markets,
            "limits":["same-period descriptive context, not lead-lag or future-return validation","raw unadjusted closes; >30.5% daily move quarantined, corporate action status not verified",
                      "target-day industry labels only, not historical constituent series or market themes","actor flow missing is null; price-flow paired comparison uses intersection only",
                      "sample-date/price checks same provider, not independent vendor","amount ratio D0 vs previous five sessions is not a signal or fill model","no database or production publication"]}

def test():
    days=["2026-12-21","2026-12-22","2026-12-23","2026-12-24","2026-12-28","2026-12-29"]
    a,b,c="005930","000002","000003";p={d:{a:[100+i,10,1000+i*100],b:[100-i,10,1000],c:[100,0,0]} for i,d in enumerate(days)}
    rows=[{"code":a,"industry":"A","institution":5,"foreign_total":None},{"code":b,"industry":"A","institution":-5,"foreign_total":0},{"code":c,"industry":None,"institution":1,"foreign_total":2}]
    idx={d:100 for d in days};m={"windows":[{"horizon":h,"days":days[-h:],"eligible":3,"rows":rows} for h in (1,3,5)]}
    result=build_windows(m,p,idx);g=result[-1]["groups"][0]
    assert g["price"]["eligible"]==2 and g["price"]["price_known"]==2 and g["price"]["up"]==1 and g["price"]["outperform"]==1
    assert g["actors"]["institution"]["paired"]==2 and g["actors"]["institution"]["buy"]["price_known"]==1
    assert g["actors"]["foreign_total"]["paired"]==1 and g["actors"]["foreign_total"]["zero"]["price_known"]==1
    assert result[-1]["groups"][1]["price_missing_reasons"]=={"NO_TRADE_OR_INVALID":1}
    assert abs(result[-1]["rows"][0]["price"]["return_pct"]-5)<1e-8
    assert result[-1]["rows"][0]["amount_ratio_d0_prev5"]==1.25
    assert path_metrics([[100,1,100],[200,1,200]],1,0)[1]=="RAW_PRICE_DISCONTINUITY"
    assert path_metrics([None,[100,1,100]],1,0)[1]=="MISSING_PRICE"
    # Fake full-sized data tests frozen D0 mismatch and exact sample date/amount validity.
    codes=[a]+[f"{i:06d}" for i in range(1,400)]
    class Frame:
        def __init__(self,keys,records):self.index=keys;self.records=records;self.columns=list(records[0])
        def __len__(self):return len(self.records)
        def __getitem__(self,k):return [r[k] for r in self.records]
        def iterrows(self):return iter(zip(self.index,self.records))
    class Provider:
        wrong_day=False;wrong_value=False
        def get_index_ohlcv_by_date(self,start,end,code):return Frame([date.fromisoformat(d) for d in days],[{"종가":100} for d in days])
        def get_market_ohlcv_by_ticker(self,stamp,market,alternative):return Frame(codes,[{"종가":100,"거래량":10,"거래대금":1000} for _ in codes])
        def get_market_ohlcv_by_date(self,start,end,code,adjusted):
            return Frame([date.fromisoformat(d) for d in (days[:-1] if self.wrong_day else days)],[{"종가":101 if self.wrong_value else 100,"거래량":10} for _ in (days[:-1] if self.wrong_day else days)])
    provider=Provider();assert list(exact_index_days(provider,days[-5:],lambda _:None)["KOSPI"])==days
    cls={a:{"eod_close":100,"eod_volume":10}};assert len(collect_prices(provider,"KOSPI",days,cls,lambda _:None)[0])==6
    for wrong_day,wrong_value,close in [(True,False,100),(False,True,100),(False,False,99)]:
        provider.wrong_day=wrong_day;provider.wrong_value=wrong_value
        try:collect_prices(provider,"KOSPI",days,{a:{"eod_close":close,"eod_volume":10}},lambda _:None)
        except ValueError:pass
        else:raise AssertionError("invalid source accepted")
    print("BLUE_SECTOR_FLOW_PRICE_TESTS PASS")

def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true");p.add_argument("--sector");p.add_argument("--range");p.add_argument("--run-id",type=int);p.add_argument("--sector-sha");p.add_argument("--range-sha");p.add_argument("--output",default="output/sector-flow-price.json");a=p.parse_args()
    if a.test:test();return
    receipt=export(a.sector,a.range,a.run_id,a.sector_sha,a.range_sha)
    source=json.loads(Path(a.sector).read_bytes())
    need(receipt["day"]==source["target_day"],"SOURCE_DAY")
    from pykrx import stock
    result=capture(stock,source);result["flow_run"]=a.run_id;result["sector_sha256"]=a.sector_sha;result["range_sha256"]=a.range_sha
    out=Path(a.output);out.parent.mkdir(parents=True,exist_ok=True);raw=json.dumps(result,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False).encode()
    out.write_bytes(raw)
    print("BLUE_SECTOR_FLOW_PRICE",json.dumps({"sha256":hashlib.sha256(raw).hexdigest(),"target_day":source["target_day"],"markets":[{"market":m["market"],"status":m["status"],"reason":m.get("reason")} for m in result["markets"]]},ensure_ascii=False))
if __name__=="__main__":main()
