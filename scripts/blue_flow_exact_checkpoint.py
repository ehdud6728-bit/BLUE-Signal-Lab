"""Frozen-cohort KRX exact-series coverage only. Encrypted resumable state; no outcomes."""
import gzip
import hashlib
import io
import json
import os
import re
import sys
import time
import unittest
from collections import Counter
from datetime import date
from pathlib import Path
from blue_direction_flow import exact_series, features, prior_flow_features

SOURCE="48e936147d4bb560f36c62545bccae3b48aa1a185ff41b3ff81740fc7be5e3cf"
SCHEMA="BLUE_FLOW_EXACT_CHECKPOINT_V1"
ACTORS=("foreign_total","institution","individual","corporation")
LIMIT=600
MAX_BYTES=64*1024*1024
def need(ok,msg):
    if not ok:raise ValueError(msg)
def raw(obj):return json.dumps(obj,sort_keys=True,separators=(",",":"),allow_nan=False).encode()
def sha(b):return hashlib.sha256(b).hexdigest()
def read(path):
    with open(path,encoding="utf8") as f:return json.load(f)
def canonical_day(d):
    return isinstance(d,str) and date.fromisoformat(d).isoformat()==d
def plan_scope(p,production=True):
    cal=p["calendar"];events=p["events"];u=p["universe"]
    need(p["schema"]=="BLUE_DIRECTION_FLOW_PLAN_V1" and p["source_digest"]==SOURCE,"CHECKPOINT_PLAN_SOURCE")
    need(cal==sorted(set(cal)) and all(canonical_day(d) for d in cal) and all(d in u for d in cal),"CHECKPOINT_CALENDAR")
    if production:need(len(cal)==40 and len(events)==3775 and max(e["day"] for e in events)=="2026-11-26","CHECKPOINT_FIXED_COHORT")
    eligible={d:set(u[d]) for d in cal}
    idx={d:i for i,d in enumerate(cal)};required={};seen=set()
    for e in events:
        c,d=e["code"],e["day"]
        need(re.fullmatch(r"[0-9A-Z]{6}",c) and d in idx and c in eligible[d] and (c,d) not in seen,"CHECKPOINT_EVENT")
        seen.add((c,d))
        for t in cal[max(0,idx[d]-20):idx[d]+1]:
            if c in eligible[t]:required.setdefault(c,set()).add(t)
    return {c:sorted(ds) for c,ds in required.items()}
def fresh():return {"schema":SCHEMA,"source":SOURCE,"series":{}}
def validate(state,scope):
    need(state["schema"]==SCHEMA and state["source"]==SOURCE and set(state["series"])<=set(scope),"CHECKPOINT_STATE")
    for c,r in state["series"].items():
        need(r["status"] in ("COMPLETE","PARTIAL","UNAVAILABLE") and isinstance(r["days"],dict) and set(r["days"])<=set(scope[c]),"CHECKPOINT_RECORD")
        need((r["status"]=="COMPLETE")== (set(r["days"])==set(scope[c])) and (r["status"]=="UNAVAILABLE")== (not r["days"]),"CHECKPOINT_STATUS")
        for v in r["days"].values():
            need(set(v)==set(ACTORS) and all(type(x) is int and abs(x)<=2**53-1 for x in v.values()) and sum(v.values())==0,"CHECKPOINT_BALANCE")
def collect(state,scope,calendar,stock,limit=LIMIT,wait=time.sleep,fetch=exact_series,initial_streak=0,deadline=None,clock=time.monotonic,checkpoint=None):
    need(1<=limit<=LIMIT,"CHECKPOINT_LIMIT")
    pending=sorted(set(scope)-set(state["series"]),key=lambda c:(-len(scope[c]),c))
    streak=initial_streak;attempted=0
    for c in pending[:limit]:
        if streak>=3 or (deadline is not None and clock()>=deadline):break
        ds=scope[c];attempted+=1
        try:
            result=fetch(stock,c,ds[0],ds[-1],calendar)
            rows={d:result[d] for d in ds if d in result}
            status="COMPLETE" if len(rows)==len(ds) else "PARTIAL" if rows else "UNAVAILABLE"
            # Validate each accepted row before adding to encrypted state.
            trial={"schema":SCHEMA,"source":SOURCE,"series":{c:{"status":status,"days":rows}}}
            validate(trial,scope)
            state["series"][c]=trial["series"][c]
            streak=streak+1 if status=="UNAVAILABLE" else 0
        except Exception:
            state["series"][c]={"status":"UNAVAILABLE","days":{}}
            streak+=1
        if checkpoint and attempted%100==0:checkpoint(state)
        wait(.65)
    return {"attempted_this_run":attempted,"stopped_provider_streak":streak>=3,"unattempted_codes":len(set(scope)-set(state["series"])),"consecutive_unavailable":streak,"deadline_reached":deadline is not None and clock()>=deadline}
