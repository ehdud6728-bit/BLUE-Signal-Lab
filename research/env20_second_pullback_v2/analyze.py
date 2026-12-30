import pandas as pd,numpy as np, pathlib,json,hashlib,datetime as dt,zoneinfo,collections,math,ast
P=pathlib.Path(__file__).resolve().parent
OLD=P/'input'
if not OLD.exists(): OLD=P.parent/'second-pullback'
KST=zoneinfo.ZoneInfo('Asia/Seoul'); CUT='2026-12-18';FROZEN='875c9880fc02bd237f0bc03b3db992f0249266799db4eaf69df0e6b8f6612a21'
OHLC=['open','high','low','close']; NUM=OHLC+['volume']
def read(p):return json.loads(p.read_text())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def day(t):return dt.datetime.fromtimestamp(t,KST).date().isoformat()
def pct(a,b):return (a/b-1)*100 if pd.notna(a) and pd.notna(b) and b>0 else np.nan
def yahoo(f):
 j=read(f)['chart']['result'][0];q=j['indicators']['quote'][0]; assert j['meta']['exchangeTimezoneName']=='Asia/Seoul'
 x=pd.DataFrame({k:q[k] for k in NUM},index=[day(t) for t in j['timestamp']]);assert not x.index.duplicated().any()
 ev=[(k,day(v['date'])) for k,z in j.get('events',{}).items() for v in z.values()]
 return x.loc[:CUT],ev
def daum(f):
 d=read(f)['data']; x=pd.DataFrame([dict(day=z['date'][:10],open=z['openingPrice'],high=z['highPrice'],low=z['lowPrice'],close=z['tradePrice'],volume=z['totalAccTradeVolume'],amount=z['totalAccTradePrice'],acc_volume=z['accTradeVolume'],acc_amount=z['accTradePrice']) for z in d]).set_index('day').sort_index()
 assert not x.index.duplicated().any()
 return x.loc[:CUT]
def naver_volume(f):
 if not f.exists():return pd.Series(dtype=float)
 a=ast.literal_eval(f.read_text().strip());s=pd.Series({v[0][:4]+'-'+v[0][4:6]+'-'+v[0][6:]:v[5] for v in a[1:]},dtype=float);assert len(s)==len(a)-1
 return s
def valid_price(x):
 return x[OHLC].notna().all(axis=1)&(x[OHLC]>0).all(axis=1)&(x.high>=x[['open','close','low']].max(axis=1))&(x.low<=x[['open','close','high']].min(axis=1))
def valid(x):
 return (x[NUM].notna().all(axis=1)&(x[NUM]>0).all(axis=1)&(x.high>=x[['open','close','low']].max(axis=1))&(x.low<=x[['open','close','high']].min(axis=1)))
def seq(a,up=3,dn=3):
 c=np.asarray(a,float);p=None
 for i in range(1,min(10,len(c)-1)+1):
  if p is None:
   if i<=5 and c[i]>=c[0]*(1+up/100)-1e-8:p=i
   elif i>=5:return None
   continue
  if c[i]>c[p]:p=i
  elif c[i]<=c[p]*(1-dn/100)+1e-8:return (p,i)
 return None
