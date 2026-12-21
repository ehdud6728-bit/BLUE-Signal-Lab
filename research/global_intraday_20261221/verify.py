"""Independent check of raw endpoint prices, labels and group counts. Not independent vendor."""
from pathlib import Path
from collections import Counter,defaultdict
from datetime import datetime,timedelta,timezone
from decimal import Decimal as D
from statistics import mean
import argparse,csv,json,math
p=argparse.ArgumentParser();p.add_argument('--folder',type=Path,required=True);p.add_argument('--cases',type=Path,required=True);p.add_argument('--results',type=Path,required=True);a=p.parse_args()
orig=list(csv.DictReader(a.cases.open(encoding='utf-8-sig')));out=list(csv.DictReader((a.results/'cases.csv').open(encoding='utf-8-sig')))
agg=json.loads((a.results/'aggregate.json').read_text())
assert len(orig)==len(out)==118
raw={s:json.loads((a.folder/(s+'.5m.json')).read_text())['chart']['result'][0] for s in ['ESZ26.CME','NQZ26.CME']}
count=0
for r,b in zip(orig,out):
 assert (r['day'],r['code'])==(b['day'],b['code']);count+=1
 gap=(D(r['d1_open'])/D(r['d0_close'])-1)*100
 assert abs(gap-D(b['gap']))<D('0.000000000001');count+=1
 time={k:datetime.fromisoformat(b[t]) for k,t in [('cash','prior_cash_ts'),('open','open_kst'),('early','early_kst')]}
 time['cutoff']=datetime.fromisoformat(b['day']+'T'+b['cutoff_kst']+'+09:00')
 assert time['cash']<time['open']<time['early']<time['cutoff'] and time['cutoff']-time['early']==timedelta(minutes=15);count+=1
 vals={}
 for s,x in raw.items():
  for k,t in time.items():
   start=int((t-timedelta(minutes=5)).timestamp());v=None
   if start in x['timestamp']:v=x['indicators']['quote'][0]['close'][x['timestamp'].index(start)]
   if v is None:assert b[s+'_'+k]==''
   else:assert D(str(v))==D(b[s+'_'+k])
   vals[s,k]=None if v is None else D(str(v));count+=1
  for end in ('early','cutoff'):
   for base in ('cash','open'):
    k=s+'_from_'+base+'_'+end
    if vals[s,end] is None or vals[s,base] is None:assert b[k]==''
    else:assert abs((vals[s,end]/vals[s,base]-1)*100-D(b[k]))<D('0.0000000001')
    count+=1
 for end in ('early','cutoff'):
  lab={}
  for marker,base in [('A','cash'),('B','open')]:
   pairs=[(vals[s,end],vals[s,base]) for s in raw]
   lab[marker]='' if any(v is None or base is None for v,base in pairs) else str(all(v<base for v,base in pairs))
  lab['C']='' if '' in (lab['A'],lab['B']) else str(lab['A']==lab['B']=='True')
  pairs=[(vals[s,end],vals[s,'cash']) for s in raw]
  lab['reversal']='' if any(v is None or base is None for v,base in pairs) else str(r['prior_both_down']=='True' and all(v>base for v,base in pairs))
  for k,v in lab.items():assert b[k+'_'+end]==v;count+=1
for k,g in agg['groups'].items():
 for v,label in [('True','True'),('False','False'),('None','')]:
  r=[x for x in out if x[k]==label];q=g[v]
  assert len(r)==q['n'] and len({x['day'] for x in r})==q['dates']
  assert sum(D(x['gap'])<=-3 for x in r)==q.get('severe_gap',0)
  assert sum(D(x['mfe5'])>=20 for x in r)==q.get('mfe20',0)
  assert sum(D(x['net5'])>0 for x in r)==q.get('positive_net5',0)
  if r:assert math.isclose(float(mean(D(x['gap']) for x in r)),q['mean_gap'],abs_tol=1e-10)
  count+=6
print('PASS',count,'independent calculation and raw endpoint checks; not independent vendor.')
