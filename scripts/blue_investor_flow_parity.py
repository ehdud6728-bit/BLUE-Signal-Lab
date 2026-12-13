"""Read-only cross-source parity. No inferred unit is approved for research."""
import json
import sys
import time
import unittest
from collections import Counter
from datetime import datetime
from blue_direction_flow import integer

CODES=("005930","000660","247540")
ANCHORS=("20261102","20261126")
ACTORS=("foreign_total","institution","individual","corporation")
COLS=("외국인합계","기관합계","개인","기타법인")
SCALES=(1,1000,10000,1000000)
def need(ok,msg):
    if not ok: raise ValueError(msg)
def dedup(data):
    need(data.get("schema")=="BLUE_FLOW_PARITY_INPUT_V1","PARITY_SCHEMA")
    records=data["records"]
    need(len(records)==6 and {(r["code"],r["anchor"]) for r in records}=={(c,a) for c in CODES for a in ANCHORS},"PARITY_REQUESTS")
    result={};conflicts=set();total=0
    for r in records:
        rows=r["rows"];seen=set()
        need(0<len(rows)<=150,"PARITY_RESPONSE_SIZE")
        for x in rows:
            d=x["day"];need(datetime.strptime(d,"%Y%m%d").strftime("%Y%m%d")==d and d<=r["anchor"] and d not in seen,"PARITY_DATE")
            seen.add(d)
            v=x["values"];need(len(v)==8 and all(type(y) is int and abs(y)<=2**53-1 for y in v),"PARITY_VALUES")
            key=(r["code"],d);total+=1
            if key in result and result[key]!=v: conflicts.add(key)
            result[key]=v
        need(r["anchor"] in seen,"PARITY_ANCHOR")
    for key in conflicts:result.pop(key,None)
    return result,{"response_rows":total,"unique_keys":len(result)+len(conflicts),"conflicting_keys":len(conflicts)}
def parse(frame,start,end):
    need(frame is not None and not frame.empty and frame.index.is_unique and set(COLS)<=set(frame.columns),"PARITY_KRX_FRAME")
    out={}
    for dt,r in frame.iterrows():
        d=dt.strftime("%Y%m%d");need(start<=d<=end and d not in out,"PARITY_KRX_DATE")
        v=[integer(r[c]) for c in COLS];need(sum(v)==0,"PARITY_KRX_BALANCE")
        out[d]=v
    return out
def compare(kis,krx):
    keys=sorted(set(kis)&set(krx));per_actor={}
    for i,a in enumerate(ACTORS):
        q=[(kis[k][i],krx[k][i]) for k in keys]
        m=[(kis[k][i+4],krx[k][i+4]) for k in keys]
        per_actor[a]={"matched_dates":len(keys),"quantity_exact":sum(x==y for x,y in q),"quantity_nonzero_pairs":sum(x!=0 or y!=0 for x,y in q),"quantity_max_abs_error":max((abs(x-y) for x,y in q),default=None),
          "amount_nonzero_pairs":sum(x!=0 or y!=0 for x,y in m),"amount_sign_agreement":sum((x>0)-(x<0)==(y>0)-(y<0) for x,y in m),
          "amount_scale_hypotheses":{str(s):{"exact":sum(x*s==y for x,y in m),"within_half_unit":sum(2*abs(x*s-y)<=s for x,y in m),"within_one_unit":sum(abs(x*s-y)<s for x,y in m),"max_abs_error_krw":max((abs(x*s-y) for x,y in m),default=None)} for s in SCALES}}
    return {"matched":len(keys),"missing_krx":len(set(kis)-set(krx)),"quantity_all_actors_exact":sum(kis[k][:4]==krx[k][:4] for k in keys),"kis_quantity_zero_sum":sum(sum(kis[k][:4])==0 for k in keys),"kis_raw_amount_sum_histogram":dict(Counter(str(sum(kis[k][4:])) for k in keys)),"actors":per_actor}
def run(path):
    from pykrx import stock
    kis,coverage=dedup(json.load(open(path,encoding="utf8")));krx={};statuses={}
    for c in CODES:
        dates=sorted(d for code,d in kis if code==c)
        if not dates: statuses[c]="NO_KIS";continue
        start,end=dates[0],dates[-1]
        try:
            q=parse(stock.get_market_trading_volume_by_date(start,end,c,detail=False),start,end)
            time.sleep(1)
            m=parse(stock.get_market_trading_value_by_date(start,end,c,detail=False),start,end)
            for d in set(q)&set(m):krx[(c,d)]=q[d]+m[d]
            statuses[c]={"status":"AVAILABLE","quantity_days":len(q),"amount_days":len(m),"common_days":len(set(q)&set(m))}
        except Exception: statuses[c]="KRX_UNAVAILABLE_OR_INVALID"
        time.sleep(1)
    print("BLUE_INVESTOR_FLOW_PARITY",json.dumps({"status":"DESCRIPTIVE_ONLY","coverage":coverage,"krx_status":statuses,"overall":compare(kis,krx),"by_stock":{c:compare({k:v for k,v in kis.items() if k[0]==c},krx) for c in CODES},"writes":0,"research_eligible":False,"limits":["THREE_STOCKS_ONLY","UNIT_HYPOTHESES_NOT_APPROVAL","NO_MISSING_ZERO_IMPUTATION","EXACT_KRX_MARKET_KIS_J","NO_RAW_ROWS"]},ensure_ascii=False))
class Tests(unittest.TestCase):
    def test_parity(self):
        k={("A","20261102"):[3,2,-4,-1,3,2,-4,-1]}
        r={("A","20261102"):[3,2,-4,-1,3000001,2000000,-4000000,-1000001]}
        a=compare(k,r)
        self.assertEqual(a["quantity_all_actors_exact"],1)
        self.assertEqual(a["actors"]["foreign_total"]["amount_scale_hypotheses"]["1000000"]["within_half_unit"],1)
        self.assertEqual(a["actors"]["foreign_total"]["amount_scale_hypotheses"]["1"]["within_one_unit"],0)
        self.assertEqual(compare(k,{})["missing_krx"],1)
    def test_overlap(self):
        rows=[{"code":c,"anchor":a,"rows":[{"day":"20261102","values":[0]*8}]+([{"day":a,"values":[0]*8}] if a!="20261102" else [])} for c in CODES for a in ANCHORS]
        data={"schema":"BLUE_FLOW_PARITY_INPUT_V1","records":rows}
        k,p=dedup(data);self.assertEqual((p["response_rows"],len(k),p["conflicting_keys"]),(9,6,0))
        rows[1]["rows"][0]["values"]=[1]*8
        k,p=dedup(data);self.assertEqual((len(k),p["conflicting_keys"]),(5,1))
if __name__=="__main__":
    if "--test" in sys.argv: unittest.main(argv=[sys.argv[0]])
    else:
        try:run(sys.argv[1])
        except Exception:
            print("BLUE_INVESTOR_FLOW_PARITY_FAILED")
            sys.exit(1)