def summarize(state,scope,p):
    series=state["series"];cal=p["calendar"];idx={d:i for i,d in enumerate(cal)}
    coverage={}
    for offset,label in ((0,"D0"),(1,"D_MINUS_1")):
        coverage[label]={}
        for n in (1,3,5,10,20):
            complete=0
            for e in p["events"]:
                end=idx[e["day"]]-offset+1
                if end<n:continue
                days=series.get(e["code"],{}).get("days",{})
                complete+=int(all(d in days for d in cal[end-n:end]))
            coverage[label][str(n)]={"known_events":complete,"unknown_events":len(p["events"])-complete}
    return {"events":len(p["events"]),"required_codes":len(scope),"attempted_codes":len(series),"series_status":dict(Counter(r["status"] for r in series.values())),"required_stock_days":sum(map(len,scope.values())),"available_stock_days":sum(len(r["days"]) for r in series.values()),"feature_window_coverage":coverage}
def key():
    k=os.environ.get("BLUE_RESEARCH_CACHE_KEY","")
    need(re.fullmatch(r"[0-9A-Fa-f]{64}",k),"CHECKPOINT_KEY")
    return bytes.fromhex(k)
def seal(state,k):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    b=raw(state);need(0<len(b)<=MAX_BYTES,"CHECKPOINT_SIZE")
    digest=sha(b);nonce=os.urandom(12)
    aad=(SCHEMA+"|"+SOURCE+"|"+digest).encode()
    return {"schema":SCHEMA,"source":SOURCE,"digest":digest,"nonce":nonce.hex(),"ciphertext":AESGCM(k).encrypt(nonce,gzip.compress(b),aad).hex()}
def unseal(env,k):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    need(env["schema"]==SCHEMA and env["source"]==SOURCE and re.fullmatch(r"[a-f0-9]{64}",env["digest"]) and re.fullmatch(r"[a-f0-9]{24}",env["nonce"]) and len(env["ciphertext"])<=2*MAX_BYTES,"CHECKPOINT_ENVELOPE")
    aad=(SCHEMA+"|"+SOURCE+"|"+env["digest"]).encode()
    z=AESGCM(k).decrypt(bytes.fromhex(env["nonce"]),bytes.fromhex(env["ciphertext"]),aad)
    with gzip.GzipFile(fileobj=io.BytesIO(z)) as f:b=f.read(MAX_BYTES+1)
    need(len(b)<=MAX_BYTES and sha(b)==env["digest"],"CHECKPOINT_DIGEST")
    return json.loads(b)
def persist(state,k,output):
    env=seal(state,k)
    need(unseal(env,k)==state,"CHECKPOINT_ROUNDTRIP")
    tmp=output+".tmp"
    with open(tmp,"w",encoding="utf8") as f:
        json.dump(env,f,separators=(",",":"))
        f.flush();os.fsync(f.fileno())
    os.replace(tmp,output)
    return env["digest"]
