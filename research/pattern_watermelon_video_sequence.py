"""Video sequence replay; research only, no production writes.
No elapsed-day gate. D0 = first geometric retest after upward crossover,
with a separate higher close in between. D1 open is modeled entry.
"""
import argparse, base64, hashlib, json, os
from collections import Counter
from decimal import Decimal
from pathlib import Path
import numpy as np
import pandas as pd
import pattern_watermelon_pullback_entry as old
import pattern_performance_watermelon_support_context as base
need=old.need
HORIZONS=(3,5,10,20)
SCHEMA="BLUE_ENV20_CASE_AUDIT_RSA_OAEP_SHA256_AES256_GCM_V1"

def contacts(c,h,l,b,cross):
    """State invalidated by first touch or close below, not an arbitrary calendar."""
    a=None
    for i in range(len(c)):
        if cross[i]:
            a=i
            continue
        if a is None:continue
        if not np.isfinite(b[i]):a=None;continue
        if l[i]<=b[i]<=h[i]:
            yield i,a
            a=None
        elif c[i]<b[i]:a=None

def ref_contact(c,h,l,b,cross,i):
    aa=np.flatnonzero(cross[:i])
    if not len(aa) or cross[i] or not l[i]<=b[i]<=h[i]:return None
    a=int(aa[-1])
    if np.all(c[a:i]>=b[a:i]) and not np.any((l[a+1:i]<=b[a+1:i])&(b[a+1:i]<=h[a+1:i])):return a
    return None

def cloud(h,l):
    mid=lambda n:(base.roll(h,n,'max')+base.roll(l,n,'min'))/2
    s=base.lag((mid(9)+mid(26))/2,25);t=base.lag(mid(52),25)
    return np.maximum(s,t),np.minimum(s,t)

def ref_cloud(h,l,i):
    j=i-25
    mid=lambda n:(max(h[j-n+1:j+1])+min(l[j-n+1:j+1]))/2
    p=(mid(9)+mid(26))/2;q=mid(52)
    return max(p,q),min(p,q)

def supply(h,l,v,c,i):
    """Exactly existing dailySupplyProfile prior 120 sessions, not true trade-by-price."""
    h,l,v=h[max(0,i-120):i],l[max(0,i-120):i],v[max(0,i-120):i]
    if len(h)<100 or v.sum()<=0:return dict(grade='UNKNOWN')
    w=max(c[i]*.01,(max(h)-min(l))/400,.01)
    bins={}
    for hi,lo,vol in zip(h,l,v):
        if vol==0:continue
        if hi==lo:
            k=int(np.floor(lo/w));bins[k]=bins.get(k,0)+vol;continue
        for k in range(int(np.floor(lo/w)),int(np.ceil(hi/w))):
            overlap=min(hi,(k+1)*w)-max(lo,k*w)
            if overlap>0:bins[k]=bins.get(k,0)+vol*overlap/(hi-lo)
    need(bins and abs(sum(bins.values())-sum(v))<=max(1e-4,sum(v)*1e-10),'SUPPLY_MASS')
    peak=max(bins.values());keys=[k for k,x in bins.items() if (k+.5)*w>c[i] and x>=.25*peak]
    if not keys:return dict(grade='NONE')
    k=min(keys);r=bins[k]/peak
    return dict(grade='STRONG' if r>=.75 else 'MID' if r>=.5 else 'WEAK',relative_pct=100*r,low=k*w,high=(k+1)*w,center=(k+.5)*w,gap_pct=100*((k+.5)*w/c[i]-1),lower_gap_pct=100*(k*w/c[i]-1))

