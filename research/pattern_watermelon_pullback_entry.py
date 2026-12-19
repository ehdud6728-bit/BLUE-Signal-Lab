"""Chronological entry-only research. No production or DB writes."""
import argparse, hashlib, json, math
from collections import Counter
from decimal import Decimal
from pathlib import Path
import numpy as np
import pandas as pd
import pattern_performance_watermelon_support_context as base

H=20; FEE=.3
POLICIES=('IMMEDIATE','REBOUND_5','PULLBACK_REBOUND_5','PULLBACK_RETEST_5','REBOUND_10','PULLBACK_REBOUND_10')
GROUPS=('A_FIRST_MAINTAIN_PRIOR_ON','B_FIRST_NO_UPPER','C_FIRST_OTHER_UPPER')
TYPES=('FIRST_SUPPORT','FIRST_TOUCH_CLOSE_BELOW')
EXPECTED={'2025':(142,241,17),'2026':(46,195,5),'2026_AUDITED':(8,21,0)}
EXPECTED_OBS=(199,450,23)
SOURCE_HASH={
'ledger_sha256':'b336926c3e8cba9e325fa397d79c5cc8fdf23257761f1e664c491bf876fec398',
'proof_sha256':'743ee775cbfbe38b6cf7400564a6d2b986f2f6d9d95a190d023b834babc4f016',
'calendar_sha256':'ea0d4dc8ebe4c478cea49bde19aedaceda0f609c78a74f675f5d6750b91ae9a6'}
ARCHIVE_HASH={'2024':'b0c38943e67637d5faf88429880092cf0f46a394be39860dd3bcd0b04231bccb','2025':'2bfd93c217eb74263bc5020b23fa6debb6b02531c11eaccc2826639bc191559e','2026':'00c161953c815bab74974f07e040150c20dfc8b93201d83cd912358f5744845d'}

def need(v,msg):
    if not v:raise ValueError(msg)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def group(f,i):
    return GROUPS[0] if f['active'][i] and f['state'][i]=='MAINTAIN' and f['recent_on'][i] else GROUPS[1] if not f['active'][i] else GROUPS[2]

def first_touch_anchor(c,h,l,b,cross,i):
    """Independent first geometric contact after most recent upward crossover.
    C_D0 is deliberately not required to be above B. D0 contact may fail.
    """
    if not (i>=224 and np.isfinite(b[i]) and l[i]<=b[i]<=h[i]):return None
    anchors=np.flatnonzero(cross[i-9:i])
    if not len(anchors):return None
    a=i-9+int(anchors[-1])
    if not np.all(c[a:i]>=b[a:i]):return None
    if np.any((l[a+1:i]<=b[a+1:i])&(b[a+1:i]<=h[a+1:i])):return None
    return a

def chronology(c,blue,h,l,f,i,a):
    # User's sequence: a separate higher close after crossover, then D0 pullback.
    wave=i>a+1 and float(np.max(c[a+1:i]))>c[a] and c[i]<float(np.max(c[a+1:i]))
    ons=np.flatnonzero(f['on'][i-10:i]);last=(i-10+int(ons[-1])) if len(ons) else None
    strict=bool(group(f,i)==GROUPS[0] and wave and last is not None and last<=a)
    return bool(wave),strict

def stage(c,h,l,b,window):
    """Return the earliest confirmed close index, 0=D0; entries are +1.
    PULLBACK requires a strictly earlier post-D0 down-close.
    Retest can be bought before strong rebound if close held the line.
    """
    need(window<len(c)-1 and len(c)==len(h)==len(l)==len(b),'WINDOW')
    re=pb=retest=None;down_seen=False
    for j in range(1,window+1):
        down=c[j]<c[j-1]
        bounce=c[j]>h[j-1] and c[j]>=b[j]
        if bounce and re is None:re=j
        if bounce and down_seen and pb is None:pb=j
        if down and l[j]<=b[j]<=h[j] and c[j]>=b[j] and retest is None:retest=j
        if down:down_seen=True
    return re,pb,retest

