import argparse,hashlib,json,statistics
from fractions import Fraction as F
from decimal import Decimal as D,localcontext
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('--artifact',type=Path,required=True)
p.add_argument('--support-aggregate',type=Path,required=True)
p.add_argument('--protocol',type=Path,required=True)
p.add_argument('--out',type=Path,required=True)
args=p.parse_args()
case=args.artifact/'cases.dec.json'
agg=args.artifact/'aggregate.json'
baseline=args.support_aggregate
assert hashlib.sha256(case.read_bytes()).hexdigest()=='36473b34eeb2c0715bbafcf233d5c78323d644cbc657d3a31a1fd3e79aeea08f'
assert hashlib.sha256(agg.read_bytes()).hexdigest()=='dc9ff3ff232d0afa9985fd7bfb0f07350cd76ad2dfae024070cecda1f1a88c47'
assert hashlib.sha256(baseline.read_bytes()).hexdigest()=='1547e4d1a392a365c0238ab164ac726210135e426af9f81be885cf81dd047f96'
assert hashlib.sha256(args.protocol.read_bytes()).hexdigest()=='43c46f56ee6935493735a208b048a22ab2d2e22a496cd6a6d590aa359f55471e'
data=json.loads(case.read_bytes()); ref=json.loads(agg.read_bytes()); old=json.loads(baseline.read_bytes())
assert [len(data[k]) for k in ('historical','reference')]==[4051,3278]
checks=0
def observe(r,ix):
 global checks
 ad,post=r['advance'],r['post']
 if r['context']['repeat'] is False:return {k:False for k in ('FIXED5_FULL','VOL1','VOL2')}
 if r['context']['repeat'] is not True or not r['complete_pre20'] or len(post)<5 or len(ad)<6:return dict.fromkeys(('FIXED5_FULL','VOL1','VOL2'))
 age=ix[r['day']]-ix[r['peak_day']]-1
 if age>20 or age!=len(post):return dict.fromkeys(('FIXED5_FULL','VOL1','VOL2'))
 for b in ad+post:assert len(b)==5 and all(type(v) is int for v in b) and 0<b[2]<=min(b[0],b[3])<=max(b[0],b[3])<=b[1]
 c0=ad[0][3]; cmin=min(b[3] for b in post)
 depth=max(F(0),F(c0-cmin,c0))
 tr=[F(max(c[1]-c[2],abs(c[1]-p[3]),abs(c[2]-p[3])),p[3]) for p,c in zip(ad,ad[1:])]
 v=statistics.median(tr)
 if v<=0:return dict.fromkeys(('FIXED5_FULL','VOL1','VOL2'))
 flags={'FIXED5_FULL':depth>=F(1,20),'VOL1':depth>=v,'VOL2':depth>=2*v}
 with localcontext() as ctx:
  ctx.prec=48
  # independent TR equivalent max of high/previous close minus min of low/previous close.
  vals=sorted((D(max(c[1],p[3]))-D(min(c[2],p[3])))/D(p[3]) for p,c in zip(ad,ad[1:]))
  n=len(vals); dv=(vals[(n-1)//2]+vals[n//2])/2
  dp=max(D(0),D(1)-D(cmin)/D(c0))
  assert abs(dp-D(depth.numerator)/D(depth.denominator))<D('1e-45')
  assert abs(dv-D(v.numerator)/D(v.denominator))<D('1e-45')
  for k,t in [('FIXED5_FULL',D('.05')),('VOL1',dv),('VOL2',2*dv)]:
   if abs(dp-t)>D('1e-40'):assert flags[k]==(dp>=t)
   else:assert abs(depth-({'FIXED5_FULL':F(1,20),'VOL1':v,'VOL2':2*v}[k]))==0
   checks+=1
 return flags
def stats(rows):
 z=[r['out']['20'] for r in rows if '20'in r['out']];n=len(z)
 return dict(n=n,mae20=sum(x['mae']<=-20 for x in z),positive=sum(x['ret']>0 for x in z),mfe20=sum(x['mfe']>=20 for x in z),median=statistics.median(x['ret'] for x in z) if n else None,max_mfe=max((x['mfe'] for x in z),default=None))
def section(rows):
 b=stats(rows);out={'base':b}
 for k in ('FIXED5_FULL','VOL1','VOL2'):
  ex=stats([r for r in rows if r['_f'][k] is True]);u=stats([r for r in rows if r['_f'][k] is None]);ke=stats([r for r in rows if r['_f'][k] is not True])
  for m in ('n','mae20','positive','mfe20'):assert b[m]==ex[m]+ke[m]
  div=lambda a,b:a/b if b else None
  rel=1-ke['mae20']/ke['n']/(b['mae20']/b['n']) if ke['n'] and b['mae20'] else None
  met=[div(ke['positive'],b['positive']),div(ke['mfe20'],b['mfe20']),div(ex['mae20'],b['mae20']),rel]
  out[k]={'excluded':ex,'unknown':u,'retained':ke,'positive_retention':met[0],'mfe20_retention':met[1],'tail_capture':met[2],'relative_risk_reduction':met[3],'meets':all(x is not None and x>=t for x,t in zip(met,(.9,.9,.2,.1)))}
 return out
def synthetic():
 # Six flat-close advance bars, each high-low 5 / previous close 100.
 bar=[100,103,98,100,1]
 ad=[bar]*6
 def row(c,repeat=True,complete=True):
  return {'advance':ad,'post':[[c,c,c,c,1]]*5,'context':{'repeat':repeat},'complete_pre20':complete,'day':'signal','peak_day':'peak'}
 ix={'signal':6,'peak':0}
 assert observe(row(95),ix)=={'FIXED5_FULL':True,'VOL1':True,'VOL2':False}
 assert observe(row(90),ix)=={'FIXED5_FULL':True,'VOL1':True,'VOL2':True}
 assert observe(row(100),ix)=={'FIXED5_FULL':False,'VOL1':False,'VOL2':False}
 assert all(x is None for x in observe(row(95,complete=False),ix).values())
 assert all(x is None for x in observe(row(95),{'signal':22,'peak':0}).values())
 assert all(x is False for x in observe(row(95,repeat=False),ix).values())
 print('6 synthetic threshold/scope checks PASS')
synthetic()
checks=0
out={}
for k,rows in data.items():
 assert len({(r['code'],r['day']) for r in rows})==len(rows)
 ix={d:i for i,d in enumerate(ref['calendar'][k])}
 for r in rows:r['_f']=observe(r,ix)
 prior=[r for r in rows if r['prior']]
 groups={'prior':prior,'down224':[r for r in prior if r['trend']=='DOWN224'],'narrow':[r for r in prior if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS']}
 for name,g in groups.items():
  actual=stats(g)
  for m in ('n','mae20','positive','mfe20'):assert actual[m]==old[k][name]['base'][m]
 last={};ind=[]
 for r in sorted(prior,key=lambda r:(r['day'],r['code'])):
  i=ix[r['day']]
  if i-last.get(r['code'],-1000)>20:ind.append(r);last[r['code']]=i
 groups['nonoverlap']=ind
 for m in sorted({r['market_dir'] for r in prior}):groups['market_'+m]=[r for r in prior if r['market_dir']==m]
 for y in sorted({r['day'][:4] for r in prior}):groups['year_'+y]=[r for r in prior if r['day'][:4]==y]
 out[k]={name:section(g) for name,g in groups.items()}
 # Post-hoc coverage diagnosis only, not an outcome-tuned new filter.
 why={}
 for r in prior:
  if '20' not in r['out']:continue
  flag=r['context']['repeat'];age=ix[r['day']]-ix[r['peak_day']]-1
  if flag is False:reason='no_repeat_known'
  elif flag is None:reason='incomplete_pre20' if not r['complete_pre20'] else 'short_postpeak_0_4' if len(r['post'])<5 else 'other_repeat_unknown'
  elif not r['complete_pre20'] or len(r['post'])<5:reason='post_insufficient'
  elif len(r['advance'])<6:reason='advance_lt5_ranges'
  elif age>20 or age!=len(r['post']):reason='post_truncated'
  elif r['_f']['VOL1'] is None:reason='other_volatility_unknown'
  else:reason='measured_repeat'
  why.setdefault(reason,[]).append(r)
 out[k]['coverage_reasons']={reason:stats(g) for reason,g in why.items()}
 assert sum(v['n'] for v in out[k]['coverage_reasons'].values())==out[k]['prior']['base']['n']
 assert sum(v['mae20'] for v in out[k]['coverage_reasons'].values())==out[k]['prior']['base']['mae20']
print('independent threshold checks',checks)
print('source SHA, cohort identity, and original aggregate parity PASS')
for k,part in out.items():
 for name in ('prior','down224','narrow','nonoverlap'):
  a=part[name];print(k,name,a['base'])
  for rule in ('FIXED5_FULL','VOL1','VOL2'):
   b=a[rule];print(rule,'excluded',b['excluded']['n'],'tail',b['excluded']['mae20'],'unknown',b['unknown']['n'],'retention/capture/reduction',[round(100*b[m],2) if b[m] is not None else None for m in ('positive_retention','mfe20_retention','tail_capture','relative_risk_reduction')],'PASS',b['meets'])
args.out.write_text(json.dumps({'protocol_sha256':hashlib.sha256(args.protocol.read_bytes()).hexdigest(),'input_sha256':hashlib.sha256(case.read_bytes()).hexdigest(),'checks':checks,'result':out},ensure_ascii=False,indent=2,allow_nan=False)+'\n')