def ref_supply(h,l,v,c,i):
    h,l,v=h[max(0,i-120):i],l[max(0,i-120):i],v[max(0,i-120):i]
    w=max(c[i]*.01,(max(h)-min(l))/400,.01)
    keys=np.arange(int(np.floor(min(l)/w)),int(np.floor(max(h)/w))+1)
    vals=[]
    for k in keys:
        ranges=h-l
        ov=np.maximum(0,np.minimum(h,(k+1)*w)-np.maximum(l,k*w))
        fr=np.divide(ov,ranges,out=np.zeros(len(h)),where=ranges>0)
        fr+=(ranges==0)&(np.floor(l/w)==k)
        vals.append(np.dot(v,fr))
    vals=np.array(vals)
    hits=np.flatnonzero(((keys+.5)*w>c[i])&(vals>=vals.max()*.25))
    if not len(hits):return 'NONE',None
    k=keys[hits[0]];r=vals[hits[0]]/vals.max()
    return ('STRONG' if r>=.75 else 'MID' if r>=.5 else 'WEAK'),(k+.5)*w

def outcomes(o,h,l,c,i):
    if i+min(HORIZONS)>=len(c):return {}
    price=float(o[i+1]);out={}
    for d in HORIZONS:
        j=i+d
        if j>=len(c):break
        hi=h[i+1:j+1];lo=l[i+1:j+1]
        ret=100*(c[j]/price-1)-old.FEE
        need(abs(ret-float(Decimal(100)*(Decimal(str(c[j]))/Decimal(str(price))-1)-Decimal('.3')))<1e-9,'DECIMAL_RETURN')
        mfe=100*(max(hi)/price-1);mae=100*(min(lo)/price-1)
        need(abs(mfe-float(Decimal(100)*(Decimal(str(max(hi)))/Decimal(str(price))-1)))<1e-9,'DECIMAL_MFE')
        out[str(d)]=dict(ret=ret,mfe=mfe,mae=mae,peak_day=int(np.argmax(hi))+1)
    return out

def seq_class(f,c,a,i,last):
    if i<=a+1:return None,None
    peak=a+1+int(np.argmax(c[a+1:i]))
    if not (c[peak]>c[a] and c[i]<c[peak]):return None,None
    if not (f['active'][i] and f['state'][i]=='MAINTAIN' and last>=0 and last<=a):return 'WAVE_WITHOUT_PRIOR_UPPER',peak
    return ('WAVE_PRIOR_UPPER_CONTINUOUS' if np.all(f['active'][last:i+1]) else 'WAVE_PRIOR_UPPER_INTERRUPTED'),peak

