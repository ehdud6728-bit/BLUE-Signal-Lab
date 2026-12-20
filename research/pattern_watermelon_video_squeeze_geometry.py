"""RESEARCH ONLY: video-inspired price geometry before the blue crossover.
No gate tuning, no stop policy, no production imports changed.
Frozen: 60-session primary; 7/30 (video examples), 120 sensitivity; 1 ATR floor tolerance.
All metrics use the bars through anchor-1, never the entry or outcome interval.
"""
import argparse, json
from collections import Counter
from pathlib import Path
import numpy as np
import pandas as pd
import pattern_watermelon_video_temporal_structure as hist
import pattern_watermelon_video_sequence as v
import pattern_performance_watermelon_support_context as base
from pattern_watermelon_pullback_entry import need

def pivots(x,step):
    """Confirmed directional changes, in price order; unfinished end excluded."""
    low=high=0;direction=0;out=[]
    for i in range(1,len(x)):
        if direction==0:
            if x[i]<x[low]:low=i
            if x[i]>x[high]:high=i
            if x[i]-x[low]>=step:
                out.append((low,'L',float(x[low])));direction=1;high=i
            elif x[high]-x[i]>=step:
                out.append((high,'H',float(x[high])));direction=-1;low=i
        elif direction==1:
            if x[i]>x[high]:high=i
            elif x[high]-x[i]>=step:
                out.append((high,'H',float(x[high])));direction=-1;low=i
        else:
            if x[i]<x[low]:low=i
            elif x[i]-x[low]>=step:
                out.append((low,'L',float(x[low])));direction=1;high=i
    return out

def rises(p):
    return [b[2]-a[2] for a,b in zip(p,p[1:]) if a[1]=='L' and b[1]=='H']

def geometry(o,h,l,c,anchor,n):
    if anchor<n+1:return dict(shape='INSUFFICIENT',wave='INSUFFICIENT')
    a=anchor-n
    hh,ll,cc=np.log(h[a:anchor]),np.log(l[a:anchor]),np.log(c[a:anchor])
    pc=np.log(c[a-1:anchor-1]);tr=np.maximum(hh-ll,np.maximum(abs(hh-pc),abs(ll-pc)))
    atr=float(np.median(tr))
    if not np.isfinite(atr) or atr<=0:return dict(shape='INSUFFICIENT',wave='INSUFFICIENT')
    # Three nonoverlapping equal blocks, each close-independent high/low.
    highs=np.array([x.max() for x in np.array_split(hh,3)]);lows=np.array([x.min() for x in np.array_split(ll,3)])
    widths=highs-lows
    shrink=bool(widths[2]<widths[0] and widths[2]<widths[1])
    lower_high=bool(highs[0]>highs[1]>highs[2])
    floor=bool(min(lows[1:])>=lows[0]-atr and lows[2]>=lows[1]-atr)
    if shrink and lower_high and floor:shape='SUPPORTED_CONVERGENCE'
    elif shrink and lows[2]<lows[0]-atr:shape='FALLING_FLOOR_CONTRACTION'
    elif shrink:shape='OTHER_CONTRACTION'
    else:shape='NOT_CONTRACTING'
    p1,p2=pivots(cc,atr),pivots(cc,2*atr)
    r1,r2=rises(p1),rises(p2)
    # 1 ATR confirmed rebounds incl smaller oscillations; 2 ATR major waves.
    # A nested wave is counted only inside a confirmed major upward leg.
    major=[(a,b) for a,b in zip(p2,p2[1:]) if a[1]=='L' and b[1]=='H']
    nested=sum(1 for a,b in zip(p1,p1[1:]) if a[1]=='L' and b[1]=='H' and any(x[0]<=a[0]<b[0]<=y[0] for x,y in major) and b[2]-a[2]<2*atr)
    wave='REPEATED_MAJOR_WITH_NESTED' if len(r2)>=2 and nested>=1 else 'REPEATED_MAJOR' if len(r2)>=2 else 'FEW_MAJOR'
    # Absolute amount of confirmed upward movement, measured in ATR units.
    return dict(shape=shape,wave=wave,atr_log=atr,highs=highs.tolist(),lows=lows.tolist(),range_ratio=float(widths[2]/widths[0]) if widths[0]>0 else None,major_rallies=len(r2),small_rallies=sum(x<2*atr for x in r1),nested_rallies=nested,rally_energy_atr=float(sum(r1)/atr),floor_move_atr=float((lows[2]-lows[0])/atr),high_move_atr=float((highs[2]-highs[0])/atr),path_efficiency=hist.efficiency(cc))

