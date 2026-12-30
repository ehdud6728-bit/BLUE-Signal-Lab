"""Research only, v16 physical BLUE contact vs v14 generic recovery."""
import argparse, hashlib, json, math, statistics as st
from pathlib import Path
import blue_execution_research_v14 as v14

def projected_blue(z):
    """Independent scalar implementation of archived v8 ewm26/std26(ddof=1)/shift25."""
    p=[(b['h']+b['l']+b['c'])/3 for b in z];e=0;raw=[]
    for i,x in enumerate(p):
        e=x if i==0 else e+2/27*(x-e)
        raw.append(e+2.45*st.stdev(p[i-25:i+1]) if i>=25 else None)
    return [None]*min(25,len(z))+raw[:max(0,len(z)-25)]
def is_cross(z,b,i):
    return i>0 and b[i] is not None and b[i-1] is not None and z[i-1]['c']<=b[i-1] and z[i]['c']>b[i]
def breached(x,s,mode):return (x['c'] if mode=='close' else x['l'])<s
def touch(z,b,i,end,s,mode):
    lost=False
    for k in range(i+1,min(end+1,len(z))):
        x=z[k];level=b[k]
        if breached(x,s,mode):return None,'STRUCTURE_BROKEN'
        if level is None:return None,'MISSING_BLUE'
        if x['l']<=level<=x['h'] and x['c']>=level:
            return k,'RECLAIM' if lost else 'HOLD'
        if x['c']<level:lost=True
    return None,'NO_CONTACT'
def confirm(z,b,k,end,s,mode):
    for j in range(k+1,min(k+6,end+1,len(z))):
        x=z[j]
        if b[j] is None:return None,'MISSING_BLUE'
        if breached(x,s,mode) or x['l']<z[k]['l'] or x['c']<b[j]:return None,'CONTACT_INVALIDATED'
        if x['c']>z[k]['h']:return j,'CONFIRMED'
    return None,'NO_CONFIRMATION'
def gap_block(p,c):return 100*p>=105*c
def add_result(z,k,end,s,ex,px,reason,p1,gap5=False,why='NO_TRIGGER'):
    r=dict(status=why,net=v14.position_value([(.5,p1)],px,.0015))
    if k is None:return r
    r.update(confirm_date=z[k]['date'],confirm_close=z[k]['c'])
    e=k+1
    if e>end or e>=len(z):r['status']='NO_NEXT_OPEN_IN_HORIZON';return r
    p=z[e]['o']
    r.update(proposed_date=z[e]['date'],proposed_price=p,gap_pct=v14.price_ret(z[k]['c'],p),vs_first_pct=v14.price_ret(p1,p),stop_distance_pct=100*(1-s/p))
    if e>ex or (reason=='NEXT_OPEN' and e>=ex) or p<=s:r['status']='STRUCTURE_OR_EXIT_BLOCKED';return r
    if gap5 and gap_block(p,z[k]['c']):r['status']='GAP_BLOCKED';return r
    r.update(status='EXECUTED',entry_date=z[e]['date'],entry_price=p,net=v14.position_value([(.5,p1),(.5,p)],px,.0015))
    return r
