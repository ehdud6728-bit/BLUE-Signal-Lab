"""Read-only replay of the exact published short recommendation cohorts.
Never use the distinct fixed-downside replay population as a substitute.
Aggregate output only. No production promotion.
"""
import argparse
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean, median

def need(ok,msg):
    if not ok: raise ValueError(msg)

def pct(p,e): return 100*(p/e-1)

def valid(b,market):
    return (b is not None and bool(market) and b.get("market")==market
            and all(type(b.get(k)) is int and b[k]>0 for k in ("open","high","low","close"))
            and b["low"]<=min(b["open"],b["close"])<=max(b["open"],b["close"])<=b["high"])

def contiguous(seq,market):
    return bool(seq) and all(valid(b,market) for b in seq) and all(
        abs(b["open"]/a["close"]-1)<.4 for a,b in zip(seq,seq[1:]))

def geometry(history,market):
    b=history[-1]
    levels={"SIGNAL_LOW":b["low"],"MA20":None,"CONFIRMED_PIVOT_LOW_2_2":None,"AMOUNT_BULL10_LOW":None}
    target=None
    a=history[-10:]
    if len(a)==10 and contiguous(a,market) and all(type(x.get("amount")) is int and x["amount"]>=0 for x in a):
        bull=[(x["amount"],i,x["low"]) for i,x in enumerate(a) if x["close"]>x["open"]]
        if bull: levels["AMOUNT_BULL10_LOW"]=max(bull)[2]
    a=history[-20:]
    if len(a)==20 and contiguous(a,market):
        levels["MA20"]=mean(x["close"] for x in a)
        lows=[a[j]["low"] for j in range(2,18) if all(a[j]["low"]<a[j+k]["low"] for k in (-2,-1,1,2))]
        highs=[a[j]["high"] for j in range(2,18) if a[j]["high"]>b["close"] and all(a[j]["high"]>a[j+k]["high"] for k in (-2,-1,1,2))]
        if lows: levels["CONFIRMED_PIVOT_LOW_2_2"]=lows[-1]
        if highs: target=min(highs)
    return {k:v if v is not None and 0<v<b["close"] else None for k,v in levels.items()},target

def entry(path,stop,policy,signal_close,target=None):
    # path starts D1, horizon ends D+h for all policies.
    def eligible(o,cap): return o>stop and (target is None or o<target) and (not cap or (o-stop)/o<=.03+1e-12)
    if policy in ("IMMEDIATE","OPEN_RISK3"):
        return 0 if eligible(path[0]["open"],policy=="OPEN_RISK3") else None
    need(policy=="REBOUND_RISK3","UNKNOWN_POLICY")
    prev=signal_close
    approached=False
    for i,b in enumerate(path[:min(3,len(path)-1)]):
        # No entry on a breached support. Confirmation is known at close.
        if b["low"]<=stop:return None
        if b["low"]<=stop/.97:approached=True
        if approached and b["close"]>prev:
            return i+1 if eligible(path[i+1]["open"],True) else None
        prev=b["close"]
    return None

def exit_trade(path,stop,target=None,target_first=False):
    e=path[0]["open"]
    for i,b in enumerate(path):
        if b["open"]<=stop:return pct(b["open"],e),"STOP_GAP",False
        if target is not None and b["open"]>=target:return pct(target,e),"TARGET",False
        s=b["low"]<=stop;t=target is not None and b["high"]>=target
        if s and t:return (pct(target,e),"TARGET",True) if target_first else (pct(stop,e),"STOP",True)
        if s:return pct(stop,e),"STOP",False
        if t:return pct(target,e),"TARGET",False
    return pct(path[-1]["close"],e),"TIME",False

