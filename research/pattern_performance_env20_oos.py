"""Time-separated ENV20 D5 fixed-rule validation; read-only, aggregate only."""
import argparse
import hashlib
import json
from collections import Counter, defaultdict
from datetime import date, timedelta
from contextlib import redirect_stdout, redirect_stderr
from io import StringIO
from time import sleep
import logging
from decimal import Decimal
from pathlib import Path
from statistics import mean

from pattern_performance_env20_amount20_downside import load_index, summary
from pattern_performance_env20_risk_value import geometry, RULES
from pattern_performance_env20_trend import chart
from pattern_performance_short_execution import contiguous, valid, need

# Locked before looking at the holdout: published frozen snapshot starts Nov 9.
CUTOFF = "2026-11-09"
SIGNAL = "ENV20_LOWER_TOUCH"
SNAPSHOT_SHA = "02adc26b48fae6e134cf613e602c91ba1c4dbd7eea2af5dce581c49634776242"

def flags(c, g, market5):
    e, rr = c.get("efficiency20"), c.get("range_ratio")
    rough = None if e is None or rr is None else e < .25 and rr > 1.2
    market = None if market5 is None else market5 >= 3
    f = True if rough is True or market is True else False if rough is False and market is False else None
    bear = RULES[0][1](g) if "max_bear_body_pct" in g else None
    return f, bear

def rate(a, b):
    return a / b if b else None

def evaluate(rows, rule):
    kept = [r for r in rows if not rule(r)]
    rejected = [r for r in rows if rule(r)]
    b, k, x = summary(rows), summary(kept), summary(rejected)
    daily = defaultdict(list)
    for r in rows:
        daily[r["day"]].append(0 if rule(r) else r["ret"])
    return dict(retained=k, excluded=x, winner_retention=rate(k.get("wins",0),b.get("wins",0)),
                loss10_capture=rate(x.get("loss10",0),b.get("loss10",0)),
                loss20_capture=rate(x.get("loss20",0),b.get("loss20",0)),
                cash_mean=mean(v for l in daily.values() for v in l) if daily else None,
                equal_date_cash_mean=mean(map(mean,daily.values())) if daily else None,
                loss10_dates_captured=len({r["day"] for r in rejected if r["ret"]<=-10}))

def compare(rows):
    return dict(baseline=summary(rows), severe_dates=len({r["day"] for r in rows if r["ret"]<=-10}),
                f_unknown=sum(r["f"] is None for r in rows), bear_unknown=sum(r["bear"] is None for r in rows),
                f=evaluate(rows,lambda r:r["f"] is True),
                f_or_bear=evaluate(rows,lambda r:r["f"] is True or r["bear"] is True))

