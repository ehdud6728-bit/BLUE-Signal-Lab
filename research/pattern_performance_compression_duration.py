"""Video hypothesis: does prior duration of compression add information to existing ENV20 signals?
Read-only, no alternative signals, no strategy tuning, no production changes.
"""
import argparse, hashlib, json, logging, math
from collections import Counter, defaultdict
from contextlib import redirect_stdout, redirect_stderr
from datetime import date, timedelta
from decimal import Decimal
from io import StringIO
from pathlib import Path
from statistics import mean, pstdev
from time import sleep
from pattern_performance_env20_amount20_downside import (
    ASOF, GROUP, PATTERN, verify_published, load_index, summary)
from pattern_performance_short_execution import exact_snapshot_population, contiguous, valid, need

SNAPSHOT_SHA = "02adc26b48fae6e134cf613e602c91ba1c4dbd7eea2af5dce581c49634776242"
CUTOFF = "2026-11-09"
HISTORY = 41  # D-40..D0; width states only through D-1; at least 15 observable comparisons
CAP = 15

def width_terms(c):
    n=len(c); s=sum(c)
    need(n==20 and s>0,"WIDTH_INPUT")
    v=n*sum(x*x for x in c)-s*s
    # 4sigma / mean. Independent floating calculation checks integer variance formula.
    w=4*math.sqrt(v)/s
    need(abs(w-4*pstdev(c)/mean(c))<1e-10,"WIDTH_PARITY")
    return v,s*s,w

def duration(history, market):
    if len(history)!=HISTORY or not contiguous(history,market):
        return None
    # No D0 width change; signal may itself be a volatility spike.
    c=[b["close"] for b in history[:-1]]
    widths=[width_terms(c[j-20:j]) for j in range(20,len(c)+1)]
    # Compare squared positive normalized widths exactly, no floating boundary ambiguity.
    states=[a[0]*b[1]<b[0]*a[1] for a,b in zip(widths[5:],widths[:-5])]
    streak=0
    for s in reversed(states[-CAP:]):
        if not s: break
        streak+=1
    # Independent run-length calculation (last false index in the same capped window).
    window=states[-CAP:]
    need(streak==len(window)-1-max((i for i,v in enumerate(window) if not v),default=-1),"STREAK_PARITY")
    ratio=widths[-1][2]/widths[-6][2] if widths[-6][2]>0 else None
    return dict(streak=streak,group="NONE" if streak==0 else "SHORT_1_4" if streak<5 else "LONG_5_PLUS",
                right_censored=streak==CAP,ratio=ratio,
                intensity="STRONG" if ratio is not None and ratio<.8 else "MODEST" if ratio is not None and ratio<1 else "NOT_CONTRACTING")

def endpoint(path,d,c,m,end):
    need(len(path)==6 and contiguous(path,m),"INVALID_PATH")
    a,z=path[0]["close"],path[-1]["close"]
    r=Decimal(100)*(Decimal(z)-Decimal(a))/Decimal(a)
    need(abs(float(r)-100*(z/a-1))<1e-9 and (r<=-10)==(10*z<=9*a),"RETURN_PARITY")
    return dict(day=d,code=c,market=m,end_day=end,close=a,end_close=z,ret=float(r),
        mae=min(0,min(100*(b["low"]/a-1) for b in path[1:])),
        mfe=max(0,max(100*(b["high"]/a-1) for b in path[1:])))

