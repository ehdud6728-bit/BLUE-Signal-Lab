"""All observations from verified daily bars. No production changes. V2 and original-source lanes separate."""
import argparse,json,math,pathlib,collections,statistics
import numpy as np,pandas as pd
P=pathlib.Path(__file__).resolve().parent
def p(a,b):return 100*(a/b-1)
def get_p2(closes):
 first=None
 for i in range(1,6):
  if closes[i]*100>=closes[0]*103-1e-8:first=i;break
 if first is None:return None
 peak=first
 for i in range(first+1, min(10,max(closes))+1):
  if closes[i]>closes[peak]:peak=i
  elif closes[i]*100<=closes[peak]*97+1e-8:return peak,i
 return None
def features(b,meta):
 # caller provides exact daily rows for -20..15. Missing optional indicators/volume not imputed.
 b=b.sort_index();assert all(i in b.index for i in range(6))
 c=b.close.to_dict();q=get_p2(c)
 if q is None:return None
 pk,l=q;assert all(i in b.index for i in range(l+6));a=b.loc[l];t=b.loc[l+1];u=b.loc[l+2];d0=b.loc[0]
 hist=b.reindex(range(l-20,l));prev=b.close.reindex(range(l-21,l-1)).to_numpy()
 tr=np.max(np.vstack([hist.high-hist.low,np.abs(hist.high-prev),np.abs(hist.low-prev)]),axis=0)/prev
 tr20=float(np.median(tr)) if np.isfinite(tr).all() and np.median(tr)>0 else np.nan
 vb=hist.volume; volume_base=vb.median() if vb.notna().all() and (vb>0).all() else np.nan
 risk=bool(max(a.open-a.close,0)/b.loc[l-1,'close']>=tr20) if pd.notna(tr20) else None
 c1early=c[l+1]>c[pk];c2early=any(c[i]>c[pk] for i in (l+1,l+2))
 out={**meta,'peak':pk,'landmark':l,'landmark_day':a.day,'confirm_day':u.day,'wave_gain':p(c[pk],c[0]),'dip_depth':p(c[l],c[pk]),'body_pct':100*(a.close-a.open)/b.loc[l-1,'close'],'bear_tr20':max(a.open-a.close,0)/b.loc[l-1,'close']/tr20 if pd.notna(tr20) else None,'reclaim5':any(c[i]>c[pk] for i in range(l+1,l+6)),'early1':c1early,'early2':c2early,'remaining1':any(c[i]>c[pk] for i in range(l+2,l+6)),'remaining2':any(c[i]>c[pk] for i in range(l+3,l+6)),'higher_low1':bool(t.low>=a.low),'above_high2':bool(u.close>t.high),'above_p2_close2':bool(u.close>a.close),'recover_p2_open2':bool(u.close>=a.open) if a.open>a.close else None,'hold_p2_low2':bool(min(t.low,u.low)>=a.low),'hold_d0_low2':bool(min(a.low,t.low,u.low)>=d0.low),'no_close_below_d0_low2':bool(min(a.close,t.close,u.close)>=d0.low),'large_bear':risk,'vol_contract':bool(a.volume<=volume_base) if pd.notna(volume_base) and pd.notna(a.volume) and a.volume>0 else None,'vol_recovery':bool(u.volume>a.volume) if pd.notna(u.volume) and pd.notna(a.volume) and min(u.volume,a.volume)>0 else None}
 for k in (1,2):
  future=b.loc[l+k+1:l+5]; entry=future.iloc[0].open
  out.update({f'entry{k}':float(entry),f'ret{k}':p(future.iloc[-1].close,entry),f'mfe{k}':p(future.high.max(),entry),f'mae{k}':p(future.low.min(),entry),f'entry_day{k}':future.iloc[0].day})
 # Fixed combos; false dominates unknown, otherwise unknown retained as such.
 for name,part in [('confirm_support','hold_d0_low2'),('confirm_volume','vol_recovery'),('confirm_small_body','large_bear')]:
  v=out[part]
  if name=='confirm_small_body':v=None if v is None else not v
  out[name]=False if not out['above_high2'] else v
 return out
RULES1=['higher_low1']
RULES2=['above_high2','above_p2_close2','recover_p2_open2','hold_p2_low2','hold_d0_low2','no_close_below_d0_low2','large_bear','vol_contract','vol_recovery','confirm_support','confirm_volume','confirm_small_body']
def num(x):return float(x) if pd.notna(x) else None
def metrics(d,k):
 if not len(d):return dict(n=0,dates=0,reclaims=0)
 hit=f'remaining{k}';r=f'ret{k}';a=f'mae{k}';m=f'mfe{k}'
 return dict(n=len(d),dates=d.landmark_day.nunique(),codes=d.code.nunique(),reclaims=int(d[hit].sum()),reclaim_rate=float(d[hit].mean()),equal_date_reclaim_rate=float(d.groupby('landmark_day')[hit].mean().mean()),mean_return=float(d[r].mean()),median_return=float(d[r].median()),median_mfe=float(d[m].median()),median_mae=float(d[a].median()),tail10=int((d[a]<=-10).sum()),positive_close=int((d[r]>0).sum()),equal_date_return=float(d.groupby('landmark_day')[r].mean().mean()))
