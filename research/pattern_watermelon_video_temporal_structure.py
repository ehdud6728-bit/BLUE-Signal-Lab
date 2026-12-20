"""Read-only historical temporal replication of PR575 narrow cohort.
No new gate, timing/stop changes, production writes, or threshold optimization.
2021-24 archive = new retrospective evaluation; 2024-26 archive = reference replay.
"""
import argparse, hashlib, json, time, math
from io import BytesIO
from pathlib import Path
from collections import Counter
from decimal import Decimal
import numpy as np
import pandas as pd
import pattern_performance_watermelon_support_context as base
import pattern_watermelon_video_sequence as v
from pattern_watermelon_pullback_entry import need

H=20
PIN='97bca96b7712c980e143780cd4aa4a7e581fad92'
REPO='hanjae9677-hub/marcap'
EXPECTED_REF=(16,9,20.46725977060164,2.782861538269888,5,220.27649769585253)
# Fixed before reading the old years; not an optimized parameter.
THRESHOLD=.25

def read_old_archive():
    """Resolve the pinned commit's tree metadata, then verify Git blob bytes.
    SHA256 recorded for reproducibility; 2024 uses preexisting frozen hash.
    """
    import requests
    from market_scan import normalise
    from marcap_history_recovery import read_pinned_year,ARCHIVE
    s=requests.Session()
    def get_json(url):
        r=s.get(url,timeout=30);r.raise_for_status();return r.json()
    api=f'https://api.github.com/repos/{REPO}'
    com=get_json(f'{api}/git/commits/{PIN}')
    need(com['sha']==PIN,'PIN_COMMIT')
    tree=get_json(f"{api}/git/trees/{com['tree']['sha']}?recursive=1")
    need(tree['sha']==com['tree']['sha'] and not tree.get('truncated'),'PIN_TREE')
    paths={r['path']:r for r in tree['tree'] if r['type']=='blob'}
    frames=[];manifest={}
    for y in (2021,2022,2023,2024):
        path=f'data/marcap-{y}.parquet'
        need(path in paths,'OLDER_PIN_YEAR_MISSING_'+str(y))
        obj=paths[path]
        if y in ARCHIVE:
            raw=read_pinned_year(y,s)
        else:
            r=s.get(f'https://raw.githubusercontent.com/{REPO}/{PIN}/{path}',timeout=90);r.raise_for_status();raw=r.content
        sha=hashlib.sha1(('blob '+str(len(raw))+'\0').encode()+raw).hexdigest()
        need(len(raw)==obj['size'] and sha==obj['sha'],'OLDER_PIN_BLOB_MISMATCH_'+str(y))
        rawdf=pd.read_parquet(BytesIO(raw));d=normalise(rawdf)
        namecol=next((k for k in ('Name','name','종목명') if k in d),None)
        name=d[namecol].fillna('').astype(str) if namecol else pd.Series('',index=d.index)
        d=d[base.COLS].copy();d['name']=name;d['date']=d.date.dt.strftime('%Y-%m-%d');d['market']=d.market.astype(str).str.upper()
        need(d.date.str.startswith(str(y)).all() and len(d)>0,'YEAR_SCOPE')
        for k in base.PRICE+['amount']:
            need(np.isfinite(d[k]).all() and (d[k]==np.floor(d[k])).all(),'NONINTEGER')
            d[k]=d[k].astype('int64')
        manifest[str(y)]=dict(git_blob=sha,sha256=hashlib.sha256(raw).hexdigest(),size=len(raw),rows=len(d),raw_rows=len(rawdf),first=d.date.min(),last=d.date.max())
        print('HISTORICAL_PIN',y,json.dumps(manifest[str(y)]),flush=True)
        frames.append(d)
    a=pd.concat(frames,ignore_index=True)
    need(not a.duplicated(['date','code']).any(),'OLDER_DUPLICATE')
    return a,manifest

