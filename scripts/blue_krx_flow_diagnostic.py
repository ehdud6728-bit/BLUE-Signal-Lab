"""Diagnose KRX investor endpoint coverage without relaxing research gates."""
import json
import time
from pathlib import Path
from blue_direction_flow import ACTORS, integer
ROOT=Path("output/direction")
DAYS=("2026-10-01","2026-11-02","2026-11-26")
CODES=("005930","000660","247540")
def shape(frame):
    if frame is None or frame.empty: return {}, "EMPTY"
    if not frame.index.is_unique or not {"매도거래대금","매수거래대금","순매수거래대금"}<=set(frame.columns): return {}, "BAD_SHAPE"
    out={}
    for code,sell,buy,net in zip(frame.index,frame["매도거래대금"],frame["매수거래대금"],frame["순매수거래대금"]):
        c=str(code).zfill(6);a,b,v=integer(sell),integer(buy),integer(net)
        if c in out or a<0 or b<0 or b-a!=v: return {}, "BAD_ROW"
        out[c]=v
    return out,"OK"
def coverage(tables,eligible):
    sets=[set(v)&eligible for v in tables.values()]
    return {"eligible":len(eligible),"per_actor":{k:len(set(v)&eligible) for k,v in tables.items()},"intersection":len(set.intersection(*sets)) if sets else 0,"union":len(set.union(*sets)) if sets else 0}
def run():
    from pykrx import stock
    plan=json.loads((ROOT/"flow-plan.json").read_text())
    assert plan["schema"]=="BLUE_DIRECTION_FLOW_PLAN_V1"
    report=[]
    for day in DAYS:
        d=day.replace("-","");eligible=set(plan["universe"][day]);all_data={};split_data={};statuses={}
        for key,actor in ACTORS.items():
            split_data[key]={}
            for market in ("ALL","KOSPI","KOSDAQ"):
                try: rows,status=shape(stock.get_market_net_purchases_of_equities(d,d,market,actor))
                except Exception: rows,status={},"PROVIDER_OR_PARSE_FAILURE"
                statuses[key+"|"+market]={"status":status,"rows":len(rows),"matched":len(set(rows)&eligible)}
                if market=="ALL":all_data[key]=rows
                else:
                    if set(split_data[key])&set(rows):statuses[key+"|"+market]["status"]="DUP_SPLIT"
                    else:split_data[key].update(rows)
                time.sleep(.65)
        # No zero imputation: check exact-day single ticker endpoint and compare present values.
        samples={"valid":0,"balanced":0,"all_match":0,"split_match":0,"missing_all":0,"missing_split":0}
        for code in CODES:
            if code not in eligible:continue
            try:
                f=stock.get_market_trading_value_by_date(d,d,code,detail=False)
                if len(f)!=1 or f.index[0].strftime("%Y-%m-%d")!=day:continue
                r=f.iloc[0];actual={k:integer(r[v]) for k,v in (("institution","기관합계"),("individual","개인"),("corporation","기타법인"),("foreign_total","외국인합계"))}
                samples["valid"]+=1;samples["balanced"]+=int(sum(actual.values())==0)
                for key,t in (("all",all_data),("split",split_data)):
                    if not all(code in t[a] for a in ACTORS):samples["missing_"+key]+=1;continue
                    samples[key+"_match"]+=int(all(actual[a]==t[a][code] for a in ("institution","individual","corporation")) and actual["foreign_total"]==t["foreign"][code]+t["other_foreign"][code])
            except Exception:pass
            finally:time.sleep(.65)
        report.append({"day":day,"all":coverage(all_data,eligible),"split":coverage(split_data,eligible),"statuses":statuses,"exact_date_samples":samples})
    print("BLUE_KRX_FLOW_DIAGNOSTIC",json.dumps({"days":report,"writes":0,"zero_imputed":0,"research_eligible":False},ensure_ascii=False))
def test():
    a=coverage({"A":{"1":1,"2":0},"B":{"2":0,"3":1}},{"1","2","3"})
    assert a["intersection"]==1 and a["union"]==3 and a["per_actor"]=={"A":2,"B":2}
    print("BLUE_KRX_FLOW_DIAGNOSTIC_TESTS 1")
if __name__=="__main__":
    import sys
    test() if "--test" in sys.argv else run()
