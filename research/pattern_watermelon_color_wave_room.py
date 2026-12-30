"""Research-only, frozen descriptive color timing, wave structure and overhead room.
No production filters, exit policy, scoring, rank, database or orders changed.
All features are known at contact close, with pre-cross ATR fixed to prior bars.
"""
import argparse,json,math
from collections import Counter
from pathlib import Path
import numpy as np
import pattern_watermelon_video_temporal_structure as hist
import pattern_watermelon_video_sequence as v
import pattern_performance_watermelon_support_context as base
from pattern_watermelon_pullback_entry import need

def color_arrays(flag):
    flag=np.asarray(flag,dtype=bool)
    on=flag&~np.r_[False,flag[:-1]]
    return np.maximum.accumulate(np.where(on,np.arange(len(flag)),-1))

def color_timing(flag,last,a,i):
    k=int(last[a]);j=int(last[i])
    if flag[a]:
        order='LEAD' if k<a else 'SAME_BLUE'
        continuity='HELD' if np.all(flag[a:i+1]) else 'INTERRUPTED'
    elif k>=0:
        order='PRIOR_ENDED';continuity='REAPPEARED' if j>a else 'OFF'
    elif j>a:
        order='AFTER_BLUE';continuity='HELD' if np.all(flag[j:i+1]) else 'INTERRUPTED'
    else:order='NEVER_OBSERVED';continuity='OFF'
    return dict(order=order,continuity=continuity,at_blue=bool(flag[a]),at_touch=bool(flag[i]),
                onset_at_blue_index=k if k>=0 else None,lead_sessions=a-k if flag[a] and k>=0 else None,
                last_onset_index=j if j>=0 else None,observed_after_224=k>=224 if k>=0 else False)

def scalar_timing(flag,a,i):
    # Independent list-based state reconstruction, no cumulative array.
    starts=[t for t in range(i+1) if flag[t] and (t==0 or not flag[t-1])]
    before=[t for t in starts if t<=a];k=before[-1] if before else -1;j=starts[-1] if starts else -1
    return k,j

def atr_before(h,l,c,a):
    if a<21:return None
    q=np.maximum(h[a-20:a]-l[a-20:a],np.maximum(abs(h[a-20:a]-c[a-21:a-1]),abs(l[a-20:a]-c[a-21:a-1])))
    x=float(np.median(q));return x if x>0 else None

def wave(h,l,c,vol,a,p,i,atr):
    gain=float(c[p]-c[a]);need(gain>0,'WAVE_GAIN')
    frac=float((c[p]-c[i])/gain)
    q=dict(gain_pct=float(100*(c[p]/c[a]-1)),gain_atr=gain/atr if atr else None,
           retrace=frac,ride_bars=int(p-a),pullback_bars=int(i-p),
           retrace_band='LE_50' if frac<=.5 else '50_100' if frac<=1 else 'GT_100',
           holds_cross_close=bool(c[i]>=c[a]),
           volume_ratio=float(np.mean(vol[p+1:i+1])/np.mean(vol[a:p+1])),
           peak_high_gap=float(100*(max(h[a:p+1])/c[i]-1)))
    return q

def trendline(h,c,p,i):
    # Strict local high (one completed bar on either side) before contact.
    # No future neighbor, no unconfirmed last high, no arbitrary maximum age.
    piv=[j for j in range(max(1,p),i-1) if h[j]>h[j-1] and h[j]>h[j+1]]
    if len(piv)<2:return dict(state='INSUFFICIENT',pivots=len(piv))
    x,y=piv[-2:];dx=y-x;slope=float((math.log(h[y])-math.log(h[x]))/dx)
    if slope>=0:return dict(state='NOT_DESCENDING',pivots=len(piv))
    now=math.exp(math.log(h[y])+slope*(i-y));prev=math.exp(math.log(h[y])+slope*(i-1-y))
    state='CROSS_ON_TOUCH' if c[i-1]<=prev and c[i]>now else 'ALREADY_ABOVE' if c[i]>now else 'BELOW_OR_AT'
    return dict(state=state,pivots=len(piv),first_idx=x,second_idx=y,slope=slope,projected=now,previous_projected=prev)

def gap_bucket(x,atr_pct):
    if x is None:return 'NO_IDENTIFIED_OVERHEAD'
    if x<=0:return 'IN_RESISTANCE'
    if atr_pct is None:return 'INSUFFICIENT'
    return 'LE_1_ATR' if x<=atr_pct else '1_2_ATR' if x<=2*atr_pct else 'GT_2_ATR'

