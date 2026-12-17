"""Predeclared ENV20 lower-touch DOJI analysis. Read-only, no production promotion."""
import argparse, hashlib, json, re
from collections import Counter
from datetime import date
from fractions import Fraction as F
from pathlib import Path
from statistics import mean, median
from pattern_performance_audited import candle
HORIZONS=(1,3,5,10)
BINS=("LT30","30_50","50_70","70_90","GE90")
BASE="ENV20_LOWER_TOUCH"

def need(ok,reason):
    if not ok: raise ValueError(reason)
def iso(s):
    try: return isinstance(s,str) and date.fromisoformat(s).isoformat()==s
    except (ValueError,TypeError): return False
def band(x,edges,labels):
    return next((v for e,v in zip(edges,labels) if x<e),labels[-1])
def valid_bar(b):
    return b.get("market") in ("KOSPI","KOSDAQ") and all(type(b.get(k)) is int and b[k]>0 for k in ("open","high","low","close")) and b["low"]<=min(b["open"],b["close"])<=max(b["open"],b["close"])<=b["high"]
def doji_bin(b):
    o,h,l,c=(b[k] for k in ("open","high","low","close"))
    span=h-l
    if not span or 10*abs(c-o)>span: return None
    return band(F(min(o,c)-l,span),(F(3,10),F(1,2),F(7,10),F(9,10)),BINS)
def contiguous(bars):
    return bool(bars) and all(b is not None for b in bars) and all(a["market"]==b["market"] and 5*abs(b["open"]-a["close"])<2*a["close"] for a,b in zip(bars,bars[1:]))
def pct(a,b): return 100*(a/b-1)
def audit_source(src):
    need(src.get("format")=="BLUE_TURSO_EXIT_SOURCE_V1" and src.get("storage")=="TURSO" and src.get("audits_readback_verified") is True,"SOURCE_NOT_AUDITED")
    days=[x["day"] for x in src["eod_days"]]
    need(len(days)>=60 and days==sorted(set(days)) and all(map(iso,days)) and days[-1]==src["asof_day"] and all(type(x["expected"]) is int and x["expected"]>0 and x["expected"]==x["actual"] for x in src["eod_days"]),"EOD_SCOPE")
    aud=src["research_audited_dates"]; excluded=src.get("research_excluded_days",[])
    need(aud==sorted(set(aud)) and set(aud)<=set(days) and len(aud)==src["research_audited_days"] and not set(aud)&{x["day"] for x in excluded},"SIGNAL_SCOPE")
    idx={d:i for i,d in enumerate(days)}; bars={}
    for b in src["bars"]:
        k=(b["day"],b["code"])
        need(k not in bars and k[0] in idx and re.fullmatch(r"[0-9A-Z]{6}",k[1]) and valid_bar(b),"BAR_INVALID")
        bars[k]=b
    seen=set(); signals=[]
    for s in src["signals"]:
        k=(s["day"],s["code"]); names=s["names"]
        need(k not in seen and k[0] in aud and k in bars and isinstance(names,list) and names and len(set(names))==len(names),"SIGNAL_INVALID")
        seen.add(k)
        if BASE in names: signals.append(k)
    return days,idx,bars,signals,aud

def metrics(rows):
    if not rows: return dict(n=0,stocks=0,dates=0,wins=0,up_pct=None,mean_pct=None,median_pct=None,full_path_n=0,median_mfe_pct=None,median_mae_pct=None,next_open_n=0,next_open_mean_pct=None,next_open_median_pct=None)
    r=[x["ret"] for x in rows]; paths=[x for x in rows if x["mfe"] is not None]; nxt=[x["next"] for x in rows if x["next"] is not None]
    wins=sum(x["win"] for x in rows)
    return dict(n=len(rows),stocks=len({x["code"] for x in rows}),dates=len({x["day"] for x in rows}),wins=wins,
        up_pct=round(100*wins/len(rows),4),mean_pct=round(mean(r),4),median_pct=round(median(r),4),
        full_path_n=len(paths),median_mfe_pct=round(median(x["mfe"] for x in paths),4) if paths else None,
        median_mae_pct=round(median(x["mae"] for x in paths),4) if paths else None,
        next_open_n=len(nxt),next_open_mean_pct=round(mean(nxt),4) if nxt else None,next_open_median_pct=round(median(nxt),4) if nxt else None)