def select(source, index):
    need(source.get("format")=="BLUE_TURSO_EXIT_SOURCE_V1" and source.get("audits_readback_verified") is True,"AUDIT_REQUIRED")
    ed=source["eod_days"]; days=[d["day"] for d in ed]
    need(days==sorted(set(days)) and all(d["expected"]==d["actual"] for d in ed),"AUDITED_DAYS")
    audited=set(source["research_audited_dates"])
    cal=list(index["KOSPI"])
    need(cal==list(index["KOSDAQ"])==sorted(set(cal)),"INDEX_CALENDAR")
    ci={d:i for i,d in enumerate(cal)}; ai={d:i for i,d in enumerate(days)}
    bars={}
    for b in source["bars"]:
        key=(b["day"],b["code"])
        need(key not in bars and key[0] in ai,"BAR_DUPLICATE_OR_DATE")
        bars[key]=b
    seen=set(); counts=Counter(); rows=[]
    for s in source["signals"]:
        d,c=s["day"],s["code"]; key=d,c
        need(key not in seen and d in ai and d in audited and key in bars,"INVALID_SIGNAL")
        seen.add(key)
        if d>=CUTOFF or SIGNAL not in s["names"]: continue
        counts["env20_pre_cutoff"]+=1
        need(d in ci,"SIGNAL_CALENDAR_MISSING")
        i,j=ci[d],ai[d]
        if i+5>=len(cal) or cal[i+5]>=CUTOFF:
            counts["outcome_overlaps_training"]+=1; continue
        if j<20 or i<20 or days[j-20:j]!=cal[i-20:i]:
            counts["amount_calendar_unavailable"]+=1; continue
        b=bars[key]; m=b.get("market")
        amounts=[bars.get((t,c),{}).get("amount") for t in cal[i-20:i]]
        amount=b.get("amount")
        if not all(type(x) is int and x>=0 for x in [amount,*amounts]) or sum(amounts)<=0:
            counts["amount_missing_or_invalid"]+=1; continue
        # Same band as original audit: 0.5 <= D0 amount / prior 20 mean < 1.
        total=sum(amounts)
        band=total<=40*amount and 20*amount<total
        orig=.5<=amount*20/total<1
        need(band==orig,"AMOUNT_BAND_PARITY")
        if not band:
            counts["other_amount_band"]+=1; continue
        counts["target_band"]+=1
        path=[bars.get((t,c)) for t in cal[i:i+6]]
        if any(t not in ai for t in cal[i:i+6]) or not all(path) or not contiguous(path,m):
            counts["target_missing_exact_d5_or_ohlc_discontinuity"]+=1; continue
        # Independent integer/Decimal comparisons for outcomes; no per-stock offsets.
        start,end=path[0]["close"],path[-1]["close"]
        ret=100*(end/start-1); exact=Decimal(100)*(Decimal(end)-Decimal(start))/Decimal(start)
        need(abs(ret-float(exact))<1e-9,"RETURN_PARITY")
        # Normalize exact threshold boundaries, to avoid floating rounding of -10/-20.
        ret=float(exact)
        need((ret<=-10)==(10*end<=9*start) and (ret<=-20)==(5*end<=4*start),"TAIL_PARITY")
        hb=[bars.get((t,c)) for t in cal[i-20:i+1]]
        g=geometry(hb,m) if len(hb)==21 and all(hb) else {}
        hc=[bars.get((t,c)) for t in cal[max(0,i-40):i+1]]
        ch=chart(hc) if len(hc)==41 and all(hc) and contiguous(hc,m) else {}
        pre=100*(index[m][d]/index[m][cal[i-5]]-1) if i>=5 and m in index else None
        f,bear=flags(ch,g,pre)
        rows.append(dict(day=d,code=c,market=m,ret=ret,f=f,bear=bear,market5=pre,
                         chart_known=ch.get("range_ratio") is not None,
                         mae=min(0,min(100*(z["low"]/start-1) for z in path[1:])),
                         mfe=max(0,max(100*(z["high"]/start-1) for z in path[1:]))))
    need(len(rows)==counts["target_band"]-counts["target_missing_exact_d5_or_ohlc_discontinuity"],"TARGET_PARTITION")
    return rows,dict(counts)

