"""Frozen R10 forward research. No trading or DB writes."""
import math, statistics, hashlib, json
from pathlib import Path
import numpy as np
import pandas as pd

START='2026-12-01'
BASE='2026-11-27'
HORIZONS=(5,10,20)
SIGNAL_COLS=['code','market','day','up5','down5','rhythm','index_ret5','market_warn','combined_warn','issued_at','capture']

def sha(b): return hashlib.sha256(b).hexdigest()

def rhythm(c,i):
    piv=[]
    for j in range(3,i-2):
        v=c[j]; w=c[j-3:j+4]
        if v==max(w) and sum(w==v)==1: piv.append((j,'H'))
        elif v==min(w) and sum(w==v)==1: piv.append((j,'L'))
    h=next((j for j,t in reversed(piv) if t=='H' and j>=i-56),None)
    l=next((j for j,t in reversed(piv) if t=='L' and h is not None and i-56<=j<h),None)
    if l is None or c[h]<=c[l]: return None,None
    alt=[]
    for j,t in piv:
        if j>l-3: break
        if alt and alt[-1][1]==t:
            k=alt[-1][0]
            if (t=='H' and c[j]>c[k]) or (t=='L' and c[j]<c[k]): alt[-1]=(j,t)
        else: alt.append((j,t))
    hist=[(100*math.log(c[b]/c[a])/(b-a),100*math.log(c[z]/c[b])/(z-b)) for (a,t),(b,u),(z,v) in zip(alt,alt[1:],alt[2:]) if (t,u,v)==('L','H','L') and c[a]<c[b] and c[z]<c[b]]
    if len(hist)<5: return None,None
    q=hist[-5:]
    return (100*math.log(c[h]/c[l])/(h-l)/statistics.median(x[0] for x in q),100*math.log(c[i]/c[h])/(i-h)/statistics.median(x[1] for x in q))

def segments(g,pos):
    return (g.date.map(pos).diff().ne(1)|g.market.ne(g.market.shift())|(g.open/g.close.shift()-1).abs().ge(.4)).cumsum()

def scan(d,calendar,index,first,last,issued_at='',capture='HISTORICAL'):
    pos={t:i for i,t in enumerate(calendar)}; ix=index.set_index(['market','date']).close
    rows=[]; coverage={t:dict(day=t,observed=0,eligible=0,liquid=0,contacts=0) for t in calendar if first<=t<=last}
    for code,g in d[d.date.le(last)].groupby('code',sort=True):
        g=g.sort_values('date').reset_index(drop=True)
        for t in g.date:
            if t in coverage: coverage[t]['observed']+=1
        for _,b in g.groupby(segments(g,pos)):
            b=b.reset_index(drop=True); c=b.close.to_numpy(float); lower=b.close.rolling(20).mean()*.8
            eligible=(b.index>=249)&b.date.between(first,last)
            liquid=b.amount.ge(3_000_000_000)
            touch=(b.low.shift()>lower.shift())&(b.low<=lower)&(b.high>=lower)
            for i in np.flatnonzero(eligible):
                t=b.date.iloc[i];coverage[t]['eligible']+=1;coverage[t]['liquid']+=int(liquid.iloc[i])
            for i in np.flatnonzero(eligible&liquid&touch):
                t=b.date.iloc[i];market=b.market.iloc[i];up,dn=rhythm(c,i)
                label='UNKNOWN' if up is None else ('FAST' if up>1 and dn>1 else 'OTHER')
                ir=100*(float(ix.loc[market,t])/float(ix.loc[market,calendar[pos[t]-5]])-1)
                rows.append(dict(code=code,market=market,day=t,up5=up,down5=dn,rhythm=label,index_ret5=ir,market_warn=ir>=0,combined_warn=None if label=='UNKNOWN' else ir>=0 and label=='FAST',issued_at=issued_at,capture=capture))
                coverage[t]['contacts']+=1
    return pd.DataFrame(rows,columns=SIGNAL_COLS),pd.DataFrame(coverage.values())

def outcomes(d,calendar,ledger):
    pos={t:i for i,t in enumerate(calendar)}; groups={c:g.set_index('date') for c,g in d.groupby('code')}; rows=[]
    for r in ledger.itertuples(index=False):
        g=groups[r.code];i=pos[r.day];base=g.loc[r.day]
        for h in HORIZONS:
            o=dict(code=r.code,market=r.market,day=r.day,capture=r.capture,rhythm=r.rhythm,market_warn=r.market_warn,combined_warn=r.combined_warn,h=h,status='PENDING',ret=None,peak=None,low=None,risk=None,success=None)
            if i+h<len(calendar):
                days=calendar[i+1:i+h+1];f=g.reindex(days)
                prior=np.r_[float(base.close),f.close.to_numpy(float)[:-1]]
                if f.close.isna().any() or not f.market.eq(r.market).all() or (np.abs(f.open.to_numpy(float)/prior-1)>=.4).any(): o['status']='CENSORED'
                else:
                    en=int(f.open.iloc[0]);cl=int(f.close.iloc[-1]);hi=int(f.high.max());lo=int(f.low.min())
                    o.update(status='MATURE',ret=100*(cl-en)/en,peak=100*(hi-en)/en,low=100*(lo-en)/en,risk=lo*10<=en*9,success=hi*100>=en*115 and cl>en)
            rows.append(o)
    return pd.DataFrame(rows,columns=['code','market','day','capture','rhythm','market_warn','combined_warn','h','status','ret','peak','low','risk','success'])

def summary(o):
    rows=[]
    for h in HORIZONS:
        allh=o[o.h.eq(h)];m=allh[allh.status.eq('MATURE')];k=m[m.rhythm.ne('UNKNOWN')];risk=k.risk.eq(True);success=k.success.eq(True)
        for name,w in [('market',k.market_warn.eq(True)),('combined',k.combined_warn.eq(True)),('fast_control',k.rhythm.eq('FAST'))]:
            tp=int((w&risk).sum());fp=int((w&~risk).sum());fn=int((~w&risk).sum());tn=int((~w&~risk).sum())
            rows.append(dict(h=h,rule=name,observed=len(allh),mature=len(m),pending=int(allh.status.eq('PENDING').sum()),censored=int(allh.status.eq('CENSORED').sum()),unknown=len(m)-len(k),known=len(k),tp=tp,fp=fp,fn=fn,tn=tn,missed_success=int((w&success).sum()),success_total=int(success.sum()),precision=tp/(tp+fp) if tp+fp else None,recall=tp/(tp+fn) if tp+fn else None,baseline=k.ret.mean(),cash_assumption=k.ret.where(~w,0).mean(),warning_mean=k.loc[w,'ret'].mean(),warning_median=k.loc[w,'ret'].median()))
    return pd.DataFrame(rows)
