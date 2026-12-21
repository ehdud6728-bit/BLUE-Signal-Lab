"""Independent CSV aggregate reconciliation, decimal arithmetic, no imports from study."""
import csv,json,sys
from decimal import Decimal as D
from collections import defaultdict
from statistics import median
from math import isclose
rows=list(csv.DictReader(open(sys.argv[1],encoding='utf-8-sig'))); a=json.load(open(sys.argv[2]))
assert len(rows)==len({(r['cohort'],r['code'],r['day']) for r in rows})==2954
checks=1
def check(g,s,ret,mfe,mae):
 global checks
 assert len(g)==s['n'];checks+=1
 v=[D(r[ret]) for r in g];m=[D(r[mfe]) for r in g];l=[D(r[mae]) for r in g]
 for k,x in [('positive',sum(x>0 for x in v)),('mfe20',sum(x>=20 for x in m)),('mae20',sum(x<=-20 for x in l)),('loss20',sum(x<=-20 for x in v))]:
  assert x==s[k],(k,x,s[k]);checks+=1
 for k,x in [('mean',sum(v)/len(v)),('median',median(v)),('worst_mae',min(l))]:
  assert isclose(float(x),s[k],abs_tol=1e-9,rel_tol=1e-10);checks+=1
e=[r for r in rows if r['cohort']=='ENV118'];w=[r for r in rows if r['cohort']=='G80_EARLY']
for r in e:
 close=D(r['d0_close']);first=D(r['d1_open']);idx=D(r['market5_pct']);rel=(close/D(r['d_minus5_close'])-1)*100-idx
 assert r['market5']==('DOWN' if idx<0 else 'NOT_DOWN')
 assert r['rel5']==('OUTPERFORM' if rel>0 else 'NOT_OUTPERFORM')
 assert isclose(float((first/close-1)*100),float(r['gap']),abs_tol=1e-9)
 checks+=3
for k,fields in [('baseline',[]),('market',['market5']),('relative',['rel5']),('both',['market5','rel5'])]:
 group=defaultdict(list)
 for r in e:group['|'.join(r[x] for x in fields)].append(r)
 for s,g in group.items():
  v=a['env118'][k] if k=='baseline' else a['env118'][k][s]
  check(g,v,'d0_d5_net','d0_mfe','d0_mae')
  check(g,v['d1_open'],'d1_d5_net','d1_mfe','d1_mae')
  gap=[D(r['gap']) for r in g]
  assert sum(x<0 for x in gap)==v['gap_negative'] and sum(x<=-3 for x in gap)==v['gap_minus3']
  checks+=2
for r in w:
 assert r['stock_dir']==('UP' if D(r['d0_close'])>D(r['d_minus1_close']) else 'NOT_UP');checks+=1
for k,fields in [('baseline',[]),('period',['period']),('joint_by_period',['period','market_dir','stock_dir']),('joint_by_year',['year','market_dir','stock_dir'])]:
 group=defaultdict(list)
 for r in w:group['|'.join(r[x] for x in fields)].append(r)
 for s,g in group.items():
  v=a['wave2836'][k] if k=='baseline' else a['wave2836'][k][s]
  for h in ('5','20'):check(g,v[h],'D'+h+'_ret','D'+h+'_mfe','D'+h+'_mae')
print('INDEPENDENT CSV CHECKS',checks,'PASS; rows',len(rows))