def room(h,l,c,vol,up,lo,i,atr):
    # Same existing daily-volume allocation zones, no proprietary price-level indicator.
    z=hist.zones(h,l,vol,c,i);orig=v.supply(h,l,vol,c,i)
    center=orig.get('center')
    need((center is None)==(z['nearest_center'] is None) and (center is None or abs(center-z['nearest_center'])<1e-8),'ZONE_CENTER_REFERENCE')
    p=float(c[i]);pct=lambda x:float(100*(x/p-1))
    state='ABOVE' if p>up[i] else 'BELOW' if p<lo[i] else 'INSIDE'
    cloud_gap=None if state=='ABOVE' else 0. if state=='INSIDE' else pct(lo[i])
    vol_gap=z['zone_lower_gap']
    nonnull=[max(0,x) for x in (cloud_gap,vol_gap) if x is not None]
    combined=min(nonnull) if nonnull else None
    apct=100*atr/p if atr else None
    return dict(cloud=state,cloud_lower_gap=pct(lo[i]),cloud_upper_gap=pct(up[i]),cloud_room=cloud_gap,
                profile_room=vol_gap,profile_upper_gap=z['zone_upper_gap'],profile_zone_position=z['zone_position'],
                next_zone_gap=z['next_zone_gap'],nearest_room=combined,atr_pct=apct,
                cloud_bucket=gap_bucket(cloud_gap,apct),profile_bucket=gap_bucket(vol_gap,apct),
                combined_bucket=gap_bucket(combined,apct))

def color_label(r):
    z=r['green'];return z['order']+'|'+z['continuity'] if z['order'] in ('LEAD','SAME_BLUE') else z['order']

def lead_age(r):
    z=r['green'];a=z['lead_sessions']
    if z['order']!='LEAD':return 'NO_ACTIVE_LEAD'
    if not z['observed_after_224']:return 'WARMUP_CENSORED_LEAD'
    return '1_5' if a<=5 else '6_20' if a<=20 else '21_PLUS'

def gain_bucket(r):
    g=r['wave']['gain_atr']
    return 'INSUFFICIENT' if g is None else 'LT_1' if g<1 else '1_2' if g<2 else 'GE_2'

def scan(a,cal,idx,start):
    frame,seg=hist.segment(a,cal);rows=[];checks=Counter();ci={d:i for i,d in enumerate(cal)}
    for _,g in frame.groupby('seg',sort=False):
        if len(g)<225:continue
        g=g.reset_index(drop=True);f=base.features(g)
        c,o,h,l,vol=[g[k].to_numpy(float) for k in ('close','open','high','low','volume')]
        dates=g.date.to_numpy();market=g.market.to_numpy();b=f['blue'];gr=f['green']
        ug,ur=f['upper_green'],f['upper_red'];lg,lr=color_arrays(ug),color_arrays(ur)
        laston=np.maximum.accumulate(np.where(f['on'],np.arange(len(g)),-1))
        up,lo=v.cloud(h,l)
        # Independently calculate the green EMA on each continuous segment.
        eg=np.empty(len(c));eg[0]=c[0];alpha=2/113
        for t in range(1,len(c)):eg[t]=(1-alpha)*eg[t-1]+alpha*c[t]
        need(np.allclose(eg,gr,rtol=1e-12,atol=1e-8),'GREEN_EMA_REFERENCE')
        checks['ema_segments']+=1
        # Independently verify both color masks from price/line inequalities.
        # The EMA tolerance cannot justify classification at boundary: explicitly track any mask difference.
        ug_ref=(b>eg)&(c>eg);ur_ref=(b>eg)&(c>b)
        gdiff=ug!=ug_ref;rdiff=ur!=ur_ref
        need(np.all((np.abs(b[gdiff]-gr[gdiff])<1e-8)|(np.abs(c[gdiff]-gr[gdiff])<1e-8)),'GREEN_MASK_NONBOUNDARY')
        need(np.all(np.abs(b[rdiff]-gr[rdiff])<1e-8),'RED_MASK_NONBOUNDARY')
        checks['green_mask_ties']+=int(np.count_nonzero(ug!=ug_ref));checks['red_mask_ties']+=int(np.count_nonzero(ur!=ur_ref))
        # Independent strict flag check at each event below (same canonical line values).
        for i,anchor in v.contacts(c,h,l,b,f['cross']):
            if i<224 or dates[i]<start or c[i]<b[i]:continue
            last=int(laston[i-1] if f['on'][i] else laston[i]);cl,p=v.seq_class(f,c,anchor,i,last)
            if cl is None:continue
            prior=cl.startswith('WAVE_PRIOR_UPPER')
            need(anchor==v.ref_contact(c,h,l,b,f['cross'],i),'CONTACT_REFERENCE')
            need(np.allclose([up[i],lo[i]],v.ref_cloud(h,l,i),rtol=0,atol=1e-9),'CLOUD_REFERENCE')
            gg=color_timing(ug,lg,anchor,i);rr=color_timing(ur,lr,anchor,i)
            for flag,rec,arr in ((ug,gg,lg),(ur,rr,lr)):
                k,j=scalar_timing(flag,anchor,i);need(k==arr[anchor] and j==arr[i],'COLOR_ONSET_INDEPENDENT')
                need(rec['at_blue']==bool(flag[anchor]) and rec['at_touch']==bool(flag[i]),'COLOR_STATE')
            # Boundary disagreements are not silently interpreted as independent validation.
            primary_color_match=bool(np.array_equal(ug[:i+1],ug_ref[:i+1]) and np.array_equal(ur[:i+1],ur_ref[:i+1]))
            checks['color_path_exact']+=int(primary_color_match);checks['color_path_rounding_boundary']+=int(not primary_color_match)
            at=atr_before(h,l,c,anchor)
            if at is not None:
                ar=np.median([max(h[t]-l[t],abs(h[t]-c[t-1]),abs(l[t]-c[t-1])) for t in range(anchor-20,anchor)])
                need(abs(at-ar)<1e-8,'ATR_REFERENCE')
            ww=wave(h,l,c,vol,anchor,p,i,at)
            tt=trendline(h,c,p,i)
            # Verify known-time prefix equivalence (no peek into outcomes).
            need(tt==trendline(h[:i+1],c[:i+1],p,i),'TRENDLINE_PREFIX')
            end=i+1
            while end<len(g) and end<=i+20 and market[end]==market[i]:end+=1
            out=v.outcomes(o[:end],h[:end],l[:end],c[:end],i)
            day=dates[i];m=market[i];k=ci[day]
            q=dict(code=str(g.code.iloc[0]),day=str(day),market=str(m),market_dir='DOWN' if idx[m][day]<idx[m][cal[k-1]] else 'NOT_DOWN',
                prior=prior,water=cl,trend=str(f['trend'][i]),duration=str(f['duration'][i]),cross_day=str(dates[anchor]),
                peak_day=str(dates[p]),onset_day=str(dates[last]) if last>=0 else None,
                age=int(i-anchor),green=gg,red=rr,color_path_exact=primary_color_match,wave=ww,line=tt,out=out)
            if prior:q['room']=room(h,l,c,vol,up,lo,i,at);checks['room_center_reference']+=1
            rows.append(q);checks['contact_cloud_color']+=1
    need(len({(x['code'],x['day']) for x in rows})==len(rows),'DUPLICATE_EVENTS')
    return rows,seg,dict(checks)

