import csv,json,hashlib,math,statistics as st,datetime as dt,zoneinfo,pathlib,collections,sys
from collections import Counter
BASE=pathlib.Path(__file__).resolve().parent
KST=zoneinfo.ZoneInfo('Asia/Seoul')
CUTOFF='2026-12-18'
CORE=('open','high','low','close')
FROZEN='875c9880fc02bd237f0bc03b3db992f0249266799db4eaf69df0e6b8f6612a21'
def day(ts):return dt.datetime.fromtimestamp(ts,KST).date().isoformat()
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
def pct(a,b):return (a/b-1)*100
def mean(x):return st.mean(x) if x else None
def median(x):return st.median(x) if x else None
def load_bars(p):
 j=read(p)['chart']['result'][0];q=j['indicators']['quote'][0]
 assert j['meta']['exchangeTimezoneName']=='Asia/Seoul'
 rows={}
 for i,ts in enumerate(j['timestamp']):
  d=day(ts)
  if d>CUTOFF:continue
  assert d not in rows
  v={'day':d,**{k:q[k][i] for k in (*CORE,'volume')}}
  if all(isinstance(v[k],(int,float)) and math.isfinite(v[k]) and v[k]>0 for k in CORE) and v['low']<=min(v['open'],v['close'])<=max(v['open'],v['close'])<=v['high']:
   rows[d]=v
  else:rows[d]=None
 ev=[(kind,day(x['date'])) for kind,entries in j.get('events',{}).items() for x in entries.values() if day(x['date'])<=CUTOFF]
 return rows,ev,j['meta'].get('longName',j['meta']['symbol'])
def find_path(bars,up=3,down=3,deadline=10):
 c=[x['close'] for x in bars]; peak=None
 for i in range(1,min(deadline,len(c)-1)+1):
  if peak is None:
   if i<=5 and c[i]>=c[0]*(1+up/100)-1e-8:peak=i
   elif i>=5:return {'status':'NO_FIRST_RISE'}
   continue
  if c[i]>c[peak]:peak=i
  elif c[i]<=c[peak]*(1-down/100)+1e-8:
   return {'status':'PENDING' if i+5>=len(c) else ('RECLAIM' if max(c[i+1:i+6])>c[peak] else 'NO_RECLAIM'),'peak':peak,'landmark':i}
 return {'status':'NO_PULLBACK' if peak is not None and len(c)>deadline else 'NO_FIRST_RISE' if peak is None and len(c)>5 else 'PENDING_NO_LANDMARK'}
def calculate(bars,pre,up=3,down=3,deadline=10):
 r=find_path(bars,up,down,deadline)
 if 'peak' not in r:return r
 p,l=r['peak'],r['landmark'];b0,bp,bl=bars[0],bars[p],bars[l]
 c0,cp,cl=b0['close'],bp['close'],bl['close']
 wave=bars[1:p+1];dip=bars[p+1:l+1]
 def avgv(x):return mean([b['volume'] for b in x]) if x and all(isinstance(b['volume'],(int,float)) and b['volume']>0 for b in x) else None
 v1,v2,vpre=map(avgv,(wave,dip,pre[-20:]))
 low=min(x['low'] for x in dip)
 r.update(peak_day=bp['day'],landmark_day=bl['day'],d0_close=c0,d0_low=b0['low'],peak_close=cp,landmark_close=cl,pullback_low=low,
  wave_gain=pct(cp,c0),dip_depth=pct(cl,cp),dip_days=l-p,
  retracement=100*(cp-cl)/(cp-c0),dip_low_vs_d0=pct(low,c0),dip_close_vs_d0=pct(cl,c0),dip_low_vs_signal_low=pct(low,b0['low']),
  close_below_d0=cl<c0,low_below_signal_low=low<b0['low'],
  volume_dip_wave=v2/v1 if v1 and v2 else None,volume_dip_pre20=v2/vpre if vpre and v2 and len(pre)>=20 else None,
  dip_range_pct=mean([100*(b['high']-b['low'])/b['close'] for b in dip]),wave_range_pct=mean([100*(b['high']-b['low'])/b['close'] for b in wave]),
  d0_ma20_dist=pct(c0,mean([x['close'] for x in (pre+bars[:1])[-20:]])) if len(pre)>=19 else None,
  landmark_ma20_dist=pct(cl,mean([x['close'] for x in (pre+bars[:l+1])[-20:]])) if len(pre)+l+1>=20 else None)
 if r['status']!='PENDING':
  f=bars[l+1:l+6]
  r.update(future_mfe=pct(max(x['high'] for x in f),cl),future_mae=pct(min(x['low'] for x in f),cl),future_close5=pct(f[-1]['close'],cl),
   first_reclaim=next((x['day'] for x in f if x['close']>cp),None),future_peak_high=max(x['high'] for x in f),future_low=min(x['low'] for x in f),future_end_close=f[-1]['close'],future_end_day=f[-1]['day'])
 return r
def writecsv(p,rows):
 keys=list(dict.fromkeys(k for r in rows for k in r))
 with p.open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,keys);w.writeheader();w.writerows(rows)