def ref_stage(c,h,l,b,window):
    # Independent enumeration: for each eligible close, search strictly earlier
    # post-D0 declines; no mutable state and no peeking at next day's bar.
    touches=[j for j in range(1,window+1) if c[j]<c[j-1] and l[j]<=b[j]<=min(h[j],c[j])]
    bounce=[j for j in range(1,window+1) if c[j]>h[j-1] and c[j]>=b[j]]
    down=[j for j in range(1,window+1) if c[j]-c[j-1]<0]
    pick=lambda q:min(q) if q else None
    return pick(bounce),pick([j for j in bounce if any(k<j for k in down)]),pick(touches)

def paths(o,h,l,c,b):
    need(len(o)==len(h)==len(l)==len(c)==len(b)==H+1,'PATH_LENGTH')
    need(np.isfinite(b).all() and np.isfinite(o).all() and (o>0).all(),'INVALID_PATH')
    q5=stage(c,h,l,b,5);q10=stage(c,h,l,b,10)
    need(q5==ref_stage(c,h,l,b,5) and q10==ref_stage(c,h,l,b,10),'REFERENCE_STAGE')
    confirmations=(0,q5[0],q5[1],q5[2],q10[0],q10[1])
    out={}
    for p,j in zip(POLICIES,confirmations):
        if j is None:
            out[p]=dict(entry=None,ret=0.,mfe=None,mae=None,price_diff=None);continue
        k=j+1
        need(1<=k<=H,'ENTRY_RANGE')
        price=float(o[k]);ret=100*(float(c[-1])/price-1)-FEE
        independent=Decimal(100)*(Decimal(str(c[-1]))/Decimal(str(o[k]))-1)-Decimal('.3')
        need(abs(ret-float(independent))<1e-9,'DECIMAL_PATH')
        out[p]=dict(entry=int(k),ret=ret,mfe=100*(float(h[k:].max())/price-1),mae=100*(float(l[k:].min())/price-1),price_diff=100*(price/float(o[1])-1))
    return out

def validate_legacy(v):
    r=v['receipt_membership'];need(v['sample_total']==4288 and v['sample_checks']=={'MATCH':4288,'MISSING_REPLAY':0} and r['days']==67 and r['exact_membership_days']==67 and r['stored_total']==r['replay_total']==140595 and r['stored_missing_replay']==r['replay_missing_stored']==0 and v['duration_exact_checks']==1888 and v['duration_mismatch']==0 and v['eligible_signal_dates']==479 and v['eligible_stock_days']==1090772 and v['observations']==185580,'FROZEN_PARITY')

