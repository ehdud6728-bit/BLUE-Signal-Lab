"""Independent raw-provider and BLUE source alignment for the 45 new P2 paths."""
import ast,json,pathlib,datetime as dt,hashlib
from zoneinfo import ZoneInfo
import pandas as pd
P=pathlib.Path(__file__).resolve().parent
meta=json.loads((P/'private/candidates.json').read_text());candidates={(r['code'],r['day']):r for r in meta['rows']};b=pd.read_csv(P/'output/original-chart-bars.csv',dtype={'code':str});manifest=json.loads((P/'output/provider-manifest.json').read_text())
for r in manifest:
 if r['status']=='OK':
  path=P/'raw'/r['provider']/(r['code']+('.txt' if r['provider']=='naver' else '.json'));assert hashlib.sha256(path.read_bytes()).hexdigest()==r['sha256']
counts={'rows':0,'BLUE_overlap':0,'Daum_volume':0,'Naver_volume':0};price=['open','high','low','close'];dk=['openingPrice','highPrice','lowPrice','tradePrice']
for code,g in b.groupby('code'):
 y=json.loads((P/'raw/yahoo'/f'{code}.json').read_text())['chart']['result'][0];q=y['indicators']['quote'][0]; yd={dt.datetime.fromtimestamp(t,ZoneInfo('Asia/Seoul')).date().isoformat():[q[k][i] for k in price+['volume']] for i,t in enumerate(y['timestamp'])}
 d={z['date'][:10]:z for z in json.loads((P/'raw/daum'/f'{code}.json').read_text())['data']}
 n={dt.datetime.strptime(z[0],'%Y%m%d').date().isoformat():z[5] for z in ast.literal_eval((P/'raw/naver'/f'{code}.txt').read_text().strip())[1:]}
 for sd,z in g.groupby('signal_day'):
  orig={v['day']:v for v in candidates[code,sd]['original']};assert len(z)==36
  for r in z.itertuples():
   px=[getattr(r,k) for k in price];assert px==yd[r.day][:4]==[d[r.day][k] for k in dk]
   if r.day in orig:assert px==[orig[r.day][k] for k in price];counts['BLUE_overlap']+=1
   v=d[r.day]['totalAccTradeVolume'];assert r.volume==yd[r.day][4]==(v if v is not None else n[r.day]);counts['Daum_volume' if v is not None else 'Naver_volume']+=1
   counts['rows']+=1
assert counts['rows']==45*36
print('Source manifest, raw price/volume and original audit parity PASS:',counts)