def run():
 src=BASE/'input/cohort-dec.json' if (BASE/'input/cohort-dec.json').exists() else BASE.parent/'research-env20/.private-key/cohort-dec.json'
 assert digest(src)==FROZEN
 cohort=read(src)['exact_paths']['groups'][0];events=cohort['rows'];assert len(events)==len({(x['code'],x['day']) for x in events})==118
 cal1,_,_=load_bars(BASE/'index-KS11.json');cal2,_,_=load_bars(BASE/'index-KQ11.json')
 assert list(cal1)==list(cal2)==sorted(cal1) and all(cal1.values()) and all(cal2.values())
 cal=list(cal1);assert cal[-1]==CUTOFF
 manifest={x['symbol']:x for x in read(BASE/'manifest.json')}
 audits=[];eligible={};fullpaths=[];comparison=[]
 gate='--daum-gate' in sys.argv
 daum_rows=collections.defaultdict(list)
 if gate:
  with (BASE/'daum_parity.csv').open(encoding='utf-8-sig') as f:
   for q in csv.DictReader(f):daum_rows[(q['code'],q['signal_day'])].append(q)
 for e in events:
  code,date,market=e['code'],e['day'],e['market'];key=(code,date);sym=code+('.KS' if market=='KOSPI' else '.KQ')
  a={'code':code,'day':date,'market':market,'symbol':sym};audits.append(a)
  f=BASE/'raw'/f'{sym}.json'
  if not f.exists() or manifest[sym]['status']!='OK':a['status']='SOURCE_MISSING';continue
  assert digest(f)==manifest[sym]['sha256']
  try:lookup,corp,name=load_bars(f)
  except Exception as exc:a.update(status='INVALID_SOURCE',issue=str(exc));continue
  a['name']=name; j=cal.index(date);dates=cal[j:j+16];pre_dates=cal[max(0,j-20):j]
  bad=0
  for x,expected in zip(e['path'],dates[:6]):
   actual=lookup.get(expected)
   match=bool(actual and x['day']==expected and all(abs(x[k]-actual[k])<1e-6 for k in CORE))
   comparison.append({'code':code,'day':date,'bar_day':expected,'match':match,**{f'blue_{k}':x[k] for k in CORE},**{f'yahoo_{k}':actual[k] if actual else None for k in CORE}})
   bad+=not match
  assert len(e['path'])==6
  a.update(matched_bars=6-bad,mismatch_bars=bad,available_d=len(dates)-1,corporate_actions=';'.join(k+':'+d for k,d in corp if date<=d<=dates[-1]))
  if bad:a['status']='PARITY_MISMATCH';continue
  if any(lookup.get(d) is None for d in dates):a['status']='FORWARD_GAP_OR_INVALID';continue
  if a['corporate_actions']:a['status']='CORPORATE_ACTION';continue
  if gate:
   check=daum_rows[key];a['daum_verified_bars']=sum(q['ohlc_match']=='True' and q['volume_match']=='True' for q in check)
   if len(check)!=len(dates) or a['daum_verified_bars']!=len(dates):a['status']='CROSS_PROVIDER_MISMATCH_OR_GAP';continue
  pre=[lookup.get(d) for d in pre_dates];pre=pre if len(pre)==20 and all(pre) else []
  bars=[lookup[d] for d in dates];a['status']='PASS';a['pre20_valid']=len(pre)==20
  eligible[key]=(a,bars,pre)
  for i,x in enumerate(pre+bars,-len(pre)):fullpaths.append({'code':code,'signal_day':date,'relative_day':i,**x})
 writecsv(BASE/'source_audit.csv',audits);writecsv(BASE/'ohlc_parity.csv',comparison);writecsv(BASE/'verified_bars.csv',fullpaths)
 result={}
 measures=['wave_gain','dip_depth','dip_days','retracement','dip_low_vs_d0','dip_close_vs_d0','dip_low_vs_signal_low','volume_dip_wave','volume_dip_pre20','dip_range_pct','wave_range_pct','d0_ma20_dist','landmark_ma20_dist','future_mfe','future_mae','future_close5']
 for up,down,deadline in [(3,3,10),(2,2,10),(5,5,10),(3,5,10),(3,3,5)]:
  rows=[{'code':a['code'],'day':a['day'],'market':a['market'],'name':a['name'],'available_d':a['available_d'],**calculate(b,pre,up,down,deadline)} for a,b,pre in eligible.values()]
  s=Counter(x['status'] for x in rows);g={}
  for grp in ['RECLAIM','NO_RECLAIM']:
   sel=[x for x in rows if x['status']==grp]
   g[grp]={'count':len(sel),'unique_codes':len({x['code'] for x in sel}),'unique_days':len({x['day'] for x in sel}),
      'summary':{k:{'n':len(v:=[x[k] for x in sel if x.get(k) is not None]),'median':median(v),'mean':mean(v)} for k in measures},
      'counts':{k:sum(x[k] for x in sel) for k in ['close_below_d0','low_below_signal_low']}}
  result[f'{up}/{down}/D{deadline}']={'counts':dict(s),'groups':g}
  if (up,down,deadline)==(3,3,10):writecsv(BASE/'cases.csv',rows)
 (BASE/'summary.json').write_text(json.dumps({'source_sha256':FROZEN,'cohort':{'group':cohort['group'],'pattern':cohort['pattern'],'published':cohort['published'],'horizon':cohort['horizon']},'cutoff':CUTOFF,'daum_gate':gate,'calendar':cal,'audit':dict(Counter(x['status'] for x in audits)),'parity_bars':len(comparison),'matched_bars':sum(x['match'] for x in comparison),'all_variants':result},indent=2,allow_nan=False))
 print(json.dumps({'audit':Counter(x['status'] for x in audits),'matched':sum(x['match'] for x in comparison),'total':len(comparison),'variants':{k:v['counts'] for k,v in result.items()}},indent=2))
if __name__=='__main__':run()
