import unittest,pandas as pd,numpy as np
from study import features, get_p2, compare
from export_candidates import select
from validate_new import audit
class Test(unittest.TestCase):
 def sample(self):
  c=[100]*20+[100,104,110,105,103,106,112,111,110,109,108,107,106,105,104,103]
  return pd.DataFrame({'day':[f'd{i:02}' for i in range(36)],'open':c,'high':[i+1 for i in c],'low':[i-1 for i in c],'close':c,'volume':[100]*36},index=range(-20,16))
 def test_path_and_entry(self):
  r=features(self.sample(),dict(code='000001',day='d20',lane='TEST',market='KOSPI'))
  self.assertEqual((r['peak'],r['landmark']),(2,3));self.assertFalse(r['early2']);self.assertTrue(r['remaining2']);self.assertTrue(r['above_high2']);self.assertEqual(r['entry2'],112)
  self.assertAlmostEqual(r['ret2'],100*(110/112-1))
 def test_future_features_unchanged(self):
  x=self.sample();a=features(x,{});x.loc[6:15,'close']=99;b=features(x,{})
  for k in ['peak','landmark','above_high2','higher_low1','hold_d0_low2','large_bear','vol_contract','vol_recovery','confirm_small_body','early2']:self.assertEqual(a[k],b[k])
  self.assertNotEqual(a['remaining2'],b['remaining2'])
 def test_no_first_wave(self):
  self.assertIsNone(get_p2({i:100 for i in range(16)}))
 def test_source_boundary(self):
  c=[f'2026-09-{i:02}' for i in range(1,31)]+[f'2026-10-{i:02}' for i in range(1,19)]
  code='000001';day=c[22];b=[dict(day=t,code=code,market='KOSPI',open=100,high=102,low=98,close=100,amount=(50 if t==day else 100)) for t in c]
  src=dict(format='BLUE_TURSO_EXIT_SOURCE_V1',audits_readback_verified=True,eod_days=[dict(day=t,expected=1,actual=1) for t in c],research_audited_dates=[day],bars=b,signals=[dict(day=day,code=code,names=['ENV20_LOWER_TOUCH'])])
  r,counts=select(src,c);self.assertEqual(counts['original_d5_complete'],1);self.assertEqual(len(r),1)
  src['bars'][22]['amount']=100;r,counts=select(src,c);self.assertEqual(len(r),0)
 def test_missing_volume(self):
  x=self.sample();x.loc[1,'volume']=np.nan;r=features(x,{});self.assertIsNone(r['vol_contract'])
 def test_scope_missing_false(self):
  x=self.sample();x.loc[5,'volume']=np.nan;r=features(x,{});self.assertIsNone(r['vol_recovery']);self.assertIsNone(r['confirm_volume'])
if __name__=='__main__':unittest.main()
