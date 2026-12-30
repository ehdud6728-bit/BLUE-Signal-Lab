"""Independent Decimal/set-based replay and fixed-ledger/aggregate validation.
Requires authorized decrypted research artifacts; no production imports.
"""
import argparse,json,math,statistics as st,hashlib
from decimal import Decimal as D
from collections import defaultdict
from pathlib import Path
p=argparse.ArgumentParser()
for k in ('result','prior','prior-features','prior-aggregate'):p.add_argument('--'+k,type=Path,required=True)
a=p.parse_args()
load=lambda x:json.loads(x.read_bytes())
data=load(a.result/'cases.dec.json');agg=load(a.result/'aggregate.json')
prior=load(a.prior);pf=load(a.prior_features);pa=load(a.prior_aggregate)
assert hashlib.sha256(a.prior.read_bytes()).hexdigest()=='a85b450718658ec51dcfe8176744a75e8894da4aa6d618d9a62a78e8a7d7852d'
assert hashlib.sha256(a.prior_aggregate.read_bytes()).hexdigest()=='00fa6032626067b03f4cbf1afe7d5257b5c438768bdc18f60e4b7ded7f943ba0'
assert agg['manifest']==pa['manifest'] and agg['reference_hashes']==pa['reference_hashes'] and agg['independent_daily']==pa['independent_daily'] and agg['segmentation']==pa['segmentation'] and agg['calendar']==pa['calendar']
checks=0
def eq(a,b):
 global checks
 if isinstance(a,float) and isinstance(b,(int,float)):assert math.isclose(a,b,rel_tol=1e-11,abs_tol=1e-9),(a,b)
 else:assert a==b,(a,b)
 checks+=1
def ratio(a,b):
 return float(st.median(a)/st.median(b)) if a and b and st.median(b)>0 else None
def derived(ad,post,complete):
 n=len(post)
 for b in ad+post:
  assert len(b)==5 and all(type(x)==int for x in b) and b[2]>0 and b[2]<=min(b[0],b[3])<=max(b[0],b[3])<=b[1]
 m=dict(n=n,advance_n=len(ad),repeat=None,count=None,up=None,down=None,amount_ratio=None,wick_amount_ratio=None,body_ratio=None,range_ratio=None,support_fail=None)
 if not complete or n<5:return m
 up,down=set(),set()
 for i,b in enumerate(post):
  o,h,l,c,amt=map(D,b);body=abs(o-c)
  if not body:continue
  if (h-max(o,c))/body>1:up.add(i)
  if (min(o,c)-l)/body>1:down.add(i)
 flags=up|down;other=set(range(n))-flags
 m.update(count=len(flags),up=len(up),down=len(down),
   repeat=len(flags)>=3 and len(flags)*4>=n and min(len(up),len(down))>=2 and min(len(up),len(down))*20>=3*n)
 if all(b[4]>0 for b in post):
  if len(ad)>=3 and all(b[4]>0 for b in ad):m['amount_ratio']=ratio([D(b[4]) for b in post],[D(b[4]) for b in ad])
  if min(len(flags),len(other))>=2:m['wick_amount_ratio']=ratio([D(post[i][4]) for i in flags],[D(post[i][4]) for i in other])
 if len(ad)>=3:
  m['body_ratio']=ratio([abs(D(b[0])-D(b[3]))/D(b[0]) for b in post],[abs(D(b[0])-D(b[3]))/D(b[0]) for b in ad])
  m['range_ratio']=ratio([(D(b[1])-D(b[2]))/D(b[0]) for b in post],[(D(b[1])-D(b[2]))/D(b[0]) for b in ad])
 if ad:m['support_fail']=min(b[3] for b in post)<ad[0][3]
 return m
def tri_and(*x):
 if any(v is False for v in x):return False
 return True if all(v is True for v in x) else None
def tri_or(*x):
 if any(v is True for v in x):return True
 return False if all(v is False for v in x) else None
def rule(m):
 ge=lambda k:None if m[k] is None else m[k]>=1
 r=m['repeat'];a=ge('amount_ratio');s=m['support_fail'];b=tri_and(ge('body_ratio'),ge('range_ratio'));w=ge('wick_amount_ratio')
 return dict(REPEAT=r,R_AMOUNT=tri_and(r,a),R_SUPPORT=tri_and(r,s),R_NONCONTRACT=tri_and(r,b),R_AMOUNT_SUPPORT=tri_and(r,a,s),R_AMOUNT_WEAK=tri_and(r,a,tri_or(s,b)),R_WICK_AMOUNT=tri_and(r,w))
