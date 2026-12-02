"""Stage5 forward ledger. Read only; independent of R10 strategy and ledger.
R102 cloud definitions and stage5 strict 3/3 close pivots, frozen 2026-12-03.
Source is successful audited R10 evidence, not a second independent vendor.
"""
import hashlib,json,os,re,sys
from pathlib import Path
from datetime import datetime,time
from zoneinfo import ZoneInfo
import numpy as np
import pandas as pd

START='2026-12-03'
VERSION='STAGE5_FORWARD_V1'
R10_CORE='9a3fb2bf11874ca7d6863230e07b41d4f6d8e7987ebdfc5b05d14f90cf3287c9'
BASE_HASHES={'base/cohort_ohlcv.csv':'1b0ac4220a7243c034beabb5ff39fd6b1c8640cf38e85f45612394ca1dbe568c',
'base/cohort_manifest.csv':'b8ad63ecf0eb226cb1d39ded1d4c526f63421bd22cb4cdb3271c7bc8aea8c97e',
'base/calendar.json':'86931e03d6fff4ee6b11ad082f67c71c44b7a696b4d6f5829cca2147b1605340',
'base/index_ohlc.csv':'f0903d028fe5cef83c81278a47de998241433b5785331f738843a31f2ecc0328'}
G={'FAST':(3,5,10,20),'MID':(30,40,60,112,120),'LONG':(224,240,448,480),'ALL':(3,5,10,20,30,40,60,112,120,224,240,448,480)}
CLOUDS=list(G)+['ICHIMOKU_CURRENT']
LINES=['ENV20_LOW','ENV20_MID','ENV20_HIGH']+[f'BB{n}_{s}' for n in (20,30,40) for s in ('LOW','HIGH')]
COLS=['date','code','market','open','high','low','close','volume','amount']
KST=ZoneInfo('Asia/Seoul')
def require(x,msg):
 if not x:raise ValueError(msg)
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(p):return sha(p.read_bytes())
def read(p):return pd.read_csv(p,dtype={'code':str,'date':str,'day':str},float_precision='round_trip')
def verify_files(root,a,required):
 hashes=a['file_sha256'];require(isinstance(hashes,dict) and set(required)<=set(hashes),'FILES_MISSING')
 for name,h in hashes.items():
  p=Path(name);require(not p.is_absolute() and '..' not in p.parts and p.name!='audit.json','INVALID_PATH')
  require(digest(root/p)==h,'HASH_MISMATCH_'+name)
def source(root,run_id):
 a=json.loads((root/'audit.json').read_text())
 require(a['status']=='COMPUTED_RESEARCH_ONLY' and a['writes_to_db']==0 and a['run_id']==run_id and a['core_sha256']==R10_CORE and a['cohort']==550,'INVALID_R10_AUDIT')
 verify_files(root,a,[*BASE_HASHES,'extension.csv','index_extension.csv','coverage.csv'])
 for k,v in BASE_HASHES.items():require(digest(root/k)==v,'BASE_CHANGED_'+k)
 base=read(root/'base/cohort_ohlcv.csv');ext=read(root/'extension.csv');mf=read(root/'base/cohort_manifest.csv')
 codes=sorted(set(mf.loc[mf.status.eq('SELECTED'),'code']))
 require(len(codes)==550 and len(base)==374255 and set(base.code)==set(codes) and base.date.max()=='2026-11-27','BASE_SCOPE')
 require(list(base.columns)==COLS and list(ext.columns)==COLS and set(ext.code)<=set(codes) and ext.date.gt('2026-11-27').all(),'EXT_SCOPE')
 cal=json.loads((root/'base/calendar.json').read_text());ix=read(root/'index_extension.csv')
 require(len(cal)==709 and cal[-1]=='2026-11-30' and cal==sorted(set(cal)),'BASE_CALENDAR')
 require(not ix.duplicated(['market','date']).any() and ix.market.isin(['KOSPI','KOSDAQ']).all(),'INDEX_KEYS')
 ds=sorted(ix.loc[ix.market.eq('KOSPI'),'date'].tolist())
 require(ds==sorted(ix.loc[ix.market.eq('KOSDAQ'),'date'].tolist()) and all(d>cal[-1] for d in ds),'INDEX_CALENDAR')
 days=cal+ds;asof=a['asof']
 require(days[-1]==asof and asof>= '2026-12-02','SOURCE_ASOF')
 d=pd.concat([base,ext],ignore_index=True)
 require(not d.duplicated(['code','date']).any() and d.date.isin(days).all() and d.market.isin(['KOSPI','KOSDAQ']).all(),'RAW_KEYS')
 v=d[COLS[3:]].to_numpy(float)
 require(np.isfinite(v).all() and (v==np.floor(v)).all() and (v[:,:4]>0).all() and (v[:,4:]>=0).all(),'RAW_VALUES')
 require((d.high>=d[['open','low','close']].max(axis=1)).all() and (d.low<=d[['open','high','close']].min(axis=1)).all(),'RAW_OHLC')
 d[COLS[3:]]=d[COLS[3:]].astype('int64')
 cov=read(root/'coverage.csv');require(cov.day.tolist()==[x for x in days if x>='2026-12-01'],'SOURCE_COVERAGE_DATES')
 counts=ext.groupby('date').size().to_dict()
 require(all(int(q.observed)==counts.get(q.day,0) for q in cov.itertuples()),'SOURCE_COVERAGE_COUNT')
 require(set(ext.date)==set(x for x in days if x>'2026-11-27'),'EXT_DATE_GAP')
 # Persist cumulative canonical extension hashes, including missing-code sets.
 day_hash={k:sha(g[COLS].sort_values('code').to_csv(index=False,lineterminator='\n').encode()) for k,g in ext.groupby('date')}
 return a,d,days,codes,day_hash

