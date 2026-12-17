"""Read-only within-pattern feature discovery. Existing recommendation authority unchanged."""
import argparse
import hashlib
import json
import math
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean, median, pstdev
from pattern_performance_audited import candle
from pattern_performance_doji_lower_wick import audit_source, exact_calendar, contiguous, need

HORIZONS = (1, 2, 3, 5, 10, 20)
QUANTILES = (0.2, 0.5, 0.8)
MIN_N, MIN_DAYS, MIN_STOCKS = 30, 5, 10
TOP_PER_DIRECTION = 10

def pct(a, b):
    return 100 * (a / b - 1)

def features(b, history):
    """Only signal-day and prior exact-session bars. Missing history stays absent."""
    o, h, l, c = (b[k] for k in ("open", "high", "low", "close"))
    span = h-l
    f = {"range_pct":100*span/c}
    if span:
        f.update(body_ratio=abs(c-o)/span, lower_wick_ratio=(min(o,c)-l)/span,
                 upper_wick_ratio=(h-max(o,c))/span, close_position=(c-l)/span)
    def prior(n):
        p=history[-n:]
        return p if len(p)==n and contiguous([*p,b]) else None
    p=prior(1)
    if p:
        f.update(prior_day_return=pct(c,p[-1]["close"]), open_gap=pct(o,p[-1]["close"]))
    for n in (3,5,10,20):
        p=prior(n)
        if not p: continue
        closes=[v["close"] for v in p]
        f[f"prior_return_{n}"]=pct(closes[-1],p[0]["open"])
        f[f"ma_distance_{n}"]=pct(c,mean(closes[1:]+[c]))
        if n in (5,20):
            amounts=[v.get("amount") for v in p]
            a=b.get("amount")
            if all(type(v) is int and v>=0 for v in [*amounts,a]) and sum(amounts)>0:
                f[f"amount_ratio_{n}"]=a*n/sum(amounts)
            average_range=mean(v["high"]-v["low"] for v in p)
            if average_range>0: f[f"range_ratio_{n}"]=span/average_range
    p=prior(21)
    if p:
        tr=[max(v["high"]-v["low"],abs(v["high"]-a["close"]),abs(v["low"]-a["close"])) for a,v in zip(p,p[1:])]
        atr=mean(tr)
        if atr>0:
            f["range_atr20"]=span/atr
            f["lower_wick_atr20"]=(min(o,c)-l)/atr
            f["upper_wick_atr20"]=(h-max(o,c))/atr
        closes=[v["close"] for v in p[-19:]]+[c]
        f["bb20_width_pct"]=400*pstdev(closes)/mean(closes)
    p=prior(25)
    if p:
        old=[v["close"] for v in p[-24:-4]]
        # D-5 20-day window; not the shifted production BB signal.
        f["bb20_width_change_5pp"]=f["bb20_width_pct"]-400*pstdev(old)/mean(old)
        f["ma20_slope_5pct"]=pct(mean([v["close"] for v in p[-19:]]+[c]),mean(old))
    return {k:v for k,v in f.items() if math.isfinite(v)}

def outcome(b,path):
    if not path or not contiguous([b,*path]): return None
    c=b["close"]; end=path[-1]["close"]
    return (pct(end,c),pct(end,path[0]["open"]),max(0,max(pct(v["high"],c) for v in path)),
            min(0,min(pct(v["low"],c) for v in path)),end>c)

def summarize(rows):
    n=len(rows)
    if not n: return dict(n=0,dates=0,stocks=0,up_pct=None,mean_pct=None,median_pct=None,median_mae_pct=None,median_mfe_pct=None,next_open_median_pct=None,payoff_ratio=None)
    vals=[r[2][0] for r in rows]
    wins=[v for v in vals if v>0]; losses=[v for v in vals if v<0]
    return dict(n=n,dates=len({r[0] for r in rows}),stocks=len({r[1] for r in rows}),
        up_pct=100*sum(r[2][4] for r in rows)/n,mean_pct=mean(vals),median_pct=median(vals),
        median_mae_pct=median(r[2][3] for r in rows),median_mfe_pct=median(r[2][2] for r in rows),
        next_open_median_pct=median(r[2][1] for r in rows),
        payoff_ratio=mean(wins)/abs(mean(losses)) if wins and losses else None)