def assess(d,p,cal,idx,days):
    events,v=base.observations(d,p,cal,idx,days);validate_legacy(v)
    c=events[(events.event=='SUPPORT')&events['first']&(events.trend=='DOWN224')&(events.duration=='LONG_5_PLUS')]
    look={(r.code,r.day):r for r in c.itertuples()};need(len(look)==672,'FROZEN_CONTACTS')
    receipts={r['day']:set(r['rows']) for r in p['ids']};ix={day:j for j,day in enumerate(cal)}
    rows=[];observed=Counter();seen=set();maturity=Counter();audit_checks=0
    for _,g in d.groupby('seg',sort=False):
        if len(g)<225:continue
        g=g.reset_index(drop=True);f=base.features(g)
        code=g.code.iloc[0];ds=g.date.to_numpy();m=g.market.to_numpy()
        cc,oo,hh,ll=[g[k].to_numpy(float) for k in ('close','open','high','low')];b=f['blue']
        context=(np.arange(len(g))>=224)&(ds>='2025-01-01')&(f['trend']=='DOWN224')&(f['duration']=='LONG_5_PLUS')&(ll<=b)&(b<=hh)
        for i in np.flatnonzero(context):
            a=first_touch_anchor(cc,hh,ll,b,f['cross'],int(i))
            if a is None:continue
            day=ds[i];key=(code,day);legacy=look.get(key)
            typ=TYPES[0] if cc[i]>=b[i] else TYPES[1]
            need((legacy is not None)==(typ==TYPES[0]),'FIRST_CONTACT_DEFINITION_PARITY')
            gr=group(f,i);w,strict=chronology(cc,b,hh,ll,f,int(i),a)
            observed[(typ,gr)]+=1
            if legacy is not None:seen.add(key)
            valid=i+H<len(g) and np.all(m[i:i+H+1]==m[i])
            if legacy is not None:need(valid==bool(np.isfinite(legacy.ret20)),'MATURITY_PARITY')
            if not valid:continue
            maturity[(typ,gr)]+=1
            a_match=g.audit_match.iloc[max(0,i-40):i+1]
            audit=bool(len(a_match)==41 and a_match.sum()>=21 and not g.audit_conflict.iloc[i-40:i+1].any() and g.audit_match.iloc[i:i+H+1].all() and code in receipts.get(day,set()))
            if legacy is not None:need(audit==bool(legacy.audit20),'AUDIT_PARITY');audit_checks+=1
            s=slice(i,i+H+1)
            ret=paths(oo[s],hh[s],ll[s],cc[s],b[s])
            if legacy is not None:need(abs(ret['IMMEDIATE']['ret']-legacy.ret20)<1e-9,'LEGACY_RETURN_PARITY')
            mark=m[i];j=ix[day];direction='DOWN' if idx[mark][day]<idx[mark][cal[j-1]] else 'NOT_DOWN'
            rows.append(dict(code=code,day=day,market=mark,market_dir=direction,type=typ,group=gr,wave=w,strict=strict,audit=audit,policies=ret))
    need(seen==set(look),'MISSING_LEGACY_CONTACT')
    need(tuple(observed[(TYPES[0],g)] for g in GROUPS)==EXPECTED_OBS,'OBSERVED_GROUP_PARITY')
    need(sum(maturity[(TYPES[0],g)] for g in GROUPS)==646 and audit_checks==646,'MATURE_GROUP_PARITY')
    need(len({(r['code'],r['day']) for r in rows})==len(rows),'DUPLICATE_MATURE')
    pop={t:{g:dict(observed=observed[t,g],mature=maturity[t,g],unavailable=observed[t,g]-maturity[t,g]) for g in GROUPS} for t in TYPES}
    return rows,pop,v

def stats(values):
    n=len(values)
    if not n:return dict(n=0,mean=None,median=None,win=0,loss10=0,loss20=0,worst=None)
    a=np.array(values,dtype=float)
    return dict(n=n,mean=float(a.mean()),median=float(np.median(a)),win=int((a>0).sum()),loss10=int((a<=-10).sum()),loss20=int((a<=-20).sum()),worst=float(a.min()))

def summarize(rows,do_sensitivity=True):
    out={};n=len(rows);baseline=[r['policies']['IMMEDIATE'] for r in rows]
    for mode in POLICIES:
        qq=[r['policies'][mode] for r in rows];vv=[z['ret'] for z in qq];entered=[z for z in qq if z['entry'] is not None]
        z=stats(vv);z.update(entered=len(entered),missed=n-len(entered),traded=stats([a['ret'] for a in entered]),
            baseline_winners=sum(a['ret']>0 for a in baseline),
            retained_winners=sum(a['ret']>0 and b['ret']>0 for a,b in zip(baseline,qq)),
            skipped_winners=sum(a['ret']>0 and b['entry'] is None for a,b in zip(baseline,qq)),
            entered_but_lost_winners=sum(a['ret']>0 and b['entry'] is not None and b['ret']<=0 for a,b in zip(baseline,qq)),
            rescued10=sum(a['ret']<=-10 and b['ret']>-10 for a,b in zip(baseline,qq)),
            rescued20=sum(a['ret']<=-20 and b['ret']>-20 for a,b in zip(baseline,qq)),
            new_loss10=sum(a['ret']>-10 and b['ret']<=-10 for a,b in zip(baseline,qq)),
            new_loss20=sum(a['ret']>-20 and b['ret']<=-20 for a,b in zip(baseline,qq)),
            baseline_mfe20=sum(a['mfe']>=20 for a in baseline),
            retained_mfe20=sum(a['mfe']>=20 and b['mfe'] is not None and b['mfe']>=20 for a,b in zip(baseline,qq)),
            mfe20=sum(a['mfe']>=20 for a in entered),mae20=sum(a['mae']<=-20 for a in entered),
            entry_days=dict(Counter(str(a['entry']) for a in entered)),
            median_entry_delay=float(np.median([a['entry']-1 for a in entered])) if entered else None,
            median_price_diff=float(np.median([a['price_diff'] for a in entered])) if entered else None,
            cheaper=sum(a['price_diff']<0 for a in entered),
            dearer=sum(a['price_diff']>0 for a in entered),
            equal_date_mean=float(pd.DataFrame({'day':[r['day'] for r in rows],'ret':vv}).groupby('day').ret.mean().mean()) if n else None)
        out[mode]=z
    if n>1 and do_sensitivity:
        # Same single maximum baseline event removed for every policy; no data correction.
        k=max(range(n),key=lambda j:baseline[j]['ret']);other=[r for j,r in enumerate(rows) if j!=k]
        out['one_max_baseline_sensitivity']=dict(removed_immediate_return=baseline[k]['ret'],n=len(other),policies={p:stats([r['policies'][p]['ret'] for r in other]) for p in POLICIES})
    return out

