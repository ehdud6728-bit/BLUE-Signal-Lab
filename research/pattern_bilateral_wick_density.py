"""RESEARCH ONLY. Bilateral long shadows repeated over historical candles.
Both shadows strictly longer than the real body; not a single lower-wick study.
Primary window: 20 fully completed bars BEFORE the signal; 10/40 sensitivity.
No production search, score, ranking, stop, database modification or orders.
"""
import argparse,json,math,hashlib
from collections import Counter
from datetime import date,timedelta
from pathlib import Path
from statistics import median
import numpy as np
import pattern_watermelon_video_sequence as v
import pattern_watermelon_video_temporal_structure as hist
import pattern_performance_watermelon_support_context as base
from pattern_watermelon_pullback_entry import need
from pattern_performance_env20_risk_value import extract as extract118
from pattern_performance_env20_amount20_downside import load_index,summary as summary118
from pattern_performance_env20_trend import chart
from pattern_performance_short_execution import contiguous

SNAPSHOT_SHA='02adc26b48fae6e134cf613e602c91ba1c4dbd7eea2af5dce581c49634776242'
WINDOWS=(10,20,40)
def candle(b):
    o,h,l,c=map(float,b);need(all(math.isfinite(x) and x>0 for x in (o,h,l,c)) and l<=min(o,c)<=max(o,c)<=h,'BAR_INVALID')
    body=abs(c-o);upper=h-max(o,c);lower=min(o,c)-l;span=h-l
    both=span>0 and upper>body and lower>body
    # Independently equivalent inequalities, integer price units for archived bars.
    oi,hi,li,ci=(int(x) for x in (o,h,l,c));need((oi,hi,li,ci)==(o,h,l,c),'NONINTEGER_OHLC')
    lowbody=min(oi,ci);highbody=max(oi,ci)
    reference=hi>2*highbody-lowbody and li<2*lowbody-highbody
    need(both==reference,'BILATERAL_REFERENCE')
    return body,upper,lower,span,both

def window(bars,n):
    if len(bars)<n:return None
    a=[candle(b) for b in bars[-n:]]
    flags=[z[4] for z in a];span=[z[3] for z in a];positive=[s for s in span if s>0]
    # Median intraday span, not an ATR stop. Nonzero median; do not count flat candles as long shadows.
    med=median(positive) if positive else None
    cnt=sum(flags);run=best=0
    for f in flags:
        run=run+1 if f else 0;best=max(best,run)
    doji=sum(z[4] and z[0]==0 for z in a)
    big=sum(z[4] and med is not None and z[3]>=med for z in a)
    return dict(n=n,count=cnt,density=cnt/n,non_doji=cnt-doji,doji=doji,
        longest_run=best,adjacent_pairs=sum(x and y for x,y in zip(flags,flags[1:])),
        magnitude_count=big,median_nonzero_span=med,flat=sum(s==0 for s in span),
        median_body_fraction=median([z[0]/z[3] for z in a if z[3]>0]) if positive else None)

def features(pre,signal):
    return {'pre'+str(n):window(pre,n) for n in WINDOWS}|{'incl20':window(pre+[signal],20)}

def band(w,field='count'):
    if w is None:return 'UNKNOWN'
    x=w[field];n=w['n']
    return 'NONE' if x==0 else 'LT25' if 4*x<n else '25_49' if 2*x<n else 'GE50'

def run_band(w):
    return 'UNKNOWN' if w is None else 'NONE' if not w['count'] else 'ISOLATED' if w['longest_run']==1 else 'REPEATED'

def rules():
    # Descriptive pre-registered quarter/majority windows, not a fitted threshold.
    def density(r,k,threshold,field='count'):
        w=r['wick'][k];return w is not None and w[field]>=threshold*w['n']
    def repeated(r):
        w=r['wick']['pre20'];return w is not None and w['longest_run']>=2
    return {'PRE20_GE25':lambda r:density(r,'pre20',.25),'PRE20_GE50':lambda r:density(r,'pre20',.5),
            'PRE20_MAGNITUDE_GE25':lambda r:density(r,'pre20',.25,'magnitude_count'),'PRE20_RUN_GE2':repeated}

def groups(rows,fn,summarize):
    return {k:summarize([x for x in rows if fn(x)==k]) for k in sorted({fn(x) for x in rows})}
def policy(rows,fn,summarize):
    a=[r for r in rows if fn(r)];b=[r for r in rows if not fn(r)]
    return dict(excluded=summarize(a),retained=summarize(b))

def outcome_groups(rows,h):
    # D1-open path outcomes, independently of D0 historical publication.
    z=[r for r in rows if h in r['out']]
    return {'WIN':[r for r in z if r['out'][h]['ret']>0],
        'LOSS':[r for r in z if r['out'][h]['ret']<=0],
        'MFE20':[r for r in z if r['out'][h]['mfe']>=20],
        'MAE20':[r for r in z if r['out'][h]['mae']<=-20]}

