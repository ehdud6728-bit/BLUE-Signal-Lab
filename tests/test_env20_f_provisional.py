import unittest
from datetime import date,timedelta
from env20_f_provisional import observe
class F(unittest.TestCase):
 def test_missing_and_market(self):
    ds=[(date(2026,10,1)+timedelta(days=i)).isoformat() for i in range(41)]
    d=ds[-1];at=d+"T15:10:00+09:00"
    ix=dict(market="KOSPI",day=d,reference_day=ds[-6],source="KIS_INDEX_VERIFIED",value=104,reference_close=100,observed_at=at)
    self.assertEqual(observe([],ds,"KOSPI",d,at)["state"],"UNKNOWN")
    self.assertEqual(observe([],ds,"KOSPI",d,at,ix)["state"],"RISK")
    ix["observed_at"]=d+"T15:00:00+09:00"
    self.assertEqual(observe([],ds,"KOSPI",d,at,ix)["state"],"UNKNOWN")
 def test_chart(self):
    ds=[(date(2026,10,1)+timedelta(days=i)).isoformat() for i in range(41)]
    bars=[dict(day=d,market="KOSPI",open=100,close=100,high=101 if i<21 else 104,low=99 if i<21 else 96) for i,d in enumerate(ds)]
    d=ds[-1];at=d+"T15:10:00+09:00"
    self.assertEqual(observe(bars,ds,"KOSPI",d,at)["state"],"RISK")
    self.assertEqual(observe(bars[:-1],ds,"KOSPI",d,at)["state"],"UNKNOWN")
if __name__=="__main__":unittest.main()