def group_summary(rows):
    return dict(n=len(rows),stocks=len({r['code'] for r in rows}),dates=len({r['day'] for r in rows}),wave=sum(r['wave'] for r in rows),strict=sum(r['strict'] for r in rows),policies=summarize(rows))

def report(rows):
    output={}
    for year in ('2025','2026','2026_AUDITED'):
        p=[r for r in rows if r['day'].startswith(year[:4]) and (year!='2026_AUDITED' or r['audit'])]
        result={}
        for t in TYPES:
            q=[r for r in p if r['type']==t]
            a=[r for r in q if r['group']==GROUPS[0]]
            result[t]={g:group_summary([r for r in q if r['group']==g]) for g in GROUPS}
            result[t]['ALL']=group_summary(q)
            result[t]['STRICT_SEQUENCE']=group_summary([r for r in a if r['strict']])
            result[t]['NON_STRICT_A']=group_summary([r for r in a if not r['strict']])
            result[t]['A_MARKET_CONTEXT']={m+'_'+d:group_summary([r for r in a if r['market']==m and r['market_dir']==d]) for m in ('KOSPI','KOSDAQ') for d in ('DOWN','NOT_DOWN')}
        need(tuple(result[TYPES[0]][g]['n'] for g in GROUPS)==EXPECTED[year],'PERIOD_PARITY_'+year)
        output[year]=result
    return output

def gate(g):
    a=g['policies']['IMMEDIATE'];b=g['policies']['PULLBACK_REBOUND_5']
    if g['n']<30 or g['stocks']<20 or g['dates']<10 or not a['baseline_winners']:
        return 'INSUFFICIENT'
    return 'MET_DESCRIPTIVE' if b['mean']>a['mean'] and b['median']>a['median'] and b['equal_date_mean']>a['equal_date_mean'] and b['loss10']<=a['loss10'] and b['loss20']<=a['loss20'] and b['retained_winners']/a['baseline_winners']>=.8 else 'NOT_MET'

