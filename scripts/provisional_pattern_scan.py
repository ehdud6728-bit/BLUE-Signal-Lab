"""Offline provisional scan using the production R1.1 calculation stack.
Input history must be independently verified by the caller. Never publish to
confirmed EOD or research tables. No network or database operations.
"""
import argparse,json
from pathlib import Path
import pandas as pd
from market_scan_r08 import COLS
from corporate_actions import adjust_verified_actions
from market_scan import normalise
from turso_parallel_pattern_scan import scan_r08_parallel
from chart_research_r10 import backtest,chart_rows
from env20_f_provisional import observe,amount20_ratio

def retain_compact_chart_history(detail, limit=42000):
    """Preserve exact OHLC needed by the mini chart when rich detail is trimmed."""
    chart=detail["chart"]
    size=lambda:len(json.dumps(detail,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode())
    if size()>limit and len(chart["bars"])>60:
        # Only the leading compact prefix is extra: reuse the unchanged rich tail.
        tail=chart["bars"][-106:]
        prefix=[{k:b[k] for k in ("t","o","h","l","c")} for b in tail[:-60]]
        chart["bars"]=tail[-60:]
        chart["mini_ohlc_prefix_v1"]=prefix
    return detail

def scan_provisional(history, quotes, day, reference, now, workers=1, risk_context=None):
    target=pd.Timestamp(day)
    clock=pd.Timestamp(now)
    if clock.tzinfo is None or clock.tz_convert("Asia/Seoul").date()!=target.date() or target.weekday()>=5:
        raise ValueError("invalid target clock")
    if pd.Timestamp(reference)>=target: raise ValueError("invalid reference")
    clean=normalise(history)
    if clean.empty or clean.date.max()!=pd.Timestamp(reference): raise ValueError("history must end at reference")
    ref=clean[clean.date.eq(pd.Timestamp(reference))].set_index("code")
    rows=[]; times={}; seen=set(); missing_amount=set()
    excluded_reference=excluded_ohlcv=0
    for q in quotes:
        code=q["code"]
        if code in seen: raise ValueError("duplicate quote")
        seen.add(code)
        at=pd.Timestamp(q["observed_at_utc"])
        if at.tzinfo is None or at.tz_convert("Asia/Seoul").date()!=target.date() or at>clock: raise ValueError("invalid quote timestamp")
        if q["day"]!=day: raise ValueError("invalid quote day")
        if q["source"] not in ("KIS_REST_INQUIRE_PRICE_PROVISIONAL","KIS_REST_INQUIRE_DAILY_PRICE_PROVISIONAL"): raise ValueError("invalid quote source")
        if q["reference_day"]!=reference or code not in ref.index:
            excluded_reference+=1;continue
        o,h,l,c,v,a=(q.get(k) for k in ("open","high","low","close","volume","amount"))
        if any(type(x) is not int for x in (o,h,l,c,v)) or not 0<l<=min(o,c)<=max(o,c)<=h or v<=0:
            excluded_ohlcv+=1;continue
        # The shared R1.1 normaliser requires a numeric Amount. Its signal
        # selection uses OHLCV, not amount. Use a private placeholder only
        # for calculation and remove all derived current-turnover values
        # before returning any item; never represent missing amount as zero.
        if type(a) is not int or a<=0:
            missing_amount.add(code)
            a=0
        times[code]=q["observed_at_utc"]
        rows.append(dict(Date=target,Code=code,Name=q.get("name") or code,Market=str(ref.loc[code,"market"]),Open=o,High=h,Low=l,Close=c,Volume=v,Amount=a))
    excluded=excluded_reference+excluded_ohlcv
    coverage=dict(excluded_reference=excluded_reference,excluded_ohlcv=excluded_ohlcv,
                  accepted_quotes=len(rows),turnover_available_quotes=len(rows)-len(missing_amount),
                  turnover_missing_quotes=len(missing_amount))
    if not rows: return dict(day=day,status="KIS_PROVISIONAL",observed=len(quotes),eligible=0,excluded=excluded,items=[],**coverage)
    base=history.reset_index() if "Date" not in history.columns and history.index.name=="Date" else history.copy()
    base=base.loc[base.Code.astype(str).str.replace(r"\.0$", "", regex=True).str.zfill(6).isin([r["Code"] for r in rows])]
    # CSV history contains date strings; the provisional bar uses Timestamp.
    # Normalise before concatenation so corporate-action sorting sees one dtype.
    base=base[COLS].copy()
    base["Date"]=pd.to_datetime(base["Date"],errors="raise").dt.normalize()
    combined=pd.concat([base,pd.DataFrame(rows,columns=COLS)],ignore_index=True)
    adjusted,_=adjust_verified_actions(combined,target.date())
    matches,audit=scan_r08_parallel(adjusted,day,workers=workers)
    groups={code:g for code,g in normalise(adjusted).loc[lambda x:x.code.isin({r["code"] for r in matches})].groupby("code",sort=False)}
    quote_by_code={q['code']:q for q in quotes}
    for r in matches:
        r.update(provisional=True,pattern_confirmed=False,observed_at_utc=times[r["code"]],source="KIS_PROVISIONAL",data_frequency="PROVISIONAL_DAILY",turnover_available=r["code"] not in missing_amount)
        if not r["turnover_available"]:
            r["traded_amount_krw"]=None
            r["amount_ratio20"]=None
        h=groups[r["code"]]
        # Research only: use the original raw OHLC/turnover to match the
        # frozen confirmed rule; never use corporate-action-transformed amounts.
        ctx=risk_context or {}
        sessions=ctx.get("sessions",[])
        raw=clean.loc[clean.code.eq(r["code"])].sort_values("date")
        prior=raw.tail(20)
        current=quote_by_code[r["code"]]
        amounts=list(prior["amount"])
        # Exact 20 preceding KRX sessions; no missing-session substitution.
        ratio=amount20_ratio(current.get("amount"),amounts,
                            [pd.Timestamp(d).date().isoformat() for d in prior.date],
                            sessions,day,reference) if ctx.get("calendar_basis")=="KRX_PRIOR_INDEX_PLUS_KIS_CURRENT_MINUTE_PROOF" and ctx.get("reference_day")==reference else None
        if "ENV20_LOWER_TOUCH" in str(r.get("signals","")).split(",") and ratio is not None and .5<=ratio<1:
            market=str(ref.loc[r["code"],"market"])
            bars=[dict(day=pd.Timestamp(b.date).date().isoformat(),market=str(b.market),open=float(b.open),high=float(b.high),low=float(b.low),close=float(b.close)) for b in raw.tail(40).itertuples()]
            bars.append(dict(day=day,market=market,**{k:current[k] for k in ("open","high","low","close")}))
            risk=observe(bars,sessions,market,day,times[r["code"]],ctx.get("indices",{}).get(market))
            risk["amount_ratio20_exact"]=ratio
            r["env20_f_observation_v1"]=risk
        stats=backtest(h,day,outcome_cutoff=reference)
        stats["limitations"]=stats.get("limitations",[])+["Current setup uses provisional KIS candle; completed outcomes end at prior reference; MARCAP history/calendar parity not independently certified."]
        chart=chart_rows(h,day,points=121)
        chart["data_frequency"]="PROVISIONAL_DAILY"
        chart["pattern_confirmed"]=False
        # Bound detail payload; preserve computed counts and returns, only trim
        # example lists / plotted history if required for remote storage.
        detail=dict(reference=reference,stats=stats,chart=chart)
        for examples in (12,6,3,0):
            for setup in stats["setups"]:
                for horizon in setup["horizons"].values():
                    horizon["cases"]=horizon.get("cases",[])[-examples:] if examples else []
            if len(json.dumps(detail,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode())<=42000:break
        retain_compact_chart_history(detail)
        r["provisional_research"]=detail
    return dict(day=day,status="KIS_PROVISIONAL",observed=len(quotes),eligible=audit["eligible_stocks"],excluded=excluded,items=matches,audit=audit,**coverage)

if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("history","quotes","day","reference","now","output"):p.add_argument("--"+k,required=True)
    p.add_argument("--risk-context")
    a=p.parse_args()
    history=pd.read_csv(a.history,dtype={"Code":str})
    result=scan_provisional(history,json.loads(Path(a.quotes).read_text()),a.day,a.reference,a.now,risk_context=json.loads(Path(a.risk_context).read_text()) if a.risk_context else None)
    Path(a.output).write_text(json.dumps(result,ensure_ascii=False,default=str,allow_nan=False))

