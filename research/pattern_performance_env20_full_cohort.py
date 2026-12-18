"""Full frozen cohort extension; research only, no production writes."""
import argparse,json,hashlib
from pathlib import Path
from collections import Counter,defaultdict
from statistics import mean,median
from pattern_performance_env20_risk_value import extract,collect_finance,RULES,summary,need,self_test

def evaluate(rows,rule):
    kept=[r for r in rows if not rule(r)]
    rejected=[r for r in rows if rule(r)]
    return dict(retained=summary(kept),excluded=summary(rejected),
        winner_retention=sum(r["ret"]>0 for r in kept)/sum(r["ret"]>0 for r in rows),
        cash_mean=sum(r["ret"] for r in kept)/len(rows),
        equal_date_cash_mean=mean(sum(r["ret"] for r in kept if r["day"]==d)/sum(r["day"]==d for r in rows) for d in sorted({r["day"] for r in rows})))

def analyze(rows,records):
    lookup={(r["day"],r["code"]):r for r in records}
    need(len(lookup)==len(records),"DUPLICATE_FINANCE")
    groups=defaultdict(list)
    for x in rows:
        f=lookup.get((x["day"],x["code"]),{})
        if "financial" in f:
            x["finance"]=f["financial"]
            for label,ok in (("WIN",x["ret"]>0),("LOSS",x["ret"]<0),("LOSS10",x["ret"]<=-10),("LOSS20",x["ret"]<=-20)):
                if ok:groups[(label,f["basis"],f["report_period"])].append(x["finance"])
    metrics=("revenue","operating_income","op_margin_pct","debt_equity_pct","operating_cf","assets")
    dist={"|".join(k):{"events":len(v),"metrics":{m:{"n":len(a),"median":median(a) if a else None} for m in metrics for a in [[r[m] for r in v if r.get(m) is not None]]}} for k,v in groups.items()}
    def weak(x):
        f=x.get("finance",{})
        return f.get("operating_income") is not None and f["operating_income"]<0
    def cash_negative(x):
        f=x.get("finance",{})
        return f.get("operating_cf") is not None and f["operating_cf"]<0
    bear=RULES[0][1];market=RULES[3][1]
    rules=[("BASELINE",lambda x:False),("BEAR_OR_MARKET",lambda x:bear(x) or market(x)),("BEAR_AND_MARKET",lambda x:bear(x) and market(x)),("NEGATIVE_OP",weak),("NEGATIVE_CF",cash_negative),("BEAR_AND_NEGATIVE_OP",lambda x:bear(x) and weak(x)),("MARKET_OR_BEAR_AND_NEGATIVE_OP",lambda x:market(x) or (bear(x) and weak(x)))]
    return dict(financial_events=sum("finance" in x for x in rows),financial_codes=len({x["code"] for x in rows if "finance" in x}),distributions=dist,rules={k:evaluate(rows,r) for k,r in rules},missing_policy="RETAIN",record_status=dict(Counter(r["status"] for r in records)))

def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true")
    for k in ("source","snapshot","out"):p.add_argument("--"+k,type=Path)
    a=p.parse_args()
    if a.test:
        self_test()
        rows=[dict(code="1",day="2026-11-10",ret=10),dict(code="2",day="2026-11-10",ret=-25)]
        z=analyze(rows,[])
        assert z["rules"]["NEGATIVE_OP"]["winner_retention"]==1 and z["rules"]["BASELINE"]["cash_mean"]==-7.5
        return
    raw=a.source.read_bytes();snap=a.snapshot.read_bytes()
    need(hashlib.sha256(snap).hexdigest()=="02adc26b48fae6e134cf613e602c91ba1c4dbd7eea2af5dce581c49634776242","FROZEN_HASH")
    rows,baseline,_,index_hash=extract(json.loads(raw),json.loads(snap))
    need(len({r["code"] for r in rows})==104,"CODE_COUNT")
    records=[];batches=[]
    for i in range(0,len(rows),15):
        batch=rows[i:i+15]
        report,rec=collect_finance([(r,None) for r in batch])
        records.extend(rec);batches.append(dict(requested=len(batch),returned=len(rec),status=report["status"],calls=report["calls"]))
    result=analyze(rows,records)
    result.update(status="RESEARCH_ONLY",baseline=baseline,batches=batches,source_sha256=hashlib.sha256(raw).hexdigest(),snapshot_sha256=hashlib.sha256(snap).hexdigest(),index_sha256=index_hash,limits=["IN_SAMPLE_ONLY","NO_INDEPENDENT_CORPORATE_ACTION_CHECK","NO_TECHNOLOGY_OR_COMMERCIALIZATION_VALIDATION","NO_HISTORICAL_GROWTH_VALIDATION","NO_PUBLIC_CASE_ROWS"])
    a.out.parent.mkdir(parents=True,exist_ok=True)
    a.out.write_text(json.dumps(result,ensure_ascii=False,allow_nan=False,indent=2))
    print("FULL_COHORT",json.dumps({"financial_events":result["financial_events"],"financial_codes":result["financial_codes"],"batches":batches}))
if __name__=="__main__":main()