def indicator(z):
 # only two-provider matched suffix is valid; a mismatch or >=40% gap breaks verified window.
 x=z.copy(); x['ok']=x.ok.fillna(False)
 group=(~x.ok|~x.ok.shift(fill_value=False)|x.gap.fillna(False)).cumsum()
 x['run']=x.ok.groupby(group).cumsum().astype(int)
 vg=(~x.volume_ok|~x.volume_ok.shift(fill_value=False)|~x.ok|~x.ok.shift(fill_value=False)|x.gap.fillna(False)).cumsum();x['vrun']=(x.volume_ok&x.ok).groupby(vg).cumsum().astype(int)
 c=x.close;h=x.high;l=x.low;o=x.open;v=x.volume
 for n in [5,10,20,60,112,224]:
  x[f'ma{n}']=c.rolling(n).mean().where(x.run>=n)
  x[f'ma{n}_slope5']=(x[f'ma{n}']/x[f'ma{n}'].shift(5)-1).mul(100).where(x.run>=n+5)
 x['env']=x.ma20*.8
 x['bb20lo']=(c.rolling(20).mean()-2*c.rolling(20).std(ddof=0)).shift(26).where(x.run>=46)
 x['bb20hi']=(c.rolling(20).mean()+2*c.rolling(20).std(ddof=0)).shift(26).where(x.run>=46)
 mid=lambda n:(h.rolling(n).max()+l.rolling(n).min())/2
 A=((mid(9)+mid(26))/2).shift(25);B=mid(52).shift(25)
 x['cloud_upper']=pd.concat([A,B],axis=1).max(axis=1,skipna=False).where(x.run>=77)
 x['cloud_lower']=pd.concat([A,B],axis=1).min(axis=1,skipna=False).where(x.run>=77)
 prev=c.shift()
 tr=pd.concat([(h-l),(h-prev).abs(),(l-prev).abs()],axis=1).max(axis=1,skipna=False)/prev
 x['tr20']=tr.shift(1).rolling(20).median().where(x.run>=22)
 x['prior20_high']=h.shift().rolling(20).max().where(x.run>=21)
 x['prior20_low']=l.shift().rolling(20).min().where(x.run>=21)
 x['amount_ratio20']=(x.amount/x.amount.shift(1).rolling(20).mean()).where(x.run>=21)
 x['amount_ratio20_krx']=(x.acc_amount/x.acc_amount.shift(1).rolling(20).mean()).where(x.run>=21)
 x['touch']=((l.shift()>x.env.shift())&(l<=x.env)&(h>=x.env)&(x.run>=21))
 x['blue']=np.nan;x['green']=np.nan;x['legacy']=np.nan;x['quiet']=np.nan
 # Reconstruct source G79 on exact matched contiguous segment; full official archive parity unverified.
 for _,t in x[x.ok].groupby(group[x.ok]):
  if len(t)<225:continue
  O,H,L,C,V=[t[k] for k in NUM]
  PR=(H+L+C)/3
  blue=(PR.ewm(span=26,adjust=False).mean()+2.45*PR.rolling(26).std(ddof=1)).shift(25)
  green=C.ewm(span=112,adjust=False).mean()
  legacy=(C.rolling(30).mean()+2*C.rolling(30).std(ddof=0)).shift(26)
  bp=(C-O).abs()/C.shift();rp=(H-L)/C.shift()
  short=(bp.shift().rolling(20).median()>0)&(bp<=.5*bp.shift().rolling(20).median())
  narrow=(rp.shift().rolling(20).median()>0)&(rp<=.7*rp.shift().rolling(20).median())
  vr=V.rolling(3).mean()/V.shift(3).rolling(20).mean();quiet=(short.rolling(3).sum()>=2)&(narrow.rolling(3).sum()>=2)&(vr<=.7)
  ix=t.index[224:]
  x.loc[ix,'blue']=blue.loc[ix];x.loc[ix,'green']=green.loc[ix];x.loc[ix,'legacy']=legacy.loc[ix];x.loc[ix,'quiet']=quiet.loc[ix].astype(float).where(x.loc[ix,'vrun']>=23)
 return x
def supply(x,loc):
 if loc<120 or x.iloc[loc].vrun<121:return (np.nan,np.nan,np.nan)
 recent=x.iloc[loc-120:loc];c=x.close.iloc[loc];width=max(c*.01,(recent.high.max()-recent.low.min())/400,.01);bins=collections.defaultdict(float)
 for _,r in recent.iterrows():
  if r.high==r.low:bins[math.floor(r.low/width)]+=r.volume;continue
  for k in range(math.floor(r.low/width),math.ceil(r.high/width)):
   overlap=min(r.high,(k+1)*width)-max(r.low,k*width)
   if overlap>0:bins[k]+=r.volume*overlap/(r.high-r.low)
 if not bins:return (np.nan,np.nan,np.nan)
 peak=max(bins.values());ks=[k for k,v in bins.items() if (k+.5)*width>c and v>=.25*peak]
 if not ks:return (np.nan,np.nan,0)
 k=min(ks);return (pct((k+.5)*width,c),100*bins[k]/peak,1)
