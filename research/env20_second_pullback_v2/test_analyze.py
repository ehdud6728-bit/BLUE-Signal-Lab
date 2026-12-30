import unittest,pandas as pd,numpy as np
from analyze import seq,indicator,event_features
def make(n=36):
 idx=pd.date_range('2026-05-01',periods=n).strftime('%Y-%m-%d')
 cl=np.array([100.0]*20+[100,104,100,99,103,104,105,106,107,108,109,110,111,112,113,114])[:n]
 return pd.DataFrame({'day':idx,'open':cl-.2,'high':cl+1,'low':cl-1,'close':cl,'volume':100.,'amount':10000.,'acc_amount':10000.,'ok':True,'volume_ok':True,'gap':False},index=idx)
class Test(unittest.TestCase):
 def test_p2(self):self.assertEqual(seq([100,104,100,99,103,104,105,106,107,108,109]),(1,2))
 def test_update_peak(self):self.assertEqual(seq([100,103,105,101,100,99,100,100,100,100,100]),(2,3))
 def test_none(self):self.assertIsNone(seq([100]*16))
 def test_ma_gap_no_impute(self):
  z=make();z.loc[z.index[25],'ok']=False;x=indicator(z)
  self.assertTrue(pd.isna(x.ma20.iloc[-1]));self.assertEqual(x.run.iloc[-1],10)
 def test_volume_gate_separate(self):
  z=make();z.loc[z.index[25],'volume_ok']=False;x=indicator(z)
  self.assertTrue(pd.notna(x.ma20.iloc[-1]));self.assertEqual(x.vrun.iloc[-1],10)
 def test_no_future_in_ma(self):
  z=make();a=indicator(z);z.loc[z.index[31:],'close']*=1.5;b=indicator(z)
  self.assertAlmostEqual(a.ma20.iloc[30],b.ma20.iloc[30])
 def test_confirmation_no_future(self):
  z=make();x=indicator(z);b=z.copy();b.index=range(-20,16);r=dict(code='000001',day=z.index[20],market='KOSPI',peak=1,landmark=2,status='RECLAIM')
  a=event_features(r,b,x,'FROZEN');b.loc[6:7,'close']+=10
  q=event_features(r,b,x,'FROZEN')
  for k in ['confirm1_higher_low','confirm1_rise_hold','confirm2_above_high','p2_body_pct','p2_red_bear_tr']:self.assertEqual(a[k],q[k])
if __name__=='__main__':unittest.main()
