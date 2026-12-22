import pathlib,pandas as pd,json,math,numpy as np
P=pathlib.Path(__file__).resolve().parent; f=pd.read_csv(P/'features.csv',dtype={'code':str})
def val(x):return float(x) if pd.notna(x) else None
def counts(x,rule):
 q=x[x[rule]];s=x[~x[rule]]
 return {'n':len(x),'yes_n':len(q),'yes_hits':int(q.confirm1_reclaim_remaining.sum()),'no_n':len(s),'no_hits':int(s.confirm1_reclaim_remaining.sum()),'yes_close_med':val(q.confirm1_nextopen_close.median()),'no_close_med':val(s.confirm1_nextopen_close.median()),'yes_mae_med':val(q.confirm1_nextopen_mae.median()),'no_mae_med':val(s.confirm1_nextopen_mae.median())}
res={}; rows=[]
for lane,d in f.groupby('lane'):
 e=d[~d.confirm1_resolved].copy()
 r={'complete_p2':len(d),'early_reclaims':int(d.confirm1_resolved.sum()),'remaining':counts(e,'confirm1_higher_low'),'higher_low_and_rise':counts(e,'confirm1_rise_hold'),'pairs':{}}
 r['by_period']={k:counts(x,'confirm1_higher_low') for k,x in e.groupby(e.day.str[:7])}
 # fixed May–July / August–Oct historical signal date time split (not true OOS)
 if lane=='HISTORICAL':r['time_halves']={'MAY_JUL':counts(e[e.day<'2026-08-01'],'confirm1_higher_low'),'AUG_OCT':counts(e[e.day>='2026-08-01'],'confirm1_higher_low')}
 if lane=='FROZEN':
  r['exclude_dominant_dates']=counts(e[~e.landmark_day.isin(['2026-11-25','2026-12-04'])],'confirm1_higher_low')
 for groupcols in (['landmark_day'],['landmark_day','market']):
  vals=[];both=0;weighted=[];w=0
  for label,x in e.groupby(groupcols):
   c=counts(x,'confirm1_higher_low');rows.append({'lane':lane,'strata':'+'.join(groupcols),'stratum':str(label),**c})
   if c['yes_n'] and c['no_n']:
    a=c['yes_hits']/c['yes_n'];b=c['no_hits']/c['no_n'];delta=a-b
    # count dates where both feature branches and outcome classes actually vary
    informative=0<c['yes_hits']+c['no_hits']<c['n']
    if informative:vals.append(delta);weighted.append(delta*c['n']);w+=c['n'];both+=1
  r['pairs']['+'.join(groupcols)]={'informative_strata':both,'unweighted_median_delta':val(pd.Series(vals,dtype=float).median()),'weighted_delta':sum(weighted)/w if w else None,'positive_strata':sum(v>0 for v in vals),'negative_strata':sum(v<0 for v in vals)}
 res[lane]=r
pd.DataFrame(rows).to_csv(P/'confirmation_by_date.csv',index=False,encoding='utf-8-sig')
(P/'control_summary.json').write_text(json.dumps(res,ensure_ascii=False,indent=2,allow_nan=False))
print(json.dumps(res,ensure_ascii=False,indent=2))
