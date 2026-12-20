"""Independent replay: Decimal geometry, explicit slice/set counts, aggregate/retention audit.
Does not import the implementation or production code. Requires authorized input ledgers.
"""
import argparse,json,hashlib,math,statistics as st
from decimal import Decimal as D
from pathlib import Path
from collections import defaultdict
ap=argparse.ArgumentParser()
for arg in ('env','water','water-aggregate','prior-wave','result'):ap.add_argument('--'+arg,type=Path,required=True)
a=ap.parse_args()
def read(p):return json.loads(p.read_bytes())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(a.env)=='22018c59abc46b0be0fba33d5b62c67868e6e43de6bb7e3c8e77ae7ba4844d25'
assert sha(a.water)=='a85b450718658ec51dcfe8176744a75e8894da4aa6d618d9a62a78e8a7d7852d'
assert sha(a.water_aggregate)=='00fa6032626067b03f4cbf1afe7d5257b5c438768bdc18f60e4b7ded7f943ba0'
assert sha(a.prior_wave)=='a14e8c773005c50b2689c5a624f81abf40962f11e4ee5090e093174e2e24dccf'
raw={'env118':read(a.env)['env118']}|read(a.water)
prior=read(a.prior_wave);calendar=read(a.water_aggregate)['calendar']
reported=read(a.result/'aggregate.json');features=read(a.result/'features.private.json')
checks=0
def eq(x,y):
    global checks
    if isinstance(x,float) and isinstance(y,(float,int)):assert math.isclose(x,y,rel_tol=1e-11,abs_tol=1e-10),(x,y)
    else:assert x==y,(x,y)
    checks+=1
def geom(bars,k=1,zero=False,absolute=False):
    prices=[tuple(map(D,b)) for b in bars]
    x=[h-l for o,h,l,c in prices if h>l]
    med=st.median(x)/2 if x else D(0)
    up=set();down=set()
    for i,(o,h,l,c) in enumerate(prices):
        assert l>0 and l<=o<=h and l<=c<=h
        body=abs(c-o)
        if body==0 and not zero:continue
        # Ratio comparison in Decimal, zero explicitly handled.
        u=h-max(o,c);v=min(o,c)-l
        if (u/body>D(k) if body else u>0) and (not absolute or u>=med):up.add(i)
        if (v/body>D(k) if body else v>0) and (not absolute or v>=med):down.add(i)
    both=up&down;any_=up|down
    return up,down,both,any_
def calcmetrics(z,n):
    u,d,b,g=z;uo,do=u-d,d-u
    ordered=sorted(g);switch=0
    for i,j in zip(ordered,ordered[1:]):
        if j-i<=3 and ((i in uo and j in do) or (i in do and j in uo)):switch+=1
    def dense(i):
        w=set(range(i,i+5))
        return len(w&g)>=3 and bool(u&w) and bool(d&w)
    return dict(any=len(g),up=len(u),down=len(d),both=len(b),up_only=len(uo),down_only=len(do),switches=switch,
                cluster=any(dense(i) for i in range(n-4)),blocks=sum(dense(i) for i in range(0,n-4,5)))
def mix(z,n,half=False,phase=False):
    u,d,_,g=z
    if phase and (len(g)<3 or len(u)<2 or len(d)<2):return False
    a,b=(2,4) if half else (4,None)
    return len(g)*a>=n and (len(u)*4>=n and len(d)*4>=n if half else min(len(u),len(d))*20>=3*n)
names=('BASE_BOTH5','MIXED5','MIXED10','MIX2_5','MIX3_5','ALTERNATING','CLUSTER','PERSISTENT','STRONG_PERSISTENT',
       'ABS_MIXED5','DOJI_INCL_MIXED5','BILATERAL2_5','MIXED5_PRE10','MIXED5_PRE40','POST_PEAK','PRE_PEAK')
def derive(r,cal=None):
    b=r['bars'][:-1];result=dict.fromkeys(names);m={}
    if len(b)>=20:
        k=b[-20:];z=geom(k);z2=geom(k,2);z3=geom(k,3);ab=geom(k,absolute=True);dj=geom(k,zero=True)
        for name,v in zip(('k1','k2','k3','absolute','doji'),(z,z2,z3,ab,dj)):m[name]=calcmetrics(v,20)
        v=m['k1'];v2=m['k2'];p=mix(z,20);q=mix(z2,20)
        result.update(BASE_BOTH5=len(z[2])>=5,MIXED5=p,MIXED10=mix(z,20,half=True),MIX2_5=q,MIX3_5=mix(z3,20),
            ALTERNATING=v['any']>=5 and v['up_only']>=2 and v['down_only']>=2 and v['switches']>=2,
            CLUSTER=p and v['cluster'],PERSISTENT=p and v['blocks']>=2,STRONG_PERSISTENT=q and v2['blocks']>=2,
            ABS_MIXED5=mix(ab,20),DOJI_INCL_MIXED5=mix(dj,20),BILATERAL2_5=len(z2[2])>=5)
        m['median_range_pct']=float(st.median([D(100)*(D(x[1])-D(x[2]))/D(x[3]) for x in k]));m['previous_close']=b[-1][3]
        if cal is not None:
            pos=cal.index(r['day']);peak=cal.index(r['peak_day']);ds=cal[pos-20:pos]
            for tag,choose in [('POST_PEAK',lambda d:d>cal[peak]),('PRE_PEAK',lambda d:d<=cal[peak])]:
                inds={i for i,d in enumerate(ds) if choose(d)}
                sub=tuple(y&inds for y in z);n=len(inds)
                result[tag]=mix(sub,n,phase=True) if n>=5 else None
                u,d,both,g=sub
                m[tag]=dict(n=n,any=len(g),up=len(u),down=len(d),both=len(both),up_only=len(u-d),down_only=len(d-u))
    for n in (10,40):
        if len(b)>=n:result['MIXED5_PRE'+str(n)]=mix(geom(b[-n:]),n)
    if 'f_risk' in r:
        result['F_EXISTING']=r['f_risk'] is True
        for name in names:
            if name not in ('POST_PEAK','PRE_PEAK'):result['F_OR_'+name]=True if r['f_risk'] is True else result[name]
    return result,m

