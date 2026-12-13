"""Fixed-date sparse/smaller-cap sample. Read only; selection before KIS comparison."""
import hashlib
import json
import os
import sys
import time
import unittest
from blue_direction_flow import ACTORS, integer
from blue_krx_flow_diagnostic import shape
from blue_investor_flow_parity import parse, compare, need

DAY="2026-11-26"
ANCHOR=DAY.replace("-","")
SOURCE="48e936147d4bb560f36c62545bccae3b48aa1a185ff41b3ff81740fc7be5e3cf"
EXCLUDE={"005930","000660","247540"}
MARKETS=("KOSPI","KOSDAQ")
KEYS=("foreign","other_foreign","institution")
def sha(x):return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(",",":")).encode()).hexdigest()
def load(path):
    with open(path,encoding="utf8") as f:return json.load(f)
def save(path,obj):
    with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),"w",encoding="utf8") as f:json.dump(obj,f,ensure_ascii=False)
def select(eligible,caps,tables):
    targets=[];stats={}
    need(all(tables[k] for k in KEYS),"SPARSE_TABLE_EMPTY")
    for market in MARKETS:
        ranked=sorted(((c,v) for c,v in caps[market].items() if c in eligible and c not in EXCLUDE and v>0),key=lambda x:(x[1],x[0]))
        need(len(ranked)>=9,"SPARSE_POOL_SMALL")
        # Lower two thirds within market among frozen event tickers; no future returns.
        lower=ranked[:2*len(ranked)//3]
        missing=[c for c,_ in lower if any(c not in tables[k] for k in KEYS)]
        full=[c for c,_ in lower if all(c in tables[k] for k in KEYS)]
        need(len(missing)>=2 and len(full)>=1,"SPARSE_STRATUM_EMPTY")
        picks=[(missing[len(missing)//4],"MISSING"),(missing[3*len(missing)//4],"MISSING"),(full[len(full)//2],"COMPLETE")]
        for c,label in picks:
            targets.append({"code":c,"anchor":ANCHOR,"market":market,"stratum":label,"missing":[k for k in KEYS if c not in tables[k]]})
        stats[market]={"eligible":len(ranked),"lower_two_thirds":len(lower),"missing":len(missing),"complete":len(full)}
    need(len({t["code"] for t in targets})==6,"SPARSE_DUPLICATE")
    return targets,stats
def build(plan,output):
    from pykrx import stock
    p=load(plan)
    need(p["schema"]=="BLUE_DIRECTION_FLOW_PLAN_V1" and p["source_digest"]==SOURCE and len(p["events"])==3775 and len(p["calendar"])==40 and DAY in p["calendar"],"SPARSE_PLAN")
    eligible={e["code"] for e in p["events"]}&set(p["universe"][DAY])
    caps={}
    for m in MARKETS:
        f=stock.get_market_cap_by_ticker(ANCHOR,market=m)
        need(f is not None and not f.empty and f.index.is_unique and "시가총액" in f.columns,"SPARSE_CAP_FRAME")
        caps[m]={str(c).zfill(6):integer(v) for c,v in f["시가총액"].items()}
        time.sleep(1)
    need(not set(caps["KOSPI"])&set(caps["KOSDAQ"]),"SPARSE_MARKET_OVERLAP")
    tables={}
    for k in KEYS:
        t,status=shape(stock.get_market_net_purchases_of_equities(ANCHOR,ANCHOR,"ALL",ACTORS[k]))
        need(status=="OK","SPARSE_BULK_INVALID")
        tables[k]=t
        time.sleep(1)
    targets,stats=select(eligible,caps,tables)
    manifest={"schema":"BLUE_FLOW_SPARSE_SAMPLE_V1","source_digest":SOURCE,"day":DAY,"targets":targets,"pool":stats}
    save(output,manifest)
    print("BLUE_FLOW_SPARSE_SELECTION",json.dumps({"day":DAY,"sample_sha256":sha(manifest),"pool":stats,"selected":6,"missing":4,"complete":2,"writes":0}))
def compare_sample(data,manifest,stock,wait=time.sleep):
    need(manifest["schema"]=="BLUE_FLOW_SPARSE_SAMPLE_V1" and manifest["source_digest"]==SOURCE and manifest["day"]==DAY,"SPARSE_MANIFEST")
    ts=manifest["targets"]
    codes={t["code"] for t in ts}
    need(len(ts)==len(codes)==6 and not codes&EXCLUDE and all(t["anchor"]==ANCHOR and t["market"] in MARKETS and t["stratum"] in ("MISSING","COMPLETE") and bool(t["missing"])==(t["stratum"]=="MISSING") for t in ts),"SPARSE_TARGETS")
    need(all(sum(t["market"]==m and t["stratum"]=="MISSING" for t in ts)==2 and sum(t["market"]==m and t["stratum"]=="COMPLETE" for t in ts)==1 for m in MARKETS),"SPARSE_STRATA")
    need(data["schema"]=="BLUE_FLOW_PARITY_INPUT_V1" and len(data["records"])==6 and {(r["code"],r["anchor"]) for r in data["records"]}=={(c,ANCHOR) for c in codes},"SPARSE_INPUT")
    from datetime import datetime
    kis={};krx={};statuses={}
    for r in data["records"]:
        need(0<len(r["rows"])<=150,"SPARSE_ROWS")
        c=r["code"]
        for x in r["rows"]:
            d=x["day"];v=x["values"]
            need(datetime.strptime(d,"%Y%m%d").strftime("%Y%m%d")==d and d<=ANCHOR and (c,d) not in kis and len(v)==8 and all(type(y) is int and abs(y)<=2**53-1 for y in v),"SPARSE_ROW")
            kis[(c,d)]=v
        need((c,ANCHOR) in kis,"SPARSE_ANCHOR")
    for c in sorted(codes):
        dates=sorted(d for code,d in kis if c==code)
        try:
            q=parse(stock.get_market_trading_volume_by_date(dates[0],dates[-1],c,detail=False),dates[0],dates[-1])
            wait(1)
            a=parse(stock.get_market_trading_value_by_date(dates[0],dates[-1],c,detail=False),dates[0],dates[-1])
            for d in set(q)&set(a):krx[(c,d)]=q[d]+a[d]
            statuses[c]="AVAILABLE"
        except Exception:statuses[c]="UNAVAILABLE_OR_INVALID"
        wait(1)
    def summary(targets,anchor_only=False):
        cs={t["code"] for t in targets}
        return compare({k:v for k,v in kis.items() if k[0] in cs and (not anchor_only or k[1]==ANCHOR)},krx)
    # Anchor recovery means a previously absent bulk actor can be compared against
    # a KRX exact-date series. It does not imply a missing bulk value equals zero.
    recovery=[]
    for t in ts:
        c=t["code"];k=(c,ANCHOR);q=kis[k];a=krx.get(k)
        item={"market":t["market"],"stratum":t["stratum"],"missing_actors":t["missing"],"exact_krx_available":a is not None}
        if a is not None:
            item.update(quantity_exact=q[:4]==a[:4],amount_within_half_million=all(abs(x*1000000-y)<=500000 for x,y in zip(q[4:],a[4:])),krx_foreign_total_zero=a[4]==0,krx_institution_zero=a[5]==0,kis_foreign_amount_zero=q[4]==0,kis_institution_amount_zero=q[5]==0)
        recovery.append(item)
    return {"status":"DESCRIPTIVE_ONLY","sample_sha256":sha(manifest),"response_rows":len(kis),"available_series":sum(v=="AVAILABLE" for v in statuses.values()),"overall":summary(ts),"missing_group":summary([t for t in ts if t["stratum"]=="MISSING"]),"complete_group":summary([t for t in ts if t["stratum"]=="COMPLETE"]),"anchor_recovery":recovery,"writes":0,"research_eligible":False,"limits":["SIX_FIXED_SAMPLE_STOCKS","LOWER_TWO_THIRDS_BY_CAP_WITHIN_FROZEN_EVENTS","NOT_ORIGINAL_1048_UNQUERIED_IDENTITIES","NO_RAW_ROWS","NO_ZERO_IMPUTATION"]}
class Tests(unittest.TestCase):
    def test_selection(self):
        caps={m:{str(100*(i+1)+j).zfill(6):j+1 for j in range(12)} for i,m in enumerate(MARKETS)}
        es=set().union(*[set(x) for x in caps.values()])
        tables={k:{c:0 for c in es if int(c)%100>=4} for k in KEYS}
        ts,stats=select(es,caps,tables)
        self.assertEqual(len(ts),6)
        self.assertEqual(sum(t["stratum"]=="MISSING" for t in ts),4)
        self.assertEqual(select(es,caps,tables)[0],ts)
        with self.assertRaises(ValueError):select(es,caps,{k:{c:0 for c in es} for k in KEYS})
    def test_reject_old_benchmarks(self):
        with self.assertRaises(ValueError):compare_sample({},{"schema":"BLUE_FLOW_SPARSE_SAMPLE_V1","source_digest":SOURCE,"day":DAY,"targets":[{"code":"005930"}]*6},None)
if __name__=="__main__":
    if "--test" in sys.argv:unittest.main(argv=[sys.argv[0]])
    else:
        try:
            if sys.argv[1]=="select":build(sys.argv[2],sys.argv[3])
            elif sys.argv[1]=="compare":
                from pykrx import stock
                print("BLUE_FLOW_SPARSE_PARITY",json.dumps(compare_sample(load(sys.argv[2]),load(sys.argv[3]),stock),ensure_ascii=False))
            else:raise ValueError("MODE")
        except Exception as e:
            print("BLUE_FLOW_SPARSE_FAILED",str(e) if str(e).startswith("SPARSE_") and str(e).replace("_","").isalnum() else "SANITIZED")
            sys.exit(1)
