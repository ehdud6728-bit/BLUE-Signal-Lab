"""Authenticated existing flow checkpoint -> private time-of-flow anchor rows. No API calls."""
import json
import sys
import unittest
from pathlib import Path
from blue_flow_exact_checkpoint import SOURCE, plan_scope, validate, unseal, key, read, need

DIGEST="08aa4fb6cb482a0dc8dc1257b5cd3fee63d8872476b6c23833424eef416d8c16"
ACTORS=("foreign_total","institution")
def state_at(vals,i,kind):
    def total(lo,hi):
        if lo<0 or hi>len(vals) or lo>=hi:return None
        a=vals[lo:hi]
        return sum(a) if all(v is not None for v in a) else None
    if kind=="DAILY_NEG_TO_POS":
        a,b=total(i-1,i),total(i,i+1)
        return "UNKNOWN" if a is None or b is None else "YES" if a<0<b else "NO"
    # Existing two 5-day block definition, count the first day of the condition only.
    a,b=total(i-9,i-4),total(i-4,i+1)
    c,d=total(i-10,i-5),total(i-5,i)
    if None in (a,b,c,d):return "UNKNOWN"
    return "YES" if a<0<b and not c<0<d else "NO"
def build(p,state):
    scope=plan_scope(p);validate(state,scope)
    need(len(scope)==1783 and set(state["series"])==set(scope) and sum(len(r["days"]) for r in state["series"].values())==47183 and all(r["status"]=="COMPLETE" for r in state["series"].values()),"LAG_CHECKPOINT_COVERAGE")
    calendar=p["calendar"];u={d:set(cs) for d,cs in p["universe"].items()}
    first={}
    for e in p["events"]:first[e["code"]]=min(first.get(e["code"],e["day"]),e["day"])
    rows=[]
    for c,r in sorted(state["series"].items()):
        for actor in ACTORS:
            vals=[r["days"].get(d,{}).get(actor) for d in calendar]
            for i,d in enumerate(calendar):
                if not "2026-11-02"<=d<="2026-11-26" or c not in u[d]:continue
                rows.append({"code":c,"day":d,"actor":actor,"known_discovery":first[c]<=d,"daily":state_at(vals,i,"DAILY_NEG_TO_POS"),"rolling":state_at(vals,i,"ROLLING5_ONSET")})
    return {"schema":"BLUE_FLOW_LAG_ANCHORS_V1","source":SOURCE,"checkpoint":DIGEST,"rows":rows}
def run():
    p=read(sys.argv[1]);e=read(sys.argv[2])
    need(e["digest"]==DIGEST,"LAG_CHECKPOINT_DIGEST")
    s=unseal(e,key());a=build(p,s)
    with open(sys.argv[3],"x",encoding="utf8") as f:json.dump(a,f,separators=(",",":"))
    print("BLUE_FLOW_LAG_ANCHORS",json.dumps({"rows":len(a["rows"]),"source":SOURCE,"checkpoint":DIGEST,"writes":0}))
class Tests(unittest.TestCase):
    def test_pin(self):
        import re
        self.assertIsNotNone(re.fullmatch(r'[0-9a-f]{64}', DIGEST))
    def test_day(self):
        self.assertEqual(state_at([-1,2],1,"DAILY_NEG_TO_POS"),"YES")
        self.assertEqual(state_at([0,2],1,"DAILY_NEG_TO_POS"),"NO")
        self.assertEqual(state_at([None,2],1,"DAILY_NEG_TO_POS"),"UNKNOWN")
    def test_rolling(self):
        v=[-2]*10+[20,20]
        self.assertEqual(state_at(v,10,"ROLLING5_ONSET"),"YES")
        self.assertEqual(state_at(v,11,"ROLLING5_ONSET"),"NO")
        self.assertEqual(state_at(v[:10]+[None],10,"ROLLING5_ONSET"),"UNKNOWN")
    def test_no_future(self):
        v=[-2]*10+[20]
        self.assertEqual(state_at(v,10,"ROLLING5_ONSET"),state_at(v+[-100000],10,"ROLLING5_ONSET"))
if __name__=="__main__":
    if "--test" in sys.argv:unittest.main(argv=[sys.argv[0]])
    else:
        try:run()
        except Exception as e:
            msg=str(e)
            print("BLUE_FLOW_LAG_ANCHORS_FAILED",msg if msg.startswith(("LAG_","CHECKPOINT_")) and msg.replace("_","").isalnum() else "SANITIZED")
            sys.exit(1)