def post_wave(h,l,c,anchor,peak,signal):
    """Known at signal close. Exclude signal bar from pullback shape.
    This is a block geometry proxy, not the presenter's exact drawn trendlines.
    The first-wave peak is the existing sequence classifier's peak.
    """
    n=signal-peak
    result=dict(bars=int(n),shape='INSUFFICIENT',floor='CLOSE_HOLDS_START' if c[signal]>=c[anchor] else 'CLOSE_BELOW_START',
                close_to_start=float(100*(c[signal]/c[anchor]-1)),
                low_to_start=float(100*(min(l[peak:signal+1])/c[anchor]-1)))
    if n<6:return result
    hh=np.log(h[peak:signal]);ll=np.log(l[peak:signal])
    hi=np.array([max(z) for z in np.array_split(hh,3)]);lo=np.array([min(z) for z in np.array_split(ll,3)])
    widths=hi-lo
    shrink=widths[2]<min(widths[:2]);downhi=hi[0]>hi[1]>hi[2];downlo=lo[0]>lo[1]>lo[2]
    if shrink and downhi and downlo:shape='DESCENDING_WEDGE'
    elif shrink and downhi and lo[2]>=lo[0]:shape='SUPPORTED_CONVERGENCE'
    elif shrink:shape='OTHER_CONTRACTION'
    elif lo[2]<lo[0]:shape='FALLING_NONCONTRACTION'
    else:shape='OTHER_NONCONTRACTION'
    result.update(shape=shape,highs=hi.tolist(),lows=lo.tolist(),last_block_high_reclaimed=bool(c[signal]>np.exp(hi[2])))
    return result

def resistance(c,upper,lower,i):
    if not np.isfinite(upper[i]) or not np.isfinite(lower[i]):return dict(cloud='INSUFFICIENT')
    p=c[i];u=upper[i];l=lower[i]
    return dict(cloud='ABOVE' if p>u else 'BELOW' if p<l else 'INSIDE',
                cloud_lower_distance=float(100*(l/p-1)),cloud_upper_distance=float(100*(u/p-1)))

def rainbow(c,anchor):
    # This is an explicitly named MA-spread proxy, NOT the proprietary rainbow.
    if anchor<244:return dict(state='INSUFFICIENT')
    def spread(k):
        x=[float(np.mean(c[k-n:k])) for n in (20,40,60,120,224)]
        return (max(x)-min(x))/float(c[k-1]),x
    now,ma=spread(anchor);prev,_=spread(anchor-20)
    return dict(state='NARROWING' if now<prev else 'NOT_NARROWING',spread=now,previous=prev,price_below_count=sum(c[anchor-1]<x for x in ma))

