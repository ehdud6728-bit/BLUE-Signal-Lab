"""Exploratory follow-up (after V3 found zero confirmed new cases at P2+2).
No threshold optimization; use same close>previous high separately per lag, exclude already-reclaimed.
"""
import pathlib,json,pandas as pd
P=pathlib.Path(__file__).resolve().parent
f=pd.read_csv(P/'output/features-v3.csv',dtype={'code':str});b=pd.read_csv(P.parent/'second-pullback-v2/chart_bars.csv',dtype={'code':str})
b=pd.concat([b,pd.read_csv(P/'output/original-chart-bars.csv',dtype={'code':str})],ignore_index=True)
f=f.sort_values(['lane','code','landmark_day','day']).drop_duplicates(['lane','code','landmark_day'])
rows=[]
for r in f.itertuples():
 z=b[(b.lane==r.lane)&(b.code==r.code)&(b.signal_day==r.day)].set_index('relative_day');l=int(r.landmark);peak=z.loc[r.peak,'close']
 first=next((k for k in range(1,6) if z.loc[l+k,'close']>peak),None)
 for k in range(1,5):
  if first is not None and first<=k:continue
  a=z.loc[l+k];prev=z.loc[l+k-1];q=z.loc[l+k+1:l+5];entry=q.iloc[0].open
  rows.append(dict(lane=r.lane,code=r.code,day=r.day,landmark_day=r.landmark_day,lag=k,confirm=bool(a.close>prev.high),remaining=bool(first is not None and first>k),first_reclaim=first,next_open=entry,end_close=float(q.iloc[-1].close),ret=(q.iloc[-1].close/entry-1)*100))
x=pd.DataFrame(rows);x.to_csv(P/'output/timing-exploratory.csv',index=False,encoding='utf-8-sig')
stat={}
for lane,g in x.groupby('lane'):
 stat[lane]={}
 for k,h in g.groupby('lag'):
  stat[lane][int(k)]={}
  for label,subset in [('confirmed',h[h.confirm]),('unconfirmed',h[~h.confirm])]:
   stat[lane][int(k)][label]=dict(n=len(subset),reclaims=int(subset.remaining.sum()),dates=subset.landmark_day.nunique(),positive=int((subset.ret>0).sum()),median_return=float(subset.ret.median()) if len(subset) else None)
(P/'output/timing-exploratory.json').write_text(json.dumps(stat,indent=2))
print(json.dumps(stat['ORIGINAL_NEW_CODES'],indent=2))
