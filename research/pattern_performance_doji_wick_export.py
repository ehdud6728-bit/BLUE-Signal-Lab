"""Export verified aggregates only; keep the existing accepted recommendation archive separate."""
import argparse,json,re,math
from pathlib import Path
BINS=("LT30","30_50","50_70","70_90","GE90")
FIELDS=("n","wins","up_pct","mean_pct","median_pct","median_mae_pct","median_mfe_pct","full_path_n","dates","stocks")
def need(v,msg):
    if not v: raise ValueError(msg)
def row(r):
    a=[r[k] for k in FIELDS]
    n,w,u,m,med,mae,mfe,p,d,s=a
    need(all(type(v) is int and 0<=v<=n for v in (n,w,p,d,s)),"COUNTS")
    need((n==0 and all(v is None for v in (u,m,med,mae,mfe))) or (n>0 and all(type(v) in (int,float) and math.isfinite(v) for v in (u,m,med)) and abs(u-100*w/n)<=.000051 and ((p==0 and mae is None and mfe is None) or (p>0 and all(type(v) in (int,float) and math.isfinite(v) for v in (mae,mfe)) and mae<=0<=mfe))),"METRICS")
    return a
def window(w):
    rows={k:row(v) for k,v in {"ALL":w["all"],"LT70":w["contrasts"]["LT70"],"GE70":w["contrasts"]["GE70"],**w["bins"]}.items()}
    down={k:row(w["subgroups"]["prior_down"][k]) for k in BINS}
    need(set(w["bins"])==set(BINS),"BINS")
    for i in (0,1,7):
        need(sum(rows[k][i] for k in BINS)==rows["ALL"][i]==rows["LT70"][i]+rows["GE70"][i],"PARTITION")
        need(sum(rows[k][i] for k in BINS[:3])==rows["LT70"][i] and sum(rows[k][i] for k in BINS[3:])==rows["GE70"][i],"CONTRAST")
    need(all(down[k][0]<=rows[k][0] and down[k][1]<=rows[k][1] for k in BINS),"DOWN_SUBSET")
    cov={k:w["coverage"].get(k,0) for k in ("signals","endpoint_available","full_path","pending","missing_endpoint","missing_or_discontinuous_path")}
    need(all(type(v) is int and v>=0 for v in cov.values()) and cov["endpoint_available"]==rows["ALL"][0] and cov["full_path"]==rows["ALL"][7] and cov["signals"]==cov["endpoint_available"]+cov["pending"]+cov["missing_endpoint"],"COVERAGE")
    extreme={s:{k:row(w["extreme90"][s][k]) for k in ("ALL","LT50","LT70","LT90","GE90")} for s in ("all","prior_down")}
    for scope,base in (("all",rows),("prior_down",down)):
        x=extreme[scope]
        need(x["GE90"]==base["GE90"],"EXTREME90_EXACT")
        if scope=="all":
            need(x["ALL"]==rows["ALL"],"EXTREME90_ALL")
            need(x["LT70"]==rows["LT70"] and x["LT50"]==row(w["contrasts"]["LT50"]),"THRESHOLD_EXACT")
        for i in (0,1,7):
            need(x["ALL"][i]==sum(base[k][i] for k in BINS)==x["LT90"][i]+x["GE90"][i] and x["LT90"][i]==sum(base[k][i] for k in BINS[:-1]),"EXTREME90_PARTITION")
            need(x["LT50"][i]==sum(base[k][i] for k in BINS[:2]) and x["LT70"][i]==sum(base[k][i] for k in BINS[:3]),"THRESHOLD_PARTITION")
    return {"days":w["audited_signal_days"],"coverage":cov,"rows":rows,"down":down,"extreme90":extreme}
def build(report,snapshot,manifest,run_id):
    need(report["schema"]=="BLUE_ENV20_DOJI_WICK_V2_EXACT_CALENDAR" and report["status"]=="RESEARCH_ONLY" and report["asof"]==snapshot["asof"]==manifest["asof"] and report["source_sha256"]==manifest["source_sha256"] and manifest["source_unchanged"] is True and report["calendar_proof"]["provider"]=="XKRX_EXCHANGE_CALENDARS" and report["calendar_proof"]["version"]=="4.13.3","SOURCE_MISMATCH")
    need(all(re.fullmatch(r"[a-f0-9]{64}",report[k]) for k in ("source_sha256","calendar_sha256")) and re.fullmatch(r"[0-9]+",run_id),"PROVENANCE")
    recent={};forward={};start=None
    for h in ("1","3","5","10"):
        w=report["windows"][h]["recent28"]
        need(len(w["signal_days"])==28 and w["signal_days"][-1]==report["asof"] and (start is None or start==w["signal_days"][0]),"RECENT_SCOPE")
        start=w["signal_days"][0];recent[h]=window(w)
        fw=report["windows"][h]["forward_since_2026_12_17"]
        need(all("2026-12-17"<=d<=report["asof"] for d in fw["signal_days"]),"FORWARD_SCOPE")
        forward[h]=window(fw)
    return dict(schema="BLUE_DOJI_WICK_CENTER_V1",asof=report["asof"],source_sha256=report["source_sha256"],calendar_sha256=report["calendar_sha256"],run_id=run_id,recent_start=start,forward_start="2026-12-17",recent=recent,forward=forward)
def main():
    p=argparse.ArgumentParser()
    for k in ("report","snapshot","manifest","output"):p.add_argument("--"+k,type=Path,required=True)
    p.add_argument("--run-id",required=True);a=p.parse_args()
    data=build(*(json.loads(x.read_text()) for x in (a.report,a.snapshot,a.manifest)),a.run_id)
    text="// Generated audited aggregate; no raw cases or production recommendations.\nexport const DOJI_WICK_CENTER_DATA = "+json.dumps(data,ensure_ascii=False,separators=(",",":"),allow_nan=False)+";\n"
    tmp=a.output.with_suffix(".tmp");tmp.write_text(text);tmp.replace(a.output)
if __name__=="__main__":main()