def geometry(d):
 c=d.close;ma={k:c.rolling(k,min_periods=k).mean() for k in G['ALL']};lo=[];hi=[]
 for ks in G.values():
  m=pd.concat([ma[k] for k in ks],axis=1);ok=m.notna().all(axis=1)
  lo.append(m.min(axis=1).where(ok));hi.append(m.max(axis=1).where(ok))
 def mid(n):return (d.high.rolling(n,min_periods=n).max()+d.low.rolling(n,min_periods=n).min())/2
 a=((mid(9)+mid(26))/2).shift(26);b=mid(52).shift(26)
 m=pd.concat([a,b],axis=1);ok=m.notna().all(axis=1)
 lo.append(m.min(axis=1).where(ok));hi.append(m.max(axis=1).where(ok))
 m=ma[20];v=[m*.8,m,m*1.2]
 for n in (20,30,40):
  rr=c.rolling(n,min_periods=n);s=rr.std(ddof=0);avg=rr.mean()
  v.extend([(avg-2*s).shift(26),(avg+2*s).shift(26)])
 return np.column_stack(v),np.column_stack(lo),np.column_stack(hi)

def pivots(c):
 h=np.zeros(len(c),bool);l=h.copy()
 for j in range(3,len(c)-3):
  around=np.r_[c[j-3:j],c[j+1:j+4]]
  h[j]=c[j]>around.max();l[j]=c[j]<around.min()
 return h,l
def reactions(d,v,lo,hi,eligible):
 c=d.close.to_numpy(float);l=d.low.to_numpy(float);h=d.high.to_numpy(float)
 result={}
 for side,sign,edge,outer in [('SUPPORT',1,l,hi),('RESISTANCE',-1,h,lo)]:
  def mask(x,valid):
   prior=np.vstack([np.full((1,x.shape[1]),np.nan),x[:-1]])
   return eligible[:,None]&valid&(np.r_[np.nan,edge[:-1]][:,None]*sign>prior*sign)&(l[:,None]<=x)&(h[:,None]>=x)&(sign*(c[:,None]-x)>=0)
  bm=mask(v,np.isfinite(v)&(v>0));cm=mask(outer,np.isfinite(lo)&np.isfinite(hi))
  # An episode starts at first reaction on each line and ends at first confirmed opposite close.
  breaks=np.zeros_like(bm);starts=np.zeros_like(bm);active=np.zeros(v.shape[1],bool)
  for t in range(len(c)):
   failed=active&((sign*(c[t]-v[t])<0)|~np.isfinite(v[t])|(v[t]<=0))
   breaks[t]=failed;active&=~failed
   starts[t]=bm[t]&~active;active|=bm[t]
  result[side]=(bm,cm,breaks,starts)
 return result
