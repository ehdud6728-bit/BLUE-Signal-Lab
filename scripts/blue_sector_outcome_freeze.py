"""Freeze only the audited signal-date inputs. No subsequent outcome data read."""
import argparse,json
from pathlib import Path
from blue_sector_price_export import export
from blue_flow_sector_research import digest

def freeze(price,sector,range_path,price_sha,sector_sha,range_sha,run_id):
    receipt=export(price,sector,range_path,price_sha,sector_sha,range_sha,run_id)
    p=json.loads(Path(price).read_bytes());markets=[]
    for m in p["markets"]:
        w=next(w for w in m["windows"] if w["horizon"]==5)
        d0=m["price_rows"][p["target_day"]]
        rows=[]
        for r in w["rows"]:
            c=r["code"];v=d0[c]
            rows.append([c,r["industry"],v[0],v[1],r["institution"],r["foreign_total"],r["price"]["relative_pp"] if r["price"] else None])
        # Frozen anchor schema compact rows: code, industry, close, volume, I5, F5, relative5.
        markets.append({"market":m["market"],"rows_sha256":digest(rows),"rows":rows})
    return {"schema":"BLUE_SECTOR_OUTCOME_ANCHOR_V1","day":receipt["day"],"price_days":receipt["days"],
            "observed_at_utc":receipt["observedAt"],"price_run":run_id,"flow_run":receipt["flowRun"],
            "price_sha256":price_sha,"sector_sha256":sector_sha,"range_sha256":range_sha,
            "row_fields":["code","industry","close","volume","institution_5","foreign_total_5","relative_5_pp"],"markets":markets}

if __name__=="__main__":
    p=argparse.ArgumentParser()
    for name in ["price","sector","range","price-sha","sector-sha","range-sha","output"]:p.add_argument("--"+name,required=True)
    p.add_argument("--run-id",type=int,required=True);a=p.parse_args()
    v=freeze(a.price,a.sector,a.range,a.price_sha,a.sector_sha,a.range_sha,a.run_id)
    target=Path(a.output);target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(json.dumps(v,ensure_ascii=False,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8")
