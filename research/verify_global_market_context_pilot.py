import csv,json,sys
from decimal import Decimal as D
from collections import defaultdict
from math import isclose
from statistics import mean
from datetime import date
r=list(csv.DictReader(open(sys.argv[1],encoding='utf-8-sig')));a=json.load(open(sys.argv[2]))
assert len(r)==len({(x['day'],x['code']) for x in r})==118
assert len({x['day'] for x in r})==15
checks=2
for x in r:
 assert date.fromisoformat(x['prior_us_day'])<date.fromisoformat(x['day'])<date.fromisoformat(x['d1_day'])
 assert D(x['gap'])==(D(x['d1_open'])/D(x['d0_close'])-1)*100
 assert (x['prior_both_down']=='True')==(D(x['SP500_prior_pct'])<0 and D(x['NASDAQCOM_prior_pct'])<0)
 assert (x['after_entry_both_down']=='True')==(D(x['SP500_after_entry_pct'])<0 and D(x['NASDAQCOM_after_entry_pct'])<0)
 checks+=4
for k in ['prior_both_down','prior_vix_rising','after_entry_both_down']:
 for v in ('True','False'):
  z=[x for x in r if x[k]==v];g=a['groups'][k][v];p=[D(x['gap']) for x in z];d=defaultdict(list)
  for x in z:d[x['day']].append(D(x['gap']))
  assert len(z)==g['n'] and len(d)==g['dates']
  assert sum(x<0 for x in p)==g['gap_neg'] and sum(x<=-3 for x in p)==g['gap_m3']
  assert isclose(float(mean(p)),g['gap_mean'],abs_tol=1e-10)
  assert isclose(float(mean([mean(z) for z in d.values()])),g['date_equal_gap_mean'],abs_tol=1e-10)
  checks+=6
assert sum(D(x['gap'])<=-3 for x in r)==14
assert sum(D(x['gap'])<=-3 and x['day'] in ('2026-11-19','2026-11-20') for x in r)==13
checks+=2
print('CSV independently recomputed',checks,'checks PASS')