def enough(s):
    return s["n"]>=MIN_N and s["dates"]>=MIN_DAYS and s["stocks"]>=MIN_STOCKS

def cutpoints(values):
    v=sorted(values)
    return sorted(set(v[int((len(v)-1)*q)] for q in QUANTILES if v and v[0]<v[int((len(v)-1)*q)]<=v[-1]))

def partition(rows,feature,t,op):
    a=[]; b=[]; missing=0
    for row in rows:
        v=row[3].get(feature)
        if v is None: missing+=1; continue
        (a if (v<t if op=="LT" else v>=t) else b).append(row)
    need(len(a)+len(b)+missing==len(rows),"PARTITION")
    return a,b,missing

def contrast(rows,feature,t,op):
    a,b,missing=partition(rows,feature,t,op)
    sa,sb=summarize(a),summarize(b)
    by=[defaultdict(list),defaultdict(list)]
    for groups,rs in zip(by,(a,b)):
        for d,c,p,f in rs: groups[d].append(p[0])
    common=sorted(set(by[0])&set(by[1]))
    delta=sa["up_pct"]-sb["up_pct"] if a and b else None
    dd=mean(mean(by[0][d])-mean(by[1][d]) for d in common) if common else None
    return dict(group=sa,control=sb,unknown_feature=missing,up_delta_pp=delta,
                common_dates=len(common),same_date_mean_delta_pct=dd)

def direction(c):
    a,b=c["group"],c["control"]
    if not enough(a) or not enough(b) or c["common_dates"]<MIN_DAYS: return None
    if a["up_pct"]>=70 and a["median_pct"]>0 and a["mean_pct"]>0 and c["up_delta_pp"]>=10 and c["same_date_mean_delta_pct"]>0: return "UPSIDE"
    if a["up_pct"]<=40 and a["median_pct"]<0 and a["mean_pct"]<0 and c["up_delta_pp"]<=-10 and c["same_date_mean_delta_pct"]<0: return "DOWNSIDE"
    return None