def tests():
    c=np.array([100.,105.,102.,108.,107.,110.,109.,110.,110.,110.,110.,110.,110.,110.,110.,110.,110.,110.,110.,110.,120.])
    o=c.copy();h=c+1;l=c-1;b=np.full(len(c),100.)
    # D1 breaks D0 high, D2 is down, D3 is first confirmed rebound.
    need(stage(c,h,l,b,5)[:2]==(1,3),'SEQUENCE')
    ret=paths(o,h,l,c,b);need(ret['REBOUND_5']['entry']==2 and ret['PULLBACK_REBOUND_5']['entry']==4,'NEXT_OPEN')
    # No future mutation can change historical decisions at a fixed window.
    cc=c.copy();cc[6:]=50;hh=h.copy();hh[6:]=51;ll=l.copy();ll[6:]=49
    need(stage(cc,hh,ll,b,5)==stage(c,h,l,b,5),'NO_LOOKAHEAD')
    flat=np.full(21,100.);need(paths(flat,flat+1,flat-1,flat,b)['PULLBACK_REBOUND_5']['entry'] is None,'NO_ENTRY')
    gap=o.copy();gap[4]=150.;p=paths(gap,h,l,c,b)['PULLBACK_REBOUND_5'];need(p['ret']<0 and p['entry']==4,'GAP_ACTUAL_OPEN')
    weak=c.copy();weak[2]=100.;lh=weak-1;hh2=weak+1;need(stage(weak,hh2,lh,b,5)[2]==2,'RETEST')
    # Contact may finish below line; crossover history constrains anchor.
    z=np.full(230,102.);bb=np.full(230,100.);hi=z+1;lo=z-1;cross=np.zeros(230,bool);cross[224]=True
    z[228]=99.;hi[228]=101.;lo[228]=98.
    need(first_touch_anchor(z,hi,lo,bb,cross,228)==224,'BELOW_CONTACT')
    lo[227]=99.;need(first_touch_anchor(z,hi,lo,bb,cross,228) is None,'EARLIER_TOUCH')
    print('PULLBACK_ENTRY_SEQUENCE_TESTS_PASS')

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--test',action='store_true');ap.add_argument('--private',type=Path);ap.add_argument('--out',type=Path);a=ap.parse_args()
    if a.test:tests();return
    from pattern_performance_env20_amount20_downside import load_index
    idx=load_index(base.START,base.ASOF);cal=list(idx['KOSPI']);need(cal[0]==base.START and cal[-1]==base.ASOF,'INDEX_SCOPE')
    hashes={'ledger_sha256':sha(a.private/'ledger.jsonl'),'proof_sha256':sha(a.private/'proof.json'),'calendar_sha256':base.sha(json.dumps(idx,sort_keys=True).encode())}
    need(hashes==SOURCE_HASH,'FROZEN_MANIFEST')
    ar,ah=base.archive();need(ah==ARCHIVE_HASH,'FROZEN_ARCHIVE');l,p,days=base.audited(a.private)
    d,info=base.merge_inputs(ar,l,days,cal);del ar,l
    need(info['archive_rows']==1839800 and info['ledger_rows']==318424 and info['ledger_verified_days']==120 and info['overlap_ohlcv_market_exact']==283851 and info['overlap_ohlcv_market_conflicts']==0,'FROZEN_SOURCE')
    print('ENTRY_SOURCE',json.dumps(base.clean(info)),flush=True)
    rows,pop,v=assess(d,p,cal,idx,days);del d
    r=report(rows)
    checks={y:{g:gate(r[y][TYPES[0]][g]) for g in (GROUPS[0],'STRICT_SEQUENCE')} for y in r}
    out=dict(status='RESEARCH_ONLY',authority='NO_PROMOTION',source=info,archive_hashes=ah,**hashes,validation=v,population=pop,reference_paths=len(rows),reference_trigger_comparisons=2*len(rows),decimal_return_checks=sum(z['entry'] is not None for row in rows for z in row['policies'].values()),splits=r,descriptive_gate=checks,limits=['Historical observed cohorts not independent OOS','No stop, all exit D0+20; uninvested cash zero; modeled next session open, no execution evidence','First wave and rebound are research proxies, not original video formula; no production change','Corporate actions and trading status not independently verified; missing archive 5354 ledger-only rows remain','Same 672 known first-support rows, supplemental below-close contact is separately reported; 118 ENV20 not combined'])
    print('ENTRY_RESULT',json.dumps({'population':pop,'descriptive_gate':checks,'reference_paths':len(rows),'decimal_return_checks':out['decimal_return_checks']}),flush=True)
    a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(base.clean(out),indent=2,sort_keys=True,allow_nan=False)+'\n')
if __name__=='__main__':main()
