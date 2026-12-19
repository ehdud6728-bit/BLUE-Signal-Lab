import unittest
from datetime import date,timedelta
from env20_f_provisional import observe,amount20_ratio,verify_index_receipt
class F(unittest.TestCase):
 def test_missing_and_market(self):
    ds=[(date(2026,10,1)+timedelta(days=i)).isoformat() for i in range(41)]
    d=ds[-1];at=d+"T15:10:00+09:00"
    ix=dict(market="KOSPI",day=d,reference_day=ds[-6],source="KIS_INDEX_VERIFIED",value=104,reference_close=100,observed_at=at,tick_at=at)
    self.assertEqual(observe([],ds,"KOSPI",d,at)["state"],"UNKNOWN")
    self.assertEqual(observe([],ds,"KOSPI",d,at,ix)["state"],"RISK")
    ix["observed_at"]=d+"T15:00:00+09:00"
    self.assertEqual(observe([],ds,"KOSPI",d,at,ix)["state"],"UNKNOWN")
 def test_chart(self):
    ds=[(date(2026,10,1)+timedelta(days=i)).isoformat() for i in range(41)]
    bars=[dict(day=d,market="KOSPI",open=100,close=100,high=101 if i<21 else 104,low=99 if i<21 else 96) for i,d in enumerate(ds)]
    d=ds[-1];at=d+"T15:10:00+09:00"
    actual=observe(bars,ds,"KOSPI",d,at)
    self.assertEqual(actual["state"],"RISK")
    self.assertAlmostEqual(actual["efficiency20"],0.0)
    self.assertAlmostEqual(actual["range_ratio"],4.0)
    self.assertEqual(observe(bars[:-1],ds,"KOSPI",d,at)["state"],"UNKNOWN")
 def test_index_asof_selection(self):
    ds=[(date(2026,10,1)+timedelta(days=i)).isoformat() for i in range(41)]
    d=ds[-1];at=d+"T15:10:00+09:00"
    base=dict(market="KOSPI",day=d,reference_day=ds[-6],source="KIS_INDEX_VERIFIED",reference_close=100)
    def ix(t,v,**kw):return dict(base,observed_at=d+"T"+t+"+09:00",tick_at=d+"T"+t+"+09:00",value=v,**kw)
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
 def test_krx_prior_close_and_minute_receipt(self):
    d="2026-12-18";ref="2026-12-17";old="2026-12-11"
    row=dict(market="KOSPI",code="0001",market_name="코스피",day=d,eod_reference_day=ref,
             observed_at=d+"T12:02:30+09:00",tick_at=d+"T12:02:00+09:00",value=104,previous_close=100,source="KIS_INDEX_MINUTE_PROOF")
    def proof(**changes):return verify_index_receipt(dict(row,**changes),"KOSPI",d,ref,100,old,100)
    self.assertEqual(proof()["source"],"KIS_INDEX_VERIFIED")
    self.assertEqual(proof()["reference_day"],old)
    self.assertIsNone(proof(previous_close=100.02))
    self.assertIsNone(proof(code="1001"))
    self.assertIsNone(proof(market_name="코스닥"))
    self.assertIsNone(proof(tick_at=d+"T11:55:00+09:00"))
    self.assertIsNone(proof(tick_at=d+"T12:03:00+09:00"))
    self.assertIsNone(proof(tick_at=ref+"T12:02:00+09:00"))
 def test_context_requires_both_markets_and_explicit_promotion(self):
    from env20_f_context import build
    d="2026-12-18";ref="2026-12-17"
    ds=[(date.fromisoformat(ref)-timedelta(days=i)).isoformat() for i in range(60,-1,-1) if (date.fromisoformat(ref)-timedelta(days=i)).weekday()<5]
    def index(start,end):return {m:dict.fromkeys(ds,100) for m in ("KOSPI","KOSDAQ")}
    def row(m,code,name):return dict(market=m,code=code,market_name=name,day=d,eod_reference_day=ref,observed_at=d+"T12:02:30+09:00",tick_at=d+"T12:02:00+09:00",value=104,previous_close=100,source="KIS_INDEX_MINUTE_PROOF")
    a=row("KOSPI","0001","코스피");b=row("KOSDAQ","1001","코스닥")
    self.assertEqual(build(d,ref,index,[a])["calendar_basis"],"CURRENT_SESSION_UNVERIFIED")
    shadow=build(d,ref,index,[a,b])
    self.assertEqual(shadow["sessions"][-1],d)
    self.assertEqual(shadow["indices"],{"KOSPI":[],"KOSDAQ":[]})
    live=build(d,ref,index,[a,b],True)
    self.assertEqual(live["indices"]["KOSDAQ"][0]["reference_day"],ds[-5])
 def test_outcome_calendar_disagreement(self):
    from env20_f_outcome_calendar import build
    d="2026-12-18";end="2026-12-22"
    self.assertEqual(build(d,end,lambda a,b: {"KOSPI":{d:100,end:100},"KOSDAQ":{d:100,end:100}})["sessions"],[d,end])
    with self.assertRaises(ValueError):
        build(d,end,lambda a,b: {"KOSPI":{d:100,end:100},"KOSDAQ":{d:100}})
if __name__=="__main__":unittest.main()

