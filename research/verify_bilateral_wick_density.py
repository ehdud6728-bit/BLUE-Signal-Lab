"""Independent raw OHLC, aggregate, prior population and frozen outcome checks.
Takes authorized decrypted artifacts, never imports study/production code.
"""
import argparse,json,math,statistics as st
from collections import Counter
from decimal import Decimal
from itertools import groupby
from pathlib import Path
ap=argparse.ArgumentParser()
ap.add_argument('directory',type=Path);ap.add_argument('--lane',choices=('water','env118'),required=True)
ap.add_argument('--prior',type=Path,required=True);args=ap.parse_args()
a=json.loads((args.directory/'aggregate.json').read_text())
q=json.loads((args.directory/'cases.dec.json').read_text());old=json.loads(args.prior.read_text())
checks=0
def eq(x,y):
    global checks
    if isinstance(x,float) and isinstance(y,(int,float)):assert math.isclose(x,y,rel_tol=1e-10,abs_tol=1e-9),(x,y)
    else:assert x==y,(x,y)
    checks+=1

def cand(b):
    o,h,l,c=map(Decimal,b);body=abs(o-c);u=h-max(o,c);d=min(o,c)-l;span=h-l
    assert min(o,h,l,c)>0 and u>=0 and d>=0
    yes=(u>0 and d>0) if body==0 else u/body>1 and d/body>1
    return body,span,yes

def win(b,n):
    if len(b)<n:return None
    z=[cand(x) for x in b[-n:]];f=[x[2] for x in z];p=[x[1] for x in z if x[1]>0]
    med=st.median(p) if p else None;cnt=sum(f);d=sum(x[2] and x[0]==0 for x in z)
    longest=max([len(list(g)) for k,g in groupby(f) if k] or [0])
    return dict(n=n,count=cnt,density=cnt/n,non_doji=cnt-d,doji=d,longest_run=longest,
                adjacent_pairs=sum(x and y for x,y in zip(f,f[1:])),
                magnitude_count=sum(x[2] and med is not None and x[1]>=med for x in z),
                median_nonzero_span=float(med) if med is not None else None,flat=sum(x[1]==0 for x in z),
                median_body_fraction=float(st.median([x[0]/x[1] for x in z if x[1]>0])) if p else None)
def check_wicks(r):
    b=r['bars'];z={k:win(b[:-1],int(k[3:])) for k in ('pre10','pre20','pre40')};z['incl20']=win(b,20)
    for k,w in z.items():
        v=r['wick'][k]
        if w is None:eq(w,v)
        else:
            for field,value in w.items():eq(value,v[field])
def band(w,key='count'):
    if w is None:return 'UNKNOWN'
    n=w[key]/w['n']
    return 'NONE' if n==0 else 'LT25' if n<.25 else '25_49' if n<.5 else 'GE50'
def runs(w):
    return 'UNKNOWN' if w is None else 'NONE' if w['count']==0 else 'ISOLATED' if w['longest_run']==1 else 'REPEATED'
dims={k:lambda r,k=k:band(r['wick'][k]) for k in ('pre10','pre20','pre40','incl20')}
dims.update({'pre20_magnitude':lambda r:band(r['wick']['pre20'],'magnitude_count'),'pre20_non_doji':lambda r:band(r['wick']['pre20'],'non_doji'),
             'pre20_run':lambda r:runs(r['wick']['pre20']),'pre20_old_chart':lambda r:band(r['wick']['pre20'])+'|'+str(r['chart_risk'])})
def has(r,k,n):
    w=r['wick']['pre20'];return w is not None and w[k]>=n
rules={'PRE20_GE25':lambda r:has(r,'count',5),'PRE20_GE50':lambda r:has(r,'count',10),
       'PRE20_MAGNITUDE_GE25':lambda r:has(r,'magnitude_count',5),'PRE20_RUN_GE2':lambda r:has(r,'longest_run',2),
       'F_EXISTING':lambda r:r['f_risk'] is True,'F_OR_PRE20_GE25':lambda r:r['f_risk'] is True or has(r,'count',5),
       'F_OR_PRE20_MAGNITUDE_GE25':lambda r:r['f_risk'] is True or has(r,'magnitude_count',5)}

def check_d1(rows,s):
    eq(len(rows),s['observed']);eq(len({r['code'] for r in rows}),s['stocks']);eq(len({r['day'] for r in rows}),s['dates'])
    for h in ('3','5','10','20'):
        z=[r['out'][h] for r in rows if h in r['out']];t=s[h];eq(len(z),t['n']);eq(len(rows)-len(z),t['unavailable'])
        if not z:continue
        x=[b['ret'] for b in z];m=[b['mfe'] for b in z];l=[b['mae'] for b in z]
        for value,label in [(st.mean(x),'mean'),(st.median(x),'median'),(min(x),'worst'),(max(x),'max_close_return'),
            (sum(v>0 for v in x),'win'),(sum(v<=-10 for v in x),'loss10'),(sum(v<=-20 for v in x),'loss20'),
            (st.mean(m),'mfe_mean'),(st.median(m),'mfe_median'),(max(m),'mfe_max'),(sum(v>=5 for v in m),'mfe5'),
            (sum(v>=10 for v in m),'mfe10'),(sum(v>=20 for v in m),'mfe20'),(st.median(l),'mae_median'),(sum(v<=-20 for v in l),'mae20')]:eq(value,t[label])
