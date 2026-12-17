"""Frozen 118-case ENV20 turnover downside investigation. Aggregate only, no DB access."""
import argparse
import hashlib
import json
import math
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
from statistics import mean, median
from time import sleep

from pattern_performance_audited import candle
from pattern_performance_short_execution import exact_snapshot_population, need
from pattern_performance_doji_lower_wick import contiguous, valid_bar

PATTERN="ENV20_LOWER_TOUCH|AMOUNT_20|0_5_1"
GROUP="turnover_rankings"
ASOF="2026-12-16"
H=5
N=118
INDEX={"KOSPI":"1001","KOSDAQ":"2001"}
KNOWN_SPECIAL={"001527":("2026-12-02","2026-12-10")}
# Published before signal, only the already confirmed case; no blanket delisting exclusion.

def pct(a,b):
    return 100*(a/b-1)

def band(v,edges,labels):
    if v is None:return "UNKNOWN"
    return next((label for edge,label in zip(edges,labels) if v<edge),labels[-1])

def index_band(v):
    return band(v,(-3,-1,1,3),("LT_M3","M3_M1","M1_P1","P1_P3","GE_P3"))

def relative_band(v):
    return band(v,(-5,-2,2,5),("LT_M5","M5_M2","M2_P2","P2_P5","GE_P5"))

def summary(rows):
    if not rows:return dict(n=0)
    r=[x["ret"] for x in rows]; n=len(r)
    wins=[x for x in r if x>0]; losses=[x for x in r if x<0]
    paths=[x for x in rows if x.get("mae") is not None]
    return dict(n=n,stocks=len({x["code"] for x in rows}),dates=len({x["day"] for x in rows}),
        wins=len(wins),losses=len(losses),flat=n-len(wins)-len(losses),up_pct=100*len(wins)/n,
        mean_pct=mean(r),median_pct=median(r),worst_pct=min(r),
        loss5=sum(x<=-5 for x in r),loss10=sum(x<=-10 for x in r),loss20=sum(x<=-20 for x in r),
        mean_loss_pct=mean(losses) if losses else None,
        payoff=mean(wins)/abs(mean(losses)) if wins and losses else None,
        full_path_n=len(paths),median_mae_pct=median(x["mae"] for x in paths) if paths else None,
        median_mfe_pct=median(x["mfe"] for x in paths) if paths else None)

