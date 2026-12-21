"""Frozen research-only post-peak support measurements; no production data mutation."""
import argparse, hashlib, json, math, statistics
from pathlib import Path
from fractions import Fraction as F
from collections import Counter,defaultdict
from itertools import groupby

HASH='36473b34eeb2c0715bbafcf233d5c78323d644cbc657d3a31a1fd3e79aeea08f'
AGG_HASH='dc9ff3ff232d0afa9985fd7bfb0f07350cd76ad2dfae024070cecda1f1a88c47'
RULES=('ANY_CLOSE','DEPTH2','DEPTH5','CONSEC2','UNRECOVERED','BREAK_LOW','CONSEC2_UNRECOVERED')
def load(p,h):
    b=p.read_bytes();assert hashlib.sha256(b).hexdigest()==h,p
    return json.loads(b)
def valid(b):return len(b)==5 and all(type(x)==int for x in b) and 0<b[2]<=min(b[0],b[3])<=max(b[0],b[3])<=b[1]
def measure(r):
    a,p=r['advance'],r['post']
    assert all(valid(b) for b in a+p)
    if not r['complete_pre20'] or len(p)<5 or not a:return None
    cross,low,peak=a[0][3],a[0][2],a[-1][3]
    assert peak>cross
    C=[b[3] for b in p];L=[b[2] for b in p]
    q=[c<cross for c in C];count=sum(q)
    run=max((len(list(g)) for k,g in groupby(q) if k),default=0)
    depth=max(F(0),F(100*(cross-min(C)),cross))
    idepth=max(F(0),F(100*(cross-min(L)),cross))
    giveback=max(F(0),F(100*(peak-min(C)),peak-cross))
    assert bool(count)==r['context']['support_fail']
    # Two independent expressions per key to catch strict boundary/off-by-one errors.
    assert (depth>0)==(min(C)<cross)
    assert (depth>=2)==(100*min(C)<=98*cross)
    assert (depth>=5)==(100*min(C)<=95*cross)
    longest=0
    for i in range(len(q)):
        for j in range(i+1,len(q)+1):
            if all(q[i:j]):longest=max(longest,j-i)
    assert run==longest and count==len([c for c in C if c<cross])
    return dict(depth=depth,idepth=idepth,count=count,run=run,last_below=q[-1],break_low=min(C)<low,
                touch_only=not count and min(L)<cross,giveback=giveback)
def group_labels(m):
    if m is None:return {}
    d=m['depth'];n=m['count'];r=m['run'];g=m['giveback']
    return dict(depth='0' if d==0 else '0–<2' if d<2 else '2–<5' if d<5 else '>=5',
                duration='0' if not n else '1' if n==1 else 'multiple_nonconsecutive' if r==1 else 'consecutive_2+',
                recovery='none' if not n else 'unrecovered' if m['last_below'] else 'recovered',
                level='breakout_low_broken' if m['break_low'] else 'breakout_close_only' if n else 'intraday_only' if m['touch_only'] else 'unbroken',
                giveback='<50' if g<50 else '50–<100' if g<100 else '>=100')
def flags(r,m):
    if r['context']['repeat'] is False:return {k:False for k in RULES}
    if r['context']['repeat'] is not True or m is None:return {k:None for k in RULES}
    return dict(ANY_CLOSE=m['count']>0,DEPTH2=m['depth']>=2,DEPTH5=m['depth']>=5,
                CONSEC2=m['run']>=2,UNRECOVERED=m['last_below'],BREAK_LOW=m['break_low'],
                CONSEC2_UNRECOVERED=m['run']>=2 and m['last_below'])
def summary(rows):
    z=[x['out']['20'] for x in rows if '20' in x['out']]
    rs=[x['ret'] for x in z];f=[x['mfe'] for x in z];a=[x['mae'] for x in z]
    n=len(z);tail=sum(x<=-20 for x in a);pos=sum(x>0 for x in rs);high=sum(x>=20 for x in f)
    return dict(n=n,observed=len(rows),stocks=len({x['code'] for x in rows if '20' in x['out']}),positive=pos,mfe20=high,mae20=tail,mae_rate=tail/n if n else None,mean=math.fsum(rs)/n if n else None,median=statistics.median(rs) if n else None,max_mfe=max(f) if n else None)