def check_d0(rows,s):
    eq(len(rows),s['n'])
    if not rows:return
    x=[r['ret'] for r in rows]
    for v,k in [(sum(z>0 for z in x),'wins'),(sum(z<0 for z in x),'losses'),(sum(z<=-10 for z in x),'loss10'),(sum(z<=-20 for z in x),'loss20'),
                (st.mean(x),'mean_pct'),(st.median(x),'median_pct'),(min(x),'worst_pct')]:eq(v,s[k])
def check_both(rows,s):check_d0(rows,s['d0']);check_d1(rows,s['d1'])
def check_groups(rows,agg,fn,check):
    labels={fn(r) for r in rows};eq(labels,set(agg))
    for k in labels:check([r for r in rows if fn(r)==k],agg[k])
def check_distribution(rows,agg,h):
    z=[r for r in rows if h in r['out']]
    selections={'WIN':lambda r:r['out'][h]['ret']>0,'LOSS':lambda r:r['out'][h]['ret']<=0,
                'MFE20':lambda r:r['out'][h]['mfe']>=20,'MAE20':lambda r:r['out'][h]['mae']<=-20}
    for k,fn in selections.items():
        t=[r for r in z if fn(r)];w=[r['wick']['pre20'] for r in t if r['wick']['pre20'] is not None];s=agg[k]
        eq(len(t),s['events']);eq(len(w),s['known'])
        if w:
            eq(st.mean(x['density'] for x in w),s['mean_density']);eq(st.median(x['density'] for x in w),s['median_density'])
            eq(st.median(x['magnitude_count']/20 for x in w),s['median_magnitude']);eq(st.median(x['longest_run'] for x in w),s['median_max_run'])
def check_sections(rows,section,check,h):
    check(rows,section['base'])
    for k,g in section['groups'].items():check_groups(rows,g,dims[k],check)
    for k,t in section['policies'].items():
        f=rules[k];check([r for r in rows if f(r)],t['excluded']);check([r for r in rows if not f(r)],t['retained'])
    check_distribution(rows,section['distributions'],h)

if args.lane=='env118':
    rows=q['env118'];p={(r['code'],r['day']):r for r in old['rows']}
    paths={(r['code'],r['day']):r['path'] for g in old['exact_paths']['groups'] for r in g['rows']}
    eq(set(p),{(r['code'],r['day']) for r in rows});eq(len(rows),len(p));eq(a['snapshot_sha256'],old['snapshot_sha256'])
    for r in rows:
        k=r['code'],r['day'];x=p[k];check_wicks(r)
        for field in ('ret','mae','mfe','chart_risk','market_risk','f_risk','market'):eq(r[field],x[field])
        z=paths[k];eq(r['bars'][-1],[z[0][f] for f in ('open','high','low','close')]);entry=Decimal(z[1]['open'])
        for h in (3,5):
            part=z[1:h+1];o=r['out'][str(h)]
            eq(float(Decimal(100)*(Decimal(part[-1]['close'])/entry-1)-Decimal('.3')),o['ret'])
            eq(float(Decimal(100)*(Decimal(max(b['high'] for b in part))/entry-1)),o['mfe'])
            eq(float(Decimal(100)*(Decimal(min(b['low'] for b in part))/entry-1)),o['mae'])
    check_sections(rows,a,check_both,'5')
    for k,n in a['coverage'].items():eq(sum(r['wick'][k] is not None for r in rows),n)
    print('ENV118 PARITY',len(rows),'FROZEN 118 AND PATHS')
else:
    for period,rows in q.items():
        p={(r['code'],r['day']):r for r in old[period]};z={(r['code'],r['day']):r for r in rows};eq(set(p),set(z));eq(len(z),len(rows))
        for k,r in z.items():
            x=p[k];check_wicks(r)
            for f in ('out','prior','water','trend','duration','market','market_dir','cross_day','peak_day'):eq(r[f],x[f])
        cal={d:i for i,d in enumerate(a['calendar'][period])}
        for year,cohorts in a[period].items():
            b=[r for r in rows if year=='ALL' or r['day'].startswith(year)];p=[r for r in b if r['prior']]
            c={'ALL_WAVE_HELD':b,'PRIOR_HELD':p,'WITHOUT_PRIOR_HELD':[r for r in b if not r['prior']],
               'DOWN224':[r for r in p if r['trend']=='DOWN224'],'NARROW':[r for r in p if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS']}
            for k,s in cohorts.items():
                rr=c[k];check_sections(rr,s,check_d1,'20')
                if year=='ALL':
                    # Build non-overlapping intervals per ticker, and then join without rank/order effects.
                    dd=[]
                    for code in {r['code'] for r in rr}:
                        last=-100
                        for r in sorted((r for r in rr if r['code']==code),key=lambda r:r['day']):
                            i=cal[r['day']]
                            if i-last>20:dd.append(r);last=i
                    check_d1(dd,s['nonoverlap']['base'])
                    check_groups(dd,s['nonoverlap']['primary'],dims['pre20'],check_d1)
                    for m in ('DOWN','NOT_DOWN'):check_groups([r for r in rr if r['market_dir']==m],s['market'][m],dims['pre20'],check_d1)
        print(period,'all',len(rows),'prior',sum(r['prior'] for r in rows),flush=True)
print('INDEPENDENT_BILATERAL_WICK_CHECKS',checks)
