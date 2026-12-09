import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from watermelon_research import scan
import pandas as pd
import numpy as np
class WatermelonTests(unittest.TestCase):
    def test_flat_and_duplicate(self):
        d=pd.DataFrame(dict(code=['000001']*250,date=pd.bdate_range('2024-01-02',periods=250),open=100.,high=101.,low=99.,close=100.,volume=1000.))
        r,a=scan(d,d.date);self.assertEqual(r,[]);self.assertEqual(a['observed'],1)
        with self.assertRaises(ValueError):scan(pd.concat([d,d.iloc[:1]]),d.date)
    def test_asof_ignores_future(self):
        d=pd.DataFrame(dict(code=['000001']*250,date=pd.bdate_range('2024-01-02',periods=250),open=100.,high=101.,low=99.,close=100.,volume=1000.))
        day=d.date.iloc[239].strftime('%Y-%m-%d')
        a,b=scan(d,d.date,day);c,e=scan(d.iloc[:240],d.date,day);self.assertEqual((a,b),(c,e))
    def test_missing_bar_splits_history(self):
        d=pd.DataFrame(dict(code=['000001']*250,date=pd.bdate_range('2024-01-02',periods=250),open=100.,high=101.,low=99.,close=100.,volume=1000.))
        r,a=scan(d.drop(index=125),d.date,d.date.iloc[-1].strftime('%Y-%m-%d'));self.assertEqual(a['eligible'],0);self.assertEqual(r,[])
if __name__=='__main__':unittest.main()