def get_index():
    from pattern_performance_env20_amount20_downside import load_index
    err=None
    for z in range(3):
        try:return load_index('2021-01-01','2026-12-03')
        except Exception as e:
            err=type(e).__name__;print('KRX_INDEX_ATTEMPT',z+1,err,flush=True);time.sleep(3*(z+1))
    raise RuntimeError('KRX_INDEX_UNAVAILABLE_'+str(err))

def independent_daily(archive,cal):
    """Two deterministic interior dates per test year, KRX both markets.
    Raw positive bars common to archive: all OHLCV + amount exact.
    KRX-only rows recorded separately, not inserted or interpreted as zero.
    """
    from pykrx import stock
    import inspect
    mp={'시가':'open','고가':'high','저가':'low','종가':'close','거래량':'volume','거래대금':'amount'}
    reports=[]
    for yr in ('2022','2023','2024'):
        ds=[x for x in cal if x.startswith(yr)]
        for day in (ds[len(ds)//3],ds[2*len(ds)//3]):
            for market in ('KOSPI','KOSDAQ'):
                time.sleep(.6)
                kw={'market':market}
                if 'alternative' in inspect.signature(stock.get_market_ohlcv_by_ticker).parameters:kw['alternative']=False
                raw=stock.get_market_ohlcv_by_ticker(day.replace('-',''),**kw)
                need(set(mp)<=set(raw.columns),'KRX_DAILY_SCHEMA')
                r=raw.rename(columns=mp)[list(mp.values())].copy()
                r['code']=r.index.astype(str).str.zfill(6);r=r.reset_index(drop=True)
                r=r[(r[['open','high','low','close']]>0).all(axis=1)&(r.volume>0)]
                need(not r.code.duplicated().any(),'KRX_DAILY_DUPLICATE')
                a=archive[(archive.date==day)&(archive.market==market)&(archive.volume>0)]
                q=a.merge(r,on='code',suffixes=('_a','_k'),validate='one_to_one')
                eq=np.logical_and.reduce([(q[k+'_a']==q[k+'_k']).to_numpy() for k in base.PRICE])
                am=q.amount_a==q.amount_k
                item=dict(day=day,market=market,archive=len(a),krx=len(r),common=len(q),exact=int(eq.sum()),conflicts=int((~eq).sum()),amount_conflicts=int((~am).sum()),archive_only=len(a)-len(q),krx_only=len(r)-len(q))
                reports.append(item);print('KRX_DAILY_REFERENCE',json.dumps(item),flush=True)
                need(len(a)>100 and len(q)>=.95*len(a) and item['conflicts']==0 and item['amount_conflicts']==0,'KRX_DAILY_INDEPENDENT_MISMATCH')
    return reports

def segment(a,cal):
    # Same segment policy as the earlier frozen replay. No fill or adjustment.
    need(set(a.date)==set(cal),'EXCHANGE_CALENDAR_SCOPE')
    d=a.sort_values(['code','date']).reset_index(drop=True).copy()
    need(not d.duplicated(['code','date']).any(),'DUPLICATE')
    d['ci']=d.date.map({x:i for i,x in enumerate(cal)})
    p=d[base.PRICE].astype(float);valid=np.isfinite(p).all(axis=1)&(p>0).all(axis=1)&(p.high>=p[['open','close','low']].max(axis=1))&(p.low<=p[['open','close','high']].min(axis=1))
    prev=d.groupby('code').close.shift();gap=(d.open/prev-1).abs()>=.4
    missing=d.groupby('code').ci.diff()>1
    d['seg']=(d.code.ne(d.code.shift())|gap|missing|~valid|~valid.shift(fill_value=False)).cumsum()
    facts=dict(rows=len(d),valid=int(valid.sum()),invalid=int((~valid).sum()),opening_gap_ge40=int(gap.sum()),missing_session_breaks=int(missing.sum()),calendar_sessions=len(cal))
    return d[valid].copy(),facts

def efficiency(x):
    den=float(np.abs(np.diff(x)).sum())
    return abs(float(x[-1]-x[0]))/den if len(x)>=2 and den>0 else None
def ref_eff(x):
    d=sum(abs(float(y)-float(x)) for x,y in zip(x,x[1:]))
    return abs(float(x[-1])-float(x[0]))/d if len(x)>=2 and d>0 else None

def zones(h,l,vol,c,i):
    """Same allocation and >=25% peak bins, merged into contiguous resistance zones.
    Current bin/near zone width and next distinct zone; do not use as filter.
    """
    h,l,vol=h[max(0,i-120):i],l[max(0,i-120):i],vol[max(0,i-120):i]
    need(len(h)>=100 and vol.sum()>0,'ZONE_HISTORY')
    w=max(c[i]*.01,(max(h)-min(l))/400,.01)
    keys=np.arange(int(np.floor(min(l)/w)),int(np.floor(max(h)/w))+1)
    ranges=h-l;values=[]
    for k in keys:
        ov=np.maximum(0,np.minimum(h,(k+1)*w)-np.maximum(l,k*w))
        fractions=np.divide(ov,ranges,out=np.zeros(len(h)),where=ranges>0)
        fractions+=(ranges==0)&(np.floor(l/w)==k)
        values.append(np.dot(vol,fractions))
    vals=np.asarray(values);peak=vals.max()
    need(abs(vals.sum()-vol.sum())<=max(1e-4,vol.sum()*1e-10),'ZONE_MASS')
    hi=keys[vals>=THRESHOLD*peak];runs=np.split(hi,np.flatnonzero(np.diff(hi)>1)+1)
    rr=[(int(x[0]),int(x[-1])) for x in runs if len(x)]
    # At price boundary, half-open bins; if last upper edge <= current, not overhead.
    overhead=[(a,b) for a,b in rr if (b+1)*w>c[i]+1e-8]
    p0=float(c[i]);pct=lambda x:100*(x/p0-1)
    nearest=overhead[0] if overhead else None;next_=overhead[1] if len(overhead)>1 else None
    old_keys=keys[(keys+.5)*w>p0+0.0][vals[(keys+.5)*w>p0+0.0]>=THRESHOLD*peak]
    old_center=float((old_keys[0]+.5)*w) if len(old_keys) else None
    return dict(nearest_center=old_center,zone_count=len(overhead),zone_position='NONE' if nearest is None else 'IN_OR_AT_ZONE' if nearest[0]*w<=p0+1e-8 else 'BELOW_ZONE',zone_lower_gap=None if nearest is None else pct(nearest[0]*w),zone_upper_gap=None if nearest is None else pct((nearest[1]+1)*w),zone_width=None if nearest is None else 100*(nearest[1]+1-nearest[0])*w/p0,next_zone_gap=None if next_ is None else pct(next_[0]*w),space_after_zone=None if next_ is None else 100*(next_[0]-nearest[1]-1)*w/p0)

def scan(a,cal,idx,start):
    frame,seginfo=segment(a,cal)
    rows=[];checks=Counter();ci={x:i for i,x in enumerate(cal)}
    for _,g in frame.groupby('seg',sort=False):
        if len(g)<225:continue
        g=g.reset_index(drop=True);f=base.features(g)
        c,o,h,l,vol,amt=[g[k].to_numpy(float) for k in ('close','open','high','low','volume','amount')]
        dates=g.date.to_numpy();market=g.market.to_numpy();b=f['blue']
        up,lo=v.cloud(h,l);above=c>up;clcross=above&~np.r_[False,above[:-1]]&np.isfinite(np.r_[np.nan,up[:-1]])
        lastcl=np.maximum.accumulate(np.where(clcross,np.arange(len(g)),-1))
        laston=np.maximum.accumulate(np.where(f['on'],np.arange(len(g)),-1))
        # Existing D-1 contraction; separate uncapped pre-cross duration.
        width=4*pd.Series(c).rolling(20).std(ddof=0).to_numpy()/base.roll(c,20,'mean');prev=base.lag(width,5);sh=width<prev
        for t in np.flatnonzero(np.isfinite(prev)&np.isclose(width,prev,atol=1e-12,rtol=1e-10)):
            aa=[int(x) for x in c[t-19:t+1]];zz=[int(x) for x in c[t-24:t-4]];sa=sum(aa);sz=sum(zz)
            sh[t]=(20*sum(x*x for x in aa)-sa*sa)*sz*sz<(20*sum(x*x for x in zz)-sz*sz)*sa*sa
        streak=np.zeros(len(c),int);run=0
        for t,flag in enumerate(sh):run=run+1 if flag else 0;streak[t]=run
        for i,anchor in v.contacts(c,h,l,b,f['cross']):
            if i<224 or dates[i]<start or c[i]<b[i] or f['trend'][i]!='DOWN224' or f['duration'][i]!='LONG_5_PLUS':continue
            need(anchor==v.ref_contact(c,h,l,b,f['cross'],i),'CONTACT_REFERENCE')
            last=int(laston[i-1] if f['on'][i] else laston[i]);cl,pk=v.seq_class(f,c,anchor,i,last)
            if cl is None or not cl.startswith('WAVE_PRIOR_UPPER'):continue
            need(np.allclose([up[i],lo[i]],v.ref_cloud(h,l,i),rtol=0,atol=1e-9),'CLOUD_REFERENCE')
            checks['narrow_contact_cloud']+=1
            if above[i]:
                k=int(lastcl[i]);order=('BEFORE_BLUE' if k<anchor else 'SAME_BLUE' if k==anchor else 'AFTER_BLUE') if k>=0 and np.all(above[k:i+1]) else 'UPPER_NO_OBSERVED_CROSS'
            else:order='NOT_ABOVE'
            orig=v.supply(h,l,vol,c,i);zone=zones(h,l,vol,c,i)
            need((orig.get('center') is None)==(zone['nearest_center'] is None) and (orig.get('center') is None or abs(orig['center']-zone['nearest_center'])<1e-8),'ZONE_ORIGINAL_REFERENCE')
            checks['zone_center_parity']+=1
            e1=efficiency(c[anchor:pk+1]);e2=efficiency(c[pk:i+1])
            need(e1 is not None and e2 is not None and abs(e1-ref_eff(c[anchor:pk+1]))<1e-12 and abs(e2-ref_eff(c[pk:i+1]))<1e-12 and 0<=e1<=1+1e-12 and 0<=e2<=1+1e-12,'EFFICIENCY_REFERENCE');checks['efficiency_reference']+=2
            # Same-market future horizon exactly; no future observations in feature selection.
            end=i+1
            while end<len(g) and end<=i+20 and market[end]==market[i]:end+=1
            out=v.outcomes(o[:end],h[:end],l[:end],c[:end],i)
            day=dates[i];m=market[i];k=ci[day]
            row=dict(code=str(g.code.iloc[0]),name=str(g.name.iloc[i]) if 'name' in g else '',day=day,market=m,market_dir='DOWN' if idx[m][day]<idx[m][cal[k-1]] else 'NOT_DOWN',cross_day=dates[anchor],peak_day=dates[pk],onset_day=dates[last],age=i-anchor,onset_age=i-last,cloud_order=order,cloud_state='ABOVE' if above[i] else 'BELOW' if c[i]<lo[i] else 'INSIDE',wave_gain=100*(c[pk]/c[anchor]-1),pullback_pct=100*(c[i]/c[pk]-1),volume_ratio=float(np.mean(vol[pk+1:i+1])/np.mean(vol[anchor:pk+1])),compression_before_cross=int(streak[anchor-1]),compression_days=int(streak[i-1]),wave_efficiency=e1,pullback_efficiency=e2,supply=orig,zone=zone,out=out)
            if '20' in out:row['path']=[dict(date=dates[t],o=o[t],h=h[t],l=l[t],c=c[t],volume=vol[t]) for t in range(i+1,i+21)]
            rows.append(row)
    need(len({(r['code'],r['day']) for r in rows})==len(rows),'DUPLICATE_EVENTS')
    # Diagnose censored paths without manufacturing later bars or replacing the outcome.
    for r in rows:
        if '20' in r['out']:continue
        days=cal[ci[r['day']]+1:ci[r['day']]+21];g=frame[frame.code==r['code']].set_index('date');raw=a[a.code==r['code']]
        prev=g.loc[r['day']];reason='RIGHT_EDGE' if len(days)<20 else 'UNEXPLAINED'
        for day in days:
            if day not in g.index:
                rr=raw[raw.date==day];reason='INVALID_OR_ZERO_BAR' if len(rr) else 'MISSING_ARCHIVE_BAR';r['censor_day']=day;break
            now=g.loc[day]
            if now.market!=prev.market:reason='MARKET_CHANGE';r['censor_day']=day;break
            if abs(now.open/prev.close-1)>=.4:reason='OPENING_GAP_40_PLUS';r['censor_day']=day;break
            prev=now
        r['censor_reason']=reason
        need(reason!='UNEXPLAINED','CENSOR_UNEXPLAINED')
    return rows,seginfo,dict(checks)

def top_path_audit(rows):
    """Independent KRX raw paths for the single largest MFE in each period.
    Adjusted-series scale stability is only a corporate-action screen, not proof.
    Missing/unavailable explicitly recorded; no imputation.
    """
    from pykrx import stock
    q=[r for r in rows if '20' in r['out']]
    if not q:return {'status':'NO_EVENTS'}
    r=max(q,key=lambda x:x['out']['20']['mfe']);p=r['path'];start=p[0]['date'].replace('-','');end=p[-1]['date'].replace('-','')
    report=dict(status='UNAVAILABLE',raw_exact=0,raw_expected=20,adjusted_scale='UNKNOWN')
    try:
        z=stock.get_market_ohlcv_by_date(start,end,r['code'],adjusted=False)
        mp={'시가':'o','고가':'h','저가':'l','종가':'c','거래량':'volume'}
        need(set(mp)<=set(z.columns),'TOP_PATH_SCHEMA')
        z=z.rename(columns=mp);z.index=z.index.strftime('%Y-%m-%d')
        exact=sum(x['date'] in z.index and all(float(z.loc[x['date'],k])==x[k] for k in mp.values()) for x in p)
        report.update(status='MATCH' if exact==20 else 'MISMATCH',raw_exact=exact)
        time.sleep(.6)
        if exact==20:
            try:
                a=stock.get_market_ohlcv_by_date(start,end,r['code'],adjusted=True)
                a.index=a.index.strftime('%Y-%m-%d')
                if all(x['date'] in a.index and float(a.loc[x['date'],'종가'])>0 for x in p):
                    ratios=[float(a.loc[x['date'],'종가'])/x['c'] for x in p]
                    span=100*(max(ratios)/min(ratios)-1)
                    report.update(adjusted_scale='STABLE_WITHIN_0_5_PCT' if span<=.5 else 'CHANGING_SCALE',adjusted_ratio_min=min(ratios),adjusted_ratio_max=max(ratios),adjusted_ratio_span_pct=span)
                    if {'시가','고가','저가','종가'}<=set(a.columns):
                        az=[dict(date=x['date'],o=float(a.loc[x['date'],'시가']),h=float(a.loc[x['date'],'고가']),l=float(a.loc[x['date'],'저가']),c=float(a.loc[x['date'],'종가']),ratio=ratio) for x,ratio in zip(p,ratios)]
                        if az[0]['o']>0 and all(min(x['o'],x['h'],x['l'],x['c'])>0 for x in az):
                            report.update(adjusted_return20=100*(az[-1]['c']/az[0]['o']-1)-.3,adjusted_mfe20=100*(max(x['h'] for x in az)/az[0]['o']-1),adjusted_mae20=100*(min(x['l'] for x in az)/az[0]['o']-1))
                            r['adjusted_path']=az
            except Exception as e:report['adjusted_error']=type(e).__name__
    except Exception as e:report['raw_error']=type(e).__name__
    r['top_path_audit']=report
    return report

def summary(rows):
    out=v.summarize(rows);q=[r for r in rows if '20'in r['out']]
    for h in ('3','5','10','20'):
        x=out[h]
        if x['n']:
            x['win_pct']=100*x['win']/x['n'];x['loss20_pct']=100*x['loss20']/x['n'];x['mfe20_pct']=100*x['mfe20']/x['n']
    flds={'wave_gain':lambda r:r['wave_gain'],'pullback_pct':lambda r:r['pullback_pct'],'volume_ratio':lambda r:r['volume_ratio'],'wave_efficiency':lambda r:r['wave_efficiency'],'pullback_efficiency':lambda r:r['pullback_efficiency'],'compression_before_cross':lambda r:r['compression_before_cross'],'zone_upper_gap':lambda r:r['zone']['zone_upper_gap'],'zone_width':lambda r:r['zone']['zone_width'],'next_zone_gap':lambda r:r['zone']['next_zone_gap'],'space_after_zone':lambda r:r['zone']['space_after_zone']}
    out['feature_medians']={}
    for k,fn in flds.items():
        x=[fn(r) for r in q if fn(r) is not None];out['feature_medians'][k]=dict(n=len(x),median=float(np.median(x)) if x else None)
    return out

def report(rows,years):
    r={}
    for year in ['ALL',*years]:
        a=[x for x in rows if year=='ALL' or x['day'].startswith(year)]
        before=[x for x in a if x['cloud_order']=='BEFORE_BLUE'];other=[x for x in a if x['cloud_order']!='BEFORE_BLUE']
        q=[x for x in a if '20'in x['out']];qw=[x for x in q if x['out']['20']['ret']>0];ql=[x for x in q if x['out']['20']['ret']<=0]
        counts=Counter(round(x['supply']['gap_pct'],8) for x in q if x['supply'].get('gap_pct') is not None)
        s=dict(base=summary(a),cloud_before=summary(before),cloud_other=summary(other),winners=summary(qw),non_winners=summary(ql),prior_gap_unique=len(counts),prior_gap_mode=counts.most_common(1),zones=dict(Counter(x['zone']['zone_position'] for x in q)))
        n=s['base']['20'];b=s['cloud_before']['20']
        s['exploratory_pre_cross_compression']={label:summary([x for x in a if fn(x['compression_before_cross'])]) for label,fn in [('NONE',lambda x:x==0),('1_4',lambda x:1<=x<=4),('5_PLUS',lambda x:x>=5)]}
        s['censor_reasons']=dict(Counter(x.get('censor_reason','UNKNOWN') for x in a if '20' not in x['out']))
        s['retention']=dict(winners=b['win']/n['win'] if n['win'] else None,mfe20=b.get('mfe20',0)/n['mfe20'] if n.get('mfe20',0) else None,tail_loss=b['loss20']/n['loss20'] if n['loss20'] else None)
        # Pre-specified only; no promotion from a single sample.
        if min(b['n'],s['cloud_other']['20']['n'])<30 or min(s['cloud_before']['stocks'],s['cloud_other']['stocks'])<20 or min(s['cloud_before']['dates'],s['cloud_other']['dates'])<20:s['descriptive_gate']='INSUFFICIENT'
        else:
            s['descriptive_gate']='MET' if (b['mean']>0 and b['median']>0 and b['mean']>n['mean'] and b['median']>n['median'] and b['loss20_pct']<=n['loss20_pct'] and (s['retention']['winners'] or 0)>=.8 and (s['retention']['mfe20'] or 0)>=.8) else 'NOT_MET'
        r[year]=s
    return r

def tests():
    assert efficiency([100,102,104])==1 and abs(efficiency([100,105,104])-4/6)<1e-12
    assert efficiency([1,1]) is None
    c=np.full(130,100.);h=c+1;l=c-1;vol=np.full(130,100.)
    z=zones(h,l,vol,c,129);orig=v.supply(h,l,vol,c,129)
    assert abs(z['nearest_center']-orig['center'])<1e-8 and z['zone_upper_gap']>0
    # Adjacent band should merge contiguous bins; above-price future bars do not affect as-of features.
    c2=np.r_[c,1000.];h2=np.r_[h,1001.];l2=np.r_[l,999.];vol2=np.r_[vol,1e9]
    assert zones(h2,l2,vol2,c2,129)==z
    # Full old outcome reference retained.
    v.tests()
    print('TEMPORAL_STRUCTURE_SYNTHETIC_PASS')

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--test',action='store_true');ap.add_argument('--out',type=Path);ap.add_argument('--key',type=Path);args=ap.parse_args()
    if args.test:tests();return
    idx=get_index();cal=list(idx['KOSPI']);need(cal==list(idx['KOSDAQ']),'INDEX_CALENDAR')
    a,man=read_old_archive();histcal=[x for x in cal if x<='2024-12-31'];need(set(a.date)==set(histcal),'OLDER_CALENDAR')
    daily=independent_daily(a,histcal)
    old,hashes=base.archive();need(len(old)==1839800,'REFERENCE_ARCHIVE_COUNT')
    refcal=[x for x in cal if x>='2024-01-01'];need(set(old.date)==set(refcal),'REF_CALENDAR')
    # Verify common 2024 archive same original bytes and row content; both sources read pinned 2024.
    need(man['2024']['sha256']==hashes['2024'],'2024_PIN_PARITY')
    ref,refseg,refchecks=scan(old,refcal,idx,'2025-01-01');del old
    q=[r for r in ref if '20'in r['out']];s=v.summarize(q)['20']
    actual=(len(q),s['win'],s['mean'],s['median'],s['mfe20'],s['mfe_max'])
    need(np.allclose(actual,EXPECTED_REF,rtol=0,atol=1e-9),'REFERENCE_16_PARITY')
    # Verify older years only after previous cohort aggregate reproduced.
    hist,histseg,histchecks=scan(a,histcal,idx,'2022-01-01');del a
    reference=report(ref,['2025','2026']);historical=report(hist,['2022','2023','2024'])
    top_old=top_path_audit(ref);top_new=top_path_audit(hist)
    result=dict(status='RESEARCH_ONLY',authority='NO_PROMOTION',historical=historical,reference=reference,archive_manifest=man,reference_hashes=hashes,calendar_sha256=base.sha(json.dumps(idx,sort_keys=True).encode()),independent_daily=daily,reference_segmentation=refseg,historical_segmentation=histseg,checks={'reference':refchecks,'historical':histchecks},top_path_audit={'reference':top_old,'historical':top_new},limits=['New historical 2022-24 is a retrospective temporal replication, not unseen future OOS','Archive 2021 warmup, 2024 replay warmup separate; results depend on segment start and historical data coverage','Only first 16 mature prior aggregate reproduced, identifier parity verified offline after artifact','Daily allocation resistance zones not original rainbow or actual price-at-volume','No corporate-action completeness or trading status guarantee; raw/adjusted top path only used as screen','Wave efficiency is descriptive, no price shape gate or abandoned strategy re-open','No tuning or live changes; 0.3pp cost assumption and MFE/MAE gross'])
    args.out.mkdir(parents=True,exist_ok=True)
    fp=v.seal(args.out/'cases.sealed.json',dict(reference=ref,historical=hist),args.key.read_bytes());result['key_fingerprint']=fp
    (args.out/'aggregate.json').write_text(json.dumps(base.clean(result),indent=2,sort_keys=True,allow_nan=False)+'\n')
    print('TEMPORAL_RESULT',json.dumps(base.clean(dict(reference=reference['ALL']['base']['20'],historical=historical['ALL']['base']['20'],historical_cloud_before=historical['ALL']['cloud_before']['20'],gate=historical['ALL']['descriptive_gate'],top_path_audit=result['top_path_audit'])),allow_nan=False),flush=True)
if __name__=='__main__':main()
