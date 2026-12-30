"""Independent provider-row audit of the historical P2 windows and frozen source path."""
import ast,json,datetime as dt,pathlib,zoneinfo,pandas as pd
P=pathlib.Path(__file__).resolve().parent
b=pd.read_csv(P/'chart_bars.csv',dtype={'code':str})
h=b[(b.lane=='HISTORICAL')&b.relative_day.between(-20,15)]
fields=['open','high','low','close']
daum_keys=['openingPrice','highPrice','lowPrice','tradePrice']
count=0
for code,g in h.groupby('code'):
 y=json.loads((P/'raw/yahoo'/f'{code}.json').read_text())['chart']['result'][0]
 q=y['indicators']['quote'][0]
 yd={dt.datetime.fromtimestamp(t,zoneinfo.ZoneInfo('Asia/Seoul')).date().isoformat():tuple(q[k][i] for k in fields+['volume']) for i,t in enumerate(y['timestamp'])}
 d={z['date'][:10]:z for z in json.loads((P/'raw/daum'/f'{code}.json').read_text())['data']}
 n={dt.datetime.strptime(z[0],'%Y%m%d').date().isoformat():z[5] for z in ast.literal_eval((P/'raw/naver'/f'{code}.txt').read_text().strip())[1:]} if (P/'raw/naver'/f'{code}.txt').exists() else {}
 for row in g.itertuples():
  x=tuple(getattr(row,k) for k in fields)
  assert x==yd[row.day][:4]==tuple(d[row.day][k] for k in daum_keys),(code,row.day,x)
  v=d[row.day]['totalAccTradeVolume']
  assert row.volume==yd[row.day][4]==(v if v is not None else n[row.day]),(code,row.day,row.volume)
  count+=1
assert count==34*36,(count,34*36)
print(f'{count} historical P2 rows independently matched to original Yahoo/Daum OHLC and Daum or Naver volume.')
o=pd.read_csv(P/'input/verified_bars.csv',dtype={'code':str})
print('Frozen source fields:',list(o.columns))
z=b[b.lane=='FROZEN'].merge(o,on=['code','signal_day','relative_day','day'],suffixes=('_new','_old'))
for k in fields+['volume']:
 mask=z[k+'_old'].notna()&z[k+'_new'].notna()
 assert (z.loc[mask,k+'_old']==z.loc[mask,k+'_new']).all(),k
print(f'Frozen: {len(z)} matching original verified-path row identities; all common non-null OHLCV identical.')
