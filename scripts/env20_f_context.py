"""Build prior official index calendar; never use today's closing index in live decisions."""
import argparse,json,sys
from pathlib import Path
from datetime import date,timedelta
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"research"))
sys.path.insert(0,str(Path(__file__).resolve().parent))
from pattern_performance_env20_amount20_downside import load_index

def build(day,reference,loader=load_index,receipts=None):
    d=date.fromisoformat(day);r=date.fromisoformat(reference)
    if not r<d or d.weekday()>=5:raise ValueError("INVALID_SESSION")
    ix=loader((r-timedelta(days=100)).isoformat(),reference)
    sessions=list(ix["KOSPI"])
    if sessions!=list(ix["KOSDAQ"]) or len(sessions)<40 or sessions[-1]!=reference:raise ValueError("INDEX_REFERENCE_MISMATCH")
    # Keep unverified observations available for audit, not for live F decisions.
    shadow={m:[] for m in ix}
    for row in receipts or []:
        if isinstance(row,dict) and row.get("market") in shadow and row.get("day")==day and row.get("source")=="KIS_INDEX_UNVERIFIED":
            m=row["market"]
            shadow[m].append(dict(row,reference_day=sessions[-5],reference_close=ix[m][sessions[-5]]))
    return dict(sessions=sessions+[day],indices={},shadow_indices=shadow,reference_day=reference,
                prior_index_closes={m:{"reference_day":sessions[-5],"reference_close":v[sessions[-5]]} for m,v in ix.items()},
                calendar_basis="KRX_PRIOR_INDEX_PLUS_PROVISIONAL_DAY")
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("day","reference","out"):p.add_argument("--"+k,required=True)
    p.add_argument('--receipts')
    a=p.parse_args()
    Path(a.out).write_text(json.dumps(build(a.day,a.reference,receipts=json.loads(Path(a.receipts).read_text()) if a.receipts else None),allow_nan=False))
