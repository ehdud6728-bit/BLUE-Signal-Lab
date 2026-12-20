from pathlib import Path
import sys,json,hashlib,statistics
from decimal import Decimal
from collections import Counter
root=Path(sys.argv[1]);a=json.loads((root/'aggregate.json').read_text());b=json.loads((root/'cases.dec.json').read_text())
old=b['legacy'];q=b['observations'];assert a['legacy_count']==len(old)==13
assert len({(r['code'],r['day']) for r in q})==len(q)
assert Counter(r['day'][:4] for r in old)=={'2025':9,'2026':4}
eq=lambda a,b: abs(a-b)<1e-9
for r in old:
 p=r['path'];assert [x['d'] for x in p]==list(range(21));e=Decimal(str(p[1]['o']))
 for h in [3,5,10,20]:
  qh=p[1:h+1];maxh=max(x['h'] for x in qh);minl=min(x['l'] for x in qh)
  ret=float((Decimal(str(p[h]['c']))/e-1)*100-Decimal('.3'))
  mfe=float((Decimal(str(maxh))/e-1)*100);mae=float((Decimal(str(minl))/e-1)*100)
  out=r['out'][str(h)]
  assert eq(ret,out['ret']) and eq(mfe,out['mfe']) and eq(mae,out['mae']) and out['peak_day']==next(x['d'] for x in qh if x['h']==maxh)
for yr in ('ALL','2025','2026','2026_AUDITED'):
 s=[r for r in q if (yr=='ALL' or r['day'][:4]==yr[:4]) and (yr!='2026_AUDITED' or r['audit'])]
 p=[r for r in s if r['classification'].startswith('WAVE_PRIOR_UPPER') and r['held']]
 for key,rr in [('UNBOUNDED_PRIOR_HELD',p),('LEGACY_13',[r for r in s if r['legacy']]),('LEGACY_CONTEXT_EXTENDED',[r for r in p if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS'])]:
  t=a['splits'][yr][key];assert t['observed']==len(rr)
  for h in ('3','5','10','20'):
   z=[r['out'][h] for r in rr if h in r['out']];v=t[h];assert v['n']==len(z)
   if z:
    assert eq(statistics.mean(x['ret'] for x in z),v['mean']) and eq(statistics.median(x['ret'] for x in z),v['median'])
    assert eq(max(x['mfe'] for x in z),v['mfe_max']) and sum(x['ret']>0 for x in z)==v['win']
print('CASE_AGGREGATE_INDEPENDENT_PASS',len(q),len(old))
print('AGG_SHA256',hashlib.sha256((root/'aggregate.json').read_bytes()).hexdigest())
for r in (sorted(old,key=lambda x:x['day']) if '--show-cases' in sys.argv else []):
 d=r['out']['20'];print(r['code'],r['day'],r['age'],r['onset_age'],r['cloud'],r['supply']['grade'],round(r['volume_ratio'],3),round(d['ret'],3),round(d['mfe'],3),d['peak_day'],round(d['mae'],3))
for yr in ('ALL','2025','2026','2026_AUDITED'):
 print('\n',yr)
 for k in ('LEGACY_13','UNBOUNDED_PRIOR_HELD','WAVE_WITHOUT_PRIOR_UPPER_HELD','UNBOUNDED_PRIOR_CLOSE_BELOW','LEGACY_CONTEXT_EXTENDED'):
  x=a['splits'][yr][k];y=x['20'];print(k,x['observed'],{z:y.get(z) for z in ['n','win','mean','median','mfe_max','mfe_max_day','mfe_median','mfe20','loss10','loss20','mae20','mean_excluding_max','equal_date_mean']})
 for k in ('UNBOUNDED_PRIOR_HELD_STRATA','LEGACY_CONTEXT_EXTENDED_STRATA'):
  for dim in ['age','water_onset_age','cloud','cloud_order','supply','volume','pre_cross_compression','upper_colors','market']:
   print(k,dim,[(label,v['20']['n'],v['20']['win'],round(v['20']['mean'],2) if v['20']['mean'] is not None else None,round(v['20']['median'],2) if v['20']['median'] is not None else None,v['20'].get('mfe20'),v['20']['loss20']) for label,v in a['splits'][yr][k][dim].items()])
