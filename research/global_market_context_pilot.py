"""Global context only: prior US daily data and after-entry US sessions separately."""
from pathlib import Path
from collections import defaultdict
from decimal import Decimal as D
from statistics import mean, median
import csv, json, hashlib, math, argparse
from datetime import date,datetime,time,timedelta
from zoneinfo import ZoneInfo
p=argparse.ArgumentParser()
for k in ('prices','cases','frozen','protocol','out','dates','evidence'):p.add_argument('--'+k,required=True)
a=p.parse_args()
pins={'prices':'b68c056e2c4392f65385372a6b08a0607f4e13de82e98f25ed1905573c24f959',
'cases':'46abe999f0f0b6a09f6578262c1ecb9a0eae95e1d1aa61ce9d769e6441dd1d78',
'frozen':'875c9880fc02bd237f0bc03b3db992f0249266799db4eaf69df0e6b8f6612a21'}
def read(k):
 raw=Path(getattr(a,k)).read_bytes()
 if k in pins:assert hashlib.sha256(raw).hexdigest()==pins[k],k
 return raw
def rnd(x):return float(x)
def pct(new,old):return (D(new)/D(old)-1)*100
def equal(a,b):return math.isclose(float(a),float(b),abs_tol=1e-8,rel_tol=1e-10)
def key(r):return r['code'],r['day']
def unique(rr):
 d={key(r):r for r in rr};assert len(d)==len(rr);return d
protocol_sha=hashlib.sha256(read('protocol')).hexdigest()
src=json.loads(read('prices'));m=src['macro'];c=src['contracts']
# Use only common confirmed cash equity trading dates; VIX holiday extra excluded.
cal=sorted(m['SP500']);assert cal==sorted(m['NASDAQCOM'])==sorted(m['NASDAQSOX'])
assert all(D(v)>0 for s in m.values() for v in s.values())
assert all(D(x[2])<=min(D(x[0]),D(x[3]))<=max(D(x[0]),D(x[3]))<=D(x[1]) for x in [r for s in c.values() for r in s.values()])
checks=0
# Secondary providers' quoted cash levels for date overlaps, no additional vintage claims.
for k,v in [('NASDAQ_CHECK','NASDAQCOM'),('SOX_CHECK','NASDAQSOX'),('SOX','NASDAQSOX')]:
 for d,ohlc in c[k].items():
  if d in m[v]:assert D(ohlc[3])==D(m[v][d]),(k,d);checks+=1
sp_cross={'2026-11-13':'7561.67','2026-11-16':'7416.59','2026-11-17':'7340.53','2026-11-18':'7323.63','2026-11-19':'7175.83','2026-11-20':'6910.39','2026-11-23':'7237.17','2026-11-24':'7201.09'}
for d,v in sp_cross.items():assert D(v)==D(m['SP500'][d]);checks+=1
for d,y2,y10 in [('2026-11-19','4.76','5.04'),('2026-11-20','4.63','4.92'),('2026-12-07','4.79','5.01')]:
 assert D(y2)==D(m['DGS2'][d]) and D(y10)==D(m['DGS10'][d]);checks+=2
# Cboe's prior common US cash date only; no use of 11/26 non-equity-session observation.
cases=[r for r in csv.DictReader(read('cases').decode('utf-8-sig').splitlines()) if r['cohort']=='ENV118']
frozen=json.loads(read('frozen'));paths=unique([r for g in frozen['exact_paths']['groups'] for r in g['rows']]);assert len(cases)==len(paths)==118==len(unique(cases))
base=[]
for r in cases:
 z=paths[key(r)]['path'];assert z[0]['day']==r['day'] and int(r['d0_close'])==z[0]['close'] and int(r['d1_open'])==z[1]['open'] and int(r['d5_close'])==z[-1]['close']
 assert equal(r['gap'],pct(z[1]['open'],z[0]['close']));checks+=1
 base.append(dict(code=r['code'],day=r['day'],market=r['market'],d1_day=z[1]['day'],d0_close=z[0]['close'],d1_open=z[1]['open'],gap=pct(z[1]['open'],z[0]['close']),net5=D(r['d0_d5_net']),mfe5=D(r['d0_mfe']),mae5=D(r['d0_mae'])))
def agg(rr):
 if not rr:return {'n':0}
 groups=defaultdict(list)
 for x in rr:groups[x['day']].append(x)
 return dict(n=len(rr),dates=len(groups),gap_mean=rnd(mean(r['gap'] for r in rr)),gap_median=rnd(median(r['gap'] for r in rr)),gap_neg=sum(r['gap']<0 for r in rr),gap_m3=sum(r['gap']<=-3 for r in rr),dates_gap_m3=sum(any(r['gap']<=-3 for r in g) for g in groups.values()),date_equal_gap_mean=rnd(mean(mean(r['gap'] for r in g) for g in groups.values())),net5_mean=rnd(mean(r['net5'] for r in rr)),mfe20=sum(r['mfe5']>=20 for r in rr),mae20=sum(r['mae5']<=-20 for r in rr))
