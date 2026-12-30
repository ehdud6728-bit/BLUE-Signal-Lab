import sys
from pathlib import Path
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'research'))
import blue_execution_research_v14 as m

def bars(values):
    return [dict(date=f'{i:03}',o=o,h=h,l=l,c=c) for i,(o,h,l,c) in enumerate(values)]

class ExecutionTests(unittest.TestCase):
    def setUp(self):
        self.z=bars([(10,11,9,10),(10,13,10,12),(12,12,10,11),(11,14,10,13),(12,15,11,14),(14,16,13,15)])
    def test_separate_stages(self):
        r=m.split_case(self.z,0,9,5)
        self.assertEqual((r['impulse_date'],r['pull_date'],r['second_confirm'],r['second_date']),('001','002','003','004'))
        self.assertEqual(r['first_price'],10)
        self.assertEqual(r['second_price'],12)
        self.assertAlmostEqual(r['SPLIT50_gross'],37.5)
    def test_no_lookahead_at_horizon(self):
        a=m.split_case(self.z,0,9,3)
        b=m.split_case(self.z[:4],0,9,3)
        self.assertEqual(a,b)
        self.assertEqual(a['second_status'],'NO_NEXT_OPEN_IN_HORIZON')
        self.assertAlmostEqual(a['SPLIT50_gross'],a['FIRST50_gross'])
    def test_stop_precedes_add(self):
        z=self.z.copy();z[2]=dict(date='002',o=12,h=12,l=7,c=8)
        r=m.split_case(z,0,9,5)
        self.assertEqual(r['second_status'],'STRUCTURE_BROKEN')
        self.assertEqual(r['exit_date'],'003')
    def test_intraday_gap(self):
        z=bars([(10,12,9,11),(7,10,6,9),(9,15,5,12)])
        self.assertEqual(m.close_exit(z,1,2,8,'intraday'),(1,7,'INTRADAY_ASSUMED',1))
    def test_floor_causal(self):
        z=bars([(10,11,9,10)]*20+[(12,13,11,12),(50,60,40,55)])
        self.assertEqual(m.structural_floor(z,20),m.structural_floor(z[:21],20))
    def test_gap_equality_and_next_open_mae(self):
        z=bars([(100,102,89,90),(90,102,85,100),(105,106,95,96),(96,97,80,81),(80,120,1,90)])
        rows={x['lane']:x for x in m.reentry_case(z,0,1,95,3)}
        self.assertEqual(rows['SUPPORT_GAP5']['status'],'ENTRY_BLOCKED')
        self.assertEqual(rows['WIDE']['exit_date'],'004')
        self.assertAlmostEqual(rows['WIDE']['MAE'],100*(80/105-1))
    def test_censored_vs_no_reclaim(self):
        z=bars([(8,9,7,8)]*12)
        self.assertEqual(m.reentry_case(z[:4],0,1,10,3)[0]['status'],'CENSORED')
        self.assertEqual(m.reentry_case(z,0,1,10,3)[0]['status'],'NO_RECLAIM')
    def test_invalid_bars(self):
        with self.assertRaises(ValueError):m.valid_bars(bars([(5,4,3,5)]))
    def test_cost(self):
        self.assertLess(m.position_value([(1,10)],10,.0015),0)
        self.assertEqual(m.position_value([],10,.0015),0)

if __name__=='__main__':unittest.main()
