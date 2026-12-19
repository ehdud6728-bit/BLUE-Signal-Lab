"""Official index session list, independently acquired from the EOD audit table."""
import argparse,json,sys
from datetime import date,timedelta
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"research"))

def build(first,cutoff,loader=None):
    if loader is None:
        from pattern_performance_env20_amount20_downside import load_index
        loader=load_index
    first=date.fromisoformat(first)
    end=date.fromisoformat(cutoff)
    if first>end:raise ValueError("F_CALENDAR_RANGE")
    start=(first-timedelta(days=100)).isoformat()
    ix=loader(start,cutoff)
    days=list(ix["KOSPI"])
    if days!=list(ix["KOSDAQ"]) or days!=sorted(set(days)) or first.isoformat() not in days:
        raise ValueError("F_CALENDAR_DISAGREES")
    if any(not start<=d<=cutoff for d in days):
        raise ValueError("F_CALENDAR_BOUNDS")
    return dict(source="KRX_KOSPI_KOSDAQ_INDEX_CALENDAR",start=start,cutoff=cutoff,sessions=days)

if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("first","cutoff","out"):p.add_argument("--"+k,required=True)
    a=p.parse_args()
    Path(a.out).write_text(json.dumps(build(a.first,a.cutoff),allow_nan=False))