def select(source,snapshot,cal):
    need(source["format"]=="BLUE_TURSO_EXIT_SOURCE_V1" and source["audits_readback_verified"] is True,"SOURCE_AUDIT")
    days=[x["day"] for x in source["eod_days"]]
    need(days==sorted(set(days)) and all(x["expected"]==x["actual"] for x in source["eod_days"]),"DAY_AUDIT")
    audited=set(source["research_audited_dates"])
    bars={(b["day"],b["code"]):b for b in source["bars"]}
    day_set=set(days)
    need(len(bars)==len(source["bars"]) and all(d in day_set for d,_ in bars),"BAR_IDENTITY")
    ci={d:i for i,d in enumerate(cal)}; di={d:i for i,d in enumerate(days)}
    need(len(ci)==len(cal) and cal==sorted(cal),"CALENDAR")
    _,snap_days,groups,_,mismatch=exact_snapshot_population(source,snapshot)
    need(not mismatch,"SNAPSHOT_PARITY")
    rec=next(r for r in snapshot["recommendations"] if r["group"]==GROUP and r["pattern"]==PATTERN and r["horizon_trading_days"]==5 and r["tier"]=="SHORT_RECOMMENDATION")
    frozen=[]
    for c,dt,p,price,future in groups[GROUP]:
        if p!=PATTERN or future.get(5) is None:continue
        d=dt.isoformat(); i=ci[d]; e=snap_days[snap_days.index(d)+5]
        need(cal[i+5]==e,"FROZEN_IS_NOT_EXACT_KRX_D5")
        row=endpoint([bars.get((t,c)) for t in cal[i:i+6]],d,c,bars[d,c]["market"],e)
        need(row["close"]==price and row["end_close"]==future[5],"FROZEN_ENDPOINT")
        frozen.append(row)
    verify_published(frozen,rec)
    need(len(frozen)==118 and summary(frozen)["loss10"]==12,"FROZEN_TAIL")
    counts=Counter();seen=set();early=[]
    for s in source["signals"]:
        d,c=s["day"],s["code"]; k=d,c
        need(k not in seen and d in audited and k in bars,"SIGNAL_IDENTITY");seen.add(k)
        if d>=CUTOFF or "ENV20_LOWER_TOUCH" not in s["names"]:continue
        counts["precutoff_signal"]+=1
        need(d in ci,"SIGNAL_CALENDAR")
        i,j=ci[d],di[d]
        if i+5>=len(cal) or cal[i+5]>=CUTOFF:
            counts["crosses_cutoff"]+=1;continue
        if i<20 or j<20 or cal[i-20:i]!=days[j-20:j]:
            counts["amount_calendar_missing"]+=1;continue
        am=[bars.get((t,c),{}).get("amount") for t in cal[i-20:i]]
        amount=bars[k].get("amount")
        if not all(type(x) is int and x>=0 for x in [amount,*am]) or sum(am)<=0:
            counts["amount_missing"]+=1;continue
        total=sum(am); in_band=total<=40*amount and 20*amount<total
        need(in_band==(.5<=amount*20/total<1),"AMOUNT_PARITY")
        if not in_band:counts["other_amount_band"]+=1;continue
        counts["target_band"]+=1
        path=[bars.get((t,c)) for t in cal[i:i+6]]
        m=bars[k]["market"]
        if not contiguous(path,m):
            counts["path_missing_or_discontinuous"]+=1;continue
        early.append(endpoint(path,d,c,m,cal[i+5]))
    need(len(early)==counts["target_band"]-counts["path_missing_or_discontinuous"],"COHORT_PARTITION")
    return frozen,early,dict(counts),bars

def attach(rows,bars,cal,loader=None):
    ci={d:i for i,d in enumerate(cal)}; work=defaultdict(list); counts=Counter()
    for r in rows:
        i=ci[r["day"]]; dates=cal[max(0,i-HISTORY+1):i+1]
        r["feature"]=duration([bars.get((d,r["code"])) for d in dates],r["market"])
        if r["feature"] is None:work[r["code"]].append(r)
    counts["initial_missing"]=sum(map(len,work.values()))
    if loader is None:
        from pykrx import stock
        def loader(code,start,end):
            sleep(1.2)
            with redirect_stdout(StringIO()),redirect_stderr(StringIO()):
                old=logging.root.manager.disable;logging.disable(logging.CRITICAL)
                try:frame=stock.get_market_ohlcv_by_date(start.replace("-",""),end.replace("-",""),code,adjusted=False)
                finally:logging.disable(old)
            columns=dict(open="시가",high="고가",low="저가",close="종가")
            need(set(columns.values())<=set(frame.columns),"OHLC_SCHEMA")
            result={}
            for stamp,row in frame.iterrows():
                d=stamp.strftime("%Y-%m-%d")
                need(start<=d<=end and d not in result,"KRX_DATE")
                v={k:int(row[name]) for k,name in columns.items()}
                need(all(v[k]==row[name] for k,name in columns.items()),"KRX_NONINTEGER")
                result[d]=v
            return result
    failures=0
    for c,group in sorted(work.items()):
        if failures>=10:counts["skipped_after_failures"]+=len(group);continue
        start=min(cal[max(0,ci[r["day"]]-HISTORY+1)] for r in group);end=max(r["day"] for r in group)
        try:
            got=loader(c,start,end);need(bool(got),"KRX_EMPTY")
            failures=0; counts["requests_ok"]+=1
        except Exception:
            failures+=1;counts["requests_failed"]+=1;counts["request_failed_events"]+=len(group);continue
        for r in group:
            i=ci[r["day"]]; dates=cal[max(0,i-HISTORY+1):i+1];m=r["market"]
            if len(dates)!=HISTORY or any(d not in got for d in dates):
                counts["incomplete_krx"]+=1;continue
            common=[d for d in dates if (d,c) in bars]
            if len(common)<21 or any(not valid(bars[d,c],m) or any(got[d][k]!=bars[d,c][k] for k in ("open","high","low","close")) for d in common):
                counts["overlap_mismatch_or_short"]+=1;continue
            f=duration([dict(got[d],market=m) for d in dates],m)
            if f is None:counts["invalid_recovered_path"]+=1;continue
            r["feature"]=f; counts["recovered"]+=1
    counts["remaining_unknown"]=sum(r["feature"] is None for r in rows)
    need(counts["initial_missing"]==counts["remaining_unknown"]+counts["recovered"],"RECOVERY_PARTITION")
    return dict(counts)