def recover_chart(rows, source, index, loader=None, wait=sleep):
    """Only missing chart history; do not change membership, prices or outcome labels."""
    if loader is None:
        from pykrx import stock
        def loader(code, start, end):
            with redirect_stdout(StringIO()), redirect_stderr(StringIO()):
                old=logging.root.manager.disable
                logging.disable(logging.CRITICAL)
                try:
                    frame=stock.get_market_ohlcv_by_date(start.replace("-",""),end.replace("-",""),code,adjusted=False)
                finally:
                    logging.disable(old)
            columns=dict(open="시가",high="고가",low="저가",close="종가")
            need(set(columns.values())<=set(frame.columns),"KRX_OHLC_SCHEMA")
            result={}
            for stamp,row in frame.iterrows():
                d=stamp.strftime("%Y-%m-%d")
                need(start<=d<=end and d not in result,"KRX_OHLC_DATE")
                values={k:int(row[v]) for k,v in columns.items()}
                need(all(values[k]==row[v] for k,v in columns.items()),"KRX_OHLC_INTEGER")
                result[d]=values
            return result
    cal=list(index["KOSPI"]); ix={d:i for i,d in enumerate(cal)}
    bars={(b["day"],b["code"]):b for b in source["bars"]}
    work=defaultdict(list); stats=Counter()
    for r in rows:
        if not r["chart_known"]:work[r["code"]].append(r)
    stats["missing_chart_initial"]=sum(map(len,work.values()))
    failures=0
    for code, group in sorted(work.items()):
        if failures>=10:
            stats["not_attempted_consecutive_failures"]+=len(group);continue
        start=min(cal[max(0,ix[r["day"]]-40)] for r in group)
        end=max(r["day"] for r in group)
        try:
            wait(1.2)
            recovered=loader(code,start,end)
            need(bool(recovered),"KRX_EMPTY")
            stats["successful_requests"]+=1; failures=0
        except Exception:
            stats["failed_requests"]+=1;stats["request_failed_events"]+=len(group);failures+=1;continue
        for r in group:
            i=ix[r["day"]]; dates=cal[max(0,i-40):i+1]; m=r["market"]
            # KRX raw bars must independently agree with every available audited
            # overlapping bar (at least 21); never patch a price mismatch.
            fields=("open","high","low","close")
            common=[d for d in dates if (d,code) in bars]
            if len(dates)!=41 or any(d not in recovered for d in dates):
                stats["incomplete_krx_history"]+=1;continue
            if len(common)<21 or any(not valid(bars[d,code],m) or any(bars[d,code][k]!=recovered[d][k] for k in fields) for d in common):
                stats["overlap_mismatch_or_short"]+=1;continue
            hist=[dict(recovered[d],market=m) for d in dates]
            if not contiguous(hist,m):
                stats["discontinuity_or_invalid_ohlc"]+=1;continue
            ch=chart(hist)
            if ch.get("range_ratio") is None:
                stats["undefined_range"]+=1;continue
            f,_=flags(ch,{},r["market5"])
            need(r["f"] is None or r["f"]==f,"RECOVERY_CHANGED_KNOWN_F")
            r["chart_known"]=True;r["f"]=f;stats["recovered_events"]+=1
    stats["remaining_missing_chart"]=sum(not r["chart_known"] for r in rows)
    need(stats["missing_chart_initial"]==stats["remaining_missing_chart"]+stats["recovered_events"],"RECOVERY_PARTITION")
    return dict(stats)

def report(rows,counts):
    all_result=compare(rows)
    complete=[r for r in rows if r["f"] is not None and r["bear"] is not None]
    b=all_result["baseline"]; f=all_result["f"]; combo=all_result["f_or_bear"]
    # Conservative descriptive readiness only, no live promotion by this job.
    enough=b.get("n",0)>=30 and b.get("dates",0)>=5 and b.get("loss10",0)>=10 and all_result["severe_dates"]>=3
    consistent=bool(enough and combo["loss10_capture"]>=.75 and combo["loss10_capture"]>f["loss10_capture"]
                    and combo["winner_retention"] is not None and combo["winner_retention"]>=.85
                    and combo["cash_mean"]>=f["cash_mean"] and combo["equal_date_cash_mean"]>=f["equal_date_cash_mean"])
    return dict(status="RESEARCH_ONLY",cutoff=CUTOFF,selection=counts,
                signal_start=min((r["day"] for r in rows),default=None),
                signal_end=max((r["day"] for r in rows),default=None),
                all_observed=all_result, complete_flags=compare(complete),
                readiness="DESCRIPTIVE_CRITERIA_MET" if consistent else "NOT_MET" if enough else "INSUFFICIENT_SAMPLE",
                criteria={"min_events":30,"min_dates":5,"min_loss10":10,"min_severe_dates":3,
                          "min_loss10_capture":.75,"min_winner_retention":.85,
                          "cash_mean_and_equal_date_mean_not_worse_than_f":True},
                limitations=["SEPARATE_TIME_WINDOW_RELATIVE_TO_118_NOT_PROVEN_NEVER_PREVIOUSLY_ANALYZED",
                             "AUDITED_SIGNALS_ONLY","MISSING_UNKNOWN_RETAINED","RAW_CLOSE_CORPORATE_ACTION_UNVERIFIED",
                             "NO_EXECUTION_SIMULATION","NO_PRODUCTION_PROMOTION"])

