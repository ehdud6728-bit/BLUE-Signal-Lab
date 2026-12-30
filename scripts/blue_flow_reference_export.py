"""Validate range artifact and export a compact, dated, display-only web reference."""
import argparse, hashlib, json, re
from datetime import date,datetime,timezone,timedelta
from pathlib import Path
MARKETS=("KOSPI","KOSDAQ"); ACTORS=("institution","foreign_total"); H=(1,3,5)
def need(ok,msg):
    if not ok:raise ValueError(msg)
def integer(x):return type(x) is int and 0<=x<=2**53-1
def day(x):
    try:return isinstance(x,str) and date.fromisoformat(x).isoformat()==x
    except (ValueError,TypeError):return False
def valid_code(c):return isinstance(c,str) and re.fullmatch(r"[0-9A-Z]{6}",c) is not None and c!="000000"
def group(g,days,exact=False):
    h=g.get("horizon");a=g.get("actor")
    need(h in H and a in ACTORS and g.get("days")==days[-h:],"GROUP_IDENTITY")
    n,k,p=g.get("eligible"),g.get("known"),g.get("positive")
    need(all(integer(v) for v in (n,k,p,g.get("missing"),g.get("membership_changes_excluded"))) and n>0 and 0<=p<=k<=n and g["missing"]==n-k,"GROUP_COUNTS")
    expect="EXACT_VERIFIED_CANDIDATE_POOL_ONLY" if exact else "COMPLETE_STABLE_MEMBERSHIP" if n==k else "OBSERVED_SUBSET_ONLY"
    need(g.get("scope")==expect and k>0 and (not exact or k==n),"GROUP_SCOPE")
    need(type(g.get("boundary_tie")) is bool,"GROUP_TIE")
    rows=g.get("rows");need(isinstance(rows,list) and len(rows)==min(10,p),"ROW_COUNT")
    codes=set();last=None;last_rank=0
    for i,r in enumerate(rows,1):
        code,v,rk=r.get("code"),r.get("net_krw"),r.get("observed_rank")
        need(valid_code(code) and code not in codes and integer(v) and v>0 and integer(rk),"ROW_INVALID")
        need(last is None or v<=last,"ROW_ORDER")
        want=last_rank if v==last else i
        need(rk==want and r.get("exact_check") in (("MATCH",) if exact else ("MATCH","NOT_SAMPLED")),"ROW_RANK")
        if last==v:need(code>rows[i-2]["code"],"ROW_TIE_ORDER")
        codes.add(code);last=v;last_rank=rk
    return {"horizon":h,"actor":a,"eligible":n,"known":k,"boundaryTie":g["boundary_tie"],
      "rows":[{"code":r["code"],"netKrw":r["net_krw"],"rank":r["observed_rank"],"checked":r["exact_check"]=="MATCH"} for r in rows]}
def export(raw,run_id):
    need(integer(run_id) and run_id>0,"RUN_ID")
    data=json.loads(raw);need(data.get("schema")=="BLUE_FLOW_RANK_RANGE_V1" and data.get("source")=="KRX_VIA_PYKRX_1_2_9" and data.get("mode")=="AFTER_CLOSE_RESEARCH_ONLY","SOURCE")
    days=data.get("days");need(isinstance(days,list) and len(days)==5 and all(day(d) for d in days) and days==sorted(set(days)) and days[-1]==data.get("target_day"),"DAYS")
    t=datetime.fromisoformat(data["observed_at_utc"]);need(t.tzinfo is not None,"RECEIPT")
    close=datetime.fromisoformat(days[-1]+"T18:00:00+09:00");need(t>=close and t<=datetime.now(timezone.utc)+timedelta(minutes=5),"RECEIPT")
    need(data.get("bulk_calls")==18 and integer(data.get("exact_calls")) and 0<data["exact_calls"]<=38,"CALL_COUNTS")
    markets=data.get("markets");need(isinstance(markets,list) and len(markets)==2 and {m.get("market") for m in markets}==set(MARKETS),"MARKETS")
    out=[];total=0;codes_by_market={}
    for m in markets:
        s=m.get("sample_count");need(integer(s) and 0<s<=19 and s==m.get("sample_complete") and m.get("sample_failed")==[] and m.get("mismatches")==0 and integer(m.get("overlap_checks")) and m["overlap_checks"]>0,"PARITY")
        total+=s;groups={};exact={};codes_by_market[m["market"]]=set()
        for is_exact,key,store in [(False,"groups",groups),(True,"exact_candidate_groups",exact)]:
            source=m.get(key);need(isinstance(source,list) and len(source)==6,"GROUP_COUNT")
            for g in source:
                v=group(g,days,is_exact);ident=(v["horizon"],v["actor"]);need(ident not in store,"GROUP_DUPLICATE")
                store[ident]=v
                codes_by_market[m["market"]].update(r["code"] for r in v["rows"])
                if is_exact:need(g.get("market_eligible")==groups[ident]["eligible"] and v["eligible"]<=s,"POOL_SCOPE")
                elif v["rows"]:need(v["rows"][0]["checked"],"TOP_SAMPLE")
        records=[]
        for h in H:
            for a in ACTORS:
                v,e=groups[h,a],exact[h,a]
                observed={r["code"]:r for r in v["rows"]}
                for r in e["rows"]:
                    if r["code"] in observed:need(observed[r["code"]]["checked"] and observed[r["code"]]["netKrw"]==r["netKrw"],"POOL_AMOUNT_PARITY")
                records.append({**v,"poolKnown":e["known"],"poolBoundaryTie":e["boundaryTie"],"poolRows":e["rows"]})
        out.append({"market":m["market"],"samples":s,"overlapChecks":m["overlap_checks"],"groups":records})
    need(total==data["exact_calls"] and not codes_by_market["KOSPI"]&codes_by_market["KOSDAQ"],"MARKET_OVERLAP_OR_SAMPLE")
    return {"schema":"BLUE_FLOW_WEB_REFERENCE_V1","day":days[-1],"days":days,"observedAt":data["observed_at_utc"],"source":"KRX_VIA_PYKRX_1_2_9","sourceRun":run_id,"sourceSha256":hashlib.sha256(raw).hexdigest(),"markets":out}

def main():
    p=argparse.ArgumentParser();p.add_argument("--input",required=True);p.add_argument("--run-id",required=True,type=int);p.add_argument("--output",required=True);args=p.parse_args()
    ref=export(Path(args.input).read_bytes(),args.run_id);out=Path(args.output)
    # Immutable same-day snapshot and no older overwrites.
    prefix="export const STOCK_FLOW_REFERENCE: unknown = "
    if out.exists():
        old=out.read_text(encoding="utf-8");need(prefix in old,"EXISTING_FORMAT")
        previous=json.loads(old.split(prefix,1)[1].strip().removesuffix(";"))
        need(previous["day"]<=ref["day"],"OLDER_SNAPSHOT")
        if previous["day"]==ref["day"]:
            need(previous["sourceSha256"]==ref["sourceSha256"],"SAME_DAY_SNAPSHOT_IMMUTABLE")
            print("BLUE_FLOW_REFERENCE_UNCHANGED",ref["day"]);return
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text("// Generated post-close KRX reference, no recommendation.\n"+prefix+json.dumps(ref,ensure_ascii=False,separators=(",",":"))+";\n",encoding="utf-8")
    print("BLUE_FLOW_REFERENCE_READY",ref["day"],ref["sourceSha256"])
if __name__=="__main__":main()
