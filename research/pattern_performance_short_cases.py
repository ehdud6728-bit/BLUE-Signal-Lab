"""Private exact historical AI case index. No raw cases in public artifacts."""
import argparse, hashlib, json
from pathlib import Path
from collections import defaultdict
from pattern_performance_short_execution import exact_snapshot_population, need, contiguous

def build(source,snapshot):
    limited,days,groups,report,mismatches=exact_snapshot_population(source,snapshot)
    need(not mismatches,"CASE_SNAPSHOT_PARITY")
    idx={d:i for i,d in enumerate(days)}
    bars={(b["day"],b["code"]):b for b in limited["bars"]}
    names={(x["day"],x["code"]):x.get("stock_name_at_signal") for x in limited["signals"]}
    by=defaultdict(list)
    for group,events in groups.items():
        for c,d,p,close,future in events:
            by[group,p].append((c,d.isoformat(),close,future))
    targets={(r["group"],r["pattern"],r["horizon_trading_days"]):r for r in snapshot["recommendations"] if r["tier"]=="SHORT_RECOMMENDATION"}
    # Basic ranking rows are also viewable; do not promote them to recommendations.
    for row in report["rankings"]:
        key=("rankings",row["pattern"],row["horizon_trading_days"])
        if key not in targets:
            targets[key]={k:v for k,v in row.items() if k!="return_profile"}|{"group":"rankings","tier":"RANKING_ONLY"}
    out=[]
    for (group,pattern,h),rec in sorted(targets.items()):
        events=[x for x in by[group,pattern] if x[3].get(h) is not None]
        need(len(events)==rec["sample_count"]==len({(c,d) for c,d,_,_ in events}),"CASE_COUNT")
        rows=[]
        for c,d,close,future in sorted(events,key=lambda x:(x[1],x[0])):
            i=idx[d];b=bars[d,c];end=days[i+h];p=[bars.get((t,c)) for t in days[i:i+h+1]]
            need(b["close"]==close and bars[end,c]["close"]==future[h],"CASE_ENDPOINT")
            full=contiguous(p,b.get("market"))
            path=[{k:z[k] for k in ("day","open","high","low","close")} for z in p] if full else None
            rows.append(dict(code=c,day=d,name=names.get((d,c)),market=b.get("market"),close=close,end_day=end,end_close=future[h],path=path))
        out.append(dict(group=group,pattern=pattern,horizon=h,published=rec,rows=rows))
    return dict(schema="BLUE_PRIVATE_SHORT_CASES_V1",asof=snapshot["asof"],window_start=snapshot["window_start"],groups=out)

def capture_snapshot(candidate_path, accepted_path=None):
    """Select the exact bytes that the immutable archive will publish.
    A same-day repeat must target the accepted archive, never replace it.
    Reject a stale candidate rather than publish results for the wrong date.
    """
    raw=candidate_path.read_bytes()
    candidate=json.loads(raw)
    if accepted_path is None:
        return raw
    accepted_raw=accepted_path.read_bytes()
    accepted=json.loads(accepted_raw)
    need(candidate["asof"]>=accepted["asof"],"CASE_STALE_CANDIDATE")
    return accepted_raw if candidate["asof"]==accepted["asof"] else raw

def main():
    p=argparse.ArgumentParser()
    for k in ("source","snapshot","out"):p.add_argument("--"+k,type=Path,required=True)
    p.add_argument("--accepted-snapshot",type=Path)
    a=p.parse_args()
    raw=a.source.read_bytes();snap=capture_snapshot(a.snapshot,a.accepted_snapshot)
    result=build(json.loads(raw),json.loads(snap))
    result["source_sha256"]=hashlib.sha256(raw).hexdigest()
    result["snapshot_sha256"]=hashlib.sha256(snap).hexdigest()
    a.out.parent.mkdir(parents=True,exist_ok=True)
    a.out.write_text(json.dumps(result,ensure_ascii=False,separators=(",",":"),allow_nan=False),encoding="utf-8")
    print("BLUE_PRIVATE_SHORT_CASES_PARITY",result["asof"],"groups",len(result["groups"]),"rows",sum(len(x["rows"]) for x in result["groups"]))
if __name__=="__main__":main()