def self_test():
    assert flags({"efficiency20":.24,"range_ratio":1.21},{"max_bear_body_pct":10,"max_bear_age":5},0)==(True,True)
    assert flags({"efficiency20":.25,"range_ratio":1.21},{"max_bear_body_pct":10,"max_bear_age":6},0)==(False,False)
    assert flags({}, {}, 3)==(True,None) and flags({}, {}, 0)==(None,None)
    ds=[(date(2026,9,1)+timedelta(days=d)).isoformat() for d in range(60)]
    idx={m:{d:100 for d in ds} for m in ("KOSPI","KOSDAQ")}
    bars=[dict(day=d,code="000001",market="KOSPI",open=100,high=101,low=89,close=100 if i!=50 else 90,amount=75 if i==45 else 100) for i,d in enumerate(ds)]
    src=dict(format="BLUE_TURSO_EXIT_SOURCE_V1",audits_readback_verified=True,eod_days=[dict(day=d,expected=1,actual=1) for d in ds],research_audited_dates=ds,bars=bars,
             signals=[dict(day=ds[45],code="000001",names=[SIGNAL])])
    r,c=select(src,idx)
    assert len(r)==1 and r[0]["ret"]==-10 and c["target_band"]==1
    assert report(r,c)["readiness"]=="INSUFFICIENT_SAMPLE"
    r[0]["chart_known"]=False; r[0]["f"]=None
    m={b["day"]:{k:b[k] for k in ("open","high","low","close")} for b in bars}
    assert recover_chart(r,src,idx,loader=lambda *a:m,wait=lambda _:None)["recovered_events"]==1
    r[0]["chart_known"]=False; r[0]["f"]=None
    bad={k:dict(v) for k,v in m.items()};bad[ds[45]]["close"]=99
    assert recover_chart(r,src,idx,loader=lambda *a:bad,wait=lambda _:None)["overlap_mismatch_or_short"]==1
    assert report([], {})["all_observed"]["f"]["winner_retention"] is None
    src["bars"]=[x for x in bars if x["day"]!=ds[48]]
    r,c=select(src,idx)
    assert not r and c["target_missing_exact_d5_or_ohlc_discontinuity"]==1

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--test",action="store_true")
    p.add_argument("--recover-krx-chart",action="store_true")
    for k in ("source","snapshot","out"):p.add_argument("--"+k,type=Path)
    a=p.parse_args()
    if a.test:self_test(); print("OOS self-test passed");return
    raw=a.source.read_bytes(); snap=a.snapshot.read_bytes()
    need(hashlib.sha256(snap).hexdigest()==SNAPSHOT_SHA and json.loads(snap)["window_start"]==CUTOFF,"FROZEN_CUTOFF")
    source=json.loads(raw); earliest=min(d["day"] for d in source["eod_days"])
    index=load_index((date.fromisoformat(earliest)-timedelta(days=100)).isoformat(),CUTOFF)
    rows,counts=select(source,index)
    out=report(rows,counts)
    if a.recover_krx_chart:
        before=out
        recovery=recover_chart(rows,source,index)
        out=report(rows,counts)
        out["original_audited_only"]=before
        out["krx_recovery"]=recovery
        out["limitations"].append("KRX_RAW_HISTORY_OVERLAP_CHECK_NOT_FULL_CORPORATE_ACTION_AUDIT")
    out.update(source_sha256=hashlib.sha256(raw).hexdigest(),snapshot_sha256=SNAPSHOT_SHA,
               index_sha256=hashlib.sha256(json.dumps(index,sort_keys=True,separators=(",",":")).encode()).hexdigest(),
               audited_session_count=len(source["eod_days"]),source_asof=source["asof_day"])
    a.out.parent.mkdir(parents=True,exist_ok=True)
    a.out.write_text(json.dumps(out,allow_nan=False,indent=2,sort_keys=True))
    print(json.dumps(out,allow_nan=False,sort_keys=True))
if __name__=="__main__":main()
