import pandas as pd,json
from pathlib import Path
p=Path(__file__).resolve().parent
c=pd.read_csv(p/'cases.csv',dtype={'code':str});s=pd.read_csv(p/'verified_bars.csv',dtype={'code':str})
g=c[c.status.isin(['RECLAIM','NO_RECLAIM'])].copy()
for i,r in g.iterrows():
 raw=json.load(open(p/'daum'/f'{r.code}.json'));d={x['date'][:10]:x for x in raw['data']}
 f=s[(s.code==r.code)&(s.signal_day==r.day)]
 w=f[(f.relative_day>=1)&(f.relative_day<=r.peak)].day;z=f[(f.relative_day>r.peak)&(f.relative_day<=r.landmark)].day
 a=[d[x].get('totalAccTradePrice') for x in w];b=[d[x].get('totalAccTradePrice') for x in z]
 if all(a+b):g.loc[i,'amount_ratio_daum']=sum(b)/len(b)/(sum(a)/len(a))
g[['code','day','amount_ratio_daum']].to_csv(p/'amount_ratio_daum.csv',index=False,encoding='utf-8-sig')
print(g.groupby('status').amount_ratio_daum.agg(['count','median']))
z=g.groupby('landmark_day').status.nunique();m=g[g.landmark_day.isin(z[z==2].index)];print(m.groupby('status').amount_ratio_daum.agg(['count','median']))