def scan(a,cal,idx,start):
    frame,seg=hist.segment(a,cal);rows=[];checks=Counter();ci={x:i for i,x in enumerate(cal)}
    for _,g in frame.groupby('seg',sort=False):
        if len(g)<225:continue
        g=g.reset_index(drop=True);f=base.features(g)
        c,o,h,l,vol=[g[k].to_numpy(float) for k in ('close','open','high','low','volume')]
        dates=g.date.to_numpy();market=g.market.to_numpy();b=f['blue']
        upper,lower=v.cloud(h,l);above=c>upper
        clcross=above&~np.r_[False,above[:-1]]&np.isfinite(np.r_[np.nan,upper[:-1]])
        lastcl=np.maximum.accumulate(np.where(clcross,np.arange(len(g)),-1))
        laston=np.maximum.accumulate(np.where(f['on'],np.arange(len(g)),-1))
        for i,anchor in v.contacts(c,h,l,b,f['cross']):
            if i<224 or dates[i]<start or c[i]<b[i]:continue
            last=int(laston[i-1] if f['on'][i] else laston[i]);cl,pk=v.seq_class(f,c,anchor,i,last)
            if cl is None or not cl.startswith('WAVE_PRIOR_UPPER'):continue
            need(anchor==v.ref_contact(c,h,l,b,f['cross'],i),'CONTACT_REFERENCE')
            need(np.allclose([upper[i],lower[i]],v.ref_cloud(h,l,i),rtol=0,atol=1e-9),'CLOUD_REFERENCE')
            checks['contact_cloud']+=1
            k=int(lastcl[i]);cloud='BEFORE_BLUE' if above[i] and k>=0 and k<anchor and np.all(above[k:i+1]) else 'OTHER'
            end=i+1
            while end<len(g) and end<=i+20 and market[end]==market[i]:end+=1
            out=v.outcomes(o[:end],h[:end],l[:end],c[:end],i)
            # Full arrays accepted for interface but geometry slices at anchor-1.
            q=geometry(o,h,l,c,anchor,60);q2=geometry(o,h,l,c,anchor,120);on=geometry(o,h,l,c,last,60)
            q7=geometry(o,h,l,c,anchor,7);q30=geometry(o,h,l,c,anchor,30)
            horizons=[(7,q7),(30,q30),(60,q),(120,q2)]
            support_horizon=max([n for n,z in horizons if z['shape']=='SUPPORTED_CONVERGENCE'],default=0)
            # Independent extrema and ATR reference on every available primary sample.
            if q['shape']!='INSUFFICIENT':
                a0=anchor-60
                for j in range(3):
                    z=a0+j*20
                    need(abs(q['highs'][j]-np.log(max(h[z:z+20])))<1e-12,'BLOCK_HIGH')
                    need(abs(q['lows'][j]-np.log(min(l[z:z+20])))<1e-12,'BLOCK_LOW')
                t=[max(np.log(h[t]/l[t]),abs(np.log(h[t]/c[t-1])),abs(np.log(l[t]/c[t-1]))) for t in range(a0,anchor)]
                need(abs(q['atr_log']-np.median(t))<1e-12,'ATR_REFERENCE');checks['geometry_reference']+=1
            day=dates[i];m=market[i];j=ci[day]
            rows.append(dict(code=str(g.code.iloc[0]),day=str(day),market=str(m),market_dir='DOWN' if idx[m][day]<idx[m][cal[j-1]] else 'NOT_DOWN',trend=str(f['trend'][i]),duration=str(f['duration'][i]),cross_day=str(dates[anchor]),onset_day=str(dates[last]),wave_gain=float(100*(c[pk]/c[anchor]-1)),pullback_pct=float(100*(c[i]/c[pk]-1)),volume_ratio=float(np.mean(vol[pk+1:i+1])/np.mean(vol[anchor:pk+1])),water=cl,cloud=cloud,ma_spread=rainbow(c,anchor),g7=q7,g30=q30,g60=q,g120=q2,g_onset60=on,supported_window=support_horizon,post=post_wave(h,l,c,anchor,pk,i),resistance=resistance(c,upper,lower,i),out=out))
    need(len({(r['code'],r['day']) for r in rows})==len(rows),'DUPLICATE_EVENTS')
    return rows,seg,dict(checks)

def grouped(a,fn):
    keys=sorted({fn(r) for r in a})
    overall=v.summarize(a)['20']
    result={}
    for k in keys:
        s=v.summarize([r for r in a if fn(r)==k]);m=s['20']
        s['retention']={x:m.get(x,0)/overall[x] if overall.get(x,0) else None for x in ('win','mfe20','loss20','mae20')}
        result[k]=s
    return result

