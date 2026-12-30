"""Independent brute force close-to-close drawdown and aggregation check."""
import csv,json,sys,math
from decimal import Decimal as D
from pathlib import Path
from datetime import datetime,date,timedelta
from statistics import median,mean
from collections import defaultdict
base=Path(sys.argv[1]);res=Path(sys.argv[2]);rd=lambda p:list(csv.DictReader(p.open(encoding='utf-8-sig')))
dates=rd(res/'dates.csv');cases=rd(res/'cases.csv');j=json.loads((res/'aggregate.json').read_text())
def dt(s):return int(datetime.fromisoformat(s).timestamp())
def data(n,step,lo,hi):
 x=json.loads((base/n).read_bytes())['chart']['result'][0];ts=x['timestamp'];v=x['indicators']['quote'][0];out={}
 for i,t in enumerate(ts):
  if not lo<=t<hi or t%step:continue
  row=[v[k][i] for k in ['open','high','low','close']]
  if None in row or not all(math.isfinite(a) and a>0 for a in row) or not row[2]<=min(row[0],row[3])<=max(row[0],row[3])<=row[1]:continue
  out[t+step]=D(str(row[-1]))
 return out
lo=lambda day:dt(day+'T00:00:00+00:00')
hist={
'fixed5':data('NQZ26.CME.5m.json',300,lo('2026-11-05'),lo('2026-12-10')),
'fixed15':data('NQZ26.CME.15m.json',900,lo('2026-11-05'),lo('2026-12-10')),
'fixed60':data('hourly/NQZ26.CME.1h.json',3600,lo('2026-09-01'),lo('2026-12-10')),
'cont60':data('hourly/NQ_F.1h.json',3600,lo('2026-04-27'),lo('2026-11-06'))}
def brute(b,a,e,step):
 stamps=range(a,e+1,step);z=[b.get(t) for t in stamps]
 if any(x is None for x in z):return None
 # brute force maximum over ALL ordered pairs, tie select earliest trough/peak
 maxdd=D(0);p=q=0
 for k in range(1,len(z)):
  for i in range(k):
   loss=(z[i]-z[k])/z[i]*100
   if loss>maxdd:maxdd=loss;p,q=i,k
 rec=(z[-1]-z[q])/(z[p]-z[q]) if maxdd>0 else None
 n=3600//step;hour=min((z[k]/z[k-n]-1)*100 for k in range(n,len(z)))
 return maxdd,rec,hour
def equal(a,b):
 return b=='' if a is None else b!='' and math.isclose(float(a),float(b),rel_tol=1e-9,abs_tol=1e-10)
def ro(d):return any(abs((d-date.fromisoformat(t)).days)<=7 for t in ['2026-06-15','2026-09-14'])
checks=0
for r in dates:
 kind=r['cohort'];g=kind=='G80';symbol,step={'ENV118':('fixed5',300),'ENV15':('fixed15',900),'ENVhour':('fixed60',3600),'G80':('cont60',3600)}[kind]
 start,end=dt(r['start_utc']),dt(r['end_utc']);day=date.fromisoformat(r['day'])
 path=brute(hist[symbol],start,end,step)
 assert equal(None if path is None else path[0],r['NQ_path_dd'])
 assert equal(None if path is None else path[1],r['NQ_path_recovery'])
 assert equal(None if path is None else path[2],r['NQ_path_worst60']);checks+=3
 hb=hist['cont60' if g else 'fixed60'];hp=brute(hb,start,end,3600)
 assert equal(None if hp is None else hp[0],r['NQ_hour_path_dd']);checks+=1
 vals=[]
 for i in range(1,76):
  d=day-timedelta(days=i)
  if d.weekday()>=5 or (g and ro(d)):continue
  x=brute(hb,start-i*86400,end-i*86400,3600)
  if x is not None:vals.append(x[0])
  if len(vals)==20:break
 assert len(vals)==int(r['trailing_n'])
 assert equal(median(vals) if len(vals)>=10 else None,r['trailing_median_dd']);checks+=2
 if hp is not None and r['NQ_hour_common_match']=='True' and len(vals)>=10 and median(vals)>0:assert equal(hp[0]/median(vals),r['hour_dd_ratio'])
 else:assert r['hour_dd_ratio']==''
 checks+=1
 # independently recompute markers from metrics with Decimal + explicit null.
 f=lambda k:None if r[k]=='' else D(r[k]);a,b=f('ES_cash_ret'),f('NQ_cash_ret');x,y=f('ES_open_ret'),f('NQ_open_ret')
 flag=lambda a,b:None if a is None or b is None else a<0 and b<0
 both=flag(x,y);m={'A':flag(a,b),'A1':None if a is None or b is None else a<=D('-.5') and b<=-1,'A2':None if a is None or b is None else a<=-1 and b<=-2,'B':both}
 dd,rec,spd=f('NQ_path_dd'),f('NQ_path_recovery'),f('NQ_path_worst60');ratio,hr=f('hour_dd_ratio'),f('NQ_hour_path_recovery')
 m.update(P=None if None in (dd,rec,both) else dd>=1 and rec<=D('.25') and both,Q=None if None in (spd,rec,both) else spd<=-1 and rec<=D('.25') and both,R=None if None in (ratio,hr,both) else ratio>=2 and hr<=D('.25') and both,U=None if dd is None or (dd>=1 and rec is None) else dd>=1 and rec>=D('.5'))
 for k,v in m.items():
  if r['roll_excluded']=='True':v=None
  assert r[k]==('' if v is None else str(v)),(r['day'],k,r[k],v)
  checks+=1
by={(r['cohort'],r['day']):r for r in dates}
assert len(by)==len(dates)==121
for r in cases:
 d=by[r['cohort'],r['day']]
 for k in ('A','A1','A2','B','P','Q','R','U','band'):assert d[k]==r[k];checks+=1
for kind,co in j['cohorts'].items():
 group=[r for r in cases if r['cohort']==kind]
 assert len(group)==co['baseline']['n']
 for rule,rr in co['markers'].items():
  for v in ['True','False','None']:
   z=[r for r in group if r[rule]==('' if v=='None' else v)];m=rr[v]
   assert len(z)==m['n'] and len({r['day'] for r in z})==m['days'] and sum(r['bad']=='True' for r in z)==m['bad'] and sum(r['strong']=='True' for r in z)==m['strong'];checks+=4
   if z:assert math.isclose(float(mean(D(r['ret']) for r in z)),m['mean_ret'],rel_tol=1e-10,abs_tol=1e-10);checks+=1
print('PASS',checks,'separate brute-force trajectory, historical normalization, marker and ledger checks; same sources.')
