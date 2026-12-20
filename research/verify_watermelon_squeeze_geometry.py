import argparse,json,statistics as st,math
from pathlib import Path
ap=argparse.ArgumentParser(description='Independently recompute squeeze evidence from authorized decrypted artifacts.')
ap.add_argument('directory',type=Path,help='Contains aggregate.json and cases.dec.json')
ap.add_argument('--prior-structure',required=True,type=Path,help='Decrypted temporal-structure ledger')
ap.add_argument('--prior-ledger',required=True,type=Path,help='Decrypted earlier sequence-retest ledger')
args=ap.parse_args();p=args.directory
r=json.loads((p/'aggregate.json').read_text());q=json.loads((p/'cases.dec.json').read_text())
older=json.loads(args.prior_structure.read_text())
prior=json.loads(args.prior_ledger.read_text())['observations']
checks=0
def cmp(a,b):
 global checks
 assert (a==b if isinstance(a,(int,str)) or a is None or b is None else math.isclose(a,b,abs_tol=1e-9,rel_tol=1e-12)),(a,b)
 checks+=1
def check(rows,s):
 cmp(len(rows),s['observed']);cmp(len({a['code'] for a in rows}),s['stocks']);cmp(len({a['day'] for a in rows}),s['dates'])
 for h in ('3','5','10','20'):
  x=[a['out'][h] for a in rows if h in a['out']];y=s[h];cmp(len(x),y['n']);cmp(len(rows)-len(x),y['unavailable'])
  if x:
   rr=[a['ret'] for a in x]
   for v,k in [(st.mean(rr),'mean'),(st.median(rr),'median'),(sum(a>0 for a in rr),'win'),(sum(a<=-20 for a in rr),'loss20'),(sum(a['mfe']>=20 for a in x),'mfe20'),(sum(a['mae']<=-20 for a in x),'mae20'),(max(a['mfe'] for a in x),'mfe_max')]:cmp(v,y[k])
for period in ('historical','reference'):
 rows=q[period];assert len(rows)==len({(x['code'],x['day']) for x in rows})
 narrow=[x for x in rows if x['trend']=='DOWN224' and x['duration']=='LONG_5_PLUS']
 a={(x['code'],x['day']):x for x in narrow};b={(x['code'],x['day']):x for x in older[period]};assert a.keys()==b.keys()
 for key,x in a.items():
  assert x['out']==b[key]['out'];checks+=1
 for y,cohorts in r[period].items():
  z=[x for x in rows if y=='ALL' or x['day'].startswith(y)]
  for cohort,s in cohorts.items():
   a=[x for x in z if cohort=='PRIOR_HELD_ALL' or x['trend']=='DOWN224' and (cohort!='NARROW' or x['duration']=='LONG_5_PLUS')]
   check(a,s['base'])
   funcs={'shape60':lambda x:x['g60']['shape'],'wave60':lambda x:x['g60']['wave'],'shape_wave60':lambda x:x['g60']['shape']+'|'+x['g60']['wave'],'shape120':lambda x:x['g120']['shape'],'shape_onset60':lambda x:x['g_onset60']['shape'],'ma_spread':lambda x:x['ma_spread']['state'],'ma_spread_shape60':lambda x:x['ma_spread']['state']+'|'+x['g60']['shape'],'bb_duration':lambda x:x['duration'],'shape7':lambda x:x['g7']['shape'],'shape30':lambda x:x['g30']['shape'],'supported_window':lambda x:str(x['supported_window'])}
   funcs.update({'post_shape':lambda x:x['post']['shape'],'post_floor':lambda x:x['post']['floor'],'post_shape_floor':lambda x:x['post']['shape']+'|'+x['post']['floor'],'post_shape_cloud':lambda x:x['post']['shape']+'|'+x['resistance']['cloud'],'post_reclaim':lambda x:('YES' if x['post']['last_block_high_reclaimed'] else 'NO') if 'last_block_high_reclaimed' in x['post'] else 'INSUFFICIENT','cloud_position':lambda x:x['resistance']['cloud']})
   for k,part in s['groups'].items():
    f=funcs[k];cmp(set(f(x) for x in a)==set(part),True)
    for label,t in part.items():check([x for x in a if f(x)==label],t)
   for field,fn in [('shape60_market',lambda x:x['g60']['shape']+'|'+x['market_dir']),('shape60_cloud',lambda x:x['g60']['shape']+'|'+x['cloud'])]:
    for label,t in s[field].items():check([x for x in a if fn(x)==label],t)
b={(x['code'],x['day']):x for x in prior if x['classification'].startswith('WAVE_PRIOR_UPPER') and x['held']}
a={(x['code'],x['day']):x for x in q['reference']}
common=a.keys()&b.keys();both20=[k for k in common if '20'in a[k]['out'] and '20'in b[k]['out']]
diff=[k for k in both20 if a[k]['out']['20']!=b[k]['out']['20']]
assert len(common)==1971 and len(both20)==1934 and not diff
print('independent summary checks',checks,'prior broad identities',len(a),len(b),'common',len(common),'both_mature',len(both20),'D20_diff',len(diff))
