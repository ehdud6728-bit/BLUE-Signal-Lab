import sys,unittest,json
from pathlib import Path
from datetime import datetime
import numpy as np
import pandas as pd
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import BLUE_rhythm_forward_v1 as m

class ForwardTests(unittest.TestCase):
 def test_real_source_and_stage5_parity(self):
  a,d,days,codes,hashes=m.source(Path('input/r10'),'46897693951')
  self.assertEqual((len(d),len(codes),a['asof']),(375848,550,'2026-12-02'))
  self.assertEqual(len(hashes),3)
  # Compare the exact previously archived stage5 counts, not new optimized rules.
  historical=d[d.date<='2026-11-27'];cal=[x for x in days if x<='2026-11-27']
  obs,out=m.build(historical,cal,codes,[x for x in cal if x>='2025-01-09'])
  by={m.key(x):x for x in out if x['next_status']=='MATURE'}
  counts={}
  for x in obs:
   if m.key(x) not in by:continue
   k=(x['day'][:4],x['anchor'],x['reaction_type'])
   n,p=counts.get(k,(0,0));counts[k]=(n+1,p+int(by[m.key(x)]['next_pivot']))
  self.assertEqual(counts,{
   ('2025','H','BASE_ONLY'):(2403,279),('2025','H','BOTH'):(318,40),
   ('2025','H','CLOUD_ONLY'):(1101,112),('2025','H','NEITHER'):(29717,2770),
   ('2025','L','BASE_ONLY'):(2740,344),('2025','L','BOTH'):(330,56),
   ('2025','L','CLOUD_ONLY'):(771,75),('2025','L','NEITHER'):(29949,2955),
   ('2026','H','BASE_ONLY'):(2336,296),('2026','H','BOTH'):(322,44),
   ('2026','H','CLOUD_ONLY'):(969,109),('2026','H','NEITHER'):(27132,2700),
   ('2026','L','BASE_ONLY'):(2528,356),('2026','L','BOTH'):(446,67),
   ('2026','L','CLOUD_ONLY'):(1041,134),('2026','L','NEITHER'):(25231,2469)})
  self.assertEqual(sum(v[0] for v in counts.values()),127334)
  self.assertEqual(m.build(d,days,codes,[x for x in days if x>=m.START]),([],[]))
  summary,matched,curve=m.summarize([],[])
  self.assertEqual(len(summary),16)
  self.assertTrue(all(q['mature']==0 and q['rate'] is None for q in summary))
  self.assertEqual(len(matched),12)
  self.assertEqual(curve,[])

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