def verify_published(rows,rec):
    s=summary(rows)
    # Separate Decimal recomputation, without reusing float percentage implementation.
    exact=sorted(Decimal(100)*(Decimal(x["end_close"])-Decimal(x["close"]))/Decimal(x["close"]) for x in rows)
    need(len(rows)==N==rec["sample_count"]==len({(x["day"],x["code"]) for x in rows}),"EXACT_COHORT_COUNT")
    need(s["wins"]==94 and s["losses"]==24 and sum(x>0 for x in exact)==94,"EXACT_DIRECTION_COUNT")
    need(abs(s["up_pct"]-rec["positive_return_probability_pct"])<=.00501,"UP_PARITY")
    med=(exact[(N-1)//2]+exact[N//2])/2
    for field,a,b in (("mean",mean(exact),rec["mean_return_pct"]),("median",med,rec["median_return_pct"]),("min",exact[0],rec["min_return_pct"]),("max",exact[-1],rec["max_return_pct"])):
        need(abs(float(a)-b)<=.000501,"PUBLISHED_"+field.upper()+"_PARITY")
    need(s["stocks"]==rec["distinct_stocks"] and s["dates"]==rec["distinct_signal_dates"],"DISTINCT_PARITY")
    return s

def load_index(start,end):
    from pykrx import stock
    from rotation_krx_members import norm
    data={}
    for market,code in INDEX.items():
        sleep(1.1)
        name=norm(stock.get_index_ticker_name(code))
        need(name in ({"코스피","코스피지수","KOSPI"} if market=="KOSPI" else {"코스닥","코스닥지수","KOSDAQ"}),"INDEX_IDENTITY")
        sleep(1.1)
        frame=stock.get_index_ohlcv(start.replace("-",""),end.replace("-",""),code)
        need("종가" in frame.columns,"INDEX_SCHEMA")
        points={}
        for d,v in frame["종가"].items():
            day=d.strftime("%Y-%m-%d"); value=float(v)
            need(start<=day<=end and day not in points and math.isfinite(value) and value>0,"INDEX_INVALID")
            points[day]=value
        need(list(points)==sorted(points) and len(points)>=30,"INDEX_COVERAGE")
        data[market]=points
    need(list(data["KOSPI"])==list(data["KOSDAQ"]),"INDEX_CALENDAR_DISAGREES")
    return data

def partition_report(rows,field):
    buckets=defaultdict(list)
    for x in rows:buckets[x.get(field,"UNKNOWN")].append(x)
    need(sum(map(len,buckets.values()))==len(rows),"PARTITION")
    return {k:summary(v) for k,v in sorted(buckets.items())}

def enrich(rows,bars,index):
    calendar=list(index["KOSPI"]); ix={d:i for i,d in enumerate(calendar)}
    for x in rows:
        day=x["day"]; code=x["code"]; market=x["market"]; end=x["end_day"]
        need(day in ix and end in ix,"INDEX_ENDPOINT_MISSING")
        p=index[market];i=ix[day];j=ix[end];b=bars[day,code]
        x["exact_d5"]=j-i==H
        x["index_post5"]=pct(p[end],p[day]) if x["exact_d5"] else None
        x["index_post_band"]=index_band(x["index_post5"])
        x["excess_post5"]=x["ret"]-x["index_post5"] if x["index_post5"] is not None else None
        x["relative_post_band"]=relative_band(x["excess_post5"])
        x["index_pre5"]=pct(p[day],p[calendar[i-5]]) if i>=5 else None
        x["index_pre_band"]=index_band(x["index_pre5"])
        prev=bars.get((calendar[i-5],code)) if i>=5 else None
        prior=[bars.get((d,code)) for d in calendar[max(0,i-5):i+1]]
        x["relative_pre5"]=pct(b["close"],prev["close"])-x["index_pre5"] if len(prior)==6 and all(v and valid_bar(v) for v in prior) and contiguous(prior) else None
        x["relative_pre_band"]=relative_band(x["relative_pre5"])
        x["shape"]=candle(b)
        x["special"]="KNOWN_LIQUIDATION" if code in KNOWN_SPECIAL and KNOWN_SPECIAL[code][0]<=day<=KNOWN_SPECIAL[code][1] else "OTHER_STATUS_UNVERIFIED"
        hist=[bars.get((d,code)) for d in calendar[max(0,i-19):i+1]]
        x["env_depth_band"]="UNKNOWN"
        if len(hist)==20 and all(v and valid_bar(v) for v in hist) and contiguous(hist):
            env=.8*mean(v["close"] for v in hist)
            x["env_depth_band"]=band(100*(env-b["low"])/env,(0,1,3),("NO_PENETRATION","LT1","1_3","GE3"))
        span=b["high"]-b["low"]
        x["wick_band"]=band((min(b["open"],b["close"])-b["low"])/span if span else None,(.3,.5,.7,.9),("LT30","30_50","50_70","70_90","GE90"))
        q=[bars.get((d,code)) for d in calendar[i:j+1]]
        x["mae"]=x["mfe"]=None
        if x["exact_d5"] and all(v and valid_bar(v) for v in q) and contiguous(q):
            x["mae"]=min(0,min(pct(v["low"],b["close"]) for v in q[1:]))
            x["mfe"]=max(0,max(pct(v["high"],b["close"]) for v in q[1:]))
        # Ex-post attribution, never a signal-day filter.
        x["loss_context"]="NOT_LOSS"
        if x["ret"]<0:
            if x["index_post5"] is None:x["loss_context"]="UNKNOWN"
            elif x["index_post5"]<0:
                x["loss_context"]="MARKET_DOWN_STOCK_UNDERPERFORMS_5PP" if x["excess_post5"]<-5 else "MARKET_DOWN_OTHER"
            else:x["loss_context"]="MARKET_FLAT_OR_UP_STOCK_DOWN"
    return rows

def analyze(source,snapshot,index_loader=load_index):
    need(snapshot["asof"]==ASOF,"FROZEN_ASOF")
    limited,days,groups,report,mismatch=exact_snapshot_population(source,snapshot)
    # Entire frozen snapshot parity is intentionally conservative; no substituted cohort.
    if mismatch:return dict(status="BLOCKED_EXACT_SNAPSHOT_PARITY",mismatches=mismatch,asof=ASOF)
    rec=next(r for r in snapshot["recommendations"] if r["group"]==GROUP and r["pattern"]==PATTERN and r["horizon_trading_days"]==H and r["tier"]=="SHORT_RECOMMENDATION")
    bars={(b["day"],b["code"]):b for b in limited["bars"]}; ix={d:i for i,d in enumerate(days)}
    rows=[]
    for code,d,pattern,close,future in groups[GROUP]:
        if pattern!=PATTERN or future.get(H) is None:continue
        day=d.isoformat();end=days[ix[day]+H]
        b=bars[day,code];z=bars[end,code]
        need(b["close"]==close and z["close"]==future[H],"ENDPOINT_PARITY")
        rows.append(dict(code=code,day=day,end_day=end,market=b["market"],close=close,end_close=z["close"],ret=pct(z["close"],close)))
    published=verify_published(rows,rec)
    # 45 calendar days warmup is sufficient for 20 preceding market sessions, no new stock DB query.
    from datetime import date,timedelta
    start=(date.fromisoformat(min(r["day"] for r in rows))-timedelta(days=45)).isoformat()
    try:
        index=index_loader(start,ASOF)
    except Exception as e:
        return dict(status="BLOCKED_INDEX_SOURCE",asof=ASOF,published=published,exception_type=type(e).__name__)
    enrich(rows,bars,index)
    exact=[r for r in rows if r["exact_d5"]]
    losses=[r for r in exact if r["ret"]<0]
    # Date-matched comparison (mean of within-date group differences), not causal inference.
    date_map=defaultdict(list)
    for r in exact:date_map[r["day"],r["market"]].append(r)
    matched=[]
    for group in date_map.values():
        a=[r["ret"] for r in group if r["relative_pre5"] is not None and r["relative_pre5"]<-5]
        b=[r["ret"] for r in group if r["relative_pre5"] is not None and r["relative_pre5"]>=-5]
        if a and b:matched.append(mean(a)-mean(b))
    fields=("market","index_pre_band","relative_pre_band","shape","wick_band","env_depth_band","special")
    return dict(schema="BLUE_ENV20_AMOUNT20_D5_DOWNSIDE_V1",status="RESEARCH_ONLY",asof=ASOF,pattern=PATTERN,
        published=published,exact_d5=summary(exact),excluded_wrong_session_offset=N-len(exact),
        signal_known={k:partition_report(exact,k) for k in fields},
        ex_post={"index_post_band":partition_report(exact,"index_post_band"),"relative_post_band":partition_report(exact,"relative_post_band"),
                 "loss_context":partition_report(losses,"loss_context")},
        same_market_date_relative_pre5=dict(matched_date_market_groups=len(matched),mean_delta_pct=mean(matched) if matched else None),
        index_proof=dict(provider="KRX_VIA_PYKRX_1_2_9",start=start,end=ASOF,dates=len(index["KOSPI"]),sha256=hashlib.sha256(json.dumps(index,sort_keys=True,separators=(",",":")).encode()).hexdigest()),
        limits=["FROZEN_IN_SAMPLE_NOT_INDEPENDENT","INDEX_CLOSE_ASSOCIATION_NOT_CAUSATION","FUTURE_INDEX_CONTEXT_NOT_ENTRY_FILTER","NO_TRADE_STATE_UNIVERSE_PROOF","NO_INDEX_ADJUSTMENT_INDEPENDENT_VENDOR_PROOF","NO_COSTS_OR_FILLS","NO_RAW_CASE_EXPORT","NO_AUTOMATIC_PROMOTION"])

def self_test():
    b=dict(day="2026-11-09",code="000001",market="KOSPI",open=100,high=110,low=90,close=100,amount=100)
    days=["2026-11-"+str(i).zfill(2) for i in range(1,16)]
    index={m:{d:100 for d in days} for m in INDEX};index["KOSPI"][days[13]]=95
    bars={(d,"000001"):dict(b,day=d) for d in days}
    row=dict(day=days[8],end_day=days[13],code="000001",market="KOSPI",ret=-12,close=100,end_close=88)
    enrich([row],bars,index)
    assert row["exact_d5"] and row["loss_context"]=="MARKET_DOWN_STOCK_UNDERPERFORMS_5PP"
    assert abs(row["excess_post5"]+7)<1e-10
    assert row["index_pre_band"]=="M1_P1"
    assert summary([row])["loss10"]==1
    row["end_day"]=days[14];enrich([row],bars,index)
    assert not row["exact_d5"] and row["index_post5"] is None
    assert partition_report([row],"index_post_band")["UNKNOWN"]["n"]==1
    print("BLUE_ENV20_AMOUNT20_DOWNSIDE_SYNTHETIC_OK")

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--source",type=Path);p.add_argument("--snapshot",type=Path);p.add_argument("--output",type=Path);p.add_argument("--test",action="store_true");a=p.parse_args()
    if a.test:self_test()
    else:
        need(a.source and a.snapshot and a.output,"ARGS")
        raw=a.source.read_bytes();snap=a.snapshot.read_bytes()
        r=analyze(json.loads(raw),json.loads(snap))
        r["source_sha256"]=hashlib.sha256(raw).hexdigest();r["snapshot_sha256"]=hashlib.sha256(snap).hexdigest()
        need(raw==a.source.read_bytes(),"SOURCE_CHANGED")
        a.output.write_text(json.dumps(r,ensure_ascii=False,allow_nan=False,indent=2)+"\n")
        print("BLUE_ENV20_AMOUNT20_DOWNSIDE",json.dumps({k:v for k,v in r.items() if k not in ("limits",)},ensure_ascii=False,allow_nan=False))
