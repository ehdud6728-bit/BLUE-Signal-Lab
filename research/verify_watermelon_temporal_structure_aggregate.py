from pathlib import Path
import json,sys,statistics,hashlib
from decimal import Decimal
from collections import Counter
p=Path(sys.argv[1]);prior=Path(sys.argv[2])
a=json.loads((p/'aggregate.json').read_text());b=json.loads((p/'cases.dec.json').read_text())
old=json.loads(prior.read_text())['observations']
q=[r for r in old if r['classification'].startswith('WAVE_PRIOR_UPPER') and r['held'] and r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS' and '20'in r['out']]
prev={(r['code'],r['day']):r for r in q};ref={(r['code'],r['day']):r for r in b['reference'] if '20'in r['out']}
assert set(ref)==set(prev) and len(prev)==16
for key,r in ref.items():
 x=prev[key]
 for f in ('cloud_order','cross_day','peak_day','onset_day','age','onset_age','compression_before_cross','compression_days'):
  assert r[f]==x[f],(key,f)
 for f in ('wave_gain','pullback_pct','volume_ratio'):
  assert abs(r[f]-x[f])<1e-10,(key,f)
 for h in ['3','5','10','20']:
  for f in ('ret','mfe','mae','peak_day'):
   assert abs(r['out'][h][f]-x['out'][h][f])<1e-9,(key,h,f)
checks=0
for period in ['reference','historical']:
 rows=b[period]
 assert len(rows)==len({(r['code'],r['day']) for r in rows})
 for r in rows:
  if '20' not in r['out']:continue
  path=r['path'];assert len(path)==20
  o=Decimal(str(path[0]['o']))
  for h in [3,5,10,20]:
   q=path[:h];hh=max(x['h'] for x in q);ll=min(x['l'] for x in q)
   ret=float((Decimal(str(q[-1]['c']))/o-1)*100-Decimal('.3'))
   mfe=float((Decimal(str(hh))/o-1)*100);mae=float((Decimal(str(ll))/o-1)*100)
   z=r['out'][str(h)]
   assert abs(ret-z['ret'])<1e-9 and abs(mfe-z['mfe'])<1e-9 and abs(mae-z['mae'])<1e-9 and z['peak_day']==next(i+1 for i,x in enumerate(q) if x['h']==hh)
   checks+=1
 for year,result in a[period].items():
  s=[r for r in rows if year=='ALL' or r['day'].startswith(year)]
  for key,z in [('base',s),('cloud_before',[r for r in s if r['cloud_order']=='BEFORE_BLUE']),('cloud_other',[r for r in s if r['cloud_order']!='BEFORE_BLUE'])]:
   for h in ['3','5','10','20']:
    o=[r['out'][h] for r in z if h in r['out']];t=result[key][h];assert len(o)==t['n']
    if o:
     assert abs(statistics.mean(x['ret'] for x in o)-t['mean'])<1e-9 and abs(statistics.median(x['ret'] for x in o)-t['median'])<1e-9 and abs(max(x['mfe'] for x in o)-t['mfe_max'])<1e-9 and sum(x['ret']>0 for x in o)==t['win']
print('REFERENCE_IDENTITY_AND_PATH_PARITY',len(prev),'DECIMAL_HORIZONS',checks,'HISTORICAL_EVENTS',len(b['historical']))
print('AGG_SHA',hashlib.sha256((p/'aggregate.json').read_bytes()).hexdigest())
for period in ('reference','historical'):
 print(period)
 for yr,t in a[period].items():
  print(yr,'gate',t['descriptive_gate'],'retention',t['retention'],'gap_mode',t['prior_gap_mode'],'zones',t['zones'])
  for k in ['base','cloud_before','cloud_other','winners','non_winners']:
   s=t[k];m=s['20'];print(k,'obs',s['observed'],'n',m['n'],'win',m['win'],'mean',m['mean'],'med',m['median'],'MFE20',m.get('mfe20'),'loss20',m['loss20'],'MFE max',m.get('mfe_max'),'MAE20',m.get('mae20'),'mean ex max',m.get('mean_excluding_max'))
   if yr=='ALL':print('features',s['feature_medians'])
 print('top audit',a['top_path_audit'][period])
 q=[x for x in b[period] if '20'in x['out']]
 if q and '--show-top' in sys.argv:
  r=max(q,key=lambda x:x['out']['20']['mfe']);print('top',r['code'],r['name'],r['day'],r['out']['20'])