LANES=('TOUCH_ALL','TOUCH_HOLD','TOUCH_RECLAIM','TOUCH_HOLD_GAP5','TOUCH_HOLD_CONFIRM','CONFIRM_GAP5','TOUCH_HOLD_GAP5_FIRSTGAP5')
def research_case(z,b,i,s,mode,h=15):
    end=i+h
    r=v14.split_case(z,i,s,h,mode);p1=z[i+1]['o']
    initial_gap=v14.price_ret(z[i]['c'],p1)
    info=dict(first_gap_pct=initial_gap,first_gap_block=gap_block(p1,z[i]['c']),signal_blue=b[i],cross_verified=is_cross(z,b,i))
    info.update(r)
    if r['status']!='EXECUTED' or not info['cross_verified']:
        why=r['status'] if r['status']!='EXECUTED' else 'NOT_VERIFIED_CROSS'
        return info,[dict(lane=n,status=why,net=0 if r['status']!='EXECUTED' else None) for n in LANES]
    ex,px,reason,br=v14.close_exit(z,i+1,end,s,mode)
    k,typ=touch(z,b,i,end,s,mode)
    kk,cwhy=confirm(z,b,k,end,s,mode) if k is not None and typ=='HOLD' else (None,'NO_HOLD_CONTACT')
    info.update(contact_type=typ,contact_date=z[k]['date'] if k is not None else None,contact_blue=b[k] if k is not None else None,
       contact_low=z[k]['l'] if k is not None else None,contact_close=z[k]['c'] if k is not None else None,contact_high=z[k]['h'] if k is not None else None,
       follow_date=z[kk]['date'] if kk is not None else None,follow_status=cwhy)
    old=r['second_confirm']
    info['old_vs_contact']='NO_OLD_TRIGGER' if not old else 'NO_PRIOR_VALID_CONTACT' if k is None else 'SAME' if old==z[k]['date'] else 'BEFORE' if old<z[k]['date'] else 'AFTER'
    hold=k if typ=='HOLD' else None; rec=k if typ=='RECLAIM' else None
    branches=[(k,False,typ),(hold,False,typ if k is None else 'NOT_HOLD'),(rec,False,typ if k is None else 'NOT_RECLAIM'),(hold,True,typ if k is None else 'NOT_HOLD'),(kk,False,cwhy),(kk,True,cwhy),(hold,True,typ if k is None else 'NOT_HOLD')]
    rows=[]
    for lane,(trigger,gap,why) in zip(LANES,branches):
        a=add_result(z,trigger,end,s,ex,px,reason,p1,gap,why)
        if lane==LANES[-1] and info['first_gap_block']:
            a=dict(status='FIRST_GAP_BLOCKED',net=0.)
        if k is not None and a.get('proposed_price'):
            pp=a['proposed_price'];a['contact_low_distance_pct']=100*(1-z[k]['l']/pp);a['contact_blue_distance_pct']=100*(1-b[k]/pp)
        a['lane']=lane;rows.append(a)
    return info,rows