def assess(d,p,cal,idx,days):
    events,v=base.observations(d,p,cal,idx,days)
    print('VIDEO_BASE_PARITY',json.dumps(base.clean(v)),flush=True)
    old.validate_legacy(v)
    frozen=events[(events.event=='SUPPORT')&events['first']&(events.trend=='DOWN224')&(events.duration=='LONG_5_PLUS')]
    look={(r.code,r.day):r for r in frozen.itertuples()};need(len(look)==672,'FROZEN_CONTACTS')
    ci={day:j for j,day in enumerate(cal)};receipts={r['day']:set(r['rows']) for r in p['ids']}
    rows=[];legacy=[];oldseen=set();checks=Counter();legacy_obs=Counter();legacy_mature=Counter()
    for _,g in d.groupby('seg',sort=False):
        if len(g)<225:continue
        g=g.reset_index(drop=True);f=base.features(g);code=g.code.iloc[0]
        ds=g.date.to_numpy();m=g.market.to_numpy();c,o,h,l,vol,amt=[g[k].to_numpy(float) for k in ('close','open','high','low','volume','amount')]
        b=f['blue'];upper,lower=cloud(h,l);last_on=np.maximum.accumulate(np.where(f['on'],np.arange(len(g)),-1))
        above=c>upper
        width=4*pd.Series(c).rolling(20).std(ddof=0).to_numpy()/base.roll(c,20,'mean')
        prev_width=base.lag(width,5);shrink=width<prev_width
        for t in np.flatnonzero(np.isfinite(prev_width)&np.isclose(width,prev_width,atol=1e-12,rtol=1e-10)):
            aa=[int(x) for x in c[t-19:t+1]];zz=[int(x) for x in c[t-24:t-4]];sa=sum(aa);sz=sum(zz)
            va=20*sum(x*x for x in aa)-sa*sa;vz=20*sum(x*x for x in zz)-sz*sz
            shrink[t]=va*sz*sz<vz*sa*sa
        streak=np.zeros(len(c),int);run=0
        for t,flag in enumerate(shrink):
            run=run+1 if flag else 0;streak[t]=run
        clcross=above&~np.r_[False,above[:-1]]&np.isfinite(np.r_[np.nan,upper[:-1]])
        last_cl=np.maximum.accumulate(np.where(clcross,np.arange(len(g)),-1))
        context=(np.arange(len(g))>=224)&(ds>='2025-01-01')&(f['trend']=='DOWN224')&(f['duration']=='LONG_5_PLUS')&(l<=b)&(b<=h)
        oldstrict={}
        for i in np.flatnonzero(context):
            a=old.first_touch_anchor(c,h,l,b,f['cross'],int(i))
            if a is None:continue
            key=(code,ds[i]);legacy_row=look.get(key)
            need((legacy_row is not None)==(c[i]>=b[i]),'LEGACY_SUPPORT_PARITY')
            if legacy_row is None:continue
            oldseen.add(key);gr=old.group(f,i);legacy_obs[gr]+=1
            valid=i+20<len(g) and np.all(m[i:i+21]==m[i])
            need(valid==bool(np.isfinite(legacy_row.ret20)),'LEGACY_MATURITY')
            if valid:
                legacy_mature[(str(ds[i])[:4],gr)]+=1
                out=outcomes(o,h,l,c,i)
                need(abs(out['20']['ret']-legacy_row.ret20)<1e-9,'LEGACY_D20')
                if old.chronology(c,b,h,l,f,int(i),a)[1]:oldstrict[int(i)]=(a,out)
        # Independent exhaustive reference on every eligible emitted touch; legacy exact check also covers old misses.
        actual=dict(contacts(c,h,l,b,f['cross']))
        for t in np.flatnonzero((np.arange(len(c))>=224)&(ds>='2025-01-01')&(l<=b)&(b<=h)&~f['cross']):
            if t not in actual and int(hashlib.sha256((code+ds[t]).encode()).hexdigest()[:8],16)%101==0:
                need(ref_contact(c,h,l,b,f['cross'],int(t)) is None,'CONTACT_MISSED_REFERENCE');checks['noncontact_reference']+=1
        for i,a in actual.items():
            if i<224 or ds[i]<'2025-01-01':continue
            need(a==ref_contact(c,h,l,b,f['cross'],i),'CONTACT_REFERENCE');checks['contact_reference']+=1
            last=int(last_on[i])
            if f['on'][i]:last=int(last_on[i-1])
            cls,pk=seq_class(f,c,a,i,last)
            if cls is None:continue
            # no input from the outcome interval
            need(np.allclose([upper[i],lower[i]],ref_cloud(h,l,i),rtol=0,atol=1e-9),'CLOUD_REFERENCE');checks['cloud_reference']+=1
            sup=supply(h,l,vol,c,i)
            if i in oldstrict or int(hashlib.sha256((code+ds[i]).encode()).hexdigest()[:8],16)%17==0:
                grade,center=ref_supply(h,l,vol,c,i)
                need(grade==sup['grade'] and (center is None or abs(center-sup['center'])<1e-8),'SUPPLY_REFERENCE');checks['supply_reference']+=1
            if above[i]:
                k=int(last_cl[i])
                order=('BEFORE_BLUE' if k<a else 'SAME_BLUE' if k==a else 'AFTER_BLUE') if k>=0 and np.all(above[k:i+1]) else 'UPPER_NO_OBSERVED_CROSS'
                cloud_state='ABOVE'
            else:order='NOT_ABOVE';cloud_state='BELOW' if c[i]<lower[i] else 'INSIDE'
            volratio=float(np.mean(vol[pk+1:i+1])/np.mean(vol[a:pk+1]));den=float(np.mean(amt[a:pk+1]));amtratio=float(np.mean(amt[pk+1:i+1])/den) if den>0 else None
            # Record actual unbounded duration of BB20 shrinkage (unlike capped legacy).
            j=i-1;pre_cross=int(streak[a-1]);start=max(0,a-1-pre_cross)
            md=np.sign(np.diff(c[start:a]));md=md[md!=0];turns=int(np.sum(md[1:]!=md[:-1]))
            day=ds[i];mk=m[i];k=ci[day]
            audit=bool(i>=40 and g.audit_match.iloc[i-40:i+1].sum()>=21 and not g.audit_conflict.iloc[i-40:i+1].any() and i+20<len(g) and g.audit_match.iloc[i:i+21].all() and code in receipts.get(day,set()))
            end=i+1
            while end<len(g) and end<=i+20 and m[end]==m[i]:end+=1
            out=outcomes(o[:end],h[:end],l[:end],c[:end],i)
            r=dict(code=code,day=day,market=mk,market_dir=('UNKNOWN_INDEX_UNAVAILABLE' if idx is None else 'DOWN' if idx[mk][day]<idx[mk][cal[k-1]] else 'NOT_DOWN'),cross_day=ds[a],peak_day=ds[pk],onset_day=ds[last] if last>=0 else None,age=i-a,onset_age=i-last if last>=0 else None,classification=cls,held=bool(c[i]>=b[i]),trend=str(f['trend'][i]),duration=str(f['duration'][i]),compression_days=int(streak[j]),compression_before_cross=pre_cross,compression_close_turns=turns,upper_green=bool(f['upper_green'][i]),upper_red=bool(f['upper_red'][i]),lower_red=bool(c[i]>b[i]),blue=float(b[i]),anchor_close=float(c[a]),peak_close=float(c[pk]),close=float(c[i]),wave_gain=100*(c[pk]/c[a]-1),pullback_pct=100*(c[i]/c[pk]-1),volume_ratio=volratio,amount_ratio=amtratio,cloud=cloud_state,cloud_order=order,cloud_upper=float(upper[i]),cloud_lower=float(lower[i]),supply=sup,audit=audit,legacy=(i in oldstrict),out=out)
            if i in oldstrict:
                need(a==oldstrict[i][0] and r['held'] and cls.startswith('WAVE_PRIOR_UPPER') and abs(out['20']['ret']-oldstrict[i][1]['20']['ret'])<1e-9,'LEGACY_STRICT_SEQUENCE')
                r['path']=[dict(d=t-i,date=ds[t],o=o[t],h=h[t],l=l[t],c=c[t],blue=b[t],volume=vol[t]) for t in range(i,i+21)]
                legacy.append(r)
            rows.append(r)
        need(set(oldstrict)<=set(actual),'LEGACY_STRICT_MISSING')
    need(oldseen==set(look) and tuple(legacy_obs[x] for x in old.GROUPS)==old.EXPECTED_OBS,'LEGACY_OBS')
    for year in ('2025','2026'):need(tuple(legacy_mature[(year,x)] for x in old.GROUPS)==old.EXPECTED[year],'LEGACY_MATURE')
    need(Counter(r['day'][:4] for r in legacy)=={'2025':9,'2026':4},'LEGACY_STRICT_13')
    for yr,expected in [('2025',(14.10067046021811,8.945283018867933,6,-2.800000000000002,3)),('2026',(49.77295062244616,-2.491848371083105,2,-10.716666666666663,2))]:
        z=[r['out']['20'] for r in legacy if r['day'].startswith(yr)];ret=[x['ret'] for x in z]
        actual=(np.mean(ret),np.median(ret),sum(x>0 for x in ret),min(ret),sum(x['mfe']>=20 for x in z))
        need(np.allclose(actual,expected,rtol=0,atol=1e-9),'LEGACY_STRICT_AGGREGATE_PARITY_'+yr)
    need(len({(r['code'],r['day']) for r in rows})==len(rows),'DUPLICATE')
    return rows,legacy,v,dict(checks)