def collect_all(state,scope,calendar,stock,persist_batch,deadline,clock=time.monotonic,fetch=exact_series,wait=time.sleep):
    need(0<len(scope)<=3775,"CHECKPOINT_SCOPE_LIMIT")
    total=0;batch=0;streak=0;stalled=False;timed_out=False
    for _ in range((len(scope)+LIMIT-1)//LIMIT):
        if not set(scope)-set(state["series"]):break
        if clock()>=deadline:timed_out=True;break
        batch+=1
        r=collect(state,scope,calendar,stock,limit=LIMIT,wait=wait,fetch=fetch,initial_streak=streak,deadline=deadline,clock=clock,checkpoint=persist_batch)
        total+=r["attempted_this_run"];streak=r["consecutive_unavailable"]
        digest=persist_batch(state)
        print("BLUE_FLOW_BATCH",json.dumps({"batch":batch,"attempted":total,"remaining":r["unattempted_codes"],"checkpoint_digest":digest,"provider_stalled":r["stopped_provider_streak"]}),flush=True)
        if r["stopped_provider_streak"]:stalled=True;break
        if r["deadline_reached"]:timed_out=True;break
        if r["attempted_this_run"]==0:break
    return {"attempted_this_run":total,"batches":batch,"unattempted_codes":len(set(scope)-set(state["series"])),"stopped_provider_streak":stalled,"deadline_reached":timed_out}
def feature_export(state,p,scope,output):
    days={}
    for c,r in state["series"].items():
        for d,v in r["days"].items():days.setdefault(d,{})[c]=v
    out={}
    for e in p["events"]:
        # Existing independent flow definitions only; no joint rules or new thresholds.
        a=features(e,p["calendar"],days);b=prior_flow_features(e,p["calendar"],days)
        merged={k:v for k,v in {**a,**b}.items() if "foreign_institution" not in k and ("foreign_total" in k or "institution" in k)}
        out[e["day"]+"|"+e["code"]]=merged
    with open(output,"x",encoding="utf8") as f:json.dump({"schema":"BLUE_DIRECTION_FLOW_FEATURES_V1","source_digest":SOURCE,"features":out,"proof":{"provider":"KRX_VIA_PYKRX_1.2.9","status":"EXACT_SERIES_FROZEN_COHORT_DESCRIPTIVE_ONLY","unit":"KRW","coverage":summarize(state,scope,p),"research_eligible":False,"limits":["NO_FULL_INDEPENDENT_PARITY","FROZEN_OUTCOME_PRICES_NOT_INDEPENDENTLY_VERIFIED","NO_NEW_STRATEGY"]}},f,allow_nan=False,separators=(",",":"))
def run(plan_path,previous,output):
    from pykrx import stock
    from importlib.metadata import version
    need(version("pykrx")=="1.2.9","CHECKPOINT_PROVIDER_VERSION")
    p=read(plan_path);scope=plan_scope(p);k=key()
    if previous!="-":
        envelope=read(previous);state=unseal(envelope,k);prior_digest=envelope["digest"]
    else:state=fresh();prior_digest=None
    validate(state,scope)
    before=summarize(state,scope,p)
    need(not Path(output).exists(),"CHECKPOINT_OUTPUT_EXISTS")
    save=lambda s:persist(s,k,output)
    save(state)
    progress=collect_all(state,scope,p["calendar"],stock,save,time.monotonic()+120*60)
    validate(state,scope);after=summarize(state,scope,p)
    digest=save(state)
    report_ready=not progress["unattempted_codes"] and not progress["stopped_provider_streak"] and not after["series_status"].get("UNAVAILABLE",0)
    if report_ready:
        feature_export(state,p,scope,str(Path(output).parent/"flow-features.json"))
    print("BLUE_FLOW_REPORT_GATE",json.dumps({"ready":report_ready,"unattempted":progress["unattempted_codes"],"unavailable":after["series_status"].get("UNAVAILABLE",0),"partial":after["series_status"].get("PARTIAL",0),"missing_windows_remain_unknown":True}))
    print("BLUE_FLOW_EXACT_COVERAGE",json.dumps({"status":"PROVIDER_STALLED" if progress["stopped_provider_streak"] else "TIME_BUDGET_REACHED" if progress["deadline_reached"] else "MORE_CODES" if progress["unattempted_codes"] else "ALL_CODES_ATTEMPTED","source_digest":SOURCE,"prior_checkpoint_digest":prior_digest,"checkpoint_digest":digest,"scope_digest":sha(raw(scope)),"provider":"KRX_VIA_PYKRX_1.2.9","before":before,"after":after,"progress":progress,"writes":0,"research_eligible":False,"limits":["NO_ORIGINAL_RAW_CACHE","FRESH_EXACT_SERIES_REBUILD","NO_ZERO_IMPUTATION","NO_NEW_OUTCOME_PRICE_CALCULATION","NO_FULL_INDEPENDENT_PARITY"]}))
class Tests(unittest.TestCase):
    def fixture(self):
        cal=["2026-11-24","2026-11-25","2026-11-26"];cs=["000001","000002"]
        return {"schema":"BLUE_DIRECTION_FLOW_PLAN_V1","source_digest":SOURCE,"calendar":cal,"universe":{d:cs for d in cal},"events":[{"code":c,"day":cal[-1]} for c in cs]}
    def test_resume_and_unknown(self):
        p=self.fixture();scope=plan_scope(p,False);s=fresh();calls=[]
        def fetch(stock,c,start,end,calendar):
            calls.append(c);return {d:dict(zip(ACTORS,[3,-2,-1,0])) for d in calendar if c=="000001" or d!=calendar[1]}
        a=collect(s,scope,p["calendar"],None,1,lambda _:None,fetch)
        self.assertEqual(a["unattempted_codes"],1)
        b=collect(s,scope,p["calendar"],None,1,lambda _:None,fetch)
        self.assertEqual(b["unattempted_codes"],0)
        collect(s,scope,p["calendar"],None,1,lambda _:None,fetch)
        self.assertEqual(calls,["000001","000002"])
        self.assertEqual(summarize(s,scope,p)["available_stock_days"],5)
        self.assertEqual(summarize(s,scope,p)["feature_window_coverage"]["D0"]["3"]["known_events"],1)
    def test_quarantine_bad_value(self):
        p=self.fixture();scope=plan_scope(p,False);s=fresh()
        collect(s,scope,p["calendar"],None,1,lambda _:None,lambda *args:{"2026-11-26":dict(zip(ACTORS,[1,1,1,1]))})
        self.assertEqual(s["series"]["000001"],{"status":"UNAVAILABLE","days":{}})
    def test_all_batches_and_stall(self):
        from unittest.mock import patch
        p=self.fixture();scope=plan_scope(p,False);s=fresh();saved=[];calls=[]
        def fetch(stock,c,start,end,calendar):
            calls.append(c);return {d:dict(zip(ACTORS,[3,-2,-1,0])) for d in calendar}
        with patch(__name__+".LIMIT",1):
            r=collect_all(s,scope,p["calendar"],None,lambda x:saved.append(len(x["series"])) or "fixture",10,clock=lambda:0,fetch=fetch,wait=lambda _:None)
        self.assertEqual((r["batches"],r["unattempted_codes"],calls,saved),(2,0,["000001","000002"],[1,2]))
        scope={str(i).zfill(6):p["calendar"] for i in range(5)};s=fresh()
        with patch(__name__+".LIMIT",2):
            r=collect_all(s,scope,p["calendar"],None,lambda x:"fixture",10,clock=lambda:0,fetch=lambda *a:{},wait=lambda _:None)
        self.assertTrue(r["stopped_provider_streak"]);self.assertEqual(r["attempted_this_run"],3)
    def test_feature_export_prior_and_unknown(self):
        import tempfile
        p=self.fixture();scope=plan_scope(p,False);s=fresh()
        d=p["calendar"]
        s["series"]["000001"]={"status":"COMPLETE","days":{t:dict(zip(ACTORS,[3,-2,-1,0])) for t in d}}
        s["series"]["000001"]["days"][d[-1]]=dict(zip(ACTORS,[-9,10,-1,0]))
        with tempfile.TemporaryDirectory() as folder:
            path=str(Path(folder)/"features.json")
            feature_export(s,p,scope,path)
            x=read(path)["features"]
        self.assertEqual(x[d[-1]+"|000001"]["prior_flow_foreign_total_1_direction"]["v"],"BUY")
        self.assertEqual(x[d[-1]+"|000001"]["flow_foreign_total_1_direction"]["v"],"SELL")
        self.assertEqual(x[d[-1]+"|000002"]["prior_flow_foreign_total_1_direction"]["v"],"UNKNOWN")
        self.assertFalse(any("joint_buy" in k for k in x[d[-1]+"|000001"]))
    def test_envelope(self):
        k=bytes(32);s=fresh();env=seal(s,k)
        self.assertEqual(unseal(env,k),s)
        with self.assertRaises(Exception):unseal({**env,"digest":"0"*64},k)
if __name__=="__main__":
    if "--test" in sys.argv:unittest.main(argv=[sys.argv[0]])
    else:
        try:run(*sys.argv[1:])
        except Exception as e:
            msg=str(e)
            print("BLUE_FLOW_EXACT_COVERAGE_FAILED",msg if re.fullmatch(r"CHECKPOINT_[A-Z_]+",msg) else "SANITIZED")
            sys.exit(1)
