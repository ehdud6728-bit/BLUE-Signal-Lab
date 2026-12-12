import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from watermelon_research import scan, export_w03_input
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
    def test_overlay_for_non_candidate_without_changing_frozen_results(self):
        d=pd.DataFrame(dict(code=['000001']*250,date=pd.bdate_range('2024-01-02',periods=250),open=100.,high=101.,low=99.,close=100.,volume=1000.))
        day=d.date.iloc[-1].strftime('%Y-%m-%d');sink=[]
        before=scan(d,d.date,day);after=scan(d,d.date,day,overlay_sink=sink)
        self.assertEqual(before,after);self.assertEqual(len(sink),1);self.assertEqual(len(sink[0]['bars']),11)
        self.assertEqual(sink[0]['bars'][-1]['t'],day);self.assertAlmostEqual(sink[0]['bars'][-1]['blue'],100.);self.assertAlmostEqual(sink[0]['bars'][-1]['green'],100.)
        alt=d.copy();alt.loc[alt.index[-1],'close']=101.;s2=[];scan(alt,alt.date,day,overlay_sink=s2)
        self.assertEqual(sink[0]['bars'][:-1],s2[0]['bars'][:-1])
    def test_missing_bar_splits_history(self):
        d=pd.DataFrame(dict(code=['000001']*250,date=pd.bdate_range('2024-01-02',periods=250),open=100.,high=101.,low=99.,close=100.,volume=1000.))
        r,a=scan(d.drop(index=125),d.date,d.date.iloc[-1].strftime('%Y-%m-%d'));self.assertEqual(a['eligible'],0);self.assertEqual(r,[])
    def test_g150_reuses_exact_segment_and_keeps_frozen_scan(self):
        d=pd.DataFrame(dict(code=['000001']*250,date=pd.bdate_range('2024-01-02',periods=250),open=100.,high=101.,low=99.,close=100.,volume=1000.,amount=100000.,market='KOSDAQ'))
        d.loc[d.index[-1],'low']=100.
        day=d.date.iloc[-1].strftime('%Y-%m-%d');sink=[]
        before=scan(d,d.date,day);self.assertEqual(before,scan(d,d.date,day,overlay_sink=sink))
        audit=dict(day=day,source_day_sha256='a'*64,source_sha256_by_year={'2024':'b'*64})
        p=export_w03_input(d,sink,audit)
        self.assertEqual(len(p['segments']),1)
        self.assertEqual(len(p['segments'][0]['bars']),250)
        self.assertEqual(p['segments'][0]['bars'][0]['t'],'2024-01-02')
        self.assertEqual(p['segments'][0]['bars'][-1]['t'],day)
        self.assertEqual(p['segments'][0]['bars'][-1]['amount'],100000.)
        self.assertEqual(p['calendar'][-1],day)
if __name__=='__main__':unittest.main()
