import unittest, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'research'))
import blue_pullback_quality_v15 as v

def bars():
    z=[dict(o=10,h=13,l=9,c=12) for _ in range(8)]
    z += [dict(o=11,h=12,l=10,c=11.5),dict(o=11,h=12,l=10,c=11.5),dict(o=11,h=14,l=11,c=13),dict(o=11,h=15,l=9,c=12)]
    return z
class QualityTests(unittest.TestCase):
    def test_causal_features(self):
        z=bars();f=v.features(z,8,10,11,12,9)
        z[11].update(h=999,l=.01,c=500);z.append(dict(o=999,h=999,l=999,c=999))
        self.assertEqual(f,v.features(z,8,10,11,12,9))
    def test_contraction_and_nonchase(self):
        f=v.features(bars(),8,10,11,12,9)
        self.assertTrue(f['contraction']);self.assertTrue(f['nonchase'])
        self.assertIsNone(f['near_ema'])
    def test_one_day_not_contraction(self):
        self.assertFalse(v.features(bars(),9,10,11,12,9)['contraction'])
    def test_equal_price_and_gap_boundary(self):
        z=bars();z[11]['o']=13.65
        f=v.features(z,8,10,11,13.65,9)
        self.assertTrue(f['nonchase']);self.assertFalse(f['gap5'])
    def test_no_fill_cash(self):
        r={'FIRST50_net':-3,'SPLIT50_net':10}
        self.assertTrue(all(val in (-3,False) for val in v.lane_returns(r,None).values()))
    def test_lane_decomposition(self):
        f=v.features(bars(),8,10,11,12,9)
        r=v.lane_returns({'FIRST50_net':-3,'SPLIT50_net':10},f)
        self.assertEqual(r['NONCHASE_net'],10)
        self.assertEqual(r['NONCHASE_EMA_net'],-3)
        self.assertFalse(r['NONCHASE_EMA_added'])
if __name__=='__main__':unittest.main()
