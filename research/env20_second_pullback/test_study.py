import unittest
from study import find_path,calculate
def bars(vals):return [dict(day=str(i),open=v,high=v,low=v,close=v,volume=1) for i,v in enumerate(vals)]
class TestStudy(unittest.TestCase):
 def test_no_first(self):self.assertEqual(find_path(bars([100,101,102,100,101,102,105]))['status'],'NO_FIRST_RISE')
 def test_reclaim(self):self.assertEqual(find_path(bars([100,104,100,101,102,103,104,105]))['status'],'RECLAIM')
 def test_tie(self):self.assertEqual(find_path(bars([100,104,100,101,102,103,104,104]))['status'],'NO_RECLAIM')
 def test_pending(self):self.assertEqual(find_path(bars([100,104,100,106]))['status'],'PENDING')
 def test_peak_updates(self):
  r=find_path(bars([100,104,106,102,102,102,102,102,107]));self.assertEqual((r['peak'],r['landmark']),(2,3))
 def test_feature_invariance(self):
  a=calculate(bars([100,104,100,101,102,103,104,105]),[]);b=calculate(bars([100,104,100,99,98,97,96,95]),[])
  for k in ['peak','landmark','wave_gain','dip_depth','retracement','dip_low_vs_d0','volume_dip_wave']:self.assertEqual(a[k],b[k])
if __name__=='__main__':unittest.main()