def report(rows,years,cal):
    ci={d:i for i,d in enumerate(cal)};report={}
    for y in ['ALL',*years]:
        a=[r for r in rows if y=='ALL' or r['day'].startswith(y)]
        groups={'PRIOR_HELD_ALL':a,'DOWN224':[r for r in a if r['trend']=='DOWN224'],'NARROW':[r for r in a if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS']}
        year={}
        for name,z in groups.items():
            dims={'post_shape':lambda r:r['post']['shape'],'post_floor':lambda r:r['post']['floor'],'post_shape_floor':lambda r:r['post']['shape']+'|'+r['post']['floor'],'post_shape_cloud':lambda r:r['post']['shape']+'|'+r['resistance']['cloud'],'post_reclaim':lambda r:('YES' if r['post']['last_block_high_reclaimed'] else 'NO') if 'last_block_high_reclaimed' in r['post'] else 'INSUFFICIENT','cloud_position':lambda r:r['resistance']['cloud'],'shape60':lambda r:r['g60']['shape'],'wave60':lambda r:r['g60']['wave'],'shape_wave60':lambda r:r['g60']['shape']+'|'+r['g60']['wave'],'shape7':lambda r:r['g7']['shape'],'shape30':lambda r:r['g30']['shape'],'shape120':lambda r:r['g120']['shape'],'supported_window':lambda r:str(r['supported_window']),'shape_onset60':lambda r:r['g_onset60']['shape'],'ma_spread':lambda r:r['ma_spread']['state'],'ma_spread_shape60':lambda r:r['ma_spread']['state']+'|'+r['g60']['shape'],'bb_duration':lambda r:r['duration']}
            # Fixed ticker 20-session non-overlap sensitivity. No outcome-dependent selection.
            last={};dedup=[]
            for r in sorted(z,key=lambda r:(r['day'],r['code'])):
                j=ci[r['day']]
                if j-last.get(r['code'],-100)>20:
                    dedup.append(r);last[r['code']]=j
            year[name]={'base':v.summarize(z),'groups':{k:grouped(z,fn) for k,fn in dims.items()},'dedup_shape_wave60':grouped(dedup,dims['shape_wave60']),'shape60_market':grouped(z,lambda r:r['g60']['shape']+'|'+r['market_dir']),'shape60_cloud':grouped(z,lambda r:r['g60']['shape']+'|'+r['cloud'])}
        report[y]=year
    return report

def tests():
    c=np.r_[100.,np.tile([100,106,100,104,100,102,100,101,100,100],2),np.tile([100,103,100,102,100,101,100,100,100,100],2),np.tile([100,101,100,100.6,100,100.3,100,100,100,100],2)]
    h=c*1.001;l=c*.999
    q=geometry(c,h,l,c,61,60)
    assert q['shape']=='SUPPORTED_CONVERGENCE',q
    assert geometry(np.r_[c,999],np.r_[h,999],np.r_[l,999],np.r_[c,999],61,60)==q
    down=c*np.exp(-np.arange(len(c))*.002)
    assert geometry(down,down*1.001,down*.999,down,61,60)['shape']=='FALLING_FLOOR_CONTRACTION'
    assert geometry(c,h,l,c,60,60)['shape']=='INSUFFICIENT'
    assert len(geometry(c,h,l,c,61,7)['highs'])==3
    p=pivots(np.array([0.,2.,1.,3.,0.,2.,0.,4.]),1.)
    assert p==[(0,'L',0.),(1,'H',2.),(2,'L',1.),(3,'H',3.),(4,'L',0.),(5,'H',2.),(6,'L',0.)],p
    assert rises(p)==[2.,2.,2.]
    assert rainbow(np.full(244,100.),244)['state']=='NOT_NARROWING'
    assert rainbow(np.full(243,100.),243)['state']=='INSUFFICIENT'
    c2=np.array([100,110,108,107,105,104,103,102,106,999.])
    h2=np.array([101,112,110,108,107,105,104,103,107,1000.])
    l2=np.array([99,104,103,103,102,101,101,100,105,998.])
    q=post_wave(h2,l2,c2,0,1,8)
    assert q['shape']=='DESCENDING_WEDGE' and q['last_block_high_reclaimed'] and q['floor']=='CLOSE_HOLDS_START',q
    assert q==post_wave(h2[:-1],l2[:-1],c2[:-1],0,1,8)
    assert post_wave(h2,l2,c2,0,1,5)['shape']=='INSUFFICIENT'
    assert resistance(c2,np.full(10,108),np.full(10,104),8)['cloud']=='INSIDE'
    print('SQUEEZE_GEOMETRY_SYNTHETIC_PASS')

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--test',action='store_true');ap.add_argument('--out',type=Path);ap.add_argument('--key',type=Path);args=ap.parse_args()
    if args.test:tests();return
    tests()
    idx=hist.get_index();cal=list(idx['KOSPI']);need(cal==list(idx['KOSDAQ']),'INDEX_CALENDAR')
    old,manifest=hist.read_old_archive();oldcal=[x for x in cal if x<='2024-12-31']
    daily=hist.independent_daily(old,oldcal)
    ref,hashes=base.archive();need(len(ref)==1839800,'REFERENCE_ARCHIVE_COUNT')
    need(manifest['2024']['sha256']==hashes['2024'],'2024_PIN_PARITY')
    refcal=[x for x in cal if x>='2024-01-01']
    r,rs,rc=scan(ref,refcal,idx,'2025-01-01');del ref
    narrow=[x for x in r if x['trend']=='DOWN224' and x['duration']=='LONG_5_PLUS'];s=v.summarize(narrow)['20']
    need(np.allclose((s['n'],s['win'],s['mean'],s['median'],s['mfe20'],s['mfe_max']),hist.EXPECTED_REF,rtol=0,atol=1e-9),'REFERENCE_16_PARITY')
    a,asa,ac=scan(old,oldcal,idx,'2022-01-01');del old
    sn=v.summarize([x for x in a if x['trend']=='DOWN224' and x['duration']=='LONG_5_PLUS'])['20']
    need(sn['n']==53 and sn['win']==20 and abs(sn['mean']-1.362980156172229)<1e-9,'HISTORICAL_53_PARITY')
    result=dict(status='RESEARCH_ONLY',authority='NO_PROMOTION',historical=report(a,['2022','2023','2024'],oldcal),reference=report(r,['2025','2026'],refcal),manifest=manifest,reference_hashes=hashes,calendar_sha256=base.sha(json.dumps(idx,sort_keys=True).encode()),independent_daily=daily,segmentation={'historical':asa,'reference':rs},checks={'historical':ac,'reference':rc},limits=['Video frame/subtitle interpretation; original rainbow formula unknown. MA spread is proxy only.','Fixed 60 primary, 7/30 illustrative and 120 sensitivity, 1 ATR floor tolerance/1 and 2 ATR directional changes experimental; supported_window is longest tested geometry window, not observed continuous duration.','Raw OHLC segmentation avoids >=40% gaps, not complete corporate-action adjustment.','Previous temporal replay archive scope; not live supplement or prospective OOS.','D1 open D20 close net 0.3pp cost, MFE/MAE gross, no stops changed.','Post-wave geometry uses peak through signal-1 and >=6 bars; signal close checks last-block-high reclaim (not projected trendline) and first-wave-start close. Cloud position uses signal-day cloud; no intraday claims.', 'No label means good or bad until results replicate; no live promotion.'])
    args.out.mkdir(parents=True,exist_ok=True);result['key_fingerprint']=v.seal(args.out/'cases.sealed.json',dict(historical=a,reference=r),args.key.read_bytes())
    (args.out/'aggregate.json').write_text(json.dumps(base.clean(result),indent=2,sort_keys=True,allow_nan=False)+'\n')
    for name in ('historical','reference'):
        for cohort in ('PRIOR_HELD_ALL','DOWN224','NARROW'):
            z=result[name]['ALL'][cohort]
            print('SQUEEZE_RESULT',name,cohort,json.dumps(base.clean({'base':z['base']['20'],'shape60':{k:s['20'] for k,s in z['groups']['shape60'].items()},'wave60':{k:s['20'] for k,s in z['groups']['wave60'].items()},'shape_wave60':{k:s['20'] for k,s in z['groups']['shape_wave60'].items()}})),flush=True)
if __name__=='__main__':main()
