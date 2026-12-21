"""Independent evidence-export aggregate reconciliation (no research module import)."""
import csv,json,sys,statistics,math
from collections import Counter,defaultdict
from pathlib import Path
from decimal import Decimal as D
csv_path,agg_path=sys.argv[1:]
a=json.loads(Path(agg_path).read_text());rows=list(csv.DictReader(open(csv_path,encoding='utf-8-sig')))
assert len(rows)==2954==len({(r['cohort'],r['code'],r['day']) for r in rows})
assert all(len(r['code'])==6 and r['code'].isalnum() for r in rows)
checks=2
def validate(g,s,h):
 global checks
 rr=[D(z[f'D{h}_ret']) for z in g];mf=[D(z[f'D{h}_mfe']) for z in g];ma=[D(z[f'D{h}_mae']) for z in g]
 for k,v in {'n':len(g),'positive':sum(x>0 for x in rr),'mfe20':sum(x>=20 for x in mf),'mae20':sum(x<=-20 for x in ma),'both_extremes':sum(x>=20 and y<=-20 for x,y in zip(mf,ma)),'loss20':sum(x<=-20 for x in rr)}.items():
  assert s[k]==v,(k,s[k],v);checks+=1
 if g:
  for k,v in {'mean':sum(rr)/len(rr),'median':statistics.median(rr),'max_mfe':max(mf),'min_mae':min(ma)}.items():
   assert math.isclose(float(v),s[k],abs_tol=1e-9);checks+=1
for k in ('historical','reference','ENV118'):
 group=[r for r in rows if r['cohort']==k]
 if k=='ENV118':
  for r in group:
   assert not r['D10_ret'] and not r['D20_ret'] and not r['cross_day'] and not r['peak_day']
   checks+=1
  sections=[(group,a['env118']['sample'],'5'),(group,a['env118']['d3'],'3')]
 else:
  p=a['periods'][k]; sections=[(group,p['early'],'20')]+[(group,p['horizons'][h],h) for h in ('3','5','10')]
  for fld in ('age','year','market'):
   field={'market':'market_dir','year':'day','age':'age'}[fld]
   for v,s in p[fld].items():sections.append(([r for r in group if (r[field][:4] if fld=='year' else r[field])==v],s,'20'))
  for r in group:
   assert 0<=int(r['age'])<=4 and r['cross_day']<r['peak_day']<r['day']
   checks+=1
 for g,s,h in sections:
  validate(g,s['base'],h)
  for rule,d in s.items():
   if rule=='base':continue
   for status,col in [('TRUE','flag'),('FALSE','known_no'),('UNKNOWN','unknown')]:
    validate([r for r in g if r[rule]==status],d[col],h)
   validate([r for r in g if r[rule]!='TRUE'],d['retained'],h)
print('CSV independent aggregation checks PASS',checks,'rows',len(rows),'unique identities by cohort',len({(r['cohort'],r['code'],r['day']) for r in rows}))