def segment(d,targets,asof):
 n=len(d);dates=d.date.tolist();c=d.close.to_numpy(float)
 eligible=(np.arange(n)>=249)&(d.amount.to_numpy()>=3e9)
 v,lo,hi=geometry(d);rx=reactions(d,v,lo,hi,eligible);ph,pl=pivots(c)
 anchor=None;obs=[];out=[]
 for t,day in enumerate(dates):
  j=t-3
  if j>=3 and (ph[j] or pl[j]):
   typ='H' if ph[j] else 'L'
   if anchor is None or anchor[1]!=typ or (typ=='H' and c[j]>c[anchor[0]]) or (typ=='L' and c[j]<c[anchor[0]]):anchor=(j,typ)
  if day not in targets:continue
  code=str(d.code.iloc[t]);market=str(d.market.iloc[t])
  state='ELIGIBLE' if eligible[t] and anchor else 'WARMUP' if t<249 else 'LOW_LIQUIDITY' if not eligible[t] else 'ANCHOR_UNKNOWN'
  row=dict(code=code,day=day,market=market,state=state,close=int(c[t]),segment_start=dates[0],segment_bars=t+1)
  if state!='ELIGIBLE':obs.append(row);continue
  j,typ=anchor;side='SUPPORT' if typ=='H' else 'RESISTANCE';opp='RESISTANCE' if typ=='H' else 'SUPPORT'
  bm,cm,_,_=rx[side]
  base=[nm for k,nm in enumerate(LINES) if bm[t,k]]
  clouds=[nm for k,nm in enumerate(CLOUDS) if cm[t,k]]
  known=[nm for k,nm in enumerate(CLOUDS) if np.isfinite(lo[t,k]) and np.isfinite(hi[t,k])]
  # Same stage5 any available cloud definition; long history missing is separately recorded.
  row.update(anchor=typ,pivot_day=dates[j],confirmed_day=dates[j+3],age=t-j,move=round(100*(c[t]/c[j]-1),12),
             reaction_type='BOTH' if base and clouds else 'BASE_ONLY' if base else 'CLOUD_ONLY' if clouds else 'NEITHER',
             base_lines=base,cloud_reactions=clouds,cloud_known=known,
             opposing_line_breaks=[nm for k,nm in enumerate(LINES) if rx[opp][2][t,k]],
             support_breaks=[nm for k,nm in enumerate(LINES) if rx['SUPPORT'][2][t,k]],
             resistance_breaks=[nm for k,nm in enumerate(LINES) if rx['RESISTANCE'][2][t,k]],
             base_support=[nm for k,nm in enumerate(LINES) if rx['SUPPORT'][0][t,k]],
             base_resistance=[nm for k,nm in enumerate(LINES) if rx['RESISTANCE'][0][t,k]],
             cloud_support=[nm for k,nm in enumerate(CLOUDS) if rx['SUPPORT'][1][t,k]],
             cloud_resistance=[nm for k,nm in enumerate(CLOUDS) if rx['RESISTANCE'][1][t,k]])
  obs.append(row)
  # Actual next-day pivot is unknown until t+4. First future pivot also needs its own right three bars.
  target=pl if typ=='H' else ph
  end_segment=dates[-1]<asof
  next_status='MATURE' if t+4<n else 'CENSORED' if end_segment else 'PENDING'
  due=np.flatnonzero(target[t+1:])
  k=t+1+int(due[0]) if len(due) else -1
  outcome=dict(code=code,day=day,next_status=next_status,
               next_pivot=bool(target[t+1]) if next_status=='MATURE' else None,
               next_confirm_day=dates[t+4] if next_status=='MATURE' else None,
               wait_status='EVENT' if k>=0 else 'CENSORED' if end_segment else 'OPEN',
               wait=k-t if k>=0 else max(0,n-4-t),
               pivot_actual=dates[k] if k>=0 else None,pivot_confirm=dates[k+3] if k>=0 else None)
  out.append(outcome)
 return obs,out

def build(d,days,codes,targets):
 if not targets:return [],[]
 wanted=set(targets);pos={x:i for i,x in enumerate(days)};obs=[];out=[]
 for code,g in d.groupby('code',sort=True):
  g=g.sort_values('date').copy()
  g['seg']=(g.date.map(pos).diff().ne(1)|g.market.ne(g.market.shift())|(g.open/g.close.shift()-1).abs().ge(.4)).cumsum()
  for _,z in g.groupby('seg'):
   if not wanted.intersection(z.date):continue
   a,b=segment(z.reset_index(drop=True),wanted,days[-1]);obs.extend(a);out.extend(b)
 have={(x['code'],x['day']) for x in obs}
 require(len(have)==len(obs),'DUPLICATE_CAPTURE')
 for day in targets:
  for code in codes:
   if (code,day) not in have:obs.append(dict(code=code,day=day,state='MISSING'))
 return sorted(obs,key=lambda x:(x['day'],x['code'])),sorted(out,key=lambda x:(x['day'],x['code']))

