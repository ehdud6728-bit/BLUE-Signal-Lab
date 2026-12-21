"""Research-only, no operational hook. Use frozen selected cohort and complete historical bars."""
import csv,json,hashlib,argparse,math
from pathlib import Path
from collections import defaultdict
from datetime import datetime,timedelta,timezone
from zoneinfo import ZoneInfo
from statistics import mean,median
from decimal import Decimal as D
from fetch import filename
KST=ZoneInfo('Asia/Seoul'); ET=ZoneInfo('America/New_York')
CORE=['ESZ26.CME','NQZ26.CME']
SECOND=['GCZ26.CMX','GCG27.CMX','CLF27.NYM','KRW=X','DX-Y.NYB','^TNX','^VIX']
SYMBOLS=CORE+SECOND
LOW=int(datetime(2026,11,5,tzinfo=timezone.utc).timestamp()); HIGH=int(datetime(2026,12,10,tzinfo=timezone.utc).timestamp())
def hash_(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def percent(a,b):return (a/b-1)*100 if a is not None and b is not None and b>0 else None
def load(folder,s,interval):
 p=folder/filename(s,interval)
 if not p.exists():return {},{'status':'MISSING','file':p.name}
 result=json.loads(p.read_bytes())['chart']['result'][0];meta=result['meta'];times=result['timestamp'];q=result['indicators']['quote'][0]
 n=len(times);sec=int(interval[:-1])*60
 if meta['symbol']!=s or meta['dataGranularity']!=interval or len(set(times))!=n or times!=sorted(times):raise ValueError('identity/timestamp '+s)
 if any(len(q[key])!=n for key in ('open','high','low','close')):raise ValueError('length '+s)
 if s in CORE and (meta.get('instrumentType')!='FUTURE' or meta.get('currency')!='USD' or meta.get('exchangeName')!='CME'):raise ValueError('contract identity '+s)
 info={'status':'RETURNED','file':p.name,'sha256':hash_(p),'meta':{k:meta.get(k) for k in ('symbol','dataGranularity','exchangeName','exchangeTimezoneName','instrumentType','currency')},'returned':n,'extra_outside_request':0,'misaligned_inside':0,'null_inside':0,'invalid_inside':0,'valid_inside':0}
 bars={}
 for i,t in enumerate(times):
  if t<LOW or t>=HIGH:info['extra_outside_request']+=1;continue
  if t%sec:info['misaligned_inside']+=1;continue
  v=[q[k][i] for k in ('open','high','low','close')]
  if any(x is None for x in v):info['null_inside']+=1;continue
  if any(not math.isfinite(x) or x<=0 for x in v) or not (v[2]<=min(v[0],v[3])<=max(v[0],v[3])<=v[1]):info['invalid_inside']+=1;continue
  bars[t+sec]={'o':v[0],'h':v[1],'l':v[2],'c':v[3],'v':q.get('volume',[None]*n)[i]}
  info['valid_inside']+=1
 return bars,info
def close_at(bars,t):return bars.get(int(t.timestamp()),{}).get('c')
def both(xs,positive=False):
 return None if any(x is None for x in xs) else all(x>0 if positive else x<0 for x in xs)
def conjunction(a,b):return None if a is None or b is None else a and b
def summary(rows):
 if not rows:return {'n':0,'dates':0}
 by=defaultdict(list)
 for r in rows:by[r['day']].append(r)
 return {'n':len(rows),'dates':len(by),'severe_gap':sum(r['gap']<=-3 for r in rows),'severe_gap_dates':sum(any(r['gap']<=-3 for r in group) for group in by.values()),
 'negative_gap':sum(r['gap']<0 for r in rows),'mean_gap':mean(r['gap'] for r in rows),'median_gap':median(r['gap'] for r in rows),
 'equal_date_mean_gap':mean(mean(x['gap'] for x in g) for g in by.values()),'mfe20':sum(r['mfe5']>=20 for r in rows),
 'mae20':sum(r['mae5']<=-20 for r in rows),'positive_net5':sum(r['net5']>0 for r in rows),'mean_net5':mean(r['net5'] for r in rows)}
def classify(z,suffix):
 a=both([z.get(s+'_from_cash_'+suffix) for s in CORE]);b=both([z.get(s+'_from_open_'+suffix) for s in CORE])
 return {'A_'+suffix:a,'B_'+suffix:b,'C_'+suffix:conjunction(a,b),'reversal_'+suffix:conjunction(z['prior_both_down'],both([z.get(s+'_from_cash_'+suffix) for s in CORE],True))}
def main():
 p=argparse.ArgumentParser();p.add_argument('--folder',type=Path,required=True);p.add_argument('--cases',type=Path,required=True);p.add_argument('--protocol',type=Path,required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args()
 if hash_(a.cases)!='3efdd8015cf1b13100599e7ab590b3674d419037f8216820e9b187bf2b69393a':raise ValueError('frozen cases hash')
 if hash_(a.protocol)!='b3448174acb3af77c0d2f8a1b268fc71f0dbe968440c0ddcc3615d09be3204e7':raise ValueError('protocol hash')
 rows=list(csv.DictReader(a.cases.open(encoding='utf-8-sig')))
 assert len(rows)==len({(x['day'],x['code']) for x in rows})==118
 by=defaultdict(list)
 for r in rows:
  assert D(r['gap'])==(D(r['d1_open'])/D(r['d0_close'])-1)*100
  if not (r['prior_us_day']<r['day']<r['d1_day']):raise ValueError('chronology')
  for k in ('gap','mfe5','mae5','net5'):r[k]=float(r[k])
  by[r['day']].append(r)
 assert len(by)==15
 datasets={};audit={}
 for s in SYMBOLS:
  for interval in ('5m','15m'):
   datasets[(s,interval)],audit[s+' '+interval]=load(a.folder,s,interval)
 dates=[];overlap=[]
 for d,rs in sorted(by.items()):
  r=rs[0];day=datetime.fromisoformat(d).replace(tzinfo=KST)
  cutoff=datetime.fromisoformat(d+'T'+r['cutoff_kst']).replace(tzinfo=KST)
  op=day+timedelta(hours=10 if d=='2026-11-19' else 9)
  ref=datetime.fromisoformat(r['prior_us_day']+'T16:00').replace(tzinfo=ET)
  early=cutoff-timedelta(minutes=15)
  assert ref<op<early<cutoff
  assert len({(x['prior_us_day'],x['cutoff_kst'],x['prior_both_down']) for x in rs})==1
  z={'day':d,'d1_day':r['d1_day'],'cutoff_kst':cutoff.isoformat(),'early_kst':early.isoformat(),'open_kst':op.isoformat(),'prior_cash_ts':ref.isoformat(),'prior_both_down':r['prior_both_down']=='True','prior_nasdaq_pct':float(r['NASDAQCOM_prior_pct']),'prior_vix':float(r['VIXCLS_prior']),'prior_10y_pct':float(r['DGS10_prior']),'prior_10y_day':r['DGS10_obs_day'],**summary(rs)}
  for s in SYMBOLS:
   b=datasets[s,'5m'];b15=datasets[s,'15m']
   for key,t in [('cash',ref),('open',op),('early',early),('cutoff',cutoff)]:
    price=close_at(b,t);p15=close_at(b15,t);z[s+'_'+key]=price
    equal=None
    if price is not None and p15 is not None:equal=math.isclose(price,p15,rel_tol=1e-7,abs_tol=1e-6)
    overlap.append({'day':d,'symbol':s,'point':key,'end_utc':t.astimezone(timezone.utc).isoformat(),'bar5':price,'bar15':p15,'equal':equal})
    if price is not None:z[s+'_'+key+'_volume5']=b[int(t.timestamp())]['v']
   for endpoint in ('early','cutoff'):
    for base in ('cash','open'):z[s+'_from_'+base+'_'+endpoint]=percent(z[s+'_'+endpoint],z[s+'_'+base])
  z.update(classify(z,'early'));z.update(classify(z,'cutoff'))
  for r in rs:r.update({k:v for k,v in z.items() if k not in summary(rs) and k not in r})
  dates.append(z)
 # report 5m vs 15m parity, missing/mismatch, and core classification only with independently retrieved interval matching when possible.
 a.out.mkdir(parents=True,exist_ok=True)
 summaries={}
 allsum=summary(rows)
 for marker in ('A','B','C','reversal'):
  for endpoint in ('early','cutoff'):
   key=marker+'_'+endpoint
   g={str(v):summary([r for r in rows if r[key] is v]) for v in (True,False,None)}
   g['removed_severe_ratio']=g['True'].get('severe_gap',0)/allsum['severe_gap']
   g['removed_mfe20_ratio']=g['True'].get('mfe20',0)/allsum['mfe20']
   ranges=[]
   for d in by:
    rr=[r for r in rows if r['day']!=d]
    severe=sum(r['gap']<=-3 for r in rr);mfe=sum(r['mfe5']>=20 for r in rr)
    if severe and mfe:ranges.append([sum(r['gap']<=-3 and r[key] is True for r in rr)/severe,sum(r['mfe5']>=20 and r[key] is True for r in rr)/mfe])
   g['leave_one_date_out_capture_range']=[min(x[0] for x in ranges),max(x[0] for x in ranges)]
   g['leave_one_date_out_strong_removed_range']=[min(x[1] for x in ranges),max(x[1] for x in ranges)]
   summaries[key]=g
 intervals={}
 for s in SYMBOLS:
  rr=[x for x in overlap if x['symbol']==s]
  intervals[s]={'match':sum(x['equal'] is True for x in rr),'mismatch':sum(x['equal'] is False for x in rr),'missing':sum(x['equal'] is None for x in rr)}
 result={'research_only':True,'baseline':allsum,'case_sha256':hash_(a.cases),'protocol_sha256':hash_(a.protocol),'source_audit':audit,'interval_parity':intervals,
 'coverage':{s:{k:sum(z.get(s+'_'+k) is not None for z in dates) for k in ('cash','open','early','cutoff','from_cash_early','from_open_early')} for s in SYMBOLS},
 'groups':summaries,'cutoff_marker_disagreement':{k:sum(z[k+'_early']!=z[k+'_cutoff'] for z in dates) for k in ('A','B','C','reversal')},'date_rows':dates}
 (a.out/'aggregate.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
 def write(name,data):
  with (a.out/name).open('w',encoding='utf-8-sig',newline='') as f:
   w=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in data for k in r)));w.writeheader();w.writerows(data)
 write('dates.csv',dates);write('cases.csv',rows);write('interval-parity.csv',overlap)
 print('baseline',allsum);print('coverage',result['coverage']);print('interval audit',intervals);print('disagreement',result['cutoff_marker_disagreement'])
 for k,g in summaries.items():print(k,g)
 for z in dates:print(z['day'],z['n'],z['severe_gap'],round(z['mean_gap'],2),*[None if z.get(s+'_from_cash_early') is None else round(z[s+'_from_cash_early'],3) for s in CORE+SECOND],z['A_early'],z['B_early'],z['C_early'],z['reversal_early'])
if __name__=='__main__':main()