def section(rows):
    b=summary(rows);rules={}
    for k in RULES:
        ex=summary([r for r in rows if r['_flags'][k] is True])
        un=summary([r for r in rows if r['_flags'][k] is None])
        keep=summary([r for r in rows if r['_flags'][k] is not True])
        frac=lambda n,d:n/d if d else None
        rel=1-keep['mae_rate']/b['mae_rate'] if b['mae_rate'] and keep['mae_rate'] is not None else None
        metrics=[frac(keep['positive'],b['positive']),frac(keep['mfe20'],b['mfe20']),frac(ex['mae20'],b['mae20']),rel]
        assert ex['n']+keep['n']==b['n'] and ex['mae20']+keep['mae20']==b['mae20']
        rules[k]=dict(excluded=ex,unknown=un,retained=keep,positive_preserved=metrics[0],mfe20_preserved=metrics[1],tail_removed=metrics[2],risk_reduction=rel,pass_targets=all(v is not None and v>=t for v,t in zip(metrics,[.9,.9,.2,.1])))
    return dict(base=b,rules=rules)
def details(rows):
    d=defaultdict(lambda:defaultdict(list))
    for r in rows:
        if not r['_labels']:d['unknown']['unknown'].append(r)
        for k,v in r['_labels'].items():d[k][v].append(r)
    return {k:{x:summary(y) for x,y in v.items()} for k,v in d.items()}
def run(data,agg):
    out={}
    for key,rows in data.items():
        assert len(rows)==len({(r['code'],r['day']) for r in rows})
        ix={x:i for i,x in enumerate(agg['calendar'][key])}
        for r in rows:
            r['_m']=measure(r);r['_labels']=group_labels(r['_m']);r['_flags']=flags(r,r['_m'])
            assert r['_flags']['ANY_CLOSE'] is r['rules']['R_SUPPORT']
            assert 0<=len(r['post'])<=20
        prior=[r for r in rows if r['prior']]
        repeat=[r for r in prior if r['context']['repeat'] is True]
        nonrepeat=[r for r in prior if r['context']['repeat'] is False]
        narrow=[r for r in prior if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS']
        d=dict(all=section(rows),prior=section(prior),down224=section([r for r in prior if r['trend']=='DOWN224']),narrow=section(narrow),without_prior=section([r for r in rows if not r['prior']]),
               repeat_details=details(repeat),nonrepeat_details=details(nonrepeat),narrow_details=details([r for r in narrow if r['context']['repeat'] is True]))
        strata=defaultdict(list);last={}
        for r in sorted(prior,key=lambda r:(r['day'],r['code'])):
            n=len(r['post']);age='LT5' if n<5 else '5_9' if n<10 else '10_14' if n<15 else '15_20'
            for k in ['year_'+r['day'][:4],'market_'+r['market_dir'],'age_'+age,'full_post' if ix[r['day']]-ix[r['peak_day']]-1<=20 else 'truncated_post']:
                strata[k].append(r)
            if ix[r['day']]-last.get(r['code'],-1000)>20:
                strata['nonoverlap'].append(r);last[r['code']]=ix[r['day']]
        d['strata']={k:section(v) for k,v in strata.items()};out[key]=d
        # prior exact aggregate parity for baseline and existing rule.
        for k,old in [('prior','prior_held'),('down224','down224'),('narrow','narrow')]:
            oldbase=agg[key][old]['base'];b=d[k]['base']
            for f in ('n','mfe20','mae20'):assert b[f]==oldbase[f],(key,k,f)
            assert b['positive']==oldbase['win']
            oldrule=agg[key][old]['rules']['R_SUPPORT'];r=d[k]['rules']['ANY_CLOSE']
            for k0,k1 in [('excluded','high'),('retained','retained'),('unknown','unknown')]:
                for f in ('n','mfe20','mae20'):assert r[k0][f]==oldrule[k1][f]
        print(key,len(rows),'baseline and R_SUPPORT parity passed')
    return out
def tests():
    def bar(c,l):return [c,max(c,l),min(c,l),c,100]
    r=dict(advance=[bar(100,96),bar(120,120)],post=[bar(99,96),bar(98,97),bar(103,95),bar(95,94),bar(100,99)],complete_pre20=True,context={'support_fail':True,'repeat':True})
    m=measure(r);assert m['depth']==5 and m['run']==2 and m['count']==3 and not m['last_below'] and m['break_low']
    assert group_labels(m)['recovery']=='recovered';assert flags(r,m)['DEPTH5']
    r['post']=[bar(100,95)]*5;r['context']['support_fail']=False
    m=measure(r);assert m['touch_only'] and m['depth']==0 and not m['break_low']
    assert group_labels(m)['level']=='intraday_only'
    r['complete_pre20']=False;assert measure(r) is None
    print('synthetic boundaries PASS')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--artifact',type=Path,required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args();tests()
    data=load(a.artifact/'cases.dec.json',HASH);agg=load(a.artifact/'aggregate.json',AGG_HASH)
    assert [len(data[k]) for k in ['historical','reference']]==[4051,3278]
    a.out.write_text(json.dumps(run(data,agg),ensure_ascii=False,indent=2,allow_nan=False)+'\n')
