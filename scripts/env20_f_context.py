"""Build prior official index calendar; never use today's closing index in live decisions."""
import argparse,json,sys
from pathlib import Path
from datetime import date,timedelta
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"research"))
sys.path.insert(0,str(Path(__file__).resolve().parent))
from env20_f_provisional import verify_index_receipt

def build(day,reference,loader=None,receipts=None,allow_verified_minutes=False):
    if loader is None:
        from pattern_performance_env20_amount20_downside import load_index
        loader=load_index
    d=date.fromisoformat(day);r=date.fromisoformat(reference)
    if not r<d or d.weekday()>=5:raise ValueError("INVALID_SESSION")
    ix=loader((r-timedelta(days=100)).isoformat(),reference)
    sessions=list(ix["KOSPI"])
    if sessions!=list(ix["KOSDAQ"]) or len(sessions)<40 or sessions[-1]!=reference:raise ValueError("INDEX_REFERENCE_MISMATCH")
    # Staged evidence remains shadow-only until real-session parity is approved.
    shadow={m:[] for m in ix};verified={m:[] for m in ix}
    for row in receipts or []:
        if not isinstance(row,dict) or row.get("market") not in ix:continue
        m=row["market"]
        proof=verify_index_receipt(row,m,day,reference,ix[m][reference],sessions[-5],ix[m][sessions[-5]])
        shadow[m].append(dict(row,verification_candidate=proof is not None))
        if allow_verified_minutes and proof is not None:verified[m].append(proof)
    current_session_proven=all(any(r["verification_candidate"] for r in shadow[m]) for m in ("KOSPI","KOSDAQ"))
    return dict(sessions=sessions+[day] if current_session_proven else sessions,indices=verified if current_session_proven else {},shadow_indices=shadow,reference_day=reference,
                prior_index_closes={m:{"reference_day":sessions[-5],"reference_close":v[sessions[-5]]} for m,v in ix.items()},
                calendar_basis="KRX_PRIOR_INDEX_PLUS_KIS_CURRENT_MINUTE_PROOF" if current_session_proven else "CURRENT_SESSION_UNVERIFIED")
if __name__=="__main__":
    p=argparse.ArgumentParser()
    for k in ("day","reference","out"):p.add_argument("--"+k,required=True)
    p.add_argument('--receipts')
    p.add_argument('--verified-minutes',action='store_true')
    a=p.parse_args()
    Path(a.out).write_text(json.dumps(build(a.day,a.reference,receipts=json.loads(Path(a.receipts).read_text()) if a.receipts else None,allow_verified_minutes=a.verified_minutes),allow_nan=False))