def check_summary(rows,h,s):
    z=[r['out'][h] for r in rows if h in r['out']]
    ret=sorted(t['ret'] for t in z);n=len(ret);mf=sorted(t['mfe'] for t in z);ma=sorted(t['mae'] for t in z)
    med=(ret[(n-1)//2]+ret[n//2])/2 if n else None
    vals=dict(observed=len(rows),n=n,stocks=len(set(r['code'] for r in rows)),dates=len(set(r['day'] for r in rows)),
         win=len([x for x in ret if x>0]),mfe20=len([x for x in mf if x>=20]),mae20=len([x for x in ma if x<=-20]),
         loss10=len([x for x in ret if x<=-10]),loss20=len([x for x in ret if x<=-20]),mean=math.fsum(ret)/n if n else None,
         median=med,max_mfe=mf[-1] if n else None,max_close=ret[-1] if n else None,mae_rate=sum(x<=-20 for x in ma)/n if n else None)
    for k,v in vals.items():eq(v,s[k])
def check_section(rows,h,s):
    check_summary(rows,h,s['base'])
    for k,r in s['rules'].items():
        y=[x for x in rows if x['rules'][k] is True];z=[x for x in rows if x['rules'][k] is False];u=[x for x in rows if x['rules'][k] is None]
        for field,rr in [('high',y),('low',z),('unknown',u),('retained',z+u)]:check_summary(rr,h,r[field])
        bs=s['base'];ret=r['retained'];ex=r['high']
        def frac(num,den):return num/den if den else None
        expected=dict(win_retained=frac(ret['win'],bs['win']),mfe20_retained=frac(ret['mfe20'],bs['mfe20']),mae20_removed=frac(ex['mae20'],bs['mae20']),
              risk_reduction=1-ret['mae_rate']/bs['mae_rate'] if bs['mae_rate'] and ret['mae_rate'] is not None else None)
        for key,v in expected.items():eq(v,r[key])
        ans=None if None in expected.values() else all(expected[n]>=t for n,t in [('win_retained',.9),('mfe20_retained',.9),('mae20_removed',.2),('risk_reduction',.1)])
        eq(ans,r['meets_descriptive_targets'])
for period,rows in raw.items():
    lookup={(r['code'],r['day']):r for r in features[period]}
    eq(len(lookup),len(rows));eq(set(lookup),{(r['code'],r['day']) for r in rows})
    cal=calendar.get(period)
    old={(r['code'],r['day']):r for r in prior.get(period,[])}
    if cal is not None:eq(set(old),set(lookup))
    for r in rows:
        ident=r['code'],r['day'];f=lookup[ident];v,m=derive(r,cal)
        for k in v:eq(v[k],f['rules'][k])
        eq(set(m),set(f['measures']))
        for k,x in m.items():eq(x,f['measures'][k])
        for k,x in r.items():
            if k not in ('bars','wick'):eq(x,f[k])
        if cal is not None:eq(old[ident]['wave']['gain_atr'],f['wave_gain_atr']);eq(old[ident]['out'],f['out'])
    z=list(lookup.values())
    if period=='env118':check_section(z,'5',reported[period]);continue
    p=[r for r in z if r['prior']];s=reported[period]
    c=dict(all_wave_held=z,prior_held=p,without_prior_held=[r for r in z if not r['prior']],
           down224=[r for r in p if r['trend']=='DOWN224'],narrow=[r for r in p if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS'])
    for k,rr in c.items():check_section(rr,'20',s[k])
    groups=defaultdict(list)
    for r in p:
        groups['year_'+r['day'][:4]].append(r);groups['market_'+r['market_dir']].append(r)
        groups['wave_'+('GE2' if r['wave_gain_atr']>=2 else 'LT2')].append(r)
        m=r['measures']
        if m:
            groups['range_'+('GE6' if m['median_range_pct']>=6 else '3_6' if m['median_range_pct']>=3 else 'LT3')].append(r)
            groups['price_'+('GE30000' if m['previous_close']>=30000 else '5000_30000' if m['previous_close']>=5000 else 'LT5000')].append(r)
        else:
            groups['range_unknown'].append(r);groups['price_unknown'].append(r)
    ix={x:i for i,x in enumerate(cal)}
    for code in {r['code'] for r in p}:
        sel=[]
        for t in sorted([r for r in p if r['code']==code],key=lambda t:t['day']):
            if not sel or ix[t['day']]>ix[sel[-1]['day']]+20:sel.append(t)
        groups['nonoverlap'].extend(sel)
    eq(set(groups),set(s['strata']))
    for k,rr in groups.items():check_section(rr,'20',s['strata'][k])
    print('VERIFIED',period,len(z),flush=True)
eligible=[k for k in names if k not in ('POST_PEAK','PRE_PEAK') and all(s['rules'][k]['meets_descriptive_targets'] is True for s in [reported['env118'],reported['historical']['prior_held'],reported['reference']['prior_held']])]
eq(eligible,reported['descriptive_targets_met_all_three'])
print('INDEPENDENT_REPEATED_WICK_CHECKS',checks,'ALL_THREE_TARGETS',eligible)