def distributions(rows,h):
    d={}
    for key,z in outcome_groups(rows,h).items():
        w=[r['wick']['pre20'] for r in z if r['wick']['pre20'] is not None]
        d[key]=dict(events=len(z),known=len(w),mean_density=sum(x['density'] for x in w)/len(w) if w else None,
                    median_density=median(x['density'] for x in w) if w else None,
                    median_magnitude=median(x['magnitude_count']/20 for x in w) if w else None,
                    median_max_run=median(x['longest_run'] for x in w) if w else None)
    return d

def dims():
    d={k:lambda r,k=k:band(r['wick'][k]) for k in ('pre10','pre20','pre40','incl20')}
    d.update({'pre20_magnitude':lambda r:band(r['wick']['pre20'],'magnitude_count'),
              'pre20_non_doji':lambda r:band(r['wick']['pre20'],'non_doji'),
              'pre20_run':lambda r:run_band(r['wick']['pre20']),
              'pre20_old_chart':lambda r:band(r['wick']['pre20'])+'|'+str(r['chart_risk'])})
    return d

def report_water(rows,years,cal):
    result={};ix={d:i for i,d in enumerate(cal)}
    for y in ('ALL',*years):
        a=[r for r in rows if y=='ALL' or r['day'].startswith(y)];p=[r for r in a if r['prior']]
        cohorts={'ALL_WAVE_HELD':a,'PRIOR_HELD':p,'WITHOUT_PRIOR_HELD':[r for r in a if not r['prior']],
                 'DOWN224':[r for r in p if r['trend']=='DOWN224'],
                 'NARROW':[r for r in p if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS']}
        result[y]={}
        for co,z in cohorts.items():
            d=dict(base=v.summarize(z),groups={k:groups(z,fn,v.summarize) for k,fn in dims().items()},
                   policies={k:policy(z,fn,v.summarize) for k,fn in rules().items()},distributions=distributions(z,'20'))
            if y=='ALL':
                # Calendar-based fixed non-overlap sensitivity; no outcome selection.
                dd=[];last={}
                for r in sorted(z,key=lambda r:(r['day'],r['code'])):
                    j=ix[r['day']]
                    if j-last.get(r['code'],-100)>20:dd.append(r);last[r['code']]=j
                d['nonoverlap']=dict(base=v.summarize(dd),primary=groups(dd,dims()['pre20'],v.summarize))
                d['market']={m:groups([r for r in z if r['market_dir']==m],dims()['pre20'],v.summarize) for m in ('DOWN','NOT_DOWN')}
            result[y][co]=d
    return result

def scan_water(a,cal,idx,start):
    frame,seg=hist.segment(a,cal);rows=[];checks=Counter();ci={d:i for i,d in enumerate(cal)}
    for _,g in frame.groupby('seg',sort=False):
        if len(g)<225:continue
        g=g.reset_index(drop=True);f=base.features(g)
        o,h,l,c=[g[k].to_numpy(float) for k in ('open','high','low','close')]
        dates=g.date.to_numpy();markets=g.market.to_numpy();b=f['blue']
        laston=np.maximum.accumulate(np.where(f['on'],np.arange(len(g)),-1))
        for i,anchor in v.contacts(c,h,l,b,f['cross']):
            if i<224 or dates[i]<start or c[i]<b[i]:continue
            last=int(laston[i-1] if f['on'][i] else laston[i]);cl,p=v.seq_class(f,c,anchor,i,last)
            if cl is None:continue
            need(anchor==v.ref_contact(c,h,l,b,f['cross'],i),'CONTACT_REFERENCE')
            m=markets[i];q=i
            while q>max(0,i-40) and markets[q-1]==m:q-=1
            bars=[[int(x) for x in z] for z in zip(o[q:i+1],h[q:i+1],l[q:i+1],c[q:i+1])]
            # Source already integer-checked at ingestion; do not silently truncate.
            need(all(all(float(a)==b for a,b in zip(raw,canon)) for raw,canon in zip(zip(o[q:i+1],h[q:i+1],l[q:i+1],c[q:i+1]),bars)),'RAW_PRICE_INTEGRITY')
            pre=bars[:-1];w=features(pre,bars[-1])
            # Existing rough chart feature (D0-inclusive, 40 bars) remains separate.
            ch=None
            if len(bars)>=40:
                def old(z):
                    cc=[b[3] for b in z];path=sum(abs(y-x) for x,y in zip(cc,cc[1:]))
                    return abs(cc[-1]-cc[0])/path if path else 0,sum((b[1]-b[2])/b[3] for b in z)/len(z)
                e,r=old(bars[-20:]);_,r0=old(bars[-40:-20]);ch=e<.25 and r/r0>1.2 if r0 else None
            end=i+1
            while end<len(g) and end<=i+20 and markets[end]==m:end+=1
            out=v.outcomes(o[:end],h[:end],l[:end],c[:end],i);day=str(dates[i]);k=ci[day]
            rows.append(dict(code=str(g.code.iloc[0]),day=day,market=str(m),market_dir='DOWN' if idx[m][day]<idx[m][cal[k-1]] else 'NOT_DOWN',
                prior=cl.startswith('WAVE_PRIOR_UPPER'),water=cl,trend=str(f['trend'][i]),duration=str(f['duration'][i]),
                cross_day=str(dates[anchor]),peak_day=str(dates[p]),out=out,chart_risk=ch,wick=w,bars=bars))
            checks['event_contact']+=1
            checks['bar_reference']+=len(pre)+1
    need(len({(r['code'],r['day']) for r in rows})==len(rows),'DUPLICATES')
    return rows,seg,dict(checks)

def env118(source_raw,snapshot_raw):
    sha=lambda b:hashlib.sha256(b).hexdigest()
    need(sha(snapshot_raw)==SNAPSHOT_SHA,'FROZEN_SNAPSHOT_HASH')
    source,snapshot=json.loads(source_raw),json.loads(snapshot_raw)
    ix=load_index((date.fromisoformat(snapshot['window_start'])-timedelta(days=100)).isoformat(),snapshot['asof'])
    cal=list(ix['KOSPI']);need(cal==list(ix['KOSDAQ'])==sorted(set(cal)),'INDEX_CALENDAR')
    def subset(start,end):return {m:{d:v for d,v in z.items() if start<=d<=end} for m,z in ix.items()}
    old,bl,bundle,ih=extract118(source,snapshot,index_loader=subset)
    need(len(old)==118 and len({x['code'] for x in old})==104,'FROZEN_118')
    p={(r['code'],r['day']):r['path'] for g in bundle['groups'] for r in g['rows']}
    bars={(b['day'],b['code']):b for b in source['bars']}
    need(len(bars)==len(source['bars']),'SOURCE_DUPLICATES')
    ci={d:i for i,d in enumerate(cal)};rows=[]
    def tup(b):return [b[k] for k in ('open','high','low','close')]
    for r in old:
        key=r['code'],r['day'];i=ci[r['day']];h=[bars.get((d,r['code'])) for d in cal[max(0,i-40):i+1]]
        # Latest contiguous valid same-market suffix: missing days are not invented.
        q=[]
        for k in range(len(h)-1,-1,-1):
            b=h[k]
            if not contiguous([b]+q,r['market']):break
            q.insert(0,b)
        need(q and q[-1]['day']==r['day'],'SIGNAL_PRICE')
        pre=list(map(tup,q[:-1]));signal=tup(q[-1]);w=features(pre,signal)
        c=chart(h) if len(h)==41 and all(h) else {}
        cr=None if c.get('efficiency20') is None or c.get('range_ratio') is None else c['efficiency20']<.25 and c['range_ratio']>1.2
        mr=None if r['index_pre5'] is None else r['index_pre5']>=3
        f=True if cr is True or mr is True else False if cr is False and mr is False else None
        path=p[key];o,hh,l,cc=[np.array([b[k] for b in path],float) for k in ('open','high','low','close')]
        out=v.outcomes(o,hh,l,cc,0);need('5' in out,'D5_PATH')
        rows.append(dict(code=r['code'],day=r['day'],market=r['market'],ret=r['ret'],mae=r['mae'],mfe=r['mfe'],
                         chart_risk=cr,market_risk=mr,f_risk=f,wick=w,out=out,bars=pre+[signal]))
    need((len(rows),sum(r['ret']>0 for r in rows),sum(r['ret']<=-10 for r in rows),sum(r['ret']<=-20 for r in rows))==(118,94,12,2),'PUBLISHED_PARITY')
    f=[r for r in rows if r['f_risk'] is True]
    need((len(f),sum(r['ret']>0 for r in f),sum(r['ret']<=-10 for r in f),sum(r['ret']<=-20 for r in f))==(17,7,7,2),'F_REFERENCE')
    sm=lambda z:dict(d0=summary118(z),d1=v.summarize(z))
    rr=rules();rr['F_EXISTING']=lambda r:r['f_risk'] is True
    rr.update({'F_OR_PRE20_GE25':lambda r:r['f_risk'] is True or rules()['PRE20_GE25'](r),
               'F_OR_PRE20_MAGNITUDE_GE25':lambda r:r['f_risk'] is True or rules()['PRE20_MAGNITUDE_GE25'](r)})
    result=dict(status='RESEARCH_ONLY',authority='NO_PROMOTION',base=sm(rows),published=bl,
        groups={k:groups(rows,fn,sm) for k,fn in dims().items()},policies={k:policy(rows,fn,sm) for k,fn in rr.items()},
        distributions=distributions(rows,'5'),source_sha256=sha(source_raw),snapshot_sha256=sha(snapshot_raw),index_sha256=ih,
        coverage={k:sum(r['wick'][k] is not None for r in rows) for k in ('pre10','pre20','pre40','incl20')},
        f_unknown=sum(r['f_risk'] is None for r in rows),calendar=cal,
        limits=['Frozen historical same cohort. D0 historical published close return vs D1-open modeled net separate. Missing windows unknown; simulated exclusions retain unknown. No lower-wick-only test.'])
    return result,rows

def tests():
    long=[100,115,86,102];short=[100,105,99,104];doji=[100,110,90,100];flat=[100,100,100,100];one=[100,102,80,101]
    assert candle(long)[4] and candle(doji)[4] and not candle(short)[4] and not candle(flat)[4] and not candle(one)[4]
    assert not candle([100,104,98,102])[4] # equal shadows do not qualify
    a=[long,long,short,doji,flat,one,short,short,short,short]
    z=window(a,10);assert z['count']==3 and z['longest_run']==2 and z['adjacent_pairs']==1 and z['doji']==1 and z['non_doji']==2 and z['flat']==1,z
    assert window(a,20) is None and band(z)=='25_49'
    pre=a+a;f=features(pre,short);g=features(pre,long)
    assert f['pre20']==g['pre20'] and f['incl20']!=g['incl20']
    assert features([],short)['pre20'] is None
    print('BILATERAL_WICK_SYNTHETIC_PASS')

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--test',action='store_true');ap.add_argument('--lane',choices=('water','env118'));ap.add_argument('--source',type=Path);ap.add_argument('--snapshot',type=Path);ap.add_argument('--out',type=Path);ap.add_argument('--key',type=Path);a=ap.parse_args()
    tests()
    if a.test:return
    need(a.out is not None and a.key is not None and a.lane is not None,'CLI')
    if a.lane=='env118':
        result,rows=env118(a.source.read_bytes(),a.snapshot.read_bytes());payload={'env118':rows}
    else:
        idx=hist.get_index();cal=list(idx['KOSPI']);need(cal==list(idx['KOSDAQ']),'INDEX_CALENDAR')
        old,manifest=hist.read_old_archive();oldcal=[x for x in cal if x<='2024-12-31'];daily=hist.independent_daily(old,oldcal)
        ref,hashes=base.archive();need(len(ref)==1839800 and manifest['2024']['sha256']==hashes['2024'],'REFERENCE_ARCHIVE_PARITY')
        refcal=[x for x in cal if x>='2024-01-01']
        r,rs,rc=scan_water(ref,refcal,idx,'2025-01-01');del ref
        h,hs,hc=scan_water(old,oldcal,idx,'2022-01-01');del old
        for z,n,obs,mature in ((h,4051,2132,2067),(r,3278,1971,1934)):
            p=[x for x in z if x['prior']]
            need(len(z)==n and len(p)==obs and sum('20' in x['out'] for x in p)==mature,'FROZEN_WATER_COHORT')
        result=dict(status='RESEARCH_ONLY',authority='NO_PROMOTION',historical=report_water(h,['2022','2023','2024'],oldcal),reference=report_water(r,['2025','2026'],refcal),
                    manifest=manifest,reference_hashes=hashes,independent_daily=daily,segmentation=dict(historical=hs,reference=rs),
                    checks=dict(historical=hc,reference=rc),calendar=dict(historical=oldcal,reference=refcal),
                    calendar_sha256=base.sha(json.dumps(idx,sort_keys=True).encode()),
                    limits=['Archived raw daily bars; incomplete corporate action verification; historical replay not prospective OOS.',
                            'Two-sided wick > body, not lower-wick-only. Pre20 primary excluding D0; pre10/40 and inclined20 sensitivity.',
                            'No arbitrary optimized cutoff. Fixed quarter/half/run2 for descriptive comparisons; missing retained.',
                            'D1 open to D3/5/10/20 close net 0.3pp; gross MFE/MAE; no stop rules.'])
        payload=dict(historical=h,reference=r)
    a.out.mkdir(parents=True,exist_ok=True);result['key_fingerprint']=v.seal(a.out/'cases.sealed.json',payload,a.key.read_bytes())
    (a.out/'aggregate.json').write_text(json.dumps(base.clean(result),indent=2,sort_keys=True,allow_nan=False)+'\n')
    print('BILATERAL_WICK_DONE',a.lane,flush=True)
if __name__=='__main__':main()
