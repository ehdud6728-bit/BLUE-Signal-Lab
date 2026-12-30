"""Read-only fixed-cohort comparison of existing BB basic and ALT signals.
No production import, strategy tuning, database, or network. Supply source archives.
"""
import argparse, hashlib, io, json, zipfile
from pathlib import Path
import numpy as np
import pandas as pd

def load(archive, calendar):
    assert hashlib.sha256(archive.read_bytes()).hexdigest() == '8913c9fc016301966b09a78660771044a19f85e77468f8b1377f418e8a267204'
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        audit=json.loads(z.read('audit.json'))
        raw=z.read('cohort_ohlcv.csv')
        assert hashlib.sha256(raw).hexdigest()==audit['csv_sha256']['cohort_ohlcv.csv']
        d=pd.read_csv(io.BytesIO(raw),dtype={'code':str})
    with zipfile.ZipFile(calendar) as z:
        raw=z.read(next(n for n in z.namelist() if n.endswith('calendar.json')))
    assert hashlib.sha256(raw).hexdigest()=='860430dd8ab16fe99cac43143c46035e28a40e085e5c7a0c9c0a2d9120b5cdc8'
    cal=json.loads(raw); assert cal==sorted(set(cal))
    ix={x:i for i,x in enumerate(cal)}
    assert len(d)==374255 and d.code.nunique()==550 and not d.duplicated(['code','date']).any()
    d=d.sort_values(['code','date']).reset_index(drop=True)
    assert d.date.isin(ix).all()
    nums=['open','high','low','close','volume','amount']
    assert (np.isfinite(d[nums]).all(axis=1)&d[nums].gt(0).all(axis=1)&d.high.ge(d[['open','close','low']].max(axis=1))&d.low.le(d[['open','close','high']].min(axis=1))).all()
    d['idx']=d.date.map(ix)
    prev=d.groupby('code').close.shift()
    gap=((d.open/prev-1).abs()>=.305)|((d.close/prev-1).abs()>=.305)|((d.high/prev-1)>.305)|((d.low/prev-1)<-.305)
    d['block']=(d.groupby('code').idx.diff().ne(1)|gap).cumsum()
    print('rows',len(d),'codes',d.code.nunique(),'gaps',gap.sum(),'blocks',d.block.nunique())
    return d

def flag(d,line):
    body=d.close-d.open
    return (d.close.shift().le(line.shift())&d.open.lt(line)&d.close.gt(line)&body.gt(0)&((line-d.open)/body.replace(0,np.nan)).ge(.2)&((d.close-line)/body.replace(0,np.nan)).ge(.2)&(100*body/d.open).ge(.5)&line.lt(line.shift())).fillna(False)

def scalar(c,o,i,n,m,shift,sign):
    import math
    def value(k):
        a=c[k-shift-n+1:k-shift+1]
        avg=math.fsum(a)/n
        return avg+sign*m*math.sqrt(math.fsum((v-avg)**2 for v in a)/n)
    prev,now=value(i-1),value(i)
    body=c[i]-o[i]
    return c[i-1]<=prev and o[i]<now<c[i] and body>0 and (now-o[i])/body>=.2 and (c[i]-now)/body>=.2 and 100*body/o[i]>=.5 and now<prev

def study(d):
    H=(5,10,20); rows=[]; checks=0; bounds=0; last={}
    for _,g in d.groupby('block',sort=False):
        g=g.reset_index(drop=True)
        if len(g)<68:continue
        c,o=g.close.to_numpy(),g.open.to_numpy()
        for n in (20,30,40):
            r=g.close.rolling(n,min_periods=n); avg,std=r.mean(),r.std(ddof=0)
            for name,sign in [('LOWER',-1),('UPPER',1)]:
                base=flag(g,(avg+sign*2*std).shift(26)).to_numpy()
                alt=flag(g,(avg+sign*1.8*std).shift(20)).to_numpy()
                # Same warm-up for both models, do not count ALT-only shorter-history availability.
                for i in np.flatnonzero(base|alt):
                    if i<n+26 or g.date.iloc[i]<'2025-01-02':continue
                    # independent fsum/std for both variants, not just the triggered one
                    ok1=scalar(c,o,i,n,2,26,sign);ok2=scalar(c,o,i,n,1.8,20,sign);checks+=2
                    if ok1!=base[i] or ok2!=alt[i]:
                        bounds+=1;continue # numeric-boundary disagreement quarantined
                    key=(g.code.iloc[i],n,name)
                    keep=g.idx.iloc[i]>last.get(key,-1000)+20
                    if keep:last[key]=g.idx.iloc[i]
                    row=dict(period=n,band=name,day=g.date.iloc[i],year=g.date.iloc[i][:4],market=g.market.iloc[i],group='BOTH' if base[i] and alt[i] else 'BASE_ONLY' if base[i] else 'ALT_ONLY',nonoverlap=keep)
                    for h in H:
                        if i+h>=len(g):continue
                        entry=o[i+1]
                        row[f'r{h}']=100*(c[i+h]/entry-1)
                        row[f'mfe{h}']=100*(g.high.iloc[i+1:i+h+1].max()/entry-1)
                        row[f'mae{h}']=100*(g.low.iloc[i+1:i+h+1].min()/entry-1)
                    rows.append(row)
    print('independent signal checks',checks,'quarantined boundary disagreements',bounds,'events',len(rows))
    return pd.DataFrame(rows)

def summary(events):
    rows=[]
    for scope,e in [('ALL',events),('NONOVERLAP',events[events.nonoverlap])]:
        for year,cohort in [('ALL',e),('2025',e[e.year=='2025']),('2026',e[e.year=='2026'])]:
            for (period,band,group),s in cohort.groupby(['period','band','group']):
                for h in (5,10,20):
                    a=s.dropna(subset=[f'r{h}']);v=a[f'r{h}']
                    rows.append(dict(scope=scope,year=year,period=period,band=band,group=group,horizon=h,observed=len(s),n=len(v),win_pct=(v>0).mean()*100,mean=v.mean(),median=v.median(),worst=v.min(),best=v.max(),mfe=a[f'mfe{h}'].mean(),mae=a[f'mae{h}'].mean(),mean_ex_top2=v.sort_values().iloc[:-2].mean(),day_equal_mean=a.groupby('day')[f'r{h}'].mean().mean()))
    return pd.DataFrame(rows)

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--archive',type=Path,required=True);p.add_argument('--calendar',type=Path,required=True);p.add_argument('--out',type=Path,required=True);args=p.parse_args()
    events=study(load(args.archive,args.calendar))
    result=summary(events)
    args.out.parent.mkdir(parents=True,exist_ok=True)
    result.to_csv(args.out,index=False,float_format='%.6f')
    print(result.query("scope=='NONOVERLAP' and year=='ALL' and horizon==20").to_string(index=False))
