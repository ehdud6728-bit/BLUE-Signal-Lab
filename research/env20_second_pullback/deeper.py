import pandas as pd,json
from pathlib import Path
p=Path(__file__).resolve().parent
c=pd.read_csv(p/'cases.csv',dtype={'code':str});b=pd.read_csv(p/'verified_bars.csv',dtype={'code':str});x=c[c.status.isin(['RECLAIM','NO_RECLAIM'])].copy()
o=[]
for _,r in x.iterrows():
 f=b[(b.code==r.code)&(b.signal_day==r.day)&(b.relative_day>r.landmark)].sort_values('relative_day')
 if int(r.available_d)<15:continue
 hit=f[f.close>r.peak_close]
 o.append({'code':r.code,'day':r.day,'status5':r.status,'landmark':r.landmark,'d15_reclaim':bool(len(hit)),'first_reclaim_day':hit.day.iloc[0] if len(hit) else None,'first_reclaim_d':int(hit.relative_day.iloc[0]) if len(hit) else None,'d15_close':f.close.iloc[-1],'d15_close_vs_pullback':(f.close.iloc[-1]/r.landmark_close-1)*100,'d15_close_above_peak':f.close.iloc[-1]>r.peak_close,'d15_high_vs_pullback':(f.high.max()/r.landmark_close-1)*100,'d15_low_vs_pullback':(f.low.min()/r.landmark_close-1)*100})
d=pd.DataFrame(o);d.to_csv(p/'d15_followup.csv',index=False,encoding='utf-8-sig')
mixed=x.groupby('landmark_day').status.nunique();m=x[x.landmark_day.isin(mixed[mixed==2].index)]
metrics=['wave_gain','dip_range_pct','volume_dip_wave','dip_depth','dip_low_vs_d0','retracement']
date=pd.crosstab(x.landmark_day,x.status)
date.to_csv(p/'landmark_date_counts.csv',encoding='utf-8-sig')
within=m.groupby(['landmark_day','status'])[metrics].median()
within.to_csv(p/'same_day_medians.csv',encoding='utf-8-sig')
res={'label':'exploratory post-hoc date stratification; not a validated decision rule','full_d15':int((c.available_d>=15).sum()),'d15_eligible':len(d),'d15_reclaim':pd.crosstab(d.status5,d.d15_reclaim).to_dict(),'d15_close_above_peak':pd.crosstab(d.status5,d.d15_close_above_peak).to_dict(),'d15_medians':d.groupby('status5')[['d15_close_vs_pullback','d15_high_vs_pullback','d15_low_vs_pullback']].median().to_dict(),'mixed_dates':m.landmark_day.nunique(),'mixed_date_counts':m.status.value_counts().to_dict(),'mixed_date_medians':m.groupby('status')[metrics].median().to_dict(),'exclude_11_25_and_12_04_counts':x[~x.landmark_day.isin(['2026-11-25','2026-12-04'])].status.value_counts().to_dict(),'exclude_11_25_and_12_04_medians':x[~x.landmark_day.isin(['2026-11-25','2026-12-04'])].groupby('status')[metrics].median().to_dict(),'d5_early':pd.crosstab(x.landmark<=5,x.status).to_dict(),'risk':pd.crosstab(x.future_close5>0,x.status).to_dict(),'future_mfe10':pd.crosstab(x.future_mfe>=10,x.status).to_dict()}
(p/'deeper_summary.json').write_text(json.dumps(res,indent=2))
print('Date clustering, simultaneous-date medians, and D15 delayed reclaims saved.')