def summarize(a):
    z=v.summarize(a);m=z['20'];m['mae20_rate']=m.get('mae20',0)/m['n'] if m['n'] else None
    return z

def grouped(a,fn):
    return {k:summarize([r for r in a if fn(r)==k]) for k in sorted({fn(r) for r in a})}

def dims(prior):
    d={'green_order':color_label,'green_lead_age':lead_age,
       'red_order':lambda r:color_label(dict(green=r['red'])),
       'wave_gain_atr':gain_bucket,'retrace':lambda r:r['wave']['retrace_band'],
       'line':lambda r:r['line']['state'],
       'green_retrace':lambda r:color_label(r)+'|'+r['wave']['retrace_band'],
       'green_gain':lambda r:color_label(r)+'|'+gain_bucket(r)}
    if prior:d.update({'room':lambda r:r['room']['combined_bucket'],'profile_room':lambda r:r['room']['profile_bucket'],
                        'cloud_room':lambda r:r['room']['cloud_bucket'],
                        'lead_room':lambda r:('LEAD_HELD' if color_label(r)=='LEAD|HELD' else 'OTHER')+'|'+r['room']['combined_bucket'],
                        'room_retrace':lambda r:r['room']['combined_bucket']+'|'+r['wave']['retrace_band']})
    return d

def dedup(a,cal):
    ix={d:i for i,d in enumerate(cal)};last={};z=[]
    for r in sorted(a,key=lambda x:(x['day'],x['code'])):
        t=ix[r['day']]
        if t-last.get(r['code'],-100)>20:z.append(r);last[r['code']]=t
    return z

