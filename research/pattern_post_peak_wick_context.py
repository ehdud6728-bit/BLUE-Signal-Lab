"""RESEARCH_ONLY. Frozen 7329 wave replay with recorded amount, support and contraction.
No production I/O except existing read-only archive loaders. Signal candle not used in context.
"""
import argparse,json,math,statistics as st
from pathlib import Path
from collections import defaultdict,Counter
from fractions import Fraction
import numpy as np
import pattern_watermelon_video_temporal_structure as hist
import pattern_watermelon_video_sequence as v
import pattern_performance_watermelon_support_context as base
from pattern_watermelon_pullback_entry import need
from pattern_repeated_long_wick import flags,mixed,summary,compare

RULES=('REPEAT','R_AMOUNT','R_SUPPORT','R_NONCONTRACT','R_AMOUNT_SUPPORT','R_AMOUNT_WEAK','R_WICK_AMOUNT')
def valid_bar(b):
    return len(b)==5 and all(type(i) is int for i in b) and 0<b[2]<=min(b[0],b[3])<=max(b[0],b[3])<=b[1]
def median_ratio(x,y):
    if not x or not y:return None
    a,b=st.median(x),st.median(y)
    return a/b if b>0 else None
def amounts(b):return [x[4] for x in b] if b and all(x[4]>0 for x in b) else []
def ratio_ge(x):return None if x is None else x>=1
def and3(*x):return False if False in x else None if None in x else True
def or3(*x):return True if True in x else None if None in x else False
def compute(adv,post,pre_complete):
    need(all(valid_bar(b) for b in adv+post),'INPUT_BAR')
    if not pre_complete or len(post)<5:
        return dict(n=len(post),repeat=None,up=None,down=None,count=None,amount_ratio=None,wick_amount_ratio=None,body_ratio=None,range_ratio=None,support_fail=None,advance_n=len(adv))
    f=flags([b[:4] for b in post]);r=mixed(f,phase=True)
    u=sum(bool(x&1) for x in f);d=sum(bool(x&2) for x in f);cnt=sum(bool(x) for x in f)
    pa=amounts(post);aa=amounts(adv) if len(adv)>=3 else []
    mr=median_ratio(pa,aa)
    wa=median_ratio([a for x,a in zip(f,pa) if x],[a for x,a in zip(f,pa) if not x]) if pa and cnt>=2 and len(post)-cnt>=2 else None
    br=median_ratio([Fraction(abs(b[3]-b[0]),b[0]) for b in post],[Fraction(abs(b[3]-b[0]),b[0]) for b in adv]) if len(adv)>=3 else None
    rr=median_ratio([Fraction(b[1]-b[2],b[0]) for b in post],[Fraction(b[1]-b[2],b[0]) for b in adv]) if len(adv)>=3 else None
    return dict(n=len(post),repeat=r,up=u,down=d,count=cnt,amount_ratio=float(mr) if mr is not None else None,
        wick_amount_ratio=float(wa) if wa is not None else None,body_ratio=float(br) if br is not None else None,
        range_ratio=float(rr) if rr is not None else None,support_fail=any(b[3]<adv[0][3] for b in post) if adv else None,advance_n=len(adv))
def rules(m):
    r=m['repeat'];a=ratio_ge(m['amount_ratio']);s=m['support_fail'];b=and3(ratio_ge(m['body_ratio']),ratio_ge(m['range_ratio']));w=ratio_ge(m['wick_amount_ratio'])
    return dict(REPEAT=r,R_AMOUNT=and3(r,a),R_SUPPORT=and3(r,s),R_NONCONTRACT=and3(r,b),
                R_AMOUNT_SUPPORT=and3(r,a,s),R_AMOUNT_WEAK=and3(r,a,or3(s,b)),R_WICK_AMOUNT=and3(r,w))
def phase(n):return 'LT5' if n<5 else '5_9' if n<10 else '10_14' if n<15 else '15_20'
def field_state(x):return 'UNKNOWN' if x is None else 'GE1' if x>=1 else 'LT1'
def scan(a,cal,idx,start):
    frame,seg=hist.segment(a,cal);ci={d:i for i,d in enumerate(cal)};rows=[]
    for _,g in frame.groupby('seg',sort=False):
        if len(g)<225:continue
        g=g.reset_index(drop=True);f=base.features(g)
        o,h,l,c,amt=[g[k].to_numpy(float) for k in ('open','high','low','close','amount')]
        dates=g.date.to_numpy();markets=g.market.to_numpy();bl=f['blue']
        laston=np.maximum.accumulate(np.where(f['on'],np.arange(len(g)),-1))
        for i,a in v.contacts(c,h,l,bl,f['cross']):
            if i<224 or dates[i]<start or c[i]<bl[i]:continue
            last=int(laston[i-1] if f['on'][i] else laston[i]);cl,p=v.seq_class(f,c,a,i,last)
            if cl is None:continue
            need(a==v.ref_contact(c,h,l,bl,f['cross'],i),'CONTACT_REFERENCE')
            m=markets[i];q=i
            while q>max(0,i-20) and markets[q-1]==m:q-=1
            x=max(p+1,q);complete=i-q==20
            def bars(lo,hi):
                z=[[int(b) for b in t] for t in zip(o[lo:hi],h[lo:hi],l[lo:hi],c[lo:hi],amt[lo:hi])]
                need(all(all(float(a)==b for a,b in zip(raw,canon)) for raw,canon in zip(zip(o[lo:hi],h[lo:hi],l[lo:hi],c[lo:hi],amt[lo:hi]),z)),'INTEGER_PRICE_AMOUNT')
                return z
            # Advance context unavailable across market change; do not silently mix it.
            ad=bars(a,p+1) if np.all(markets[a:i+1]==m) else []
            post=bars(x,i);context=compute(ad,post,complete)
            end=i+1
            while end<len(g) and end<=i+20 and markets[end]==m:end+=1
            out=v.outcomes(o[:end],h[:end],l[:end],c[:end],i);day=str(dates[i]);j=ci[day]
            rows.append(dict(code=str(g.code.iloc[0]),day=day,market=str(m),market_dir='DOWN' if idx[m][day]<idx[m][cal[j-1]] else 'NOT_DOWN',
                prior=cl.startswith('WAVE_PRIOR_UPPER'),water=cl,trend=str(f['trend'][i]),duration=str(f['duration'][i]),cross_day=str(dates[a]),peak_day=str(dates[p]),out=out,
                complete_pre20=complete,advance=ad,post=post,context=context,rules=rules(context)))
    need(len({(r['code'],r['day']) for r in rows})==len(rows),'DUPLICATE')
    return rows,seg