def analyze(source,sessions=60,calendar=None,calendar_proof=None):
    stored,_,bars,_,aud=audit_source(source)
    if calendar is None: calendar,calendar_proof=exact_calendar(stored)
    days=list(calendar)
    need(days==sorted(set(days)) and days[0]==stored[0] and days[-1]==stored[-1] and set(stored)<=set(days),"CALENDAR_MISMATCH")
    idx={d:i for i,d in enumerate(days)}
    selected=days[-sessions:]; start=idx[selected[0]]; split=start+len(selected)*7//10
    audit_set=set(aud)
    need(len(selected)>=60,"WINDOW_TOO_SHORT")
    groups=defaultdict(list)
    for s in source["signals"]:
        d,c=s["day"],s["code"]; i=idx[d]
        if i<start: continue
        b=bars[d,c]
        f=features(b,[bars.get((x,c)) for x in days[max(0,i-25):i]])
        shape=candle(b)
        for name in s["names"]:
            groups[name,shape].append((i,c,b,f))
    coverage=Counter(); rows=[]
    for h in HORIZONS:
        ranked=defaultdict(list)
        for (name,shape),events in sorted(groups.items()):
            train=[]; hold=[]; inputs=defaultdict(list)
            for i,c,b,f in events:
                if i<split and i+h>=split:
                    coverage[h,"embargo"]+=1; continue
                if i+h>=len(days):
                    coverage[h,"pending"]+=1;continue
                if i<split:
                    for k,v in f.items(): inputs[k].append(v)
                p=outcome(b,[bars.get((d,c)) for d in days[i+1:i+h+1]])
                if p is None:
                    coverage[h,"missing_or_discontinuous_path"]+=1;continue
                (train if i<split else hold).append((days[i],c,p,f))
                coverage[h,"train" if i<split else "holdout"]+=1
            for k,vals in sorted(inputs.items()):
                for t in cutpoints(vals):
                    # Complementary groups are deliberately counted as separate directional hypotheses.
                    for op in ("LT","GE"):
                        coverage[h,"tested_hypotheses"]+=1
                        tr=contrast(train,k,t,op)
                        dr=direction(tr)
                        if not dr: continue
                        coverage[h,"training_candidates"]+=1
                        ranked[dr].append(dict(pattern=name,shape=shape,feature=k,threshold=t,operator=op,horizon=h,direction=dr,train=tr,
                                               hold_rows=hold))
        for dr,candidates in sorted(ranked.items()):
            candidates.sort(key=lambda r:(-abs(r["train"]["up_delta_pp"]),-r["train"]["group"]["n"],r["pattern"],r["shape"],r["feature"],r["threshold"],r["operator"]))
            # Selection is frozen using only training data before holdout scoring.
            for r in candidates[:TOP_PER_DIRECTION]:
                hold=r.pop("hold_rows"); ho=contrast(hold,r["feature"],r["threshold"],r["operator"])
                sufficient=enough(ho["group"]) and enough(ho["control"]) and ho["common_dates"]>=MIN_DAYS
                r["holdout"]=ho
                missing_signal_days=[d for d in days[start:split-h]+days[split:len(days)-h] if d not in audit_set]
                r["missing_mature_signal_days"]=missing_signal_days
                r["status"]="INSUFFICIENT_HOLDOUT" if not sufficient else "COVERAGE_LIMITED" if missing_signal_days else "HOLDOUT_AGREES_EXPLORATORY" if direction(ho)==dr else "HOLDOUT_DISAGREES"
                a,_,_=partition(hold,r["feature"],r["threshold"],r["operator"])
                ordered=sorted(a,key=lambda v:(v[2][0],v[0],v[1]))
                r["examples"]=[dict(day=v[0],code=v[1],return_pct=v[2][0],mfe_pct=v[2][2],mae_pct=v[2][3],feature_value=v[3][r["feature"]]) for v in ([ordered[0],ordered[-1]] if len(ordered)>1 else ordered)]
                r["novelty"]="KNOWN_DOJI_WICK_REFERENCE" if r["shape"]=="DOJI" and r["feature"] in ("lower_wick_ratio","lower_wick_atr20") else "UNREVIEWED_FEATURE_NOT_NEW_STRATEGY"
                rows.append(r)
    return dict(schema="BLUE_AUTOMATIC_FEATURE_DISCOVERY_V1",status="RESEARCH_ONLY",asof=days[-1],split_day=days[split],
        window_start=selected[0],calendar_proof=calendar_proof,missing_eod_dates=sorted(set(selected)-set(stored)),
        unaudited_signal_dates=sorted(set(selected)-set(aud)),groups=len(groups),counts={str(h):{k:v for (hh,k),v in coverage.items() if hh==h} for h in HORIZONS},
        settings=dict(quantiles=QUANTILES,min_n=MIN_N,min_days=MIN_DAYS,min_stocks=MIN_STOCKS,top_per_direction=TOP_PER_DIRECTION),
        rows=rows,limits=["RETROSPECTIVE_ROLLING_SPLIT_NOT_BLIND_OOS","MULTIPLE_TESTS_OVERLAPPING_SIGNALS_NO_SIGNIFICANCE_CLAIM","SAME_STORED_SOURCE_VENDOR_AND_CORPORATE_ACTIONS_UNVERIFIED","FULL_EXACT_SESSION_PATH_REQUIRED; 40_PERCENT_OPEN_GAP_GUARD_NOT_CORPORATE_ACTION_PROOF","COUNTS_ARE_PATTERN_SHAPE_EVENTS_NOT_UNIQUE_STOCK_DATES","SAME_DATE_CONTROL_DESCRIPTIVE_NOT_CAUSAL","NO_COSTS_OR_ACTUAL_EXECUTION","NO_AUTOMATIC_PROMOTION"])