def fnum(x):return float(x) if pd.notna(x) else np.nan
def event_features(r,b,xx,src):
 # b indexed D0 offsets, verified frozen or newly validated
 p=int(r['peak']);l=int(r['landmark']);a=b.loc[0];pk=b.loc[p];d=b.loc[l];end=l+5
 o={'lane':src,'code':r['code'],'day':r['day'],'market':r['market'],'peak':p,'landmark':l,'landmark_day':d.day,
    'status':r['status'],'wave_gain':pct(pk.close,a.close),'dip_depth':pct(d.close,pk.close),'peak_close':pk.close,'p2_close':d.close,'p2_low':d.low,
    'p2_range_pct':100*(d.high-d.low)/d.close,'p2_body_pct':100*(d.close-d.open)/b.loc[l-1,'close'],
    'p2_low_vs_d0_low':pct(d.low,a.low),'p2_close_vs_d0_low':pct(d.close,a.low),
    'p2_low_below_d0_low':d.low<a.low,'p2_close_above_d0_low':d.close>a.low,
    'p2_vol_vs_wave':d.volume/b.loc[1:p,'volume'].mean(),
    'dip_range_pct':100*((b.loc[p+1:l,'high']-b.loc[p+1:l,'low'])/b.loc[p+1:l,'close']).mean(),
    'future_close5':pct(b.loc[end,'close'],d.close),'future_mfe5':pct(b.loc[l+1:end,'high'].max(),d.close),'future_mae5':pct(b.loc[l+1:end,'low'].min(),d.close)}
 row=None
 if xx is not None and d.day in xx.index:
  z=xx.loc[d.day]
  # verify all path bars D0..P2 exactly against frozen or historical
  check=xx.reindex(b.loc[0:l,'day'])
  if check.ok.fillna(False).all() and np.array_equal(check[NUM].to_numpy(),b.loc[0:l,NUM].to_numpy()):row=z
 o['long_history_ok']=row is not None
 o['verified_run']=int(row.run) if row is not None else 0
 o['volume_verified_run']=int(row.vrun) if row is not None else 0
 for n in [5,10,20,60,112,224]:
  val=row[f'ma{n}'] if row is not None else np.nan
  o[f'p2_ma{n}_dist']=pct(d.close,val);o[f'p2_low_ma{n}_dist']=pct(d.low,val)
  o[f'p2_ma{n}_slope5']=fnum(row[f'ma{n}_slope5']) if row is not None else np.nan
  o[f'p2_above_ma{n}']=float(d.close>val) if pd.notna(val) else np.nan
 if row is not None:
  for k in ['env','cloud_upper','cloud_lower','blue','green','legacy','bb20lo','bb20hi','prior20_high','prior20_low']:
   o[f'p2_{k}_dist']=pct(d.close,row[k])
  o['p2_cloud_state']=('ABOVE' if d.close>row.cloud_upper else 'BELOW' if d.close<row.cloud_lower else 'INSIDE') if pd.notna(row.cloud_upper) else 'UNKNOWN'
  o['p2_green_active']=float(d.low>row.green) if pd.notna(row.green) else np.nan
  o['p2_blue_above']=float(d.close>row.blue) if pd.notna(row.blue) else np.nan
  o['p2_red_bear_tr']=max(d.open-d.close,0)/b.loc[l-1,'close']/row.tr20 if pd.notna(row.tr20) and row.tr20>0 else np.nan
  o['p2_amount_ratio20']=row.amount_ratio20 if src=='FROZEN' else row.amount_ratio20_krx
  o['p2_amount_basis']='DAUM_TOTAL' if src=='FROZEN' else 'DAUM_KRX_ACC'
  o['p2_upper_supply_gap'],o['p2_upper_supply_strength'],o['p2_upper_supply_exists']=supply(xx,xx.index.get_loc(d.day))
 else:
  for k in ['env','cloud_upper','cloud_lower','blue','green','legacy','bb20lo','bb20hi','prior20_high','prior20_low']:o[f'p2_{k}_dist']=np.nan
  for k in ['green_active','blue_above','red_bear_tr','amount_ratio20','upper_supply_gap','upper_supply_strength','upper_supply_exists']:o[f'p2_{k}']=np.nan
  o['p2_cloud_state']='UNKNOWN'
 # post-landmark confirmations; only still unreclaimed events eligible
 for k in (1,2):
  q=b.loc[l+k];previous=b.loc[l+k-1];cut=l+k
  o[f'confirm{k}_day']=q.day;o[f'confirm{k}_resolved']=bool((b.loc[l+1:cut,'close']>pk.close).any())
  o[f'confirm{k}_rise']=bool(q.close>previous.close)
  o[f'confirm{k}_higher_low']=bool(q.low>=previous.low)
  o[f'confirm{k}_above_high']=bool(q.close>previous.high)
  o[f'confirm{k}_rise_hold']=bool(q.close>previous.close and q.low>=previous.low)
  o[f'confirm{k}_break_hold']=bool(q.close>previous.high and q.low>=previous.low)
  o[f'confirm{k}_above_p2_close']=bool(q.close>d.close)
  o[f'confirm{k}_reclaim_remaining']=bool((b.loc[cut+1:end,'close']>pk.close).any())
  e=b.loc[cut+1,'open'];o[f'confirm{k}_entry_open']=e
  o[f'confirm{k}_nextopen_close']=pct(b.loc[end,'close'],e);o[f'confirm{k}_nextopen_mfe']=pct(b.loc[cut+1:end,'high'].max(),e);o[f'confirm{k}_nextopen_mae']=pct(b.loc[cut+1:end,'low'].min(),e)
  o[f'confirm{k}_close_vs_prev']=pct(q.close,previous.close)
  o[f'confirm{k}_low_vs_prev']=pct(q.low,previous.low)
 return o
