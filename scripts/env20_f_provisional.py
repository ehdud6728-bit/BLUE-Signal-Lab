"""Pure provisional F observation. No I/O, no ranking changes.
Calendar and index observations must be supplied by an audited caller.
"""
from math import isfinite
from datetime import datetime
from zoneinfo import ZoneInfo

def amount20_ratio(current,amounts,days,sessions,day,reference):
    """Exact raw monetary eligibility against independently acquired session dates."""
    if (type(current) is not int or current<=0 or not isinstance(sessions,list)
        or len(sessions)<21 or sessions!=sorted(set(sessions))
        or sessions[-1]!=day or sessions[-2]!=reference or days!=sessions[-21:-1]
        or len(amounts)!=20):
        return None
    try:
        values=[int(v) for v in amounts]
        if any(not isfinite(v) or v!=i or i<0 for v,i in zip(amounts,values)):
            return None
    except (ValueError,TypeError,OverflowError):
        return None
    total=sum(values)
    return 20*current/total if total>0 else None

def verify_index_receipt(row,market,day,reference_day,reference_close,prior5_day,prior5_close):
    """Recheck provider identity, minute timestamp, KRX previous close; no promotion by caller time alone."""
    try:
        if market not in ("KOSPI","KOSDAQ") or row["source"]!="KIS_INDEX_MINUTE_PROOF" or row["market"]!=market or row["day"]!=day or row["eod_reference_day"]!=reference_day:
            return None
        if row["code"]!=("0001" if market=="KOSPI" else "1001"):
            return None
        names=("코스피","코스피종합","종합","KOSPI") if market=="KOSPI" else ("코스닥","코스닥종합","KOSDAQ")
        if row["market_name"] not in names:
            return None
        if not all(type(v) in (int,float) and isfinite(v) and v>0 for v in (row["value"],row["previous_close"],reference_close,prior5_close)):
            return None
        if abs(row["previous_close"]-reference_close)>0.005:
            return None
        observed=datetime.fromisoformat(row["observed_at"].replace("Z","+00:00"))
        tick=datetime.fromisoformat(row["tick_at"].replace("Z","+00:00"))
        if observed.tzinfo is None or tick.tzinfo is None:return None
        tz=ZoneInfo("Asia/Seoul")
        local=tick.astimezone(tz)
        if local.date().isoformat()!=day or observed.astimezone(tz).date().isoformat()!=day or local.weekday()>=5:
            return None
        seconds=local.hour*3600+local.minute*60+local.second
        if not 9*3600<=seconds<=15*3600+30*60 or not 0<=(observed-tick).total_seconds()<=180:
            return None
        return dict(row,source="KIS_INDEX_VERIFIED",reference_day=prior5_day,reference_close=prior5_close)
    except (KeyError,ValueError,TypeError,AttributeError,OverflowError):
        return None

def select_index(observations, market, day, observed_at, reference_day):
    """Select the latest eligible observation, never a future or stale receipt."""
    if isinstance(observations, dict):
        observations = [observations]
    if not isinstance(observations, list):
        return None
    try:
        at = datetime.fromisoformat(observed_at.replace("Z", "+00:00"))
        if at.tzinfo is None:
            return None
    except (ValueError, TypeError, AttributeError):
        return None
    candidates = []
    for row in observations:
        try:
            if row["market"] != market or row["day"] != day or row["reference_day"] != reference_day or row["source"] != "KIS_INDEX_VERIFIED":
                continue
            if not all(type(row[k]) in (int, float) and isfinite(row[k]) and row[k] > 0 for k in ("value", "reference_close")):
                continue
            t = datetime.fromisoformat(row["observed_at"].replace("Z", "+00:00"))
            tick = datetime.fromisoformat(row["tick_at"].replace("Z", "+00:00"))
            if (t.tzinfo is not None and tick.tzinfo is not None
                and t.astimezone(ZoneInfo("Asia/Seoul")).date().isoformat() == day
                and tick.astimezone(ZoneInfo("Asia/Seoul")).date().isoformat() == day
                and 0 <= (t-tick).total_seconds() <= 180 and 0 <= (at-t).total_seconds() <= 300
                and 0 <= (at-tick).total_seconds() <= 300):
                candidates.append((t, row))
        except (KeyError, ValueError, TypeError, AttributeError, OverflowError):
            continue
    if not candidates:
        return None
    latest = max(t for t, _ in candidates)
    rows = [r for t, r in candidates if t == latest]
    return rows[0] if all(r == rows[0] for r in rows) else None

def observe(bars, sessions, market, day, observed_at, index=None):
    out=dict(state="UNKNOWN",chart_risk=None,market_risk=None,
             efficiency20=None,range_ratio=None,index_pre5=None,
             basis="KIS_PROVISIONAL",day=day,observed_at=observed_at)
    def num(x): return type(x) in (int,float) and isfinite(x) and x>0
    def stamp(x):
        t=datetime.fromisoformat(x.replace("Z","+00:00"))
        if t.tzinfo is None: raise ValueError("NAIVE_CLOCK")
        return t
    try:
        at=stamp(observed_at)
        if at.astimezone(ZoneInfo("Asia/Seoul")).date().isoformat()!=day: return out
        if market not in ("KOSPI","KOSDAQ") or sessions!=sorted(set(sessions)) or not sessions or sessions[-1]!=day:return out
        if len(sessions)>=41 and len(bars)==41 and [b["day"] for b in bars]==sessions[-41:]:
            valid=all(b["market"]==market and all(num(b[k]) for k in ("open","high","low","close")) and b["low"]<=min(b["open"],b["close"])<=max(b["open"],b["close"])<=b["high"] for b in bars)
            if valid and all(abs(b["open"]/a["close"]-1)<.4 for a,b in zip(bars,bars[1:])):
                def window(bs):
                    cs=[b["close"] for b in bs]
                    path=sum(abs(y-x) for x,y in zip(cs,cs[1:]))
                    return abs(cs[-1]-cs[0])/path if path else 0,sum((b["high"]-b["low"])/b["close"] for b in bs)/len(bs)
                e,a=window(bars[-20:]);_,b=window(bars[-40:-20])
                out["efficiency20"]=e
                if b>0:
                    out["range_ratio"]=a/b
                    out["chart_risk"]=e<.25 and a/b>1.2
        index=select_index(index,market,day,observed_at,sessions[-6]) if len(sessions)>=6 else None
        if index and len(sessions)>=6 and index["market"]==market and index["day"]==day and index["reference_day"]==sessions[-6] and index["source"]=="KIS_INDEX_VERIFIED" and num(index["value"]) and num(index["reference_close"]):
            it=stamp(index["observed_at"])
            if it.astimezone(ZoneInfo("Asia/Seoul")).date().isoformat()==day and 0<=(at-it).total_seconds()<=300:
                ret=100*(index["value"]/index["reference_close"]-1)
                out.update(index_pre5=ret,market_risk=ret>=3)
    except (KeyError,TypeError,ValueError,AttributeError,ZeroDivisionError,IndexError):
        pass
    c,m=out["chart_risk"],out["market_risk"]
    out["state"]="RISK" if c is True or m is True else "CLEAR" if c is False and m is False else "UNKNOWN"
    return out

