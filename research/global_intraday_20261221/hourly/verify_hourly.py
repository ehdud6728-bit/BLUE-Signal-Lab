"""Verify separately aggregated hourly G80 results without importing study."""
import csv,json,sys
from pathlib import Path
from collections import defaultdict
from decimal import Decimal as D
from datetime import datetime,timedelta
from statistics import mean
from math import isclose
folder=Path(sys.argv[1]);results=Path(sys.argv[2]);source=Path(sys.argv[3])
base={(r['day'],r['code']):r for r in csv.DictReader(source.open(encoding='utf-8-sig')) if r['cohort']=='reference' and r['day']>='2026-05-01'}
rows=list(csv.DictReader((results/'cases.csv').open(encoding='utf-8-sig')));dates={r['day']:r for r in csv.DictReader((results/'dates.csv').open(encoding='utf-8-sig'))}
assert len(rows)==len(base)==229 and len(dates)==76
checks=2
series={}
for s in ('ES=F','NQ=F'):
 x=json.loads((folder/(s.replace('=','_')+'.1h.json')).read_text())['chart']['result'][0]
 series[s]=dict(zip(x['timestamp'],x['indicators']['quote'][0]['close']))
for r in rows:
 old=base[r['day'],r['code']];d=dates[r['day']]
 for k in ('D5_ret','D5_mfe','D5_mae','D20_ret','D20_mfe','D20_mae'):assert D(r[k])==D(old[k]);checks+=1
 for k in ('A','B'):
  mark=[];ref='cash_utc' if k=='A' else 'open_utc'
  for s,quotes in series.items():
   a=quotes.get(int(datetime.fromisoformat(d['cut_utc']).timestamp())-3600)
   b=quotes.get(int(datetime.fromisoformat(d[ref]).timestamp())-3600)
   v=None if a is None or b is None else D(str(a))<D(str(b))
   mark.append(v)
  value='' if d['roll_window']=='True' or None in mark else str(all(mark))
  assert r[k]==d[k]==value;checks+=1
j=json.loads((results/'aggregate.json').read_text())
for k in ('A','B'):
 for val,lab in [('True','True'),('False','False'),('None','')]:
  g=[r for r in rows if r[k]==lab];z=j['groups'][k][val]
  assert len(g)==z['n'] and len({r['day'] for r in g})==z['dates']
  assert sum(D(r['D20_mae'])<=-20 for r in g)==z['mae20']
  assert sum(D(r['D20_mfe'])>=20 for r in g)==z['mfe20']
  assert isclose(float(mean(D(r['D20_ret']) for r in g)),z['mean20'])
  checks+=5
print('PASS',checks,'hourly separate ledger/label checks, same vendor.')