def summarize(rows):
    a=dict(observed=len(rows),stocks=len({r['code'] for r in rows}),dates=len({r['day'] for r in rows}))
    for h in map(str,HORIZONS):
        q=[r for r in rows if h in r['out']];z=[r['out'][h] for r in q];ret=[r['ret'] for r in z];mfe=[r['mfe'] for r in z];mae=[r['mae'] for r in z]
        s=old.stats(ret)
        if z:
            best=max(z,key=lambda x:x['mfe'])
            s.update(mfe_mean=float(np.mean(mfe)),mfe_median=float(np.median(mfe)),mfe_max=best['mfe'],mfe_max_day=best['peak_day'],mfe20=sum(x>=20 for x in mfe),mfe10=sum(x>=10 for x in mfe),mfe5=sum(x>=5 for x in mfe),mae_median=float(np.median(mae)),mae20=sum(x<=-20 for x in mae),max_close_return=max(ret),mean_excluding_max=float((sum(ret)-max(ret))/(len(ret)-1)) if len(ret)>1 else None,equal_date_mean=float(pd.DataFrame({'ret':ret,'day':[r['day'] for r in q]}).groupby('day').ret.mean().mean()))
        s['unavailable']=len(rows)-len(q);a[h]=s
    return a

def report(rows):
    result={}
    for yr in ['2025','2026','2026_AUDITED','ALL']:
        q=[r for r in rows if (yr=='ALL' or r['day'].startswith(yr[:4])) and (yr!='2026_AUDITED' or r['audit'])]
        prior=[r for r in q if r['classification'].startswith('WAVE_PRIOR_UPPER') and r['held']]
        sets={'LEGACY_13':[r for r in q if r['legacy']], 'UNBOUNDED_PRIOR_HELD':prior,'WAVE_WITHOUT_PRIOR_UPPER_HELD':[r for r in q if r['classification']=='WAVE_WITHOUT_PRIOR_UPPER' and r['held']], 'UNBOUNDED_PRIOR_CLOSE_BELOW':[r for r in q if r['classification'].startswith('WAVE_PRIOR_UPPER') and not r['held']], 'LEGACY_CONTEXT_EXTENDED':[r for r in prior if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS']}
        r={k:summarize(z) for k,z in sets.items()}
        for k in ('UNBOUNDED_PRIOR_HELD','LEGACY_CONTEXT_EXTENDED'):
            p=sets[k]
            dims={'age':lambda r:'1_9' if r['age']<=9 else '10_20' if r['age']<=20 else '21_PLUS',
                'water_onset_age':lambda r:'1_10' if r['onset_age']<=10 else '11_20' if r['onset_age']<=20 else '21_PLUS',
                'water_continuity':lambda r:r['classification'],'cloud':lambda r:r['cloud'],'cloud_order':lambda r:r['cloud_order'],'supply':lambda r:r['supply']['grade'],
                'volume':lambda r:'PULLBACK_CONTRACTION' if r['volume_ratio']<1 else 'NO_CONTRACTION','amount':lambda r:'UNKNOWN' if r['amount_ratio'] is None else 'PULLBACK_CONTRACTION' if r['amount_ratio']<1 else 'NO_CONTRACTION',
                'trend':lambda r:r['trend'],'duration':lambda r:r['duration'],'pre_cross_compression':lambda r:'NONE' if r['compression_before_cross']==0 else '1_4' if r['compression_before_cross']<5 else '5_PLUS', 'upper_colors':lambda r:'BOTH' if r['upper_green'] and r['upper_red'] else 'GREEN_ONLY' if r['upper_green'] else 'RED_ONLY' if r['upper_red'] else 'NONE','market':lambda r:r['market_dir']}
            r[k+'_STRATA']={dim:{z:summarize([x for x in p if fn(x)==z]) for z in sorted({fn(x) for x in p})} for dim,fn in dims.items()}
        result[yr]=r
    return result

def seal(path,obj,pem):
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding,rsa
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    pub=serialization.load_pem_public_key(pem);need(isinstance(pub,rsa.RSAPublicKey) and pub.key_size>=3072,'KEY')
    fp=hashlib.sha256(pub.public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)).hexdigest()
    need(fp=='9e07f9296b1f8141656a4d14f760e62124fdab8ee83bac57d05b916c5959628d','FROZEN_PUBLIC_KEY')
    key,nonce=AESGCM.generate_key(bit_length=256),os.urandom(12);raw=json.dumps(base.clean(obj),allow_nan=False).encode()
    enc=lambda x:base64.b64encode(x).decode()
    path.write_text(json.dumps(dict(schema=SCHEMA,key_fingerprint=fp,wrapped_key=enc(pub.encrypt(key,padding.OAEP(mgf=padding.MGF1(hashes.SHA256()),algorithm=hashes.SHA256(),label=None))),nonce=enc(nonce),ciphertext=enc(AESGCM(key).encrypt(nonce,raw,(SCHEMA+'|'+fp).encode())))))
    return fp

def tests():
    c=np.full(100,105.);b=np.full(100,100.);h=c+1;l=c-1;cross=np.zeros(100,bool);cross[2]=True;l[35]=99.;l[40]=99.
    need(list(contacts(c,h,l,b,cross))==[(35,2)],'UNBOUNDED_FIRST')
    need(ref_contact(c,h,l,b,cross,35)==2 and ref_contact(c,h,l,b,cross,40) is None,'REFERENCE_FIRST')
    c[20]=98;h[20]=99;l[20]=97;need(list(contacts(c,h,l,b,cross))==[],'CLOSE_BELOW_RESETS')
    h=np.arange(130,dtype=float)+110;l=h-10;c=h-5;v=np.ones(130)*100
    u,d=cloud(h,l);need(np.allclose((u[125],d[125]),ref_cloud(h,l,125)),'CLOUD')
    s=supply(h,l,v,c,125);g,p=ref_supply(h,l,v,c,125);need(g==s['grade'] and (p is None or abs(p-s['center'])<1e-8),'SUPPLY')
    h[126:]=1e5;l[126:]=1e5;c[126:]=1e5;v[126:]=1e8
    need(s==supply(h,l,v,c,125) and np.allclose((u[125],d[125]),tuple(x[125] for x in cloud(h,l))),'NO_FUTURE_CONTEXT')
    z=outcomes(np.ones(22)*100,np.r_[100,120,np.ones(20)*105],np.ones(22)*95,np.ones(22)*102,0)
    need(outcomes(np.ones(1),np.ones(1),np.ones(1),np.ones(1),0)=={},'UNMATURE_LAST_D0')
    need(z['20']['peak_day']==1 and abs(z['20']['mfe']-20)<1e-9 and abs(z['20']['ret']-1.7)<1e-9,'MFE_NOT_TERMINAL')
    summary=summarize([dict(code='000000',day='2025-01-01',out=z)])
    need(json.loads(json.dumps(base.clean(summary),allow_nan=False))['20']['mfe_max']==z['20']['mfe'],'SUMMARY_JSON')
    print('VIDEO_SEQUENCE_SYNTHETIC_PASS')

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--test',action='store_true');ap.add_argument('--private',type=Path);ap.add_argument('--out',type=Path);ap.add_argument('--key',type=Path);a=ap.parse_args()
    if a.test:tests();return
    from pattern_performance_env20_amount20_downside import load_index
    hashes={'ledger_sha256':old.sha(a.private/'ledger.jsonl'),'proof_sha256':old.sha(a.private/'proof.json')}
    revision=not all(hashes[k]==old.SOURCE_HASH[k] for k in hashes)
    print('SOURCE_HASH_RECONCILIATION',json.dumps(dict(revised=revision,actual=hashes,previous={k:old.SOURCE_HASH[k] for k in hashes})),flush=True)
    ar,ah=base.archive();need(ah==old.ARCHIVE_HASH,'FROZEN_ARCHIVE');l,p,days=base.audited(a.private)
    # These exact source bytes were reconciled against the 723-session official
    # KRX calendar in the earlier successful run 50516313275. Reconstruct only
    # its date set if KRX is temporarily unreachable; never invent index prices.
    frozen_dates=sorted(set(ar.date)|set(l.date[l.date>ar.date.max()]))
    need(len(frozen_dates)==723 and frozen_dates[0]==base.START and frozen_dates[-1]==base.ASOF,'FROZEN_DATE_SCOPE')
    post=list(pd.bdate_range('2026-12-04',base.ASOF).strftime('%Y-%m-%d'))
    need([x for x in frozen_dates if x>'2026-12-03']==post,'POST_ARCHIVE_SESSION_SET')
    try:idx=load_index(base.START,base.ASOF)
    except Exception as exc:
        print('KRX_UNAVAILABLE_USING_PREVIOUSLY_RECONCILED_FROZEN_DATE_SET',type(exc).__name__,flush=True)
        idx=None
    if idx is None:
        cal=frozen_dates;hashes['calendar_sha256']=None;calendar_authority='FROZEN_PREVIOUSLY_KRX_RECONCILED_SOURCE_DATES_NO_INDEX'
    else:
        cal=list(idx['KOSPI']);need(cal==frozen_dates,'INDEX_DATE_SCOPE')
        hashes['calendar_sha256']=base.sha(json.dumps(idx,sort_keys=True).encode())
        need(hashes['calendar_sha256']==old.SOURCE_HASH['calendar_sha256'],'FROZEN_INDEX_VALUES')
        calendar_authority='LIVE_KRX_EXACT_PRIOR_HASH'
    d,info=base.merge_inputs(ar,l,days,cal);del ar,l
    info.update(calendar_authority=calendar_authority,prior_verified_calendar_sha256=old.SOURCE_HASH['calendar_sha256'],calendar_dates_sha256=base.sha(json.dumps(cal).encode()),market_index_available=idx is not None)
    info['source_revision']=revision
    print('VIDEO_SOURCE',json.dumps(base.clean(info)),flush=True)
    need(info['archive_rows']==1839800 and info['ledger_verified_days']==120 and info['overlap_ohlcv_market_exact']>=283851 and info['overlap_ohlcv_market_conflicts']==0 and info['overlap_amount_conflicts']==0 and info['archive_only_overlap_dates']==0,'REVISED_SOURCE_INDEPENDENT_OVERLAP')
    if not revision:need(info['ledger_rows']==318424 and info['overlap_ohlcv_market_exact']==283851,'FROZEN_SOURCE')
    rows,legacy,valid,checks=assess(d,p,cal,idx,days);del d
    a.out.mkdir(parents=True,exist_ok=True)
    # Only encrypted identified event rows; public aggregate contains no codes/dates.
    fp=seal(a.out/'cases.sealed.json',dict(legacy=legacy,observations=[{k:v for k,v in r.items() if k!='path'} for r in rows]),a.key.read_bytes())
    result=dict(status='RESEARCH_ONLY',authority='NO_PROMOTION',source=info,archive_hashes=ah,**hashes,validation=valid,reference_checks=checks,legacy_count=len(legacy),key_fingerprint=fp,splits=report(rows),limits=['Video formulas not established: existing G79/G111, cloud and daily supply profile are proxies','No stop or live changes; D1 open, horizon close minus 0.3 percentage points; MFE and MAE gross from intraday highs/lows','2025 and 2026 historical, not new OOS; overlapping events not independent','Corporate actions/trading status not independently verified; archive missing ledger-only rows; amount differences possible','No 9/10 timing gate; age buckets descriptive only; 224/BB context is not required for expanded cohort','A revised EOD source can proceed only after exact independent overlap, frozen G80 sample/membership/eligibility and legacy 13 aggregate parity; previous individual identifiers unavailable, so identity parity not asserted','No original rainbow indicator or intraday volume-at-price reconstruction'])
    (a.out/'aggregate.json').write_text(json.dumps(base.clean(result),indent=2,sort_keys=True,allow_nan=False)+'\n')
    print('VIDEO_RESULT',json.dumps(base.clean({'legacy':len(legacy),'checks':checks,'prior_held':result['splits']['ALL']['UNBOUNDED_PRIOR_HELD']['20']}),allow_nan=False),flush=True)
if __name__=='__main__':main()