def section(rows):
    b=summary(rows,'20');r={k:compare(rows,'20',b,k) for k in RULES}
    return dict(base=b,rules=r)
def group(rows,key):
    d=defaultdict(list)
    for r in rows:d[key(r)].append(r)
    return {k:summary(v,'20') for k,v in sorted(d.items())}
def report(rows,cal):
    prior=[r for r in rows if r['prior']];other=[r for r in rows if not r['prior']]
    d={'all':section(rows),'prior_held':section(prior),'without_prior':section(other),
       'down224':section([r for r in prior if r['trend']=='DOWN224']),
       'narrow':section([r for r in prior if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS'])}
    masks=defaultdict(list);last={};ix={d:i for i,d in enumerate(cal)}
    for r in sorted(prior,key=lambda r:(r['day'],r['code'])):
        for k in ('year_'+r['day'][:4],'market_'+r['market_dir'],'age_'+phase(r['context']['n'])):masks[k].append(r)
        if ix[r['day']]-last.get(r['code'],-999)>20:masks['nonoverlap'].append(r);last[r['code']]=ix[r['day']]
    d['strata']={k:section(z) for k,z in sorted(masks.items())}
    repeat=[r for r in prior if r['context']['repeat'] is True]
    d['repeat_context']={k:group(repeat,lambda r,k=k:field_state(r['context'][k])) for k in ('amount_ratio','wick_amount_ratio','body_ratio','range_ratio')}
    d['repeat_context']['support_fail']=group(repeat,lambda r:str(r['context']['support_fail']))
    d['repeat_context']['amount_support']=group(repeat,lambda r:field_state(r['context']['amount_ratio'])+'|'+str(r['context']['support_fail']))
    return d
def tests():
    u=[100,112,100,102,200];d=[100,102,88,102,200];b=[100,112,88,102,200];s=[100,105,100,105,50]
    a=[[100,106,99,105,100]]*3;p=[u,d,b,s,s]
    r=compute(a,p,True);assert r['repeat'] and r['count']==3 and r['up']==2 and r['down']==2 and r['amount_ratio']==2 and r['wick_amount_ratio']==4
    assert r['support_fail'] and rules(r)['R_AMOUNT_SUPPORT']
    assert compute(a,p[:4],True)['repeat'] is None and compute(a,p,False)['repeat'] is None
    x=compute(a,[v[:4]+[0] for v in p],True);assert x['repeat'] and x['amount_ratio'] is None and rules(x)['R_AMOUNT'] is None
    assert not compute(a,[u]*5,True)['repeat']
    assert and3(False,None) is False and and3(True,None) is None and or3(False,None) is None
    print('POST_PEAK_WICK_CONTEXT_SYNTHETIC_PASS')
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--test',action='store_true');ap.add_argument('--out',type=Path);ap.add_argument('--key',type=Path);a=ap.parse_args();tests()
    if a.test:return
    idx=hist.get_index();cal=list(idx['KOSPI']);need(cal==list(idx['KOSDAQ']),'INDEX_CALENDAR')
    old,manifest=hist.read_old_archive();oldcal=[d for d in cal if d<='2024-12-31'];daily=hist.independent_daily(old,oldcal)
    ref,hashes=base.archive();need(len(ref)==1839800 and manifest['2024']['sha256']==hashes['2024'],'REFERENCE_ARCHIVE_PARITY')
    refcal=[d for d in cal if d>='2024-01-01']
    z,rs=scan(ref,refcal,idx,'2025-01-01');del ref
    h,hs=scan(old,oldcal,idx,'2022-01-01');del old
    for rows,n,obs,mature,repeat in ((h,4051,2132,2067,356),(z,3278,1971,1934,344)):
        p=[r for r in rows if r['prior']];need(len(rows)==n and len(p)==obs and sum('20' in r['out'] for r in p)==mature,'FROZEN_COHORT')
        need(sum('20' in r['out'] and r['context']['repeat'] is True for r in p)==repeat,'POST_PEAK_PARITY')
    out=dict(status='RESEARCH_ONLY',authority='NO_PROMOTION',calendar=dict(historical=oldcal,reference=refcal),manifest=manifest,reference_hashes=hashes,
        independent_daily=daily,segmentation=dict(historical=hs,reference=rs),historical=report(h,oldcal),reference=report(z,refcal))
    a.out.mkdir(parents=True,exist_ok=True);out['key_fingerprint']=v.seal(a.out/'cases.sealed.json',dict(historical=h,reference=z),a.key.read_bytes())
    (a.out/'aggregate.json').write_text(json.dumps(base.clean(out),indent=2,sort_keys=True,allow_nan=False)+'\n')
    print('POST_PEAK_WICK_CONTEXT_COMPLETE',len(h),len(z),flush=True)
if __name__=='__main__':main()