def load_rows(p):
 return [json.loads(l) for l in p.read_text().splitlines() if l]
def write_rows(p,rows):
 p.write_text(''.join(json.dumps(x,ensure_ascii=False,sort_keys=True,allow_nan=False)+'\n' for x in rows))
def key(x):return x['code'],x['day']
def reconcile(current,old,out,oldout,issue,source_id):
 prev={key(x):x for x in old};now={key(x):x for x in current}
 require(len(prev)==len(old) and len(now)==len(current) and set(prev)<=set(now),'OBSERVATION_LOST')
 capture_fields=('issued_at','capture','source_run')
 for k,p in prev.items():
  require({x:y for x,y in p.items() if x not in capture_fields}==now[k],'FROZEN_OBSERVATION_CHANGED')
 rows=[]
 for x in current:
  k=key(x)
  if k in prev:rows.append(prev[k]);continue
  capture='SAME_DAY_EOD' if x['day']==issue.date().isoformat() and issue.time()>=time(15,40) else 'REPLAY'
  rows.append(dict(x,issued_at=issue.isoformat(timespec='seconds'),capture=capture,source_run=source_id))
 old_by={key(x):x for x in oldout};new_by={key(x):x for x in out}
 require(len(old_by)==len(oldout) and len(new_by)==len(out) and set(old_by)<=set(new_by),'OUTCOME_LOST')
 for k,p in old_by.items():
  q=new_by[k]
  if p['next_status']!='PENDING':
   require(all(p[x]==q[x] for x in ('next_status','next_pivot','next_confirm_day')),'SETTLED_NEXT_CHANGED')
  if p['wait_status']!='OPEN':
   require(all(p[x]==q[x] for x in ('wait_status','wait','pivot_actual','pivot_confirm')),'SETTLED_WAIT_CHANGED')
  else:require(q['wait']>=p['wait'] or q['wait_status']=='EVENT','FOLLOWUP_REGRESSED')
 return rows,out

def summarize(rows,out):
 eligible=[x for x in rows if x['state']=='ELIGIBLE']
 by={key(x):x for x in out};require(set(by)=={key(x) for x in eligible},'OUTCOME_COVERAGE')
 results=[];matched=[];curves=[]
 for capture in ('SAME_DAY_EOD','REPLAY'):
  for anchor in ('H','L'):
   q=[dict(x,**{k:v for k,v in by[key(x)].items() if k not in ('code','day')}) for x in eligible if x['capture']==capture and x['anchor']==anchor]
   for group in ('BOTH','BASE_ONLY','CLOUD_ONLY','NEITHER'):
    z=[x for x in q if x['reaction_type']==group];m=[x for x in z if x['next_status']=='MATURE']
    events=sum(x['next_pivot'] for x in m)
    results.append(dict(capture=capture,anchor=anchor,group=group,n=len(z),stocks=len({x['code'] for x in z}),dates=len({x['day'] for x in z}),mature=len(m),pending=sum(x['next_status']=='PENDING' for x in z),censored=sum(x['next_status']=='CENSORED' for x in z),next_pivot=events,rate=100*events/len(m) if m else None,wait_events=sum(x['wait_status']=='EVENT' for x in z)))
    # Product-limit curve; pending followup is right-censored for current report, never a failure.
    survival=1.
    for j in sorted({x['wait'] for x in z if x['wait']>0}):
     at=sum(x['wait']>=j for x in z);event=sum(x['wait']==j and x['wait_status']=='EVENT' for x in z)
     survival*=1-event/at
     curves.append(dict(capture=capture,anchor=anchor,group=group,day=j,at_risk=at,events=event,survival=survival))
   m=[x for x in q if x['next_status']=='MATURE']
   cells={}
   for x in m:
    age=next(k for k,limit in enumerate((5,10,20,40,10**9)) if x['age']<=limit)
    move=max(-10,min(10,int(np.floor(x['move']/5))))
    k=(x['market'],x['day'],age,move);g=cells.setdefault(k,{})
    g.setdefault(x['reaction_type'],[]).append(int(x['next_pivot']))
   for other in ('BASE_ONLY','CLOUD_ONLY','NEITHER'):
    diffs=[np.mean(g['BOTH'])-np.mean(g[other]) for g in cells.values() if 'BOTH'in g and other in g]
    matched.append(dict(capture=capture,anchor=anchor,other=other,cells=len(diffs),diff_pp=float(100*np.mean(diffs)) if diffs else None))
 return results,matched,curves

