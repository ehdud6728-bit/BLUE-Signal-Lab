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


if __name__=='__main__':unittest.main()
