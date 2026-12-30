# Independent array/Decimal verification, does not import analyze.py.
import json,pathlib,decimal,pandas as pd,numpy as np,hashlib
P=pathlib.Path(__file__).resolve().parent;OLD=P/'input' if (P/'input').exists() else P.parent/'second-pullback'
b=pd.read_csv(P/'chart_bars.csv',dtype={'code':str});f=pd.read_csv(P/'features.csv',dtype={'code':str})
old=pd.read_csv(OLD/'cases.csv',dtype={'code':str});old=old[old.status.isin(['RECLAIM','NO_RECLAIM'])]
assert len(f[f.lane=='FROZEN'])==len(old)==85 and len(f)==len(f[['lane','code','day']].drop_duplicates())
assert set(map(tuple,f[f.lane=='FROZEN'][['code','day','status']].to_numpy()))==set(map(tuple,old[['code','day','status']].to_numpy()))
D=lambda x:decimal.Decimal(str(x))
for _,r in f.iterrows():
 z=b[(b.lane==r.lane)&(b.code==r.code)&(b.signal_day==r.day)].set_index('relative_day').sort_index()
 assert not z.index.duplicated().any()
 a=z.loc[0:15];c=a.close.to_numpy()
 i=np.flatnonzero(c[1:6]>=c[0]*1.03-1e-8)[0]+1
 h=np.maximum.accumulate(c[i:11]); hits=np.flatnonzero(c[i:11]<=.97*h+1e-8);l=i+hits[0];p=i+int(np.argmax(c[i:l+1]))
 assert (p,l)==(r.peak,r.landmark)
 assert r.status==('RECLAIM' if max(c[l+1:l+6])>c[p] else 'NO_RECLAIM')
 for k in (1,2):
  t=z.loc[l+k];v=z.loc[l+k-1];entry=D(z.loc[l+k+1,'open'])
  assert bool(r[f'confirm{k}_resolved'])==any(c[l+1:l+k+1]>c[p])
  assert bool(r[f'confirm{k}_higher_low'])==(t.low>=v.low)
  assert bool(r[f'confirm{k}_rise'])==(t.close>v.close)
  assert bool(r[f'confirm{k}_above_high'])==(t.close>v.high)
  assert bool(r[f'confirm{k}_rise_hold'])==(t.low>=v.low and t.close>v.close)
  assert bool(r[f'confirm{k}_break_hold'])==(t.low>=v.low and t.close>v.high)
  assert bool(r[f'confirm{k}_reclaim_remaining'])==any(c[l+k+1:l+6]>c[p])
  e=z.loc[l+5,'close'];m=z.loc[l+k+1:l+5,'high'].max();n=z.loc[l+k+1:l+5,'low'].min()
  for label,val in [('close',e),('mfe',m),('mae',n)]:
   assert abs(float((D(val)/entry-1)*100)-r[f'confirm{k}_nextopen_{label}'])<1e-8
print(f'Independent Decimal/NumPy: {len(f)} P2 landmarks / future outcomes / confirmation flags / next-open returns PASS; frozen cohort 85/85 unchanged.')
# Check actual output counts and no duplicate chart bars
assert len(b)==len(b[['lane','code','signal_day','relative_day']].drop_duplicates())
for lane,g in f.groupby('lane'):
 e=g[~g.confirm1_resolved];r=e[e.confirm1_higher_low]
 print(lane,len(g),len(e),len(r),int(r.confirm1_reclaim_remaining.sum()),len(e)-len(r),int(e[~e.confirm1_higher_low].confirm1_reclaim_remaining.sum()))