def main():
    import pandas as pd
    import numpy as np
    p=argparse.ArgumentParser()
    for name in ('work','baseline','v14','out'):p.add_argument('--'+name,type=Path,required=True)
    a=p.parse_args();W=a.work;O=a.out;O.mkdir(parents=True,exist_ok=True)
    sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
    au=json.loads((a.v14/'audit.json').read_text())
    for path,h in au['source_sha'].items():
        if sha(W/path)!=h:raise ValueError('hash mismatch '+path)
    assert sha(a.baseline/'events.csv')==au['baseline_sha']
    A=W/'nested-wave-study/input';cal=json.loads((A/'calendar.json').read_text())+['2026-12-21','2026-12-22','2026-12-23','2026-12-24'];ix={d:i for i,d in enumerate(cal)}
    cols=['code','date','o','h','l','c']
    x=pd.read_csv(A/'verified_daily.csv',dtype={'code':str});assert x.ok.all()
    x=x.rename(columns={'open':'o','high':'h','low':'l','close':'c'})
    y=pd.read_csv(W/'recovered/unpacked/g80-structure-reentry/paired_daily.csv',dtype={'code':str});y=y[y.pair_ok&np.isclose(y.adj_ratio,1)]
    d=pd.concat([x[cols],y[cols]],ignore_index=True)
    assert len(d)==108591 and d.code.nunique()==220 and not d.duplicated(['code','date']).any() and d.date.isin(ix).all()
    seg={};line_checks=0
    for code,g in d.groupby('code'):
        g=g.sort_values('date')
        for _,q in g.groupby(g.date.map(ix).diff().ne(1).cumsum()):
            z=q.to_dict('records');v14.valid_bars(z);b=projected_blue(z)
            tp=(q.h+q.l+q.c)/3;rp=(tp.ewm(span=26,adjust=False).mean()+2.45*tp.rolling(26).std(ddof=1)).shift(25)
            assert np.allclose(np.array([np.nan if t is None else t for t in b]),rp.to_numpy(),rtol=1e-10,atol=1e-7,equal_nan=True)
            line_checks+=len(b)
            for j,row in enumerate(z):seg[(code,row['date'])]=(z,b,j)
    base=pd.read_csv(a.baseline/'events.csv',dtype={'code':str});assert len(base)==231
    ref=pd.read_csv(a.v14/'split_cases.csv',dtype={'code':str});ref=ref[ref.horizon.eq(15)]
    assert len(ref)==462 and not ref.duplicated(['code','signal','mode']).any()
    idx={(r.code,r.signal,r.mode):r for r in ref.itertuples()}
    events=[];lanes=[];timeline=[];rechecks=0
    for row in base.itertuples():
        z,b,i=seg[(row.code,row.day)];s,v=v14.structural_floor(z,i);assert s==row.cluster and v==row.votes
        for mode in ('close','intraday'):
            r,rr=research_case(z,b,i,s,mode)
            old=idx[(row.code,row.day,mode)];assert r['status']==old.status
            if r['status']=='EXECUTED':
                for field in ('FIRST100_net','FIRST50_net','SPLIT50_net','SECOND100_net'):
                    assert abs(r[field]-getattr(old,field))<1e-8;rechecks+=1
            keys=dict(code=row.code,signal=row.day,year=row.year,cohort=row.lane,mode=mode)
            r['initial_recent2_pct']=v14.price_ret(z[i-2]['c'],z[i]['c']) if i>=2 else None
            events.append(dict(**keys,**r))
            if row.lane!='CROSS' or not r['cross_verified']:continue
            for v in rr:lanes.append(dict(**keys,**v))
            for n in ('FIRST100','FIRST50','SPLIT50'):
                lanes.append(dict(**keys,lane=n,status=('EXECUTED' if n=='SPLIT50' and r.get('second_status')=='EXECUTED' else 'FIRST_EXECUTED') if r['status']=='EXECUTED' else r['status'],net=r[n+'_net'] if r['status']=='EXECUTED' else 0.))
            if mode=='close':
                for j in range(i,i+16):
                    t=z[j];timeline.append(dict(**keys,**{f:t[f] for f in ('date','o','h','l','c')},blue=b[j],S=s,contact=t['date']==r.get('contact_date'),old_confirm=t['date']==r.get('second_confirm'),follow=t['date']==r.get('follow_date')))
    e=pd.DataFrame(events);l=pd.DataFrame(lanes);e.to_csv(O/'events.csv',index=False);l.to_csv(O/'lanes.csv',index=False);pd.DataFrame(timeline).to_csv(O/'timeline.csv',index=False)
    # Separate original first-fill eligible from full risk-set; all known cash skips included.
    eligible=e[['code','signal','mode','status']].rename(columns={'status':'initial_status'})
    l=l.merge(eligible,on=['code','signal','mode'],validate='many_to_one')
    cash=l[l.lane=='FIRST50'][['code','signal','mode','net']].rename(columns={'net':'cash_net'})
    l=l.merge(cash,on=['code','signal','mode'],validate='many_to_one');l['delta']=l.net-l.cash_net
    ss=[];rng=np.random.default_rng(216)
    for scope,g0 in [('FULL',l),('ELIGIBLE',l[l.initial_status=='EXECUTED'])]:
        for mode,g in g0.groupby('mode'):
            for year,gg in [('ALL',g)]+list(g.groupby('year')):
                for lane,q in gg.groupby('lane'):
                    v=q.net;added=q.status.eq('EXECUTED')
                    cl=q.groupby('code').delta.agg(['sum','count']).to_numpy()
                    draws=cl[rng.integers(0,len(cl),size=(2000,len(cl)))].sum(axis=1);ci=np.quantile(draws[:,0]/draws[:,1],[.025,.975])
                    ss.append(dict(scope=scope,mode=mode,year=year,lane=lane,n=len(q),added=int(added.sum()),net_mean=v.mean(),median=v.median(),positive_share=(v>0).mean(),worst=v.min(),delta_vs_cash=q.delta.mean(),delta_on_added=q.loc[added,'delta'].mean(),ci_low=ci[0],ci_high=ci[1]))
    pd.DataFrame(ss).to_csv(O/'summary.csv',index=False)
    (O/'audit.json').write_text(json.dumps(dict(status='DEVELOPMENT_ONLY_NOT_OOS',source_sha=au['source_sha'],baseline_sha=au['baseline_sha'],v14_sha=sha(a.v14/'split_cases.csv'),events=len(e),cross_verified=int((e.cohort.eq('CROSS')&e.cross_verified).sum()),price_rows=len(d),line_reference_checks=line_checks,v14_return_checks=rechecks),indent=2))
    print('PASS',len(e),'event rows;',line_checks,'BLUE reference checks;',rechecks,'v14 return checks')
if __name__=='__main__':main()
