import json,math,sys
from pathlib import Path
x=json.loads(Path(sys.argv[1]).read_bytes());old=json.loads(Path(sys.argv[2]).read_bytes())
pols=['IMMEDIATE','REBOUND_5','PULLBACK_REBOUND_5','PULLBACK_RETEST_5','REBOUND_10','PULLBACK_REBOUND_10']
groups=['A_FIRST_MAINTAIN_PRIOR_ON','B_FIRST_NO_UPPER','C_FIRST_OTHER_UPPER']
types=['FIRST_SUPPORT','FIRST_TOUCH_CLOSE_BELOW']
fields=['n','win','loss10','loss20','entered','missed','baseline_winners','retained_winners','skipped_winners','entered_but_lost_winners','rescued10','rescued20','new_loss10','new_loss20','baseline_mfe20','retained_mfe20','mfe20','mae20','cheaper','dearer']
n=0
def ok(v,m):
 global n
 assert v,m
 n+=1
def eq(a,b):return math.isclose(a,b,rel_tol=1e-10,abs_tol=1e-8)
def verify_group(q,name):
 r=q['policies'];base=r['IMMEDIATE'];N=q['n']
 for mode in pols:
  a=r[mode]
  ok(a['n']==N,(name,mode,'n'))
  ok(a['entered']+a['missed']==N,(name,mode,'enter_missing'))
  ok(a['traded']['n']==a['entered'],(name,mode,'traded'))
  ok(a['baseline_winners']==a['retained_winners']+a['skipped_winners']+a['entered_but_lost_winners'],(name,mode,'preserved'))
  ok(base['loss10']-a['rescued10']+a['new_loss10']==a['loss10'],(name,mode,'loss10'))
  ok(base['loss20']-a['rescued20']+a['new_loss20']==a['loss20'],(name,mode,'loss20'))
  ok(sum(a['entry_days'].values())==a['entered'],(name,mode,'days'))
  ok(a['cheaper']+a['dearer']<=a['entered'],(name,mode,'price'))
  ok(a['retained_mfe20']<=a['baseline_mfe20'] and a['retained_mfe20']<=a['mfe20'],(name,mode,'mfe'))
  if N:
   ok(eq(a['mean']*N,(a['traded']['mean'] or 0)*a['entered']),(name,mode,'cash'))
   ok(a['win']==a['traded']['win'] and a['loss10']==a['traded']['loss10'] and a['loss20']==a['traded']['loss20'],(name,mode,'cash_counts'))
  if N>1:
   s=r['one_max_baseline_sensitivity'];b=s['policies'][mode]
   ok(b['n']==N-1,(name,mode,'sensitivity_n'))
   if mode=='IMMEDIATE':ok(eq(a['mean']*N-b['mean']*(N-1),s['removed_immediate_return']),(name,'removed_return'))
def partition(t,parts):
 for p in pols:
  a=t['policies'][p];ls=[z['policies'][p] for z in parts]
  for k in fields:ok(a[k]==sum(v[k] for v in ls),(p,k,'partition'))
  if a['n']:ok(eq(a['mean']*a['n'],sum((v['mean'] or 0)*v['n'] for v in ls)),(p,'weighted'))
for k in ('source','archive_hashes','ledger_sha256','proof_sha256','calendar_sha256','validation'):ok(x[k]==old[k],k)
for y,d in x['splits'].items():
 for t in types:
  q=d[t]
  allg={k:v for k,v in q.items() if k!='A_MARKET_CONTEXT'}
  for k,v in {**allg,**q['A_MARKET_CONTEXT']}.items():verify_group(v,(y,t,k))
  partition(q['ALL'],[q[k] for k in groups])
  partition(q[groups[0]],[q['STRICT_SEQUENCE'],q['NON_STRICT_A']])
  partition(q[groups[0]],list(q['A_MARKET_CONTEXT'].values()))
  for g in groups:
   if t==types[0]:
    a=q[g]['policies']['IMMEDIATE'];b=old['splits'][y][g]['policies']['HOLD']
    for k in ('n','win','loss10','loss20'):ok(a[k]==b.get(k,0),(y,g,k,'legacy'))
    if a['n']:
     for k in ('mean','median','worst'):ok(eq(a[k],b[k]),(y,g,k,'legacy'))
  if t==types[0]:
   for g in (groups[0],'STRICT_SEQUENCE'):
    v=q[g];a=v['policies']['IMMEDIATE'];b=v['policies']['PULLBACK_REBOUND_5']
    good=(v['n']>=30 and v['stocks']>=20 and v['dates']>=10 and a['baseline_winners']>0)
    meets=(good and b['mean']>a['mean'] and b['median']>a['median'] and b['equal_date_mean']>a['equal_date_mean'] and b['loss10']<=a['loss10'] and b['loss20']<=a['loss20'] and b['retained_winners']*5>=a['baseline_winners']*4)
    status='MET_DESCRIPTIVE' if meets else 'NOT_MET' if good else 'INSUFFICIENT'
    ok(status==x['descriptive_gate'][y][g],(y,g,'gate'))
for t in types:
 for g in groups:
  a=x['population'][t][g]
  ok(a['observed']==a['mature']+a['unavailable'],(t,g,'pop'))
  ok(a['mature']==sum(x['splits'][y][t][g]['n'] for y in ('2025','2026')),(t,g,'mature'))
ok(x['reference_paths']==sum(p['mature'] for q in x['population'].values() for p in q.values()),'reference_paths')
print('PASS',n,'independent aggregate checks')
