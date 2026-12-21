"""Frozen cohort + historical global futures paths; research only."""
from pathlib import Path
from collections import defaultdict
from datetime import datetime,date,timedelta,timezone
from zoneinfo import ZoneInfo
from statistics import mean,median
from decimal import Decimal as D
import argparse,csv,json,hashlib,math
KST=ZoneInfo('Asia/Seoul')
PINS={
 'results/cases.csv':'e806ec89d528b050e182f6a2f8a55e56eabc6e4dd193122ad6b82f426a96feb2',
 'results/dates.csv':'93a92451086b03fff4ca5f38560511f597792802b0088c8ead61f71860fce8d5',
 'hourly/results/cases.csv':'fb2cd74afb829ce95e3419edf14b7132fc3f633239c2ee4b5beb4672e4765a12',
 'hourly/results/dates.csv':'c5936175b1f5878fd08d99522f4cce0368b676eb65570a0beb8fb7efe372c490',
 'SOURCE_MANIFEST.json':'e7e9b99aa73b57b1d8d786f2592cafebff5b678bf5b6848d649e282cf08ab6c8',
 'ESZ26.CME.5m.json':'cc428b6ad23c9328b4e0af333c609cb9512f73784c9abaf51b88fad6abcf050b',
 'NQZ26.CME.5m.json':'aa9f76422ea3d732ac63aa2d213973ea3e731a043fca7f7d7153c92e8f59a101',
 'ESZ26.CME.15m.json':'6a2d45bcda0f0341d24398c6cc7f7942343782d6d7e01dee53b204c013a76b24',
 'NQZ26.CME.15m.json':'ed1b6e7bd67c20e4bf2436b0e2ed00f52491bafa9f3bdad32b063e7461c08ac3',
 'hourly/ESZ26.CME.1h.json':'e5deb2d9179a5f82aeaaee331947812437882856a8487fad11f8629039208de4',
 'hourly/NQZ26.CME.1h.json':'5c35c6dd71e9cf4782d16f431f5e9f1955a74c608faadc211fca8b63394b74b3',
 'hourly/ES_F.1h.json':'d5a61cf9f92b444f67e19909a44a87ce511659f549e5918e4e134ed538349904',
 'hourly/NQ_F.1h.json':'da108c3f66b8e816d4c13741f288d996f61c7dab1abbd73875ef7916774d2a80'}