def report(rows,years,cal):
    result={}
    for y in ['ALL',*years]:
        a=[r for r in rows if y=='ALL' or r['day'].startswith(y)]
        p=[r for r in a if r['prior']]
        setmap={'ALL_WAVE_HELD':a,'PRIOR_HELD':p,'WITHOUT_PRIOR_HELD':[r for r in a if not r['prior']],
                'DOWN224':[r for r in p if r['trend']=='DOWN224'],
                'NARROW':[r for r in p if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS']}
        result[y]={}
        for k,z in setmap.items():
            ds=dims(k in ('PRIOR_HELD','DOWN224','NARROW'))
            result[y][k]=dict(base=summarize(z),groups={n:grouped(z,fn) for n,fn in ds.items()})
            if y=='ALL':
                dd=dedup(z,cal)
                result[y][k]['dedup']=dict(base=summarize(dd),groups={n:grouped(dd,ds[n]) for n in ('green_order','retrace','line')})
    return result

def tests():
    f=np.array([0,1,1,1,1,1,0,1],bool);q=color_timing(f,color_arrays(f),3,5)
    assert q['order']=='LEAD' and q['continuity']=='HELD' and q['lead_sessions']==2
    assert color_timing(f,color_arrays(f),1,3)['order']=='SAME_BLUE'
    assert color_timing(f,color_arrays(f),6,7)['order']=='PRIOR_ENDED'
    assert scalar_timing(f,3,7)==(1,7)
    assert color_timing(f,color_arrays(f),3,7)['continuity']=='INTERRUPTED'
    assert color_timing(f,color_arrays(f),0,3)['order']=='AFTER_BLUE'
    c=np.array([100,110,105,104,103,102,101,104,999.])
    h=np.array([101,113,106,109,104,105,102,105,1000.])
    l=c*.99
    q=trendline(h,c,1,7);assert q['state']=='CROSS_ON_TOUCH',q
    assert q==trendline(h[:-1],c[:-1],1,7)
    w=wave(h,l,c,np.ones(len(c)),0,1,7,4);assert w['retrace_band']=='50_100' and w['gain_atr']==2.5
    assert gap_bucket(None,3)=='NO_IDENTIFIED_OVERHEAD' and gap_bucket(0,3)=='IN_RESISTANCE' and gap_bucket(5,3)=='1_2_ATR'
    print('COLOR_WAVE_ROOM_SYNTHETIC_PASS')

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--test',action='store_true');ap.add_argument('--out',type=Path);ap.add_argument('--key',type=Path);args=ap.parse_args()
    tests()
    if args.test:return
    idx=hist.get_index();cal=list(idx['KOSPI']);need(cal==list(idx['KOSDAQ']),'INDEX_CALENDAR')
    old,manifest=hist.read_old_archive();oldcal=[x for x in cal if x<='2024-12-31'];daily=hist.independent_daily(old,oldcal)
    ref,hashes=base.archive();need(len(ref)==1839800,'REFERENCE_ARCHIVE_COUNT');need(manifest['2024']['sha256']==hashes['2024'],'2024_PIN_PARITY')
    refcal=[x for x in cal if x>='2024-01-01']
    r,rs,rc=scan(ref,refcal,idx,'2025-01-01');del ref
    a,asa,ac=scan(old,oldcal,idx,'2022-01-01');del old
    for q,obs,mature,narrow in [(a,2132,2067,53),(r,1971,1934,16)]:
        p=[x for x in q if x['prior']]
        need(len(p)==obs and sum('20' in x['out'] for x in p)==mature,'FROZEN_COHORT_COUNTS')
        n=[x for x in p if x['trend']=='DOWN224' and x['duration']=='LONG_5_PLUS']
        need(sum('20' in x['out'] for x in n)==narrow,'NARROW_COUNTS')
    result=dict(status='RESEARCH_ONLY',authority='NO_PROMOTION',historical=report(a,['2022','2023','2024'],oldcal),reference=report(r,['2025','2026'],refcal),
                manifest=manifest,reference_hashes=hashes,calendar_sha256=base.sha(json.dumps(idx,sort_keys=True).encode()),
                independent_daily=daily,segmentation=dict(historical=asa,reference=rs),checks=dict(historical=ac,reference=rc),
                limits=['Green and red are existing upper-watermelon formula proxies; not verified proprietary video formula.',
                        'Green onset preceding segment warmup is censored; mask-rounding differences explicitly logged.',
                        'D0 close features, D1 open to D3/5/10/20 close less 0.3pp; gross MFE/MAE; no stops.',
                        'Wave peak selected only within known anchor-to-contact bars; trendline uses two confirmed local highs before contact.',
                        '120-session OHLCV uniform daily range proxy, not trade-by-price; room is descriptive, not predicted upside.',
                        'Raw archive segmentation, incomplete corporate-action adjustment, historical replay not prospective OOS.',
                        'ATR and retrace bins descriptive and frozen; no live change.'])
    args.out.mkdir(parents=True,exist_ok=True);result['key_fingerprint']=v.seal(args.out/'cases.sealed.json',dict(historical=a,reference=r),args.key.read_bytes())
    (args.out/'aggregate.json').write_text(json.dumps(base.clean(result),indent=2,sort_keys=True,allow_nan=False)+'\n')
    for k in ('historical','reference'):
        print('COLOR_WAVE_ROOM_RESULT',k,json.dumps(base.clean({s:z['base']['20'] for s,z in result[k]['ALL'].items()})),flush=True)
if __name__=='__main__':main()
