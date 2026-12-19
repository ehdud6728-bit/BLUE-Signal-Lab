import unittest
from datetime import date,timedelta
from env20_f_provisional import observe,amount20_ratio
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
 def test_index_asof_selection(self):
    ds=[(date(2026,10,1)+timedelta(days=i)).isoformat() for i in range(41)]
    d=ds[-1];at=d+"T15:10:00+09:00"
    base=dict(market="KOSPI",day=d,reference_day=ds[-6],source="KIS_INDEX_VERIFIED",reference_close=100)
    def ix(t,v,**kw):return dict(base,observed_at=d+"T"+t+"+09:00",value=v,**kw)
    old=ix("15:06:00",100);latest=ix("15:09:00",104);future=ix("15:11:00",100)
    self.assertEqual(observe([],ds,"KOSPI",d,at,[future,latest,old])["state"],"RISK")
    self.assertEqual(observe([],ds,"KOSPI",d,at,[future,ix("15:04:59",104)])["state"],"UNKNOWN")
    self.assertEqual(observe([],ds,"KOSPI",d,at,[latest,ix("15:09:00",100)])["state"],"UNKNOWN")
    self.assertEqual(observe([],ds,"KOSPI",d,at,[ix("15:05:00",104)])["state"],"RISK")
 def test_exact_amount_boundary_and_missing_session(self):
    ds=[(date(2026,10,1)+timedelta(days=i)).isoformat() for i in range(21)]
    self.assertEqual(amount20_ratio(50,[100]*20,ds[:-1],ds,ds[-1],ds[-2]),0.5)
    self.assertEqual(amount20_ratio(100,[100]*20,ds[:-1],ds,ds[-1],ds[-2]),1.0)
    self.assertIsNone(amount20_ratio(60,[100]*20,ds[1:],ds,ds[-1],ds[-2]))
    self.assertIsNone(amount20_ratio(60,[100]*19+[float("nan")],ds[:-1],ds,ds[-1],ds[-2]))
    self.assertIsNone(amount20_ratio(60,[100]*20,ds[:-1],ds[:-1],ds[-1],ds[-2]))
    self.assertIsNone(amount20_ratio(60,[0]*20,ds[:-1],ds,ds[-1],ds[-2]))
if __name__=="__main__":unittest.main()