def main():
 src=Path('input/r10');prior=Path('input/prior');dest=Path('output/rhythm-forward');dest.mkdir(parents=True,exist_ok=True)
 source_id=os.environ['SOURCE_RUN'];prior_id=os.getenv('PRIOR_RUN','');run_id=os.environ['GITHUB_RUN_ID']
 issue=datetime.now(KST);core=digest(Path(__file__))
 a,d,days,codes,day_hash=source(src,source_id);asof=a['asof']
 require(asof<=issue.date().isoformat() and (asof<issue.date().isoformat() or issue.time()>=time(15,40)),'EOD_NOT_READY')
 old=[];oldout=[]
 if prior_id:
  p=json.loads((prior/'audit.json').read_text())
  require(p['status']=='COMPUTED_RESEARCH_ONLY' and p['version']==VERSION and p['run_id']==prior_id and p['core_sha256']==core and p['asof']<=asof,'PRIOR_INVALID')
  verify_files(prior,p,['observations.jsonl','outcomes.jsonl'])
  require(all(day_hash.get(k)==v for k,v in p['day_hash'].items()),'SOURCE_HISTORY_CHANGED')
  require([x for x in days if x<=p['asof']]==p['calendar'],'CALENDAR_CHANGED')
  old=load_rows(prior/'observations.jsonl');oldout=load_rows(prior/'outcomes.jsonl')
  # Different source run for the same target: validate and publish a chained
  # receipt with exactly the same frozen observations, rather than silently losing evidence.
 targets=[x for x in days if x>=START]
 obs,out=build(d,days,codes,targets)
 require(len(obs)==len(codes)*len(targets),'CAPTURE_COVERAGE')
 # Stamp actual completion of observation calculation, not the start time.
 issue=datetime.now(KST)
 obs,out=reconcile(obs,old,out,oldout,issue,source_id)
 summary,matched,curve=summarize(obs,out)
 write_rows(dest/'observations.jsonl',obs);write_rows(dest/'outcomes.jsonl',out)
 for name,z in [('observations',obs),('outcomes',out),('summary',summary),('matched',matched),('survival',curve)]:
  pd.DataFrame(z).to_csv(dest/(name+'.csv'),index=False)
 coverage=[]
 for t in targets:
  q=[x for x in obs if x['day']==t];counts=pd.Series([x['state'] for x in q]).value_counts().to_dict()
  coverage.append(dict(day=t,capture=q[0]['capture'],**{k:counts.get(k,0) for k in ('MISSING','WARMUP','LOW_LIQUIDITY','ANCHOR_UNKNOWN','ELIGIBLE')}))
 pd.DataFrame(coverage).to_csv(dest/'coverage.csv',index=False)
 audit=dict(status='COMPUTED_RESEARCH_ONLY',version=VERSION,frozen_start=START,asof=asof,run_id=run_id,prior_run=prior_id,source_run=source_id,core_sha256=core,writes_to_db=0,calendar=days,day_hash=day_hash,issued_at=issue.isoformat(timespec='seconds'),cohort=len(codes),observations=len(obs),eligible=len(out),same_day=sum(x['state']=='ELIGIBLE' and x['capture']=='SAME_DAY_EOD' for x in obs),replay=sum(x['state']=='ELIGIBLE' and x['capture']=='REPLAY' for x in obs),mature=sum(x['next_status']=='MATURE' for x in out),file_sha256={p.name:digest(p) for p in dest.iterdir() if p.is_file() and p.name!='audit.json'},limits=['same-source R10 evidence, not independent vendor','unadjusted corporate actions and execution not certified','actual local pivot, not a trade or full trend prediction','no ranking or threshold change'])
 (dest/'audit.json').write_text(json.dumps(audit,indent=2))
 print('STAGE5_FORWARD',json.dumps({k:audit[k] for k in ('asof','observations','eligible','same_day','replay','mature','writes_to_db')}))
if __name__=='__main__':main()