RULES=['A','A1','A2','B','P','Q','R','U']
BANDS=['POSITIVE_FLAT','MILD_0_0.5','MEDIUM_0.5_1','LARGE_1_2','VERY_LARGE_2_PLUS','UNKNOWN']
def hash_(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def rd(p):return list(csv.DictReader(p.open(encoding='utf-8-sig')))
def f(x):return float(x) if x not in (None,'') else None
def pct(a,b):return (a/b-1)*100 if a is not None and b is not None else None
def ts(x):return int(datetime.fromisoformat(x).timestamp())
def roll(d):return any(abs((d-date.fromisoformat(x)).days)<=7 for x in ('2026-06-15','2026-09-14'))
def load(p,s,sec,start,end):
 q=json.loads(p.read_bytes())['chart']['result'][0];m=q['meta'];t=q['timestamp'];v=q['indicators']['quote'][0]
 assert m['symbol']==s and m['dataGranularity']==({300:'5m',900:'15m',3600:'1h'}[sec]) and m['currency']=='USD' and m['instrumentType']=='FUTURE' and m['exchangeName']=='CME',m
 assert len(set(t))==len(t) and t==sorted(t)
 assert all(len(v[k])==len(t) for k in ('open','high','low','close'))
 start=int(datetime.fromisoformat(start).replace(tzinfo=timezone.utc).timestamp());end=int(datetime.fromisoformat(end).replace(tzinfo=timezone.utc).timestamp())
 count={'valid':0,'null':0,'invalid':0,'unaligned':0,'outside':0};b={}
 for i,a in enumerate(t):
  if not start<=a<end:count['outside']+=1;continue
  if a%sec:count['unaligned']+=1;continue
  z=[v[k][i] for k in ('open','high','low','close')]
  if any(x is None for x in z):count['null']+=1;continue
  if any(not math.isfinite(x) or x<=0 for x in z) or not z[2]<=min(z[0],z[3])<=max(z[0],z[3])<=z[1]:count['invalid']+=1;continue
  b[a+sec]=z[-1];count['valid']+=1
 return b,count
def path(series,start,end,step):
 times=list(range(start,end+1,step))
 if not times or times[-1]!=end or any(t not in series for t in times):return None
 y=[series[t] for t in times];hi=y[0];peak=0;dd=0;pair=(0,0)
 for i,p in enumerate(y[1:],1):
  d=(hi-p)/hi*100
  if d>dd:dd=d;pair=(peak,i)
  if p>hi:hi=p;peak=i
 a,b=pair
 rec=(y[-1]-y[b])/(y[a]-y[b]) if dd>0 else None
 n=3600//step
 assert len(y)>n
 changes=[pct(y[i],y[i-n]) for i in range(n,len(y))]
 return {'points':len(y),'open':y[0],'end':y[-1],'min':min(y),'max':max(y),'open_ret':pct(y[-1],y[0]),'min_from_open':pct(min(y),y[0]),'dd':dd,'recovery':rec,'worst60':min(changes),'final60':changes[-1], 'peak_utc':datetime.fromtimestamp(times[a],timezone.utc).isoformat(),'trough_utc':datetime.fromtimestamp(times[b],timezone.utc).isoformat()}
def trailing(series,day,start,end,exclude_roll):
 vals=[]
 # same day time range; walk backwards, use 20 most recent complete weekdays, up to 75 calendar days
 for i in range(1,76):
  d=day-timedelta(days=i)
  if d.weekday()>=5 or (exclude_roll and roll(d)):continue
  q=path(series,start-i*86400,end-i*86400,3600)
  if q is not None:vals.append((d.isoformat(),q['dd']))
  if len(vals)==20:break
 return vals
def band(v):
 if v is None:return 'UNKNOWN'
 if v>=0:return BANDS[0]
 if v>-.5:return BANDS[1]
 if v>-1:return BANDS[2]
 if v>-2:return BANDS[3]
 return BANDS[4]
def mark(x,y,ex,ny,recovery,dd,worst,rec_hour,ratio):
 both=None if ex is None or ny is None else ex<0 and ny<0
 def a(v,w):return None if x is None or y is None else x<=v and y<=w
 def b(size,recovered):return None if None in (size,recovered,both) else size>=1 and recovered<=.25 and both
 return {'A':None if x is None or y is None else x<0 and y<0,'A1':a(-.5,-1),'A2':a(-1,-2),'B':both,'P':b(dd,recovery),'Q':b(-worst if worst is not None else None,recovery),
 'R':None if None in (ratio,rec_hour,both) else ratio>=2 and rec_hour<=.25 and both,
 'U':None if dd is None or (dd>=1 and recovery is None) else dd>=1 and recovery>=.5}
def outcome(rr,kind):
 days=defaultdict(list)
 for x in rr:days[x['day']].append(x)
 if not rr:return {'n':0,'days':0,'bad':0,'strong':0,'mae20':0,'positive':0}
 return {'n':len(rr),'days':len(days),'bad':sum(x['bad'] for x in rr),'bad_days':sum(any(x['bad'] for x in g) for g in days.values()),
 'strong':sum(x['strong'] for x in rr),'mae20':sum(x['mae20'] for x in rr),'positive':sum(x['ret']>0 for x in rr),'mean_ret':mean(x['ret'] for x in rr),'median_ret':median(x['ret'] for x in rr),
 'mean_gap':mean(x['gap'] for x in rr) if kind!='G80' else None,'date_mean_gap':mean(mean(x['gap'] for x in g) for g in days.values()) if kind!='G80' else None,'date_mean_ret':mean(mean(x['ret'] for x in g) for g in days.values())}
def summarize(rows,kind):
 base=outcome(rows,kind);out={}
 for k in RULES:
  g={str(v):outcome([x for x in rows if x[k] is v],kind) for v in (True,False,None)}
  g.update(capture=g['True']['bad']/base['bad'],foregone=g['True']['strong']/base['strong'],confirmed_keep=g['False']['strong']/base['strong'])
  rng=[]
  for d in sorted({x['day'] for x in rows}):
   tr=[x for x in rows if x['day']!=d];b=sum(x['bad'] for x in tr);s=sum(x['strong'] for x in tr)
   if b and s:rng.append((sum(x['bad'] and x[k] is True for x in tr)/b,sum(x['strong'] and x[k] is False for x in tr)/s))
  g['loo_capture']=[min(x[0] for x in rng),max(x[0] for x in rng)];g['loo_keep']=[min(x[1] for x in rng),max(x[1] for x in rng)]
  g['screen_pass']=k!='U' and g['capture']>=.5 and g['confirmed_keep']>=.8
  out[k]=g
 bands={k:outcome([x for x in rows if x['band']==k],kind) for k in BANDS}
 return {'baseline':base,'markers':out,'bands':bands}
def save_csv(path_,rows):
 with path_.open('w',encoding='utf-8-sig',newline='') as h:
  w=csv.DictWriter(h,fieldnames=list(dict.fromkeys(k for x in rows for k in x)));w.writeheader();w.writerows(rows)
def run(folder,out):
 for n,v in PINS.items():assert hash_(folder/n)==v,n
 out.mkdir(parents=True,exist_ok=True)
 audit={};bars={}
 for n,s,step,start,end in [
 ('ESZ26.CME.5m.json','ESZ26.CME',300,'2026-11-05','2026-12-10'),('NQZ26.CME.5m.json','NQZ26.CME',300,'2026-11-05','2026-12-10'),
 ('ESZ26.CME.15m.json','ESZ26.CME',900,'2026-11-05','2026-12-10'),('NQZ26.CME.15m.json','NQZ26.CME',900,'2026-11-05','2026-12-10'),
 ('hourly/ESZ26.CME.1h.json','ESZ26.CME',3600,'2026-09-01','2026-12-10'),('hourly/NQZ26.CME.1h.json','NQZ26.CME',3600,'2026-09-01','2026-12-10'),
 ('hourly/ES_F.1h.json','ES=F',3600,'2026-04-27','2026-11-06'),('hourly/NQ_F.1h.json','NQ=F',3600,'2026-04-27','2026-11-06')]:
  bars[s,step],audit[n]=load(folder/n,s,step,start,end)
 result={'research_only':True,'method':{'bounds':'5m fixed ENV118, 1h continuous G80, no cutpoint optimization'},'source_hashes':PINS,'source_audit':audit,'cohorts':{}}
 dates=[];cases=[];checks=0
 for kind,df,cf,syms,step in [
 ('ENV118','results/dates.csv','results/cases.csv',('ESZ26.CME','NQZ26.CME'),300),
 ('ENV15','results/dates.csv','results/cases.csv',('ESZ26.CME','NQZ26.CME'),900),
 ('ENVhour','results/dates.csv','results/cases.csv',('ESZ26.CME','NQZ26.CME'),3600),
 ('G80','hourly/results/dates.csv','hourly/results/cases.csv',('ES=F','NQ=F'),3600)]:
  dd=rd(folder/df);rc=rd(folder/cf);assert len(rc)==len({(r['day'],r['code']) for r in rc})==(229 if kind=='G80' else 118)
  assert len(dd)==len({r['day'] for r in rc})==(76 if kind=='G80' else 15)
  by=defaultdict(list)
  for x in rc:by[x['day']].append(x)
  rz=[];datez=[]
  for r in dd:
   day=date.fromisoformat(r['day']);g=kind=='G80';isroll=g and r['roll_window']=='True';assert not g or isroll==roll(day)
   start=ts(r['open_utc'] if g else r['open_kst']);end=ts(r['cut_utc'] if g else r['early_kst']);ref=ts(r['cash_utc'] if g else r['prior_cash_ts'])
   assert ref<start<end and end-start==21600
   z={'cohort':kind,'day':r['day'],'roll_excluded':isroll,'start_utc':datetime.fromtimestamp(start,timezone.utc).isoformat(),'end_utc':datetime.fromtimestamp(end,timezone.utc).isoformat(),'ref_utc':datetime.fromtimestamp(ref,timezone.utc).isoformat(),'count':len(by[r['day']])}
   audit_intervals=[]
   pp={}
   for label,s in zip(('ES','NQ'),syms):
    b=bars[s,step];bh=bars[s,3600];b5=bars[s,300] if not g else b
    for key,t,col in [('cash',ref,s+'_cash'),('open',start,s+'_open'),('end',end,s+('_cut' if g else '_early'))]:
     a=b.get(t);old=f(r[col]);
     if step==300 or g:assert a==old or (a is not None and old is not None and math.isclose(a,old,rel_tol=1e-10)),(kind,r['day'],key,a,old);checks+=1
     elif a is not None and old is not None:assert math.isclose(a,old,rel_tol=1e-10),(kind,r['day'],key,a,old);checks+=1
     z[label+'_'+key]=a if old is not None else None
    z[label+'_cash_ret']=pct(z[label+'_end'],z[label+'_cash'])
    z[label+'_open_ret']=pct(z[label+'_end'],z[label+'_open'])
    p=path(b,start,end,step);hour=path(bh,start,end,3600)
    pp[label]=(p,hour)
    for prefix,q in [(label+'_',p),(label+'_hour_',hour)]:
     for k in ('points','open_ret','min_from_open','dd','recovery','worst60','final60','peak_utc','trough_utc'):z[prefix+'path_'+k]=q[k] if q else None
    # complete 5m and hourly common endpoints; if not matched, normalization remains unknown
    same=(hour is not None and all(b5.get(t) is not None and math.isclose(b5[t],bh[t],rel_tol=1e-10) for t in range(start,end+1,3600)))
    if not g and p is not None and hour is not None:
     audit_intervals.append(same)
     if same and all(math.isclose(b[t],bh[t],rel_tol=1e-10) for t in range(start,end+1,3600)):assert p['dd']+1e-12>=hour['dd'];checks+=1
    z[label+'_hour_common_match']=same
    z[label+'_path_missing_points']=sum(t not in b for t in range(start,end+1,step))
   ph=pp['NQ'][1];hist=trailing(bars[syms[1],3600],day,start,end,g)
   z['trailing_n']=len(hist);z['trailing_first']=hist[-1][0] if hist else None;z['trailing_last']=hist[0][0] if hist else None
   z['trailing_median_dd']=median([v for d,v in hist]) if len(hist)>=10 else None
   z['hour_dd_ratio']=None if not ph or not z['NQ_hour_common_match'] or not z['trailing_median_dd'] else ph['dd']/z['trailing_median_dd']
   z['band']=band(z['NQ_cash_ret'])
   z.update(mark(z['ES_cash_ret'],z['NQ_cash_ret'],z['ES_open_ret'],z['NQ_open_ret'],z['NQ_path_recovery'],z['NQ_path_dd'],z['NQ_path_worst60'],z['NQ_hour_path_recovery'],z['hour_dd_ratio']))
   if isroll:
    z['band']='UNKNOWN'
    for k in RULES:z[k]=None
   for x in by[r['day']]:
    u={'cohort':kind,'day':x['day'],'code':x['code'],'gap':None if g else f(x['gap']),'ret':f(x['D20_ret'] if g else x['net5']),'mae20':f(x['D20_mae'] if g else x['mae5'])<=-20,'strong':f(x['D20_mfe'] if g else x['mfe5'])>=20}
    u['bad']=u['mae20'] if g else u['gap']<=-3
    u.update({k:z[k] for k in RULES+['band']});rz.append(u)
   end_group=[u for u in rz if u['day']==r['day']];summary=outcome(end_group,kind)
   assert summary['bad']==int(r['mae20'] if g else r['severe_gap']) and summary['strong']==int(r['mfe20']);checks+=2
   z.update({k:v for k,v in summary.items() if k!='n'});datez.append(z)
  # prior A and B membership parity, direct labels from frozen endpoint rows
  for r,z in zip(dd,datez):
   for k in ('A','B'):
    old=r[k] if g else r[k+'_early'];nv='' if z[k] is None else str(z[k]);assert old==nv,(kind,r['day'],k,old,nv);checks+=1
  result['cohorts'][kind]=summarize(rz,kind)
  result['cohorts'][kind]['coverage']={'path':sum(z['NQ_path_dd'] is not None and not z['roll_excluded'] for z in datez),'hour_path':sum(z['NQ_hour_path_dd'] is not None and not z['roll_excluded'] for z in datez),'norm':sum(z['hour_dd_ratio'] is not None and not z['roll_excluded'] for z in datez),'hour_common_matches':sum(z['NQ_hour_common_match'] and not z['roll_excluded'] for z in datez),'dates':len(datez)}
  dates+=datez;cases+=rz
 result['endpoint_and_label_checks']=checks
 save_csv(out/'dates.csv',dates);save_csv(out/'cases.csv',cases);(out/'aggregate.json').write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')
 print('checks',checks)
 for k,v in result['cohorts'].items():print(k,v['baseline'],v['coverage']);print({m:{'n':z['True']['n'],'bad':z['True']['bad'],'strong_lost':z['True']['strong'],'unknown':z['None']['n'],'keep':round(z['confirmed_keep'],3),'pass':z['screen_pass']} for m,z in v['markers'].items()})
 print('ENV dates')
 for z in dates[:45]:print(z['day'],*[None if z[k] is None else round(z[k],3) for k in ('ES_cash_ret','NQ_cash_ret','NQ_open_ret','NQ_path_dd','NQ_path_recovery','NQ_path_worst60','hour_dd_ratio')],z['count'],z['bad'],z['strong'],*[z[k] for k in RULES])
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--folder',type=Path,required=True);ap.add_argument('--protocol',type=Path,required=True);ap.add_argument('--out',type=Path,required=True);a=ap.parse_args();assert hash_(a.protocol)=='7ac66f92383fef91699d0223ab514607bd728037338a6c76fe9075e2b98feed3';run(a.folder,a.out)