def pair_match(d,market=True):
 groups=['landmark_day']+(['market'] if market else [])
 pairs=[]
 for _,g in d.groupby(groups):
  a=g[g.status=='RECLAIM'];b=g[g.status=='NO_RECLAIM'];cand=[]
  for ia,ra in a.iterrows():
   for ib,rb in b.iterrows():
    delta=abs(ra.wave_gain-rb.wave_gain)
    if delta<=5 and ra.code!=rb.code:cand.append((delta,str(ra.code),str(rb.code),str(ra.day),str(rb.day),ia,ib))
  used=set()
  for delta,ca,cb,da,db,ia,ib in sorted(cand):
   if ia in used or ib in used:continue
   used.update([ia,ib]);pairs.append(dict(landmark_day=d.loc[ia,'landmark_day'],success_code=ca,success_signal=da,failure_code=cb,failure_signal=db,delta_wave=delta,success_idx=int(ia),failure_idx=int(ib)))
 return pairs
def main():
 manifest=read(P/'manifest.json');nm={q['code']:q for q in read(P/'naver_manifest.json')};
 for code,q in nm.items():
  if q['status']=='OK':assert sha(P/'raw/naver'/(code+'.txt'))==q['sha256']
 MM={(x['provider'],x['code']):x for x in manifest}
 for (kind,code),r in MM.items():
  if r['status']=='OK':assert sha(P/'raw'/kind/(code+'.json'))==r['sha256']
 src=OLD/'input/cohort-dec.json' if (OLD/'input/cohort-dec.json').exists() else OLD/'cohort-dec.json';assert sha(src)==FROZEN
 cohort=read(src)['exact_paths']['groups'][0]['rows'];assert len(cohort)==118
 frozen=pd.read_csv(OLD/'cases.csv',dtype={'code':str});paths=pd.read_csv(OLD/'verified_bars.csv',dtype={'code':str});f=frozen[frozen.status.isin(['RECLAIM','NO_RECLAIM'])];assert len(f)==85
 # calendar require both indices date identity for valid OHLC, never use 12/21
 i1,_=yahoo(P/'raw/index/^KS11.json');i2,_=yahoo(P/'raw/index/^KQ11.json')
 # Index volume occasionally zero, use OHLC only
 good=lambda x:x[OHLC].notna().all(axis=1)&(x[OHLC]>0).all(axis=1)&(x.high>=x[['open','close','low']].max(axis=1))&(x.low<=x[['open','close','high']].min(axis=1))
 cal=list(i1.index[good(i1)]);cal2=list(i2.index[good(i2)])
 assert cal==cal2 and cal[-1]==CUT, (len(cal),len(cal2),sorted(set(cal)^set(cal2))[:20])
 idx={day:i for i,day in enumerate(cal)}
 features=[];hist=[];audit=[];sigcheck=[];charts=[];hist_candidates=[]
 for code,m in sorted({(r['code'],r['market']) for r in cohort}):
  yy=P/'raw/yahoo'/(code+'.json');dd=P/'raw/daum'/(code+'.json')
  if not yy.exists() or not dd.exists():audit.append({'code':code,'status':'MISSING'});continue
  y,events=yahoo(yy);d=daum(dd)
  y=y.reindex(cal);d=d.reindex(cal);nv=naver_volume(P/'raw/naver'/(code+'.txt')).reindex(cal);ok=valid_price(y)&valid_price(d)&(y[OHLC]==d[OHLC]).all(axis=1)
  v_ok=(y.volume>0)&((d.volume.notna()&(y.volume==d.volume))|(d.volume.isna()&(nv==y.volume)))
  z=y.copy();z['amount']=d.amount;z['acc_amount']=d.acc_amount;z['ok']=ok;z['volume_ok']=v_ok
  z['gap']=(z.open/z.close.shift()-1).abs()>=.4
  # Corporate split breaks segment even when no opening gap; dividend exclusion at event-level
  for kind,date in events:
   if 'split' in kind and date in z.index:z.loc[date,'gap']=True
  x=indicator(z)
  audit.append(dict(code=code,status='OK',yahoo_valid=int(valid(y).sum()),daum_price_valid=int(valid_price(d).sum()),matched_bars=int(ok.sum()),unmatched_both=int((valid_price(y)&valid_price(d)&~ok).sum()),matched_vol_bars=int((ok&v_ok).sum()),naver_volume_used=int((ok&v_ok&d.volume.isna()).sum()),max_run=int(x.run.max()),max_vol_run=int(x.vrun.max()),events=';'.join(k+':'+v for k,v in events)))
  for e in [q for q in cohort if q['code']==code]:
   day0=e['day'];r=x.loc[day0];p=idx[day0];window=x.iloc[p-20:p+6]
   sigcheck.append(dict(code=code,day=day0,history_ok=bool(window.ok.all() and window.volume_ok.all()),amount_ratio=r.amount_ratio20,amount_ratio_krx=r.amount_ratio20_krx,touch=bool(r.touch),formula_matched=bool(r.touch and .5<=r.amount_ratio20<1),formula_matched_krx=bool(r.touch and .5<=r.amount_ratio20_krx<1),window_prior20_valid=int(window.ok.sum()),run=int(r.run)))
  for _,r in f[f.code==code].iterrows():
   b=paths[(paths.code==code)&(paths.signal_day==r.day)].sort_values('relative_day').set_index('relative_day')
   result=event_features(r,b,x,'FROZEN');features.append(result)
   for rel,row in b.iterrows():
    z0=x.loc[row.day]; rec={'lane':'FROZEN','code':code,'signal_day':r.day,'relative_day':rel,**row[NUM].to_dict(),'day':row.day}
    for k in ['ma5','ma10','ma20','ma60','ma112','ma224','env','cloud_upper','cloud_lower','blue','green','bb20lo','bb20hi']:
     rec[k]=z0[k] if bool(z0.ok) and all(row[n]==z0[n] for n in NUM) else np.nan
    charts.append(rec)
  # independent-in-time fixed-watchlist recurrence (not full universe, not OOS). Retain earliest nonoverlap signal.
  prior_accept=-1000
  for p,day0 in enumerate(cal):
   if not '2026-05-01'<=day0<='2026-10-16' or p<249 or p+15>=len(cal):continue
   r=x.iloc[p]
   if not (r.touch and pd.notna(r.amount_ratio20_krx) and .5<=r.amount_ratio20_krx<1):continue
   q=x.iloc[p-20:p+16];q250=x.iloc[p-249:p+1];strict250=bool(valid(q250).all());has250=int((valid(x.iloc[:p+1])&x.acc_amount.iloc[:p+1].notna()).sum())>=250
   ea=[k+':'+d for k,d in events if q.index[0]<=d<=q.index[-1]]
   reason='PASS'
   if not has250:reason='HISTORY_LT250'
   elif not q.ok.all() or not q.volume_ok.all() or q.gap.any():reason='PATH_MISMATCH_OR_GAP'
   elif ea:reason='CORPORATE_ACTION'
   elif p-prior_accept<=15:reason='NONOVERLAP_EXCLUDED'
   hist_candidates.append(dict(code=code,day=day0,market=m,ratio=r.amount_ratio20_krx,status=reason,strict250=strict250,events=';'.join(ea)))
   if reason!='PASS':continue
   prior_accept=p
   b=q.copy();b['day']=b.index;b.index=range(-20,16);s=seq(b.loc[0:15,'close'])
   outcome='NO_P2'
   if s:
    pk,l=s;outcome='RECLAIM' if b.loc[l+1:l+5,'close'].max()>b.loc[pk,'close'] else 'NO_RECLAIM'
   hist.append(dict(code=code,day=day0,market=m,status=outcome,strict250=strict250,peak=s[0] if s else None,landmark=s[1] if s else None))
   if not s:continue
   rr=dict(code=code,day=day0,market=m,peak=pk,landmark=l,status=outcome)
   features.append(event_features(rr,b,x,'HISTORICAL'))
   for rel,row in b.iterrows():
    charts.append({'lane':'HISTORICAL','code':code,'signal_day':day0,'relative_day':rel,'day':row.day,**{k:row[k] for k in NUM+['ma5','ma10','ma20','ma60','ma112','ma224','env','cloud_upper','cloud_lower','blue','green','bb20lo','bb20hi']}})
 # old frozen paths kept even if long supplementary sources missing
 got={(r['code'],r['day']) for r in features if r['lane']=='FROZEN'}
 for _,r in f.iterrows():
  if (r.code,r.day) in got:continue
  b=paths[(paths.code==r.code)&(paths.signal_day==r.day)].sort_values('relative_day').set_index('relative_day')
  features.append(event_features(r,b,None,'FROZEN'))
  for rel,row in b.iterrows():charts.append({'lane':'FROZEN','code':r.code,'signal_day':r.day,'relative_day':rel,**row[NUM+['day']].to_dict()})
 df=pd.DataFrame(features);assert len(df[df.lane=='FROZEN'])==85
 for name,data in [('features',df),('history_candidates',pd.DataFrame(hist_candidates)),('historical_signals',pd.DataFrame(hist)),('formula_parity',pd.DataFrame(sigcheck)),('long_source_audit',pd.DataFrame(audit)),('chart_bars',pd.DataFrame(charts))]:
  data.to_csv(P/(name+'.csv'),index=False,encoding='utf-8-sig')
 # summarize as-of features and confirmation separately
 numeric=['wave_gain','dip_depth','dip_range_pct','p2_range_pct','p2_body_pct','p2_red_bear_tr','p2_low_vs_d0_low','p2_close_vs_d0_low','p2_vol_vs_wave','p2_amount_ratio20','p2_env_dist','p2_cloud_upper_dist','p2_blue_dist','p2_green_dist','p2_upper_supply_gap','p2_upper_supply_strength']+[f'p2_ma{n}_{s}' for n in [5,10,20,60,112,224] for s in ['dist','slope5']]
 def summary(g):
  return {'n':len(g),'codes':g.code.nunique(),'dates':g.landmark_day.nunique(),'reclaims':int((g.status=='RECLAIM').sum()),'median_close5':float(g.future_close5.median()) if len(g) else None,'median_mfe5':float(g.future_mfe5.median()) if len(g) else None,'median_mae5':float(g.future_mae5.median()) if len(g) else None}
 def num(v):return float(v) if pd.notna(v) else None
 res={};pairs_all=[]
 for lane,d in df.groupby('lane'):
  out={'total':summary(d),'status':{},'confirm':{},'pairs':{},'date_counts':d.groupby(['landmark_day','status']).size().unstack(fill_value=0).to_dict()}
  for st,g in d.groupby('status'):
   out['status'][st]= {'counts':summary(g),'features':{k:{'n':int(g[k].notna().sum()),'median':num(g[k].median())} for k in numeric},'cloud':g.p2_cloud_state.value_counts().to_dict()}
  for k in (1,2):
   e=d[~d[f'confirm{k}_resolved']]
   out['confirm'][str(k)]={'already_resolved':int(d[f'confirm{k}_resolved'].sum()),'eligible':len(e),'base':{'n':len(e),'reclaim':int(e[f'confirm{k}_reclaim_remaining'].sum())},'rules':{}}
   for rule in ['rise','higher_low','above_high','rise_hold','break_hold','above_p2_close']:
    q=e[f'confirm{k}_{rule}']; rr={}
    for flag,z in [('yes',e[q]),('no',e[~q])]:
     rr[flag]={'n':len(z),'reclaim':int(z[f'confirm{k}_reclaim_remaining'].sum()),'median_nextopen_close':num(z[f'confirm{k}_nextopen_close'].median()),'median_nextopen_mfe':num(z[f'confirm{k}_nextopen_mfe'].median()),'median_nextopen_mae':num(z[f'confirm{k}_nextopen_mae'].median())}
    out['confirm'][str(k)]['rules'][rule]=rr
  for name,market in [('same_date_market',True),('same_date',False)]:
   pairs=pair_match(d,market);pdat=[]
   for pair in pairs:
    a=df.loc[pair['success_idx']];b=df.loc[pair['failure_idx']];r={'lane':lane,'method':name,**pair}
    for k in numeric:r[k+'_delta']=a[k]-b[k] if pd.notna(a[k]) and pd.notna(b[k]) else np.nan
    pdat.append(r);pairs_all.append(r)
   q=pd.DataFrame(pdat);out['pairs'][name]={'n':len(q),'dates':len(set(z['landmark_day'] for z in pdat)), 'medians':{k:{'n':int(q[k+'_delta'].notna().sum()),'delta':num(q[k+'_delta'].median()),'positive':int((q[k+'_delta']>0).sum()),'negative':int((q[k+'_delta']<0).sum())} for k in numeric} if len(q) else {}}
  res[lane]=out
 pd.DataFrame(pairs_all).to_csv(P/'matched_pairs.csv',index=False,encoding='utf-8-sig')
 histdf=pd.DataFrame(hist);res['history_signal_summary']={'accepted':len(histdf),'codes':histdf.code.nunique() if len(histdf) else 0,'status':histdf.status.value_counts().to_dict() if len(histdf) else {},'candidate_audit':pd.DataFrame(hist_candidates).status.value_counts().to_dict() if hist_candidates else {}}
 res['formula_parity']={'rows':len(sigcheck),'touch_exact':sum(v['touch'] for v in sigcheck),'formula_match':sum(v['formula_matched'] for v in sigcheck),'formula_match_krx':sum(v['formula_matched_krx'] for v in sigcheck),'path_verified':sum(v['history_ok'] for v in sigcheck)}
 res['data']={'calendar_start':cal[0],'calendar_end':cal[-1],'sessions':len(cal),'symbols':len(audit),'matched_bars':sum(x.get('matched_bars',0) for x in audit),'matched_vol_bars':sum(x.get('matched_vol_bars',0) for x in audit),'naver_volume_used':sum(x.get('naver_volume_used',0) for x in audit),'unmatched_both':sum(x.get('unmatched_both',0) for x in audit)}
 (P/'summary.json').write_text(json.dumps(res,ensure_ascii=False,indent=2,allow_nan=False,default=lambda v:v.item() if hasattr(v,'item') else str(v)))
 print(json.dumps({'data':res['data'],'formula_parity':res['formula_parity'],'history_signal_summary':res['history_signal_summary'],'frozen':res['FROZEN']['total'],'historical':res.get('HISTORICAL',{}).get('total')},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
