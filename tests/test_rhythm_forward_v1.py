import sys,unittest,json
from pathlib import Path
from datetime import datetime
import numpy as np
import pandas as pd
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import BLUE_rhythm_forward_v1 as m

class ForwardTests(unittest.TestCase):
 def test_future_confirmation_and_prefix_invariance(self):
  n=270;dates=pd.bdate_range('2025-01-01',periods=n).strftime('%Y-%m-%d').tolist()
  c=np.array([1000,1020,1040,1060,1080,1060,1040,1020])[np.arange(n)%8]
  d=pd.DataFrame(dict(date=dates,code='000001',market='KOSPI',open=c,high=c+10,low=c-10,close=c,amount=4000000000,volume=1000))
  t=255;target={dates[t]}
  first,o1=m.segment(d.iloc[:t+1].reset_index(drop=True),target,dates[t])
  future,o2=m.segment(d,target,dates[-1])
  self.assertEqual(first,future)
  self.assertEqual(first[0]['state'],'ELIGIBLE')
  self.assertEqual(first[0]['pivot_day'],dates[252])
  self.assertEqual(first[0]['confirmed_day'],dates[255])
  self.assertEqual(o1[0]['next_status'],'PENDING');self.assertEqual(o2[0]['next_status'],'MATURE')
  self.assertEqual(o2[0]['next_confirm_day'],dates[t+4])
  self.assertEqual(o2[0]['next_pivot'],bool((m.pivots(c)[1] if first[0]['anchor']=='H' else m.pivots(c)[0])[t+1]))
  self.assertEqual(m.segment(d.iloc[:t+2].reset_index(drop=True),target,dates[-1])[1][0]['next_status'],'CENSORED')
  self.assertNotIn('LONG',first[0]['cloud_known'])
  obs,outs=m.build(d.iloc[:t+1],dates[:t+1],['000001','000002'],[dates[t]])
  self.assertEqual([x['state'] for x in obs],['ELIGIBLE','MISSING'])
  self.assertEqual(len(outs),1)
  now=datetime.fromisoformat(dates[t]+'T23:40:00+09:00')
  old,oldout=m.reconcile(obs,[],outs,[],now,'1')
  full,fullout=m.build(d,dates,['000001','000002'],[dates[t]])
  frozen,settled=m.reconcile(full,old,fullout,oldout,datetime.fromisoformat(dates[-1]+'T23:40:00+09:00'),'2')
  self.assertEqual(old,frozen)
  self.assertEqual(settled[0]['next_status'],'MATURE')
  self.assertTrue(settled[0]['next_pivot'])

 def test_no_backdating_and_immutability(self):
  day='2026-12-03';row=dict(code='000001',day=day,state='ELIGIBLE')
  now=datetime.fromisoformat(day+'T23:40:00+09:00')
  a,_=m.reconcile([row],[],[],[],now,'1')
  self.assertEqual(a[0]['capture'],'SAME_DAY_EOD')
  later=datetime.fromisoformat('2026-12-04T23:40:00+09:00')
  b,_=m.reconcile([row],a,[],[],later,'2')
  self.assertEqual(a,b)
  self.assertEqual(m.reconcile([row],[],[],[],later,'2')[0][0]['capture'],'REPLAY')
  with self.assertRaisesRegex(ValueError,'FROZEN_OBSERVATION_CHANGED'):m.reconcile([dict(row,state='MISSING')],a,[],[],later,'2')
  old=dict(code='000001',day=day,next_status='MATURE',next_pivot=True,next_confirm_day='2026-12-09',wait_status='EVENT',wait=1,pivot_actual='2026-12-04',pivot_confirm='2026-12-09')
  with self.assertRaisesRegex(ValueError,'SETTLED_NEXT_CHANGED'):m.reconcile([row],a,[dict(old,next_pivot=False)],[old],later,'2')

if __name__=='__main__':unittest.main()
