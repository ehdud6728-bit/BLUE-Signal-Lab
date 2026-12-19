"""Frozen F rule shadow replay; no production writes. Outcomes never enter classification."""
import argparse,json,hashlib
from pathlib import Path
from datetime import date,timedelta
from collections import Counter
from statistics import mean
from pattern_performance_env20_trend import chart
from pattern_performance_env20_amount20_downside import load_index,summary,ASOF
from pattern_performance_short_execution import contiguous,need

H=(1,3,5,10,15)
def classify(history,market,index,day):
    days=list(index[market])
    if day not in days:return dict(chart_risk=None,market_risk=None,state="UNKNOWN")
    i=days.index(day)
    v=chart(history) if len(history)==41 and contiguous(history,market) and [b["day"] for b in history]==days[max(0,i-40):i+1] else {}
    cr=v["efficiency20"]<.25 and v["range_ratio"]>1.2 if v.get("range_ratio") is not None else None
    ret=100*(index[market][day]/index[market][days[i-5]]-1) if i>=5 else None
    mr=ret>=3 if ret is not None else None
    return dict(chart_risk=cr,market_risk=mr,state="RISK" if cr is True or mr is True else "CLEAR" if cr is False and mr is False else "UNKNOWN",index_pre5=ret,**v)

def replay(source,index,capture=None):
    need(source.get("format")=="BLUE_TURSO_EXIT_SOURCE_V1" and source.get("audits_readback_verified") is True,"SOURCE")
    days=[x["day"] for x in source["eod_days"]]
    need(days==sorted(set(days)) and all(x["expected"]==x["actual"] for x in source["eod_days"]),"AUDIT")
    need(list(index["KOSPI"])==list(index["KOSDAQ"]),"INDEX_CALENDAR")
    calendar=list(index["KOSPI"])
    need(all(d in calendar for d in days),"INDEX_COVERAGE")
    bars={(b["day"],b["code"]):b for b in source["bars"]}
    need(len(bars)==len(source["bars"]),"DUPLICATE_BAR")
    rows=[]; seen=set()
    for s in source["signals"]:
        d,c=s["day"],s["code"]
        if d<=ASOF or "ENV20_LOWER_TOUCH" not in s["names"]:continue
        need((d,c) not in seen,"DUPLICATE_SIGNAL");seen.add((d,c))
        i=calendar.index(d); b=bars[d,c];m=b["market"]
        prior=[bars.get((t,c),{}).get("amount") for t in calendar[max(0,i-20):i]]
        a=b.get("amount")
        if len(prior)!=20 or not all(type(x) is int and x>=0 for x in prior) or not sum(prior) or type(a) is not int or a<0:continue
        if not sum(prior)<=40*a or not 20*a<sum(prior):continue
        history=[bars.get((t,c)) for t in calendar[max(0,i-40):i+1]]
        risk=classify(history,m,index,d)
        row=dict(day=d,code=c,close=b["close"],**risk)
        for h in H:
            path=[bars.get((t,c)) for t in calendar[i:i+h+1]]
            row[str(h)]=100*(path[-1]["close"]/b["close"]-1) if len(path)==h+1 and contiguous(path,m) else None
        rows.append(row)
    if capture is not None:
        need(source['asof_day'] in source['research_audited_dates'],'CAPTURE_SIGNAL_AUDIT')
        capture.extend({k:v for k,v in r.items() if k not in map(str,H)} for r in rows if r['day']==source['asof_day'])
    report={}
    for h in H:
        mature=[dict(r,ret=r[str(h)]) for r in rows if r[str(h)] is not None]
        kept=[r for r in mature if r["state"]!="RISK"]
        report[str(h)]={"baseline":summary(mature),"retained":summary(kept),"risk":summary([r for r in mature if r["state"]=="RISK"]),"unknown":summary([r for r in mature if r["state"]=="UNKNOWN"]),"pending":len(rows)-len(mature),"cash_mean":sum(r["ret"] for r in kept)/len(mature) if mature else None,"equal_date_cash_mean":mean(sum(r["ret"] for r in kept if r["day"]==d)/sum(r["day"]==d for r in mature) for d in sorted({r["day"] for r in mature})) if mature else None}
    return dict(status="SHADOW_REPLAY_NOT_IMMUTABLE",n=len(rows),states=dict(Counter(r["state"] for r in rows)),horizons=report,limits=["NO_LIVE_CAPTURE","NO_CORPORATE_ACTION_PROOF","NO_PRODUCTION_PROMOTION"])

def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true");p.add_argument("--source",type=Path);p.add_argument("--out",type=Path);p.add_argument("--capture",type=Path);a=p.parse_args()
    if a.test:
        ds=[(date(2026,1,1)+timedelta(days=i)).isoformat() for i in range(41)]
        idx={"KOSPI":dict.fromkeys(ds,100.)};idx["KOSPI"][ds[-1]]=104.
        assert classify([],"KOSPI",idx,ds[-1])["state"]=="RISK"
        idx["KOSPI"][ds[-1]]=100.
        assert classify([],"KOSPI",idx,ds[-1])["state"]=="UNKNOWN"
        return
    raw=a.source.read_bytes();s=json.loads(raw);end=s["asof_day"];start=(date.fromisoformat(s["eod_days"][0]["day"])-timedelta(days=10)).isoformat()
    index=load_index(start,end); capture=[] if a.capture else None
    result=replay(s,index,capture);result["source_sha256"]=hashlib.sha256(raw).hexdigest();result["asof"]=end
    if a.capture:
        from datetime import datetime, timezone
        from zoneinfo import ZoneInfo
        now=datetime.now(timezone.utc)
        need(end==now.astimezone(ZoneInfo("Asia/Seoul")).date().isoformat(),"CAPTURE_NOT_TODAY")
        a.capture.write_text(json.dumps(dict(day=end,source_sha256=result["source_sha256"],index_sha256=hashlib.sha256(json.dumps(index,sort_keys=True).encode()).hexdigest(),rows=capture),allow_nan=False))
    a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(result,allow_nan=False,indent=2))
if __name__=="__main__":main()