def summary(rows,s):
 z=[x['out']['20'] for x in rows if '20' in x['out']];rs=sorted(x['ret'] for x in z);m=sorted(x['mfe'] for x in z);l=sorted(x['mae'] for x in z);n=len(z)
 d=dict(observed=len(rows),n=n,stocks=len(set(x['code'] for x in rows)),dates=len(set(x['day'] for x in rows)),
  win=sum(x>0 for x in rs),mfe20=sum(x>=20 for x in m),mae20=sum(x<=-20 for x in l),loss10=sum(x<=-10 for x in rs),loss20=sum(x<=-20 for x in rs),
  mean=math.fsum(rs)/n if n else None,median=(rs[(n-1)//2]+rs[n//2])/2 if n else None,max_mfe=m[-1] if n else None,max_close=rs[-1] if n else None,mae_rate=sum(x<=-20 for x in l)/n if n else None)
 for k,x in d.items():eq(x,s[k])
def section(rows,s):
 summary(rows,s['base']);b=s['base']
 for k,x in s['rules'].items():
  high=[r for r in rows if r['rules'][k] is True];low=[r for r in rows if r['rules'][k] is False];unk=[r for r in rows if r['rules'][k] is None]
  for n,z in [('high',high),('low',low),('unknown',unk),('retained',low+unk)]:summary(z,x[n])
  t=x['retained'];ex=x['high'];frac=lambda a,b:a/b if b else None
  val=dict(win_retained=frac(t['win'],b['win']),mfe20_retained=frac(t['mfe20'],b['mfe20']),mae20_removed=frac(ex['mae20'],b['mae20']),risk_reduction=1-t['mae_rate']/b['mae_rate'] if b['mae_rate'] and t['mae_rate'] is not None else None)
  for n,v in val.items():eq(v,x[n])
  eq(None if None in val.values() else val['win_retained']>=.9 and val['mfe20_retained']>=.9 and val['mae20_removed']>=.2 and val['risk_reduction']>=.1,x['meets_descriptive_targets'])
for k,rows in data.items():
 by=lambda z:{(x['code'],x['day']):x for x in z}
 old=by(prior[k]);prev=by(pf[k]);cur=by(rows);eq(set(old),set(prev));eq(set(old),set(cur));eq(len(cur),len(rows))
 cal=agg['calendar'][k];ix={d:i for i,d in enumerate(cal)}
 for ident,r in cur.items():
  x=old[ident];y=prev[ident]
  for f in ('day','code','market','market_dir','prior','water','trend','duration','cross_day','peak_day','out'):eq(x[f],r[f])
  eq(r['complete_pre20'],len(x['bars'])>=21);n=min(ix[r['day']]-ix[r['peak_day']]-1,20,len(x['bars'])-1)
  eq(len(r['post']),n);eq([b[:4] for b in r['post']],x['bars'][-n-1:-1] if n else [])
  if r['advance']:
   eq(len(r['advance']),ix[r['peak_day']]-ix[r['cross_day']]+1)
   for i,b in enumerate(r['advance']):
    diff=ix[r['day']]-ix[r['cross_day']]-i
    if 0<diff<len(x['bars']):eq(b[:4],x['bars'][-diff-1])
  m=derived(r['advance'],r['post'],r['complete_pre20'])
  for f,v in m.items():eq(v,r['context'][f])
  eq(m['repeat'],y['rules']['POST_PEAK']);eq(rule(m),r['rules'])
 p=[x for x in rows if x['prior']];s=agg[k]
 for name,z in [('all',rows),('prior_held',p),('without_prior',[x for x in rows if not x['prior']]),('down224',[x for x in p if x['trend']=='DOWN224']),('narrow',[x for x in p if x['trend']=='DOWN224' and x['duration']=='LONG_5_PLUS'])]:section(z,s[name])
 groups=defaultdict(list)
 for r in p:
  n=r['context']['n'];age='LT5' if n<5 else '5_9' if n<10 else '10_14' if n<15 else '15_20'
  for tag in ('year_'+r['day'][:4],'market_'+r['market_dir'],'age_'+age):groups[tag].append(r)
 for code in set(x['code'] for x in p):
  last=-999
  for x in sorted([r for r in p if r['code']==code],key=lambda r:r['day']):
   if ix[x['day']]-last>20:groups['nonoverlap'].append(x);last=ix[x['day']]
 eq(set(groups),set(s['strata']))
 for tag,z in groups.items():section(z,s['strata'][tag])
 repeat=[x for x in p if x['context']['repeat'] is True]
 state=lambda x:'UNKNOWN' if x is None else 'GE1' if x>=1 else 'LT1'
 for tag,g in s['repeat_context'].items():
  d=defaultdict(list)
  for x in repeat:
   m=x['context'];label=state(m['amount_ratio'])+'|'+str(m['support_fail']) if tag=='amount_support' else str(m[tag]) if tag=='support_fail' else state(m[tag]);d[label].append(x)
  eq(set(d),set(g))
  for label,z in d.items():summary(z,g[label])
 print('VALIDATED',k,len(rows),flush=True)
print('INDEPENDENT_POST_PEAK_CONTEXT_CHECKS',checks)
