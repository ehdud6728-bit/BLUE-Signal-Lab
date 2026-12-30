"""Separate G80 D1-open research (hourly historical continuous futures, no D0 gap outcome)."""
import argparse,csv,json,hashlib,math
from pathlib import Path
from collections import defaultdict
from datetime import date,datetime,timedelta,timezone
from zoneinfo import ZoneInfo
from statistics import mean,median
KST=ZoneInfo('Asia/Seoul');ET=ZoneInfo('America/New_York')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p,s,interval,lo,hi):
 q=json.loads(p.read_bytes())['chart']['result'][0];m=q['meta'];ts=q['timestamp'];v=q['indicators']['quote'][0]
 assert m['symbol']==s and m['dataGranularity']==interval and ts==sorted(set(ts))
 assert all(len(v[k])==len(ts) for k in ('open','high','low','close'))
 out={};status={'outside':0,'null':0,'misaligned':0,'invalid':0,'valid':0,'sha256':sha(p),'source':s}
 for i,t in enumerate(ts):
  dt=datetime.fromtimestamp(t,ET if interval=='1d' else timezone.utc)
  if not lo<=dt.date()<hi:status['outside']+=1;continue
  z=[v[k][i] for k in ('open','high','low','close')]
  if any(x is None for x in z):status['null']+=1;continue
  if interval=='1h' and t%3600:status['misaligned']+=1;continue
  if any(not math.isfinite(x) or x<=0 for x in z) or not z[2]<=min(z[0],z[3])<=max(z[0],z[3])<=z[1]:status['invalid']+=1;continue
  out[dt.date() if interval=='1d' else t+3600]=z[-1];status['valid']+=1
 return out,status
def summ(r):
 if not r:return {'n':0,'dates':0}
 g=defaultdict(list)
 for x in r:g[x['day']].append(x)
 return {'n':len(r),'dates':len(g),'mae20':sum(x['D20_mae']<=-20 for x in r),'mfe20':sum(x['D20_mfe']>=20 for x in r),
 'mae5':sum(x['D5_mae']<=-20 for x in r),'mfe5':sum(x['D5_mfe']>=20 for x in r),
 'positive20':sum(x['D20_ret']>0 for x in r),'mean20':mean(x['D20_ret'] for x in r),'median20':median(x['D20_ret'] for x in r),'date_equal_mean20':mean(mean(x['D20_ret'] for x in v) for v in g.values()),'mean5':mean(x['D5_ret'] for x in r)}