def report(rows):
    groups={k:[] for k in ("NONE","SHORT_1_4","LONG_5_PLUS","UNKNOWN")}
    for r in rows:groups[r["feature"]["group"] if r["feature"] else "UNKNOWN"].append(r)
    a,b=groups["LONG_5_PLUS"],groups["SHORT_1_4"]
    sa,sb=summary(a),summary(b)
    # Same-date/market & compression magnitude; no ex-post feature groups.
    scope=defaultdict(lambda:[[],[]])
    for j,g in enumerate((a,b)):
        for r in g: scope[(r["day"],r["market"],r["feature"]["intensity"])][j].append(r["ret"])
    comparisons=[mean(x)-mean(y) for x,y in scope.values() if x and y]
    enough=all(s.get("n",0)>=30 and s.get("stocks",0)>=10 and s.get("dates",0)>=5 for s in (sa,sb)) and len(comparisons)>=5 and len(groups["UNKNOWN"])<=.1*len(rows)
    met=enough and sa["up_pct"]-sb["up_pct"]>=10 and sa["mean_pct"]>sb["mean_pct"] and sa["median_pct"]>sb["median_pct"] and sa["median_mfe_pct"]>sb["median_mfe_pct"] and sa["loss10"]/sa["n"]<=sb["loss10"]/sb["n"] and sa["loss20"]/sa["n"]<=sb["loss20"]/sb["n"] and mean(comparisons)>0
    return dict(baseline=summary(rows),groups={k:summary(v) for k,v in groups.items()},
       capped=sum(bool(r["feature"] and r["feature"]["right_censored"]) for r in rows),
       matched_strata=len(comparisons),matched_mean_delta=mean(comparisons) if comparisons else None,
       readiness="DESCRIPTIVE_CRITERIA_MET" if met else "NOT_MET" if enough else "INSUFFICIENT_SAMPLE")

def tests():
    mk=lambda x:dict(open=x,high=x+1,low=x-1,close=x,market="KOSPI")
    h=[mk(1000+((-1)**i)*(100-i*2)) for i in range(41)]
    f=duration(h,"KOSPI");need(f["streak"]==15 and f["right_censored"],"LONG")
    h[-1]=mk(1100);need(duration(h,"KOSPI")==f,"D0_FEATURE_LEAK")
    need(duration([mk(1000)]*41,"KOSPI")["streak"]==0,"FLAT_NOT_CONTRACTION")
    need(duration(h[:-1],"KOSPI") is None,"MISSING")
    need(duration(h[:10]+[mk(2000)]+h[11:],"KOSPI") is None,"GAP")
    need(report([])["readiness"]=="INSUFFICIENT_SAMPLE","EMPTY")
    # Classification remains unchanged by future outcome changes.
    r=dict(day="2026-10-01",code="000001",market="KOSPI",ret=10,mae=-2,mfe=12,feature=f)
    need(report([r])["groups"]["LONG_5_PLUS"]["n"]==1,"PARTITION")
    r["ret"]=-20;need(report([r])["groups"]["LONG_5_PLUS"]["loss20"]==1,"TAIL")
    print("COMPRESSION_DURATION_TESTS_PASS")

def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true")
    for k in ("source","snapshot","out"):p.add_argument("--"+k,type=Path)
    a=p.parse_args()
    if a.test:tests();return
    raw=a.source.read_bytes();snap=a.snapshot.read_bytes()
    need(hashlib.sha256(snap).hexdigest()==SNAPSHOT_SHA,"SNAPSHOT_HASH")
    source=json.loads(raw);snapshot=json.loads(snap);need(snapshot["window_start"]==CUTOFF,"CUTOFF")
    start=(date.fromisoformat(source["eod_days"][0]["day"])-timedelta(days=100)).isoformat()
    index=load_index(start,ASOF);cal=list(index["KOSPI"])
    frozen,early,selection,bars=select(source,snapshot,cal)
    recovery=attach(frozen+early,bars,cal)
    a1,a2=report(frozen),report(early)
    out=dict(status="RESEARCH_ONLY",hypothesis="Prior persistent BB20 contraction vs brief contraction, existing ENV20 target band only",
       split_earlier=a2,split_frozen=a1,selection_earlier=selection,history_recovery=recovery,
       authority="NO_PROMOTION",both_descriptive_met=all(a["readiness"]=="DESCRIPTIVE_CRITERIA_MET" for a in (a1,a2)),
       source_sha256=hashlib.sha256(raw).hexdigest(),snapshot_sha256=SNAPSHOT_SHA,
       index_sha256=hashlib.sha256(json.dumps(index,sort_keys=True,separators=(",",":")).encode()).hexdigest(),
       source_asof=source["asof_day"],audited_sessions=len(source["eod_days"]),
       limits=["Prior study windows, not wholly new future OOS","Non-shifted BB20 width proxy, not literal triangle duration",
       "Raw OHLC with 40% discontinuity check; corporate actions not independently certified",
       "Existing event observations only; no generalization to all stocks","No fill or cost simulation","No LIVE or ranking change"])
    a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(out,indent=2,sort_keys=True,allow_nan=False))
    print(json.dumps(out,sort_keys=True,allow_nan=False))
if __name__=="__main__":main()