def self_test():
    b=dict(open=100,high=101,low=90,close=100,market="KOSPI",amount=100)
    f=features(b,[])
    assert abs(f["lower_wick_ratio"]-10/11)<1e-12 and "range_atr20" not in f
    assert "amount_ratio_5" not in features(b,[None]*5)
    assert outcome(b,[None]) is None
    assert outcome(b,[dict(b,open=140,high=141,low=139,close=140)]) is None
    assert cutpoints([1]*20)==[]
    rows=[("2026-01-01","000001",(1,1,2,-1,True),{"x":0}),("2026-01-02","000002",(-1,-1,0,-2,False),{"x":1}),("2026-01-02","000003",(0,0,0,0,False),{})]
    a,c,m=partition(rows,"x",1,"LT")
    assert len(a)==len(c)==m==1 and summarize(a)["up_pct"]==100 and summarize(c)["up_pct"]==0
    # Exact calendar gap: prior features and outcome never bridge missing observations.
    assert "prior_day_return" not in features(b,[b,None])
    assert outcome(b,[b,None,b]) is None
    # End-to-end synthetic source: 20 stocks, 60 exact dates, two DOJI subgroups.
    from datetime import date,timedelta
    days=[(date(2025,1,1)+timedelta(days=i)).isoformat() for i in range(60)]
    src=dict(format="BLUE_TURSO_EXIT_SOURCE_V1",storage="TURSO",audits_readback_verified=True,
             asof_day=days[-1],eod_days=[dict(day=d,expected=20,actual=20) for d in days],
             research_audited_dates=days,research_audited_days=len(days),bars=[],signals=[])
    for i,d in enumerate(days):
        for j in range(20):
            code=f"{j+1:06d}"; price=10000+(i*50 if j<10 else -i*50)
            low,high=(price-10,price+90) if j<10 else (price-90,price+10)
            src["bars"].append(dict(day=d,code=code,market="KOSPI",open=price,close=price,high=high,low=low,amount=100))
            src["signals"].append(dict(day=d,code=code,names=["ENV20_LOWER_TOUCH"]))
    report=analyze(src,60,days,{"provider":"SYNTHETIC_NOT_KRX"})
    assert report["split_day"]==days[42]
    found=[r for r in report["rows"] if r["horizon"]==3]
    assert found and any(r["status"]=="HOLDOUT_AGREES_EXPLORATORY" for r in found)
    # Known lower-wick relation is testable even if correlated features occupy top-10.
    raw={(v["day"],v["code"]):v for v in src["bars"]}
    rs=[]
    for d in days[42:57]:
        i=days.index(d)
        for j in range(20):
            code=f"{j+1:06d}"; b=raw[d,code]
            rs.append((d,code,outcome(b,[raw[x,code] for x in days[i+1:i+4]]),features(b,[])))
    assert direction(contrast(rs,"lower_wick_ratio",0.5,"GE"))=="DOWNSIDE"
    # Modifying only holdout prices must not alter training-selected thresholds.
    frozen=[(r["pattern"],r["shape"],r["horizon"],r["feature"],r["threshold"],r["operator"],r["direction"],r["train"]) for r in report["rows"]]
    for bar in src["bars"]:
        if bar["day"]>=days[42]:
            for k in ("open","high","low","close"): bar[k]+=100
    changed=analyze(src,60,days,{"provider":"SYNTHETIC_NOT_KRX"})
    assert frozen==[(r["pattern"],r["shape"],r["horizon"],r["feature"],r["threshold"],r["operator"],r["direction"],r["train"]) for r in changed["rows"]]
    print("BLUE_AUTOMATIC_FEATURE_DISCOVERY_SYNTHETIC_TEST_OK")

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--source",type=Path); p.add_argument("--output",type=Path)
    p.add_argument("--sessions",type=int,choices=(60,120,250),default=60); p.add_argument("--test",action="store_true")
    a=p.parse_args()
    if a.test: self_test()
    else:
        if not a.source or not a.output: p.error("--source and --output required")
        raw=a.source.read_bytes()
        report=analyze(json.loads(raw),a.sessions)
        report["source_sha256"]=hashlib.sha256(raw).hexdigest()
        need(raw==a.source.read_bytes(),"SOURCE_CHANGED")
        a.output.write_text(json.dumps(report,ensure_ascii=False,allow_nan=False,indent=2)+"\n")
        print("BLUE_AUTOMATIC_FEATURE_DISCOVERY",report["asof"],len(report["rows"]))
