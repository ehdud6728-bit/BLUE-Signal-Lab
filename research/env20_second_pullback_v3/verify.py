"""Independent Decimal/array reimplementation, no study import. Verify all saved output cases."""
import pathlib,pandas as pd,numpy as np,json,decimal,collections
P=pathlib.Path(__file__).resolve().parent
x=pd.read_csv(P/'output/features-v3.csv',dtype={'code':str});b=pd.read_csv(P.parent/'second-pullback-v2/chart_bars.csv',dtype={'code':str})
if (P/'output/original-chart-bars.csv').exists():b=pd.concat([b,pd.read_csv(P/'output/original-chart-bars.csv',dtype={'code':str})],ignore_index=True)
D=lambda v:decimal.Decimal(str(v))
assert not x.duplicated(['lane','code','day']).any()
for r in x.itertuples():
 s=b[(b.lane==r.lane)&(b.code==r.code)&(b.signal_day==r.day)].sort_values('relative_day').set_index('relative_day');v=s.loc[0:15,'close'].to_numpy()
 i=np.flatnonzero(v[1:6]>=v[0]*1.03-1e-8)[0]+1;h=np.maximum.accumulate(v[i:11]);l=i+np.flatnonzero(v[i:11]<=.97*h+1e-8)[0];pk=i+int(np.argmax(v[i:l+1]))
 assert (l,pk)==(r.landmark,r.peak)
 assert bool(r.reclaim5)==any(v[l+1:l+6]>v[pk])
 for k in (1,2):
  assert bool(getattr(r,f'early{k}'))==any(v[l+1:l+k+1]>v[pk])
  assert bool(getattr(r,f'remaining{k}'))==any(v[l+k+1:l+6]>v[pk])
  q=s.loc[l+k+1:l+5];entry=D(q.iloc[0].open)
  for label,price in [('ret',q.iloc[-1].close),('mfe',q.high.max()),('mae',q.low.min())]:assert abs(float(100*(D(price)/entry-1))-getattr(r,f'{label}{k}'))<1e-8
 a,t,u=s.loc[l],s.loc[l+1],s.loc[l+2];d0=s.loc[0]
 assert bool(r.above_high2)==(u.close>t.high);assert bool(r.higher_low1)==(t.low>=a.low)
 assert bool(r.hold_d0_low2)==(min(a.low,t.low,u.low)>=d0.low)
 assert bool(r.vol_recovery)==(u.volume>a.volume)
 if pd.notna(r.bear_tr20):
  ts=[]
  for j in range(l-20,l):
   z=s.loc[j];prior=D(s.loc[j-1,'close']);ts.append(max(D(z.high)-D(z.low),abs(D(z.high)-prior),abs(D(z.low)-prior))/prior)
  ts.sort();tr=(ts[9]+ts[10])/2
  v=(max(D(a.open)-D(a.close),D(0))/D(s.loc[l-1,'close']))/tr
  assert abs(float(v)-r.bear_tr20)<1e-8
  assert bool(r.large_bear)==(v>=1)
print('Independent Decimal and NumPy path/price/flags/returns PASS:',len(x),'events')
summary=json.loads((P/'output/unique-opportunities.json').read_text());dedup=x.sort_values(['lane','code','landmark_day','day']).drop_duplicates(['lane','code','landmark_day'])
for lane,g in dedup.groupby('lane'):
 assert summary[lane]['n']==len(g)
 for k in (1,2):
  e=g[~g[f'early{k}']];z=summary[lane][f'confirm{k}'];assert len(e)==z['base']['n']
  for flag,val in z['rules'].items():
   for level,key in ((True,'yes'),(False,'no')):
    h=e[e[flag]==level];assert len(h)==val[key]['n'] and h[f'remaining{k}'].sum()==val[key]['reclaims']
print('Economic-opportunity dedup and rule counts PASS:',len(dedup))
