"""R8 fixed R7 rhythm replay; historical transfer, not prospective validation."""
from bisect import bisect_right, bisect_left
from functools import lru_cache
from pathlib import Path
import math, statistics
import numpy as np
import pandas as pd
from BLUE_wave_r8_cohort import canonical, CUTOFF, AMOUNT

def outcome_flags(entry, high, low, close):
    # Canonical OHLC uses integer KRW; avoid binary float threshold errors.
    en, hi, lo, fin = map(int, (entry, high, low, close))
    return hi*100 >= en*115 and fin > en, lo*10 <= en*9

def evaluate(d,calendar,index):
    d=canonical(d); d=d[d.date.le(CUTOFF)]
    calendar=[t for t in calendar if t<=CUTOFF]; pos={t:i for i,t in enumerate(calendar)}
    assert set(d.date)<=set(pos)
    assert not index.duplicated(['market','date']).any()
    assert all(index[index.market.eq(m)].date.tolist()==calendar for m in ('KOSPI','KOSDAQ'))
    index=index.set_index(['market','date']); rows=[]
    for code,stock in d.groupby('code',sort=False):
        cuts=stock.date.map(pos).diff().ne(1)|stock.market.ne(stock.market.shift())|(stock.open/stock.close.shift()-1).abs().ge(.4)
        for seg,g in stock.groupby(cuts.cumsum()):
            g=g.reset_index(drop=True); n=len(g)
            if n<250: continue
            c=g.close.to_numpy(float); op=g.open.to_numpy(float); hi=g.high.to_numpy(float); lo=g.low.to_numpy(float); a=g.amount.to_numpy(float)
            market=g.market.iloc[0]; ix=index.loc[[(market,t) for t in g.date]]; mc=ix.close.to_numpy(float); mo=ix.open.to_numpy(float)
            lower=pd.Series(c).rolling(20).mean().to_numpy()*.8
            touch=np.r_[False,(lo>lower)[:-1]]&(lo<=lower)&(lower<=hi)
            liquid=a>=AMOUNT; event=touch&liquid
            # Strict 3/3 pivots, visible only after three later sessions.
            H=[]; L=[]; piv=[]
            for j in range(3,n-3):
                v=c[j]; w=np.r_[c[j-3:j],c[j+1:j+4]]
                if v>max(w): H.append(j);piv.append((j,'H'))
                elif v<min(w): L.append(j);piv.append((j,'L'))
            @lru_cache(None)
            def history(l):
                alt=[]
                for j,t in piv:
                    if j>l-3: break
                    if alt and alt[-1][1]==t:
                        k=alt[-1][0]
                        if (t=='H' and c[j]>c[k]) or (t=='L' and c[j]<c[k]): alt[-1]=(j,t)
                    else: alt.append((j,t))
                return [(100*math.log(c[h]/c[l0])/(h-l0),100*math.log(c[k]/c[h])/(k-h)) for (l0,t),(h,u),(k,v) in zip(alt,alt[1:],alt[2:]) if (t,u,v)==('L','H','L') and c[l0]<c[h] and c[k]<c[h]]
            prev=None
            for i in range(249,n):
                day=g.date.iloc[i]; r=dict(code=code,market=market,segment=int(seg),day=day,liquid=bool(liquid[i]),touch=bool(touch[i]),event=bool(event[i]),amount=a[i],close=c[i],market_rel5=100*(c[i]/c[i-5]-mc[i]/mc[i-5]),mature5=i+5<n,offset5=pos[day]%5)
                if r['mature5']:
                    en=op[i+1]; r.update(ret5=100*(c[i+5]/en-1),peak5=100*(max(hi[i+1:i+6])/en-1),low5=100*(min(lo[i+1:i+6])/en-1),excess5=100*(c[i+5]/en-mc[i+5]/mo[i+1]),future_event=bool(event[i+1:i+6].any()))
                    r['success'], r['risk10'] = outcome_flags(en, max(hi[i+1:i+6]), min(lo[i+1:i+6]), c[i+5])
                hp=bisect_right(H,i-3)-1
                if hp>=0 and H[hp]>=i-56:
                    h=H[hp]; lp=bisect_left(L,h)-1
                    if lp>=0 and L[lp]>=i-56 and c[h]>c[L[lp]]:
                        l=L[lp]; hist=history(l); up=100*math.log(c[h]/c[l])/(h-l); dn=100*math.log(c[i]/c[h])/(i-h)
                        for k in (3,5,10):
                            if len(hist)>=k:
                                q=hist[-k:]; u=up/statistics.median(x[0] for x in q);v=dn/statistics.median(x[1] for x in q)
                                r.update({f'up{k}':u,f'down{k}':v,f'fast{k}':u>1 and v>1})
                f=r.get('fast5'); r['onset5']=None if f is None and prev is False else bool(f is True and prev is False);prev=f
                rows.append(r)
    return pd.DataFrame(rows)

def summarize(D,out):
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    D=D.copy();D['year']=D.day.str[:4]
    E=D[D.event].copy();E.to_csv(out/'contact_cases.csv',index=False)
    rows=[]
    def add(g,scope,stratum,k,group):
        m=g[g.mature5]; rows.append(dict(scope=scope,stratum=stratum,nwaves=k,group=group,observed=len(g),mature=len(m),unique_dates=m.day.nunique(),unique_codes=m.code.nunique(),mean=m.ret5.mean(),median=m.ret5.median(),success=int(m.success.eq(True).sum()),risk10=int(m.risk10.eq(True).sum()),excess=m.excess5.mean()))
    for k in (3,5,10):
        for scope,t in [('contact',E),('liquid_no_contact',D[D.liquid&~D.event])]:
            strata=[('ALL',t)]+[(str(y),g) for y,g in t.groupby('year')]+[(str(y),g) for y,g in t.groupby('market')]+[(f'offset_{y}',g) for y,g in t.groupby('offset5')]
            for label,g in strata:
                add(g,scope,label,k,'BASELINE_ALL')
                for group,mask in [('FAST',g[f'fast{k}'].eq(True)),('OTHER',g[f'fast{k}'].eq(False)),('UNKNOWN',g[f'fast{k}'].isna())]:add(g[mask],scope,label,k,group)
    T=pd.DataFrame(rows); T.to_csv(out/'summary.csv',index=False)
    # Same day + market and same symbol comparisons, only where both states exist.
    base=E[E.mature5&E.fast5.notna()]; match=[]
    for scope,keys in [('day_market',['day','market']),('symbol',['code'])]:
        for key,g in base.groupby(keys):
            a=g[g.fast5.eq(True)];b=g[g.fast5.eq(False)]
            if len(a) and len(b):match.append(dict(scope=scope,key=str(key),fast_n=len(a),other_n=len(b),mean_diff=a.ret5.mean()-b.ret5.mean(),excess_diff=a.excess5.mean()-b.excess5.mean(),success_rate_diff=a.success.eq(True).mean()-b.success.eq(True).mean(),risk_rate_diff=a.risk10.eq(True).mean()-b.risk10.eq(True).mean()))
    pd.DataFrame(match,columns=['scope','key','fast_n','other_n','mean_diff','excess_diff','success_rate_diff','risk_rate_diff']).to_csv(out/'matched.csv',index=False)
    D.groupby(['code','market']).agg(observed=('day','size'),liquid=('liquid','sum'),contacts=('event','sum'),mature=('mature5','sum')).reset_index().to_csv(out/'observation_coverage.csv',index=False)
    return T
