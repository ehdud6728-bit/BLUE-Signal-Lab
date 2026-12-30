import sys,unittest,json,copy
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from blue_flow_reference_export import export
def fixture():
    days=["2025-12-22","2025-12-23","2025-12-24","2025-12-26","2025-12-29"]
    markets=[]
    for market,c in [("KOSPI","000001"),("KOSDAQ","000002")]:
        obs=[];pool=[]
        for h in (1,3,5):
            for actor in ("institution","foreign_total"):
                row={"code":c,"net_krw":500*h,"observed_rank":1,"exact_check":"MATCH"}
                g={"horizon":h,"actor":actor,"days":days[-h:],"eligible":10,"known":8,"missing":2,"positive":1,"membership_changes_excluded":0,"boundary_tie":False,"scope":"OBSERVED_SUBSET_ONLY","rows":[row]}
                obs.append(g);pool.append({**copy.deepcopy(g),"eligible":1,"known":1,"missing":0,"market_eligible":10,"scope":"EXACT_VERIFIED_CANDIDATE_POOL_ONLY"})
        markets.append({"market":market,"sample_count":1,"sample_complete":1,"sample_failed":[],"mismatches":0,"overlap_checks":6,"groups":obs,"exact_candidate_groups":pool})
    return {"schema":"BLUE_FLOW_RANK_RANGE_V1","source":"KRX_VIA_PYKRX_1_2_9","mode":"AFTER_CLOSE_RESEARCH_ONLY","days":days,"target_day":days[-1],"observed_at_utc":"2025-12-30T09:00:00+00:00","bulk_calls":18,"exact_calls":2,"markets":markets}
class Tests(unittest.TestCase):
    def check(self,p):return export(json.dumps(p).encode(),123)
    def test_valid(self):
        r=self.check(fixture());self.assertEqual(r["markets"][0]["groups"][5]["poolRows"][0]["netKrw"],2500)
        self.assertEqual(r["markets"][0]["groups"][5]["known"],8)
    def test_parity_mismatch(self):
        p=fixture();p["markets"][0]["exact_candidate_groups"][0]["rows"][0]["net_krw"]=1
        with self.assertRaises(ValueError):self.check(p)
    def test_failed_and_unverified(self):
        p=fixture();p["markets"][0]["sample_failed"]=["000001"]
        with self.assertRaises(ValueError):self.check(p)
        p=fixture();p["markets"][0]["groups"][0]["rows"][0]["exact_check"]="NOT_SAMPLED"
        with self.assertRaises(ValueError):self.check(p)
    def test_date_counts_dup(self):
        p=fixture();p["markets"][0]["groups"][0]["known"]=11
        with self.assertRaises(ValueError):self.check(p)
        p=fixture();p["markets"][0]["groups"][0]["days"]=["2025-12-26"]
        with self.assertRaises(ValueError):self.check(p)
        p=fixture();p["markets"][0]["groups"][1]=p["markets"][0]["groups"][0]
        with self.assertRaises(ValueError):self.check(p)
if __name__=="__main__":unittest.main()
