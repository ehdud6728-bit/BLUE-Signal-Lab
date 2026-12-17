import unittest
from test_pattern_performance_doji_lower_wick import fixture
from pattern_performance_doji_lower_wick import analyze
from pattern_performance_doji_wick_export import build
class Test(unittest.TestCase):
    def test_export_and_wrong_generation(self):
        src=fixture();r=analyze(src,[x["day"] for x in src["eod_days"]],{"provider":"XKRX_EXCHANGE_CALENDARS","version":"4.13.3"})
        r["source_sha256"]="a"*64
        s={"asof":r["asof"]};m={**s,"source_sha256":"a"*64,"source_unchanged":True}
        out=build(r,s,m,"123")
        self.assertEqual(out["recent"]["5"]["rows"]["ALL"][0],out["recent"]["5"]["coverage"]["endpoint_available"])
        self.assertEqual(out["forward"]["5"]["rows"]["ALL"][0],0)
        x=out["recent"]["5"]["extreme90"]["all"]
        self.assertEqual(x["ALL"][0],x["LT90"][0]+x["GE90"][0])
        self.assertEqual(x["LT90"][0],sum(out["recent"]["5"]["rows"][k][0] for k in ("LT30","30_50","50_70","70_90")))
        self.assertEqual(out["forward"]["5"]["extreme90"]["all"]["LT90"][4],None)
        import copy
        bad=copy.deepcopy(r)
        bad["windows"]["5"]["recent28"]["extreme90"]["all"]["LT90"]["wins"]+=1
        with self.assertRaises(ValueError):build(bad,s,m,"123")
        with self.assertRaisesRegex(ValueError,"SOURCE_MISMATCH"):build(r,s,{**m,"source_sha256":"b"*64},"123")
        r["windows"]["5"]["recent28"]["bins"]["GE90"]["wins"]+=1
        with self.assertRaises(ValueError):build(r,s,m,"123")
if __name__=="__main__":unittest.main()