def both(vals):return None if None in vals else all(x<0 for x in vals)
def pct(a,b):return (a/b-1)*100 if a is not None and b is not None else None
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--folder',type=Path,required=True);ap.add_argument('--cases',type=Path,required=True);ap.add_argument('--out',type=Path,required=True);a=ap.parse_args()
 assert sha(a.cases)=='4825826983a7ccbf0a4361b99947ba1abe12eaa45e551391239aad31c3125795'
 assert sha(a.folder/'PROTOCOL.md')=='6cdc7e51d0ae147906ae38c92850374b01371ecf516db1714ca97a671a0264a9'
 r=[x for x in csv.DictReader(a.cases.open(encoding='utf-8-sig')) if x['cohort']=='reference' and x['day']>='2026-05-01']
 assert len(r)==len({(x['day'],x['code']) for x in r})==229 and len({x['day'] for x in r})==76
 for x in r:
  assert x['horizon']=='20'
  for k in ('D5_ret','D5_mfe','D5_mae','D20_ret','D20_mfe','D20_mae'):x[k]=float(x[k])
  assert all(math.isfinite(x[k]) for k in ('D5_ret','D5_mfe','D5_mae','D20_ret','D20_mfe','D20_mae'))
  assert x['D20_mfe']>=x['D5_mfe'] and x['D20_mae']<=x['D5_mae']
 lo=date(2026,4,27);hi=date(2026,11,6);hol={date.fromisoformat(d) for d in ('2026-05-25','2026-06-19','2026-07-03','2026-09-07')}
 calendar={lo+timedelta(days=i) for i in range((hi-lo).days) if (lo+timedelta(days=i)).weekday()<5 and lo+timedelta(days=i) not in hol}
 audit={};bars={}
 for s in ('^GSPC','^IXIC'):
  ca,audit[s]=read(a.folder/(s.replace('^','IDX_')+'.1d.json'),s,'1d',lo,hi)
  assert set(ca)==calendar
 for s in ('ES=F','NQ=F','ESZ26.CME','NQZ26.CME'):
  bars[s],audit[s]=read(a.folder/(s.replace('=','_')+'.1h.json'),s,'1h',lo if '=' in s else date(2026,9,1),hi if '=' in s else date(2026,12,10))
 by=defaultdict(list)
 for x in r:by[x['day']].append(x)
 dates=[];compare=[]
 for ds,rr in sorted(by.items()):
  d=date.fromisoformat(ds);prev=max(x for x in calendar if x<d);dt=datetime.fromisoformat(ds).replace(tzinfo=KST)
  # fixed 15:00, primary whole Korean session; outside roll week only.
  op=int((dt+timedelta(hours=9)).timestamp());cut=int((dt+timedelta(hours=15)).timestamp());ref=int(datetime.combine(prev,datetime.min.time(),tzinfo=ET).replace(hour=16).timestamp())
  assert ref<op<cut
  excluded=any(abs((d-day).days)<=7 for day in (date(2026,6,15),date(2026,9,14)))
  z={'day':ds,'prior_cash_day':str(prev),'open_utc':datetime.fromtimestamp(op,timezone.utc).isoformat(),'cut_utc':datetime.fromtimestamp(cut,timezone.utc).isoformat(),'cash_utc':datetime.fromtimestamp(ref,timezone.utc).isoformat(),'roll_window':excluded,**summ(rr)}
  for s in ('ES=F','NQ=F','ESZ26.CME','NQZ26.CME'):
   b=bars[s];open_=b.get(op);close=b.get(cut);cash=b.get(ref)
   for k,v in [('open',open_),('cut',close),('cash',cash)]:z[s+'_'+k]=v
   z[s+'_A']=pct(close,cash);z[s+'_B']=pct(close,open_)
  for k in ('A','B'):
   z[k]=None if excluded else both([z[s+'_'+k] for s in ('ES=F','NQ=F')])
   z['fixed_'+k]=None if excluded or ds<'2026-09-22' else both([z[s+'_'+k] for s in ('ESZ26.CME','NQZ26.CME')])
   if z[k] is not None and z['fixed_'+k] is not None:compare.append({'day':ds,'marker':k,'match':z[k]==z['fixed_'+k]})
  for x in rr:x.update({k:z[k] for k in ('A','B','roll_window','prior_cash_day','ES=F_A','ES=F_B','NQ=F_A','NQ=F_B','fixed_A','fixed_B')})
  dates.append(z)
 base=summ(r);res={'baseline':base,'audit':audit,'groups':{},'fixed_comparison':{'observations':len(compare),'matches':sum(x['match'] for x in compare),'mismatches':sum(not x['match'] for x in compare)},'roll_excluded_events':sum(x['roll_window'] for x in r),'roll_excluded_dates':sum(x['roll_window'] for x in dates),'date_rows':dates}
 for k in ('A','B'):
  res['groups'][k]={str(v):summ([x for x in r if x[k] is v]) for v in (True,False,None)}
 a.out.mkdir(exist_ok=True,parents=True)
 (a.out/'aggregate.json').write_text(json.dumps(res,indent=2)+'\n')
 for name,data in [('dates.csv',dates),('cases.csv',r)]:
  with (a.out/name).open('w',encoding='utf-8-sig',newline='') as f:
   w=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for x in data for k in x)));w.writeheader();w.writerows(data)
 print('baseline',base,'roll excluded',res['roll_excluded_events'],res['roll_excluded_dates'],'fixed comparison',res['fixed_comparison'])
 print('groups',res['groups'])
if __name__=='__main__':main()
