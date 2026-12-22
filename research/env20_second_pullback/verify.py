# independent pandas/array verification: no import of study.py
import pandas as pd,numpy as np,json,hashlib,pathlib
p=pathlib.Path(__file__).resolve().parent
b=pd.read_csv(p/'verified_bars.csv',dtype={'code':str});c=pd.read_csv(p/'cases.csv',dtype={'code':str});a=pd.read_csv(p/'ohlc_parity.csv',dtype={'code':str})
assert not a.duplicated(['code','day','bar_day']).any() and len(a)==708
assert (a[['blue_'+k for k in ['open','high','low','close']]].to_numpy()==a[['yahoo_'+k for k in ['open','high','low','close']]].to_numpy()).all()
assert len(c)==sum(pd.read_csv(p/'source_audit.csv').status=='PASS') and len(b[['code','signal_day','relative_day']].drop_duplicates())==len(b)
for (code,d),s in b.groupby(['code','signal_day']):
 x=s[s.relative_day>=0].sort_values('relative_day').reset_index(drop=True)
 assert np.array_equal(x.relative_day,np.arange(len(x)))
 v=x.close.to_numpy();up=np.flatnonzero(v[1:6]>=v[0]*1.03-1e-8)+1
 r=c[(c.code==code)&(c.day==d)].iloc[0]
 if not len(up):assert r.status=='NO_FIRST_RISE';continue
 i=up[0]; running=np.maximum.accumulate(v[i:])
 hits=np.flatnonzero((v[i:]/running<=.97+1e-12)&(np.arange(i,len(v))<=10))
 if not len(hits):
  assert r.status in {'NO_PULLBACK','PENDING_NO_LANDMARK'};continue
 l=hits[0]+i;peak=i+np.argmax(v[i:l+1])
 assert l==r.landmark and peak==r.peak
 if len(v)<=l+5:assert r.status=='PENDING';continue
 assert r.status==('RECLAIM' if np.any(v[l+1:l+6]>v[peak]) else 'NO_RECLAIM')
 assert np.isclose(r.future_mfe,(x.high.iloc[l+1:l+6].max()/v[l]-1)*100)
 assert np.isclose(r.future_mae,(x.low.iloc[l+1:l+6].min()/v[l]-1)*100)
 assert np.isclose(r.future_close5,(v[l+5]/v[l]-1)*100)
print(f'Independent array/pandas verification: 708/708 OHLC bars, {len(c)}/{len(c)} event classifications & completed outcome returns PASS.')