def compare(d,k,flag):
 q=d[d[flag].eq(True)];s=d[d[flag].eq(False)];unk=d[d[flag].isna()];known=pd.concat([q,s]); assert len(d)==len(known)+len(unk)
 hit=f'remaining{k}';r=f'ret{k}';out=dict(eligible=len(d),yes=metrics(q,k),no=metrics(s,k),unknown=metrics(unk,k))
 # Cash zero on skipped/unknown; same horizon baseline universal entry next open.
 for cost in [0,.3]:
  cash=d[r].where(d[flag].eq(True),0)-cost*d[flag].eq(True).astype(int);base=d[r]-cost
  out[f'cash_{cost}']=dict(selected=float(cash.mean()) if len(d) else None,all_entries=float(base.mean()) if len(d) else None,equal_date_selected=float(cash.groupby(d.landmark_day).mean().mean()) if len(d) else None,equal_date_all=float(base.groupby(d.landmark_day).mean().mean()) if len(d) else None)
 delta=[];detail=[]
 for day,g in known.groupby('landmark_day'):
  a=g[g[flag].eq(True)];b=g[g[flag].eq(False)]
  if len(a) and len(b):
   z=float(a[hit].mean()-b[hit].mean());v=float(a[r].mean()-b[r].mean());delta.append((z,v));detail.append(dict(day=day,yes=len(a),no=len(b),yes_hit=int(a[hit].sum()),no_hit=int(b[hit].sum()),rate_diff=z,return_diff=v))
 out['same_day']=dict(days=len(delta),positive_return_days=sum(x[1]>0 for x in delta),median_return_diff=num(pd.Series([x[1] for x in delta],dtype=float).median()),equal_date_reclaim_diff=num(pd.Series([x[0] for x in delta],dtype=float).mean()),detail=detail)
 if len(q):
  top=q.landmark_day.value_counts().sort_values(ascending=False).index[0];q1=q[q.landmark_day!=top];s1=s[s.landmark_day!=top];out['leave_largest_yes_date_out']=dict(date=top,yes=metrics(q1,k),no=metrics(s1,k))
 return out
def read_v2(base):
 b=pd.read_csv(base/'chart_bars.csv',dtype={'code':str});f=pd.read_csv(base/'features.csv',dtype={'code':str});rows=[]
 for x in f.itertuples():
  z=b[(b.lane==x.lane)&(b.code==x.code)&(b.signal_day==x.day)].set_index('relative_day');r=features(z,dict(lane=x.lane,code=x.code,day=x.day,market=x.market))
  assert r and (r['peak'],r['landmark'])==(x.peak,x.landmark) and r['reclaim5']==(x.status=='RECLAIM')
  for k in (1,2):
   assert abs(r[f'ret{k}']-getattr(x,f'confirm{k}_nextopen_close'))<1e-8
   assert r[f'early{k}']==getattr(x,f'confirm{k}_resolved')
  if pd.isna(x.p2_red_bear_tr):
   r['bear_tr20']=r['large_bear']=None
   r['confirm_small_body']=False if not r['above_high2'] else None
  else:assert abs(r['bear_tr20']-x.p2_red_bear_tr)<1e-8,(x.code,x.day,r['bear_tr20'],x.p2_red_bear_tr)
  if x.volume_verified_run<21:r['vol_contract']=None
  rows.append(r)
 return rows
def report(rows):
 f=pd.DataFrame(rows);out={}
 for lane,d in f.groupby('lane'):
  out[lane]={'n':len(d),'codes':d.code.nunique(),'landmark_dates':d.landmark_day.nunique(),'reclaims':int(d.reclaim5.sum())}
  for k,rules in ((1,RULES1),(2,RULES2)):
   e=d[~d[f'early{k}']];out[lane][f'confirm{k}']={'already_resolved':len(d)-len(e),'base':metrics(e,k),'rules':{r:compare(e,k,r) for r in rules}}
 return f,out
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--v2',type=pathlib.Path,default=P.parent/'second-pullback-v2');ap.add_argument('--extra',type=pathlib.Path);ap.add_argument('--out',type=pathlib.Path,default=P/'output');a=ap.parse_args()
 rows=read_v2(a.v2)
 if a.extra:rows+=json.loads(a.extra.read_text())
 f,out=report(rows);dedup=f.sort_values(['lane','code','landmark_day','day']).drop_duplicates(['lane','code','landmark_day']);_,dedup_out=report(dedup.to_dict('records'));a.out.mkdir(parents=True,exist_ok=True);(a.out/'unique-opportunities.json').write_text(json.dumps(dedup_out,ensure_ascii=False,indent=2,allow_nan=False,default=lambda x:x.item()));f[f.duplicated(['lane','code','landmark_day'],keep=False)].to_csv(a.out/'overlap-opportunities.csv',index=False,encoding='utf-8-sig');f.to_csv(a.out/'features-v3.csv',index=False,encoding='utf-8-sig');(a.out/'summary-v3.json').write_text(json.dumps(out,ensure_ascii=False,indent=2,allow_nan=False,default=lambda x:x.item()))
 print(json.dumps({l:{'n':v['n'],'base':v['confirm2']['base'],'confirmation':{r:{c:z[c] for c in ('yes','no','unknown','same_day')} for r,z in v['confirm2']['rules'].items() if r in ('above_high2','confirm_support','confirm_volume','confirm_small_body')}} for l,v in out.items()},ensure_ascii=False,default=lambda x:x.item())[:12000])