by=defaultdict(list)
for x in base:by[x['day']].append(x)
assert len(by)==15 and agg(base)['gap_m3']==14
date_rows=[]
for day,rr in sorted(by.items()):
 d1={x['d1_day'] for x in rr};assert len(d1)==1;d1=d1.pop()
 start=[d for d in cal if d<day];assert len(start)>=6
 prev,last2=start[-1],start[-2]
 # US market close is 16:00 ET normal; early-closes earlier, conservative bound here.
 # Previous NY date close + US time zone to Korean cutoff, no D0 close.
 ct='16:15' if day=='2026-11-19' else '15:15'
 kst=ZoneInfo('Asia/Seoul');et=ZoneInfo('America/New_York')
 cutoff=datetime.fromisoformat(day+'T'+ct).replace(tzinfo=kst)
 def us_datetime(d,h):return datetime.combine(date.fromisoformat(d),time(h),tzinfo=et)
 assert us_datetime(prev,16)<cutoff and us_datetime(day,16)>cutoff
 z={'day':day,'cutoff_kst':ct,'d1_day':d1,'prior_us_day':prev,'prior_us_prev_day':last2,**agg(rr)}
 for k in ('SP500','NASDAQCOM','NASDAQSOX','VIXCLS'):
  assert prev in m[k] and last2 in m[k]
  z[k+'_prior']=rnd(D(m[k][prev]));z[k+'_prior_pct']=rnd(pct(m[k][prev],m[k][last2]))
  z[k+'_prior5_pct']=rnd(pct(m[k][prev],m[k][start[-6]]))
 for k in ('DGS2','DGS10'):
  obs=sorted(d for d in m[k] if d<day);d=obs[-1]
  assert us_datetime(d,18)<cutoff
  z[k+'_obs_day']=d;z[k+'_prior']=rnd(D(m[k][d]));z[k+'_chg_bp']=rnd((D(m[k][d])-D(m[k][obs[-2]]))*100)
 for k in ('ESZ26','NQZ26','GCZ26'):
  # fixed contracts previous closed session only; unavailable not substituted
  if prev in c[k] and last2 in c[k]:
   z[k+'_prior_close']=rnd(D(c[k][prev][3]));z[k+'_prior_pct']=rnd(pct(c[k][prev][3],c[k][last2][3]))
  else:z[k+'_prior_close']=z[k+'_prior_pct']=None
 z['prior_both_down']=z['SP500_prior_pct']<0 and z['NASDAQCOM_prior_pct']<0
 z['prior_vix_rising']=D(m['VIXCLS'][prev])>D(m['VIXCLS'][last2])
 # Outcome explanatory after cutoff, before D1 open. US dates closing at 16:00 ET map to KST next morning.
 after=[d for d in cal if day<=d<d1]
 for d in after:assert cutoff<us_datetime(d,16)<datetime.fromisoformat(d1+'T09:00').replace(tzinfo=kst)
 z['after_entry_us_dates']=';'.join(after)
 for k in ('SP500','NASDAQCOM','NASDAQSOX','VIXCLS'):
  z[k+'_after_entry_pct']=rnd(pct(m[k][after[-1]],m[k][prev])) if after else None
 for k in ('ESZ26','NQZ26','GCZ26'):
  z[k+'_after_entry_pct']=rnd(pct(c[k][after[-1]][3],c[k][prev][3])) if after and prev in c[k] and after[-1] in c[k] else None
 z['after_entry_both_down']=bool(after and z['SP500_after_entry_pct']<0 and z['NASDAQCOM_after_entry_pct']<0) if after else None
 date_rows.append(z)
 for x in rr:x.update({k:v for k,v in z.items() if k not in agg(rr)})
groups={}
for k in ('prior_both_down','prior_vix_rising','after_entry_both_down'):
 groups[k]={str(v):agg([x for x in base if x[k] is v]) for v in (True,False,None)}
out={'research_only':True,'prior_price_source_pins':pins,'protocol_sha256':protocol_sha,
     'source_checks':checks,'baseline':agg(base),'groups':groups,'date_rows':date_rows,
     'coverage':{k:sum(z[k] is not None for z in date_rows) for k in ('ESZ26_prior_pct','NQZ26_prior_pct','GCZ26_prior_pct','after_entry_both_down')},
     'excluded_vix_non_us_cash_dates':[d for d in sorted(m['VIXCLS']) if d not in cal and '2026-11-04'<=d<='2026-12-08'],
     'timing':'prior US cash/session-close benchmark only; after_entry fields explanatory, never predictors. No verified 15:15 or 16:15 quotes.'}
Path(a.out).write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
for path,rows in [(a.dates,date_rows),(a.evidence,base)]:
 with Path(path).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in rows for k in r)));w.writeheader();w.writerows(rows)
print('PASS',checks,'source checks; coverage',out['coverage'],'noncash VIX excluded',out['excluded_vix_non_us_cash_dates'])
for k,v in groups.items():print(k,v)
for z in date_rows:print(z['day'],z['prior_us_day'],z['n'],z['gap_m3'],round(z['gap_mean'],2),round(z['SP500_prior_pct'],2),round(z['NASDAQCOM_prior_pct'],2),round(z['NASDAQSOX_prior_pct'],2),z['VIXCLS_prior'],z['DGS10_prior'],round(z['NQZ26_prior_pct'],2) if z['NQZ26_prior_pct'] is not None else None,round(z['GCZ26_prior_pct'],2) if z['GCZ26_prior_pct'] is not None else None,z['after_entry_us_dates'],round(z['NASDAQCOM_after_entry_pct'],2))
