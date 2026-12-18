"""Build prior official index calendar; never use today's closing index in live decisions."""
import argparse,json,sys
from pathlib import Path
from datetime import date,timedelta
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"research"))
sys.path.insert(0,str(Path(__file__).resolve().parent))
from pattern_performance_env20_amount20_downside import load_index

def build(day,reference,loader=load_index):
    d=date.fromisoformat(day);r=date.fromisoformat(reference)
    if not r<d or d.weekday()>=5:raise ValueError("INVALID_SESSION")
    ix=loader((r-timedelta(days=100)).isoformat(),reference)
    sessions=list(ix["KOSPI"])
    if sessions!=list(ix["KOSDAQ"]) or len(sessions)<40 or sessions[-1]!=reference:raise ValueError("INDEX_REFERENCE_MISMATCH")
    return dict(sessions=sessions+[day],indices={},reference_day=reference,
                prior_index_closes={m:{"reference_day":sessions[-5],"reference_close":v[sessions[-5]]} for m,v in ix.items()},
                calendar_basis="KRX_PRIOR_INDEX_PLUS_PROVISIONAL_DAY")
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("day","reference","out"):p.add_argument("--"+k,required=True)
    a=p.parse_args()
    Path(a.out).write_text(json.dumps(build(a.day,a.reference),allow_nan=False))