def stats(values):
    if not values:return {"n":0,"mean":None,"median":None,"win_pct":None,"pf":None,"payoff":None,"loss10":0}
    w=[v for v in values if v>0];l=[v for v in values if v<0]
    return dict(n=len(values),mean=mean(values),median=median(values),win_pct=100*len(w)/len(values),
                pf=sum(w)/-sum(l) if l else None,payoff=mean(w)/-mean(l) if w and l else None,
                loss10=sum(v<=-10 for v in values),worst=min(values),
                worst5_mean=mean(sorted(values)[:max(1,(len(values)+19)//20)]))

def aggregate(cases):
    # cases consist of comparable known-level paths; an unfilled event earns zero, not a failure.
    out={}
    for fee in (.3,.5):
        fills=[x for x in cases if x["ret"] is not None]
        vals=[x["ret"]-fee if x["ret"] is not None else 0. for x in cases]
        daily=defaultdict(list)
        for x,v in zip(cases,vals):daily[x["day"]].append(v)
        out[str(fee)]=dict(eligible=len(cases),filled=len(fills),dates=len(daily),
            stocks=len({x["code"] for x in cases}),cash_included=stats(vals),
            filled_only=stats([x["ret"]-fee for x in fills]),
            hold_same_eligible=stats([x["hold"]-fee for x in cases]),
            fixed5_same_eligible=stats([x["fixed5"]-fee for x in cases]),
            equal_date_mean=mean(map(mean,daily.values())) if daily else None,
            excluding_nov06=stats([v for x,v in zip(cases,vals) if x["day"]!="2026-11-06"]),
            target_first_cash=stats([x["alt"]-fee if x["ret"] is not None else 0. for x in cases]),
            no_entry=len(cases)-len(fills),hold_same_fills=stats([x["hold"]-fee for x in fills]),
            fixed5_same_fills=stats([x["fixed5"]-fee for x in fills]),
            median_risk_pct=median(x["risk_pct"] for x in fills) if fills else None,
            planned_R=stats([x["planned_R"] for x in fills if x["planned_R"] is not None]),
            net_realized_R=stats([(x["ret"]-fee)/x["risk_pct"] for x in fills]),
            exits=dict(Counter(x["reason"] for x in fills)),ambiguous=sum(x["ambiguous"] for x in fills),
            mfe=stats([x["mfe"] for x in fills]),mae=stats([x["mae"] for x in fills]))
    return out

def exact_snapshot_population(source,snapshot):
    from pattern_performance_audited import analyze,recent_source
    from pattern_performance_web_snapshot import convert
    cutoff=snapshot["asof"]
    need(source.get("audits_readback_verified") is True and source.get("format")=="BLUE_TURSO_EXIT_SOURCE_V1","SOURCE_NOT_AUDITED")
    need(cutoff<=source["asof_day"] and snapshot["audited_sessions"]==28,"SNAPSHOT_SCOPE")
    original_days=[x["day"] for x in source["eod_days"]]
    need(original_days==sorted(set(original_days)) and cutoff in original_days,"CUTOFF_NOT_IN_SOURCE")
    days=[d for d in original_days if d<=cutoff]; allowed=set(days)
    need(len(days)>=28 and days[-28]==snapshot["window_start"],"WINDOW_START_MISMATCH")
    limited={**source,"asof_day":cutoff,"eod_days":[x for x in source["eod_days"] if x["day"] in allowed],
             "bars":[x for x in source["bars"] if x["day"] in allowed],
             "signals":[x for x in source["signals"] if x["day"] in allowed],
             "market_breadth_by_day":[x for x in source.get("market_breadth_by_day",[]) if x["day"] in allowed]}
    limited=recent_source(limited,28)
    audited=set(source["research_audited_dates"])
    need(all(x["day"] in audited for x in limited["signals"]),"UNAUDITED_SIGNAL")
    groups={}
    report=analyze(limited,cohort_sink=groups.update)
    computed=convert(report)
    keys=("asof","audited_sessions","window_start","rows","recommendations","recommendation_policy")
    mismatches=[k for k in keys if computed.get(k)!=snapshot.get(k)]
    return limited,days,groups,report,mismatches

def evaluate(source,snapshot):
    cutoff=snapshot["asof"]
    limited,days,groups,report,mismatches=exact_snapshot_population(source,snapshot)
    if mismatches:
        return {"status":"BLOCKED_EXACT_SNAPSHOT_PARITY","asof":cutoff,"source_asof":source["asof_day"],"mismatches":mismatches,"execution_rows":[]}
    bars={(x["day"],x["code"]):x for x in limited["bars"]}
    idx={d:i for i,d in enumerate(days)}
    targets=[r for r in snapshot["recommendations"] if r["tier"]=="SHORT_RECOMMENDATION"]
    by_pattern=defaultdict(list)
    for group,events in groups.items():
        for code,d,pattern,close,future in events:
            by_pattern[group,pattern].append((code,d.isoformat(),close,future))
    results=[]
    for rec in targets:
        h=rec["horizon_trading_days"];key=(rec["group"],rec["pattern"])
        events=[x for x in by_pattern[key] if x[3].get(h) is not None]
        need(len(events)==rec["sample_count"]==len({(c,d) for c,d,_,_ in events}),"COHORT_COUNT_OR_DUPLICATE")
        coverage=Counter(); policies=defaultdict(list)
        for code,d,close,future in events:
            i=idx[d];b=bars[d,code];market=b.get("market")
            p=[bars.get((day,code)) for day in days[i:i+h+1]]
            if len(p)!=h+1 or not contiguous(p,market):
                coverage["INCOMPLETE_OR_DISCONTINUOUS_PATH"]+=1;continue
            need(b["close"]==close and p[-1]["close"]==future[h],"ENDPOINT_MISMATCH")
            coverage["COMPLETE"]+=1
            history=[bars.get((day,code)) for day in days[max(0,i-19):i+1]]
            levels,target=geometry(history,market)
            path=p[1:];o=path[0]["open"]
            hold=pct(path[-1]["close"],o);fixed5=exit_trade(path,.95*o)[0]
            for name,stop in levels.items():
                for mode in ("STOP_ONLY","CONFIRMED_RESISTANCE"):
                    t=target if mode=="CONFIRMED_RESISTANCE" else None
                    if stop is None or (mode=="CONFIRMED_RESISTANCE" and (t is None or t<=stop)):
                        coverage[name+"|"+mode+"|UNKNOWN_LEVEL"]+=1;continue
                    for policy in ("IMMEDIATE","OPEN_RISK3","REBOUND_RISK3"):
                        j=entry(path,stop,policy,close,t)
                        row=dict(code=code,day=d,hold=hold,fixed5=fixed5,ret=None,alt=None,reason="NO_ENTRY",ambiguous=False)
                        if j is not None:
                            q=path[j:];e=q[0]["open"]
                            ret,reason,amb=exit_trade(q,stop,t)
                            row.update(ret=ret,alt=exit_trade(q,stop,t,True)[0],reason=reason,ambiguous=amb,
                                       risk_pct=100*(e-stop)/e,planned_R=(t-e)/(e-stop) if t is not None else None,
                                       mfe=max(0,max(pct(z["high"],e) for z in q)),mae=min(0,min(pct(z["low"],e) for z in q)))
                        policies[name,mode,policy].append(row)
        results.append(dict(group=key[0],pattern=key[1],horizon=h,published=rec,coverage=dict(coverage),
             policies=[dict(stop=name,exit=mode,entry=policy,metrics=aggregate(rows)) for (name,mode,policy),rows in sorted(policies.items())]))
    return dict(status="EXACT_SNAPSHOT_COHORT_EXECUTION_RESEARCH_ONLY",asof=cutoff,source_asof=source["asof_day"],
                matched_recommendations=len(targets),execution_rows=results,
                limits=["In-sample frozen snapshot, not OOS or live advice.","Only complete same-market contiguous paths; 40% opening discontinuity proxy, not corporate-action proof.",
                        "Fixed signal-known levels, target above D0 close from confirmed prior pivot; unknown levels excluded and counted.",
                        "D1 open or D2-D4 open after confirmation; common D+h exit, cash for nonfills, stop-first/target-first sensitivity.",
                        "Gross price assumptions minus 0.3/0.5 percentage points; no tick/liquidity proof or independent vendor validation.",
                        "MFE/MAE observed until D+h even after exit; overlapping events and dates are dependent.",
                        "No scanner, UI, recommendation promotion, order, or database writes."])

def self_test():
    def b(o,h,l,c):return dict(open=o,high=h,low=l,close=c,market="KOSPI")
    a=[b(100,112,94,108)]
    need(round(exit_trade(a,95,110)[0],6)==-5 and exit_trade(a,95,110)[1:]==("STOP",True),"AMBIGUITY")
    need(round(exit_trade(a,95,110,True)[0],6)==10,"TARGET_FIRST")
    need(entry([b(90,95,88,93)],95,"IMMEDIATE",100) is None,"GAP_ENTRY_REJECT")
    need(round(exit_trade([b(100,103,97,101),b(90,95,88,93)],95)[0],6)==-10,"GAP_STOP")
    need(entry(a,95,"OPEN_RISK3",100) is None,"RISK_REJECT")
    need(entry([b(97,100,96,99),b(97,101,96,99)],95,"REBOUND_RISK3",98)==1,"NEXT_OPEN")
    need(entry([b(97,100,94,99),b(97,101,96,99)],95,"REBOUND_RISK3",98) is None,"BREACH")
    need(not contiguous([b(100,102,98,100),b(60,65,59,62)],"KOSPI"),"DISCONTINUITY")
    need(stats([])["mean"] is None,"EMPTY")
    sample=[dict(code="000001",day="2026-11-06",hold=8,fixed5=7,ret=None,alt=None,reason="NO_ENTRY",ambiguous=False),dict(code="000002",day="2026-11-07",hold=4,fixed5=4,ret=2,alt=2,reason="TIME",ambiguous=False,risk_pct=2,planned_R=None,mfe=5,mae=-1)]
    check=aggregate(sample)["0.3"]
    need(check["eligible"]==2 and check["filled"]==1 and abs(check["cash_included"]["mean"]-.85)<1e-9,"CASH_DENOMINATOR")
    need(check["excluding_nov06"]["n"]==1,"DATE_EXCLUSION")
    print("BLUE_EXACT_SHORT_EXECUTION_SELF_TESTS 11")

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--test",action="store_true")
    for k in ("source","snapshot","out"):p.add_argument("--"+k,type=Path)
    a=p.parse_args()
    if a.test:self_test();return
    need(all((a.source,a.snapshot,a.out)),"CLI_PATHS")
    raw=a.source.read_bytes();snap=a.snapshot.read_bytes()
    report=evaluate(json.loads(raw),json.loads(snap))
    report["input_sha256"]={"source":hashlib.sha256(raw).hexdigest(),"snapshot":hashlib.sha256(snap).hexdigest()}
    a.out.parent.mkdir(parents=True,exist_ok=True)
    a.out.write_text(json.dumps(report,ensure_ascii=False,allow_nan=False,separators=(",",":"))+"\n",encoding="utf-8")
    print(json.dumps({k:v for k,v in report.items() if k!="execution_rows"}))
    need(report["status"]=="EXACT_SNAPSHOT_COHORT_EXECUTION_RESEARCH_ONLY","SNAPSHOT_PARITY_BLOCKED")
if __name__=="__main__":main()