def summarize(events,days,idx,bars,aud,selected,h):
    selected=set(selected); mature=[d for d in selected if idx[d]+h<len(days)]
    counts=Counter(); groups={b:[] for b in BINS}; all_rows=[]; eligible=[]
    for e in events:
        if e["day"] not in selected: continue
        counts["signals"]+=1
        i=e["i"]; c=e["code"]; start=e["bar"]
        if i+h>=len(days): counts["pending"]+=1;continue
        end=bars.get((days[i+h],c))
        if not end: counts["missing_endpoint"]+=1;continue
        # Replicate existing close-to-close research first; risk paths require full continuity.
        counts["endpoint_available"]+=1
        r={**e,"ret":pct(end["close"],start["close"]),"win":end["close"]>start["close"],"exact":F(100*(end["close"]-start["close"]),start["close"]),"mfe":None,"mae":None,"next":None}
        future=[bars.get((d,c)) for d in days[i+1:i+h+1]]
        if contiguous([start,*future]):
            r.update(mfe=max(0,max(pct(b["high"],start["close"]) for b in future)),mae=min(0,min(pct(b["low"],start["close"]) for b in future)),next=pct(end["close"],future[0]["open"]))
            counts["full_path"]+=1
        else: counts["missing_or_discontinuous_path"]+=1
        all_rows.append(r);groups[e["bin"]].append(r)
        if r["mfe"] is not None: eligible.append(r)
    need(counts["signals"]==counts["pending"]+counts["missing_endpoint"]+counts["endpoint_available"] and sum(map(len,groups.values()))==len(all_rows),"COHORT_PARTITION")
    # Independent rational arithmetic, integer wins, and sorted median; same stored source, not vendor independence.
    for rs in [all_rows,*groups.values()]:
        if not rs: continue
        exact=sorted(x["exact"] for x in rs); m=metrics(rs); n=len(exact)
        med=(exact[(n-1)//2]+exact[n//2])/2
        need(m["wins"]==sum(x>0 for x in exact) and abs(m["mean_pct"]-float(sum(exact,F(0))/n))<=.000051 and abs(m["median_pct"]-float(med))<=.000051,"INDEPENDENT_ARITHMETIC")
    contrasts={"LT70":metrics([x for x in all_rows if x["bin"] in BINS[:3]]),"GE70":metrics([x for x in all_rows if x["bin"] in BINS[3:]]),
               "LT50":metrics([x for x in all_rows if x["bin"] in BINS[:2]]),"GE50":metrics([x for x in all_rows if x["bin"] in BINS[2:]])}
    # Same continuous-path population comparison, so a missing path cannot silently improve risk.
    path_contrasts={k:metrics([x for x in eligible if (x["bin"] in BINS[3:])==(k=="GE70")]) for k in ("LT70","GE70")}
    down=[x for x in all_rows if x["prior_down"] is True]
    # Keep the original 70% study unchanged; the user chose 90% as the new comparison.
    extreme={"all":{"ALL":metrics(all_rows),"LT90":metrics([x for x in all_rows if x["bin"]!="GE90"]),"GE90":metrics(groups["GE90"])},
             "prior_down":{"ALL":metrics(down),"LT90":metrics([x for x in down if x["bin"]!="GE90"]),"GE90":metrics([x for x in down if x["bin"]=="GE90"])}}
    # Add nested thresholds without changing the original groups or 90% warning.
    for scope,rs in (("all",all_rows),("prior_down",down)):
        for k,allowed in (("LT50",BINS[:2]),("LT70",BINS[:3])):
            cohort=[x for x in rs if x["bin"] in allowed]
            m=metrics(cohort)
            extreme[scope][k]=m
            if cohort:
                exact=sorted(x["exact"] for x in cohort);n=len(exact)
                need(m["wins"]==sum(x>0 for x in exact) and abs(m["mean_pct"]-float(sum(exact,F(0))/n))<=.000051 and abs(m["median_pct"]-float((exact[(n-1)//2]+exact[n//2])/2))<=.000051,"THRESHOLD_ARITHMETIC")
    for scope in extreme.values():
        for k in ("n","wins","full_path_n"):
            need(scope["ALL"][k]==scope["LT90"][k]+scope["GE90"][k],"EXTREME90_PARTITION")
    for rs in ([x for x in all_rows if x["bin"]!="GE90"],down,[x for x in down if x["bin"]!="GE90"]):
        if rs:
            exact=sorted(x["exact"] for x in rs);m=metrics(rs);n=len(exact)
            need(m["wins"]==sum(x>0 for x in exact) and abs(m["mean_pct"]-float(sum(exact,F(0))/n))<=.000051 and abs(m["median_pct"]-float((exact[(n-1)//2]+exact[n//2])/2))<=.000051,"EXTREME90_ARITHMETIC")
    sub={"prior_down":{b:metrics([x for x in down if x["bin"]==b]) for b in BINS}}
    for field,labels in (("atr_ratio",("LT1","1_2","GE2","UNKNOWN")),("amount_ratio",("LT_HALF","HALF_1","GE1","UNKNOWN")),("upper",("LE20","GT20")),("env_depth",("NO_PENETRATION","LT1","1_3","GE3","UNKNOWN")),("range_pct",("LT3","3_5","GE5"))):
        sub[field]={v:{k:metrics([x for x in all_rows if x[field]==v and (x["bin"] in BINS[3:])==(k=="GE70")]) for k in ("LT70","GE70")} for v in labels}
    return dict(signal_days=sorted(selected),mature_days=sorted(mature),audited_signal_days=len(selected&set(aud)),coverage=dict(counts),
      all=metrics(all_rows),bins={k:metrics(v) for k,v in groups.items()},contrasts=contrasts,continuous_path_contrasts=path_contrasts,extreme90=extreme,subgroups=sub)

def reconcile_calendar(stored, library_days):
    # Reuse the immutable archived KRX index calendar only within its proven range.
    # Outside that range the library remains an unverified calendar reference.
    import sys
    root=str(Path(__file__).resolve().parents[1])
    if root not in sys.path: sys.path.insert(0,root)
    from scripts.turso_history_sessions import FROZEN_START, FROZEN_END, FROZEN_SESSION_LINES_SHA, frozen_sessions
    ref_start,ref_end=FROZEN_START.isoformat(),FROZEN_END.isoformat()
    first,last=stored[0],stored[-1]
    archived={d for d in frozen_sessions() if first<=d<=last}
    original=set(library_days)
    need(len(original)==len(library_days) and all(first<=d<=last for d in original),"LIBRARY_CALENDAR_SCOPE")
    in_scope={d for d in original if ref_start<=d<=ref_end}
    outside=original-in_scope
    corrected=sorted(archived|outside)
    need(set(stored)<=set(corrected),"STORED_DATE_CONFLICTS_WITH_CALENDAR")
    return corrected,dict(frozen_reference="ARCHIVED_KRX_INDEX_SESSIONS",
        frozen_reference_start=ref_start,frozen_reference_end=ref_end,
        frozen_reference_sha256=FROZEN_SESSION_LINES_SHA,
        library_removed=sorted(in_scope-archived),library_added=sorted(archived-in_scope),
        outside_reference_sessions=len(outside),outside_reference_independent_proof=False)

def exact_calendar(stored):
    import exchange_calendars as xc
    cal=xc.get_calendar("XKRX",start=stored[0][:4]+"-01-01",end=stored[-1][:4]+"-12-31")
    library_days=[d.strftime("%Y-%m-%d") for d in cal.sessions_in_range(stored[0],stored[-1])]
    days,proof=reconcile_calendar(stored,library_days)
    return days,{"provider":"XKRX_EXCHANGE_CALENDARS","version":xc.__version__,**proof}
def analyze(src,calendar=None,calendar_proof=None):
    stored,_,bars,signals,aud=audit_source(src)
    if calendar is None: calendar,calendar_proof=exact_calendar(stored)
    days=list(calendar)
    need(days==sorted(set(days)) and all(map(iso,days)) and days[0]==stored[0] and days[-1]==stored[-1] and set(stored)<=set(days),"CALENDAR_MISMATCH")
    idx={d:i for i,d in enumerate(days)}
    events=[]; non=0
    for d,c in signals:
        i=idx[d]; b=bars[d,c]; k=doji_bin(b)
        need((k is not None)==(candle(b)=="DOJI"),"DOJI_CLASSIFICATION_PARITY")
        if k is None: non+=1;continue
        o,h,l,cl=(b[x] for x in ("open","high","low","close")); lower=min(o,cl)-l; upper=h-max(o,cl)
        prev=bars.get((days[i-1],c)) if i else None
        history=[bars.get((t,c)) for t in days[max(0,i-21):i]]
        ar=amt=depth="UNKNOWN"
        if len(history)==21 and contiguous([*history,b]):
            tr=[max(v["high"]-v["low"],abs(v["high"]-p["close"]),abs(v["low"]-p["close"])) for p,v in zip(history,history[1:])]
            if sum(tr)>0: ar=band(F(20*lower,sum(tr)),(1,2),("LT1","1_2","GE2"))
            prior=[v["amount"] for v in history[1:]]; amount=b.get("amount")
            if all(type(v) is int and v>=0 for v in [*prior,amount]) and sum(prior)>0: amt=band(F(20*amount,sum(prior)),(F(1,2),1),("LT_HALF","HALF_1","GE1"))
            env=F(4,5)*F(sum(v["close"] for v in history[-19:])+cl,20)
            depth="NO_PENETRATION" if l>=env else band(100*(env-l)/env,(1,3),("LT1","1_3","GE3"))
        events.append(dict(day=d,code=c,i=i,bar=b,bin=k,prior_down=cl<prev["close"] if prev and contiguous([prev,b]) else None,
            atr_ratio=ar,amount_ratio=amt,upper="LE20" if 5*upper<=h-l else "GT20",env_depth=depth,range_pct=band(F(100*(h-l),cl),(3,5),("LT3","3_5","GE5"))))
    # Preserve the original split rule on stored dates, but embargo using actual session offsets.
    split_day=stored[len(stored)*2//3]; split=idx[split_day]
    windows={}
    for h in HORIZONS:
        # No training outcome reaches the holdout signal dates. Warmup only for auxiliary context.
        recent28=days[-28:]; matured5=days[-(h+5):-h]
        windows[str(h)]={name:summarize(events,days,idx,bars,aud,ds,h) for name,ds in (
          ("all",stored),("earlier",[d for d in stored if idx[d]+h<split]),("later",[d for d in stored if d>=split_day]),("recent28",recent28),("recent5_mature",matured5),("forward_since_2026_12_17",[d for d in days if d>="2026-12-17"]))}
    def criterion(w):
        a,b=(w["contrasts"][k] for k in ("LT70","GE70"))
        enough=all(x["n"]>=30 and x["dates"]>=5 and x["stocks"]>=10 for x in (a,b))
        if not enough:return {"status":"INSUFFICIENT_SAMPLE"}
        delta=b["up_pct"]-a["up_pct"]
        return {"status":"NEGATIVE_DIRECTION" if delta<=-5 and b["median_pct"]<a["median_pct"] else "NO_PREDECLARED_NEGATIVE_DIRECTION","up_delta_pp":round(delta,4),"median_delta_pp":round(b["median_pct"]-a["median_pct"],4)}
    primary={k:criterion(windows["3"][k]) for k in ("earlier","later")}
    return dict(schema="BLUE_ENV20_DOJI_WICK_V2_EXACT_CALENDAR",status="RESEARCH_ONLY",asof=days[-1],sessions=len(stored),calendar_sessions=len(days),calendar_proof=calendar_proof,calendar_sha256=hashlib.sha256(json.dumps(days,separators=(",",":")).encode()).hexdigest(),missing_eod_dates=sorted(set(days)-set(stored)),audit_days=len(aud),excluded_days=src.get("research_excluded_days",[]),unaudited_days=sorted(set(stored)-set(aud)),base_signals=len(signals),doji_events=len(events),non_doji=non,split_day=split_day,primary=primary,windows=windows,
      limits=["Same Turso KRX audit source; independent arithmetic not independent price source.","D+N uses XKRX library calendar, not stored-row offsets. Exchange official calendar and corporate actions not independently verified. Missing exact endpoints excluded; full-path and next-open separate.","Earlier/later chronological separation with horizon embargo, not prospective OOS; hypothesis derived from existing recent observations.","Overlapping stocks and dates are dependent; no inference of statistical significance or trade costs. No automatic exclusions."])

def main():
    p=argparse.ArgumentParser();p.add_argument("--source",type=Path,required=True);p.add_argument("--output",type=Path,required=True);p.add_argument("--sessions",type=int,default=120);a=p.parse_args()
    raw=a.source.read_bytes();src=json.loads(raw)
    need(len(src["eod_days"])==a.sessions,"REQUESTED_SESSIONS_MISMATCH")
    report=analyze(src);report["source_sha256"]=hashlib.sha256(raw).hexdigest()
    a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2,allow_nan=False)+"\n")
    print("BLUE_DOJI_WICK_SUMMARY",json.dumps({k:report[k] for k in ("asof","sessions","calendar_sessions","calendar_proof","calendar_sha256","audit_days","base_signals","doji_events","split_day","primary","source_sha256")}))
    print("BLUE_DOJI_FORWARD",json.dumps({"asof":report["asof"],"frozen_after":"2026-12-16","scope":"AVAILABLE_SOURCE_WINDOW_ONLY","horizons":{str(h):{"coverage":report["windows"][str(h)]["forward_since_2026_12_17"]["coverage"],"contrasts":report["windows"][str(h)]["forward_since_2026_12_17"]["contrasts"],"bins":report["windows"][str(h)]["forward_since_2026_12_17"]["bins"]} for h in HORIZONS}}))
    print("BLUE_DOJI_EXTREME90",json.dumps({"asof":report["asof"],"horizons":{str(h):{w:report["windows"][str(h)][w]["extreme90"] for w in ("all","recent28","forward_since_2026_12_17")} for h in HORIZONS}}))
    print("BLUE_DOJI_CALENDAR_GAPS",json.dumps(dict(missing_count=len(report["missing_eod_dates"]),missing_first=report["missing_eod_dates"][:5],missing_last=report["missing_eod_dates"][-5:],unaudited=report["unaudited_days"])))
    for h in (1,3,5,10):
        for w in ("all","earlier","later","recent28","recent5_mature"):
            r=report["windows"][str(h)][w]
            print("BLUE_DOJI_WICK",json.dumps(dict(h=h,window=w,coverage=r["coverage"],bins=r["bins"],contrasts=r["contrasts"])))
if __name__=="__main__":main()
