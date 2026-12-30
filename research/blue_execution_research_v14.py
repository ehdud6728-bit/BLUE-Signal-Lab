"""Research only. No production imports, DB writes or network. All decisions are causal.
CLI: python research/blue_execution_research_v14.py --work WORK --baseline BASELINE --phase2 PHASE2 --out OUT
WORK is existing v10 archive layout; BASELINE is v10 output; PHASE2 is v11 comparison ZIP extracted.
"""
import argparse, csv, hashlib, json, math, statistics
from pathlib import Path

def price_ret(p,q): return 100*(q/p-1)
def pct(x): return 100*x
def valid_bars(z):
    if not z or [x['date'] for x in z]!=sorted({x['date'] for x in z}):
        raise ValueError('empty, duplicate or unordered bars')
    for x in z:
        o,h,l,c=(x[k] for k in 'ohlc')
        if not all(math.isfinite(n) and n>0 for n in (o,h,l,c)) or not l<=min(o,c)<=max(o,c)<=h:
            raise ValueError('invalid price')
def structural_floor(z,i):
    if i<20:return None,0
    vals=[(z[k][p],k) for k in range(i-20,i) for p in ('c','l') if z[k][p]<z[i]['c']]
    best=None
    for p,_ in vals:
        m=[(q,k) for q,k in vals if abs(q/p-1)<=.005]
        dates=sorted({k for _,k in m})
        if len(dates)<2 or dates[-1]-dates[0]<3:continue
        score=(len(dates),dates[-1],statistics.median(q for q,_ in m))
        if best is None or score>best:best=score
    return (best[2],best[0]) if best else (None,0)

def second_signal(z,i,end,s,mode='close'):
    """First distinct impulse, later pullback, later recovery. Stop precedence.
    The first fill is at i+1. No second signal on the impulse/pullback bar.
    """
    impulse=None; down=None
    for k in range(i+1,min(end+1,len(z))):
        x=z[k]
        if (x['c']<s if mode=='close' else x['l']<s):return None,impulse,down,'STRUCTURE_BROKEN'
        if impulse is None:
            if x['c']>z[i]['h']:impulse=k
        elif down is None:
            if x['c']<z[k-1]['c']:down=k
        elif x['c']>z[k-1]['h']:
            return k,impulse,down,'CONFIRMED'
    return None,impulse,down,'NO_CONFIRMATION'

def close_exit(z,e,end,s,mode='close'):
    """Returns exit index, price, reason, breach. No post-exit highs/lows.
    At missing horizon, an already executable stop is still observed.
    """
    if e>=len(z):return None
    for k in range(e,min(end+1,len(z))):
        x=z[k]
        if mode=='intraday' and x['l']<s:
            return k,min(x['o'],s),'INTRADAY_ASSUMED',k
        if mode=='close' and x['c']<s:
            if k==end:return k,x['c'],'TERMINAL_CLOSE_MARK',k
            if k+1<len(z):return k+1,z[k+1]['o'],'NEXT_OPEN',k
            return None
    if end>=len(z):return None
    return end,z[end]['c'],'HORIZON_CLOSE_MARK',None

def position_value(fills,px,fee=0):
    # planned capital normalized to 1; fractional shares to isolate timing.
    allocated=sum(w for w,p in fills)
    qty=sum(w/(p*(1+fee)) for w,p in fills)
    cash=1-allocated
    return 100*(cash+qty*px*(1-fee)-1)

def split_case(z,i,s,h,mode='close'):
    end=i+h; e=i+1
    if s is None or e>=len(z) or end>=len(z):return dict(status='MISSING')
    if z[e]['o']<=s:return dict(status='FIRST_OPEN_BELOW_STOP')
    k,imp,down,why=second_signal(z,i,end,s,mode)
    ex,px,reason,breach=close_exit(z,e,end,s,mode)
    e2=k+1 if k is not None and k+1<=end else None
    # If already exited, stop takes precedence; if next opening is <= S reject addition.
    if e2 is not None and (e2>ex or (e2==ex and reason in ('NEXT_OPEN','INTRADAY_ASSUMED') and z[e2]['o']<=s) or (reason=='NEXT_OPEN' and e2>=ex) or z[e2]['o']<=s):
        e2=None;why='SECOND_BLOCKED'
    if k is not None and e2 is None and why=='CONFIRMED':why='NO_NEXT_OPEN_IN_HORIZON'
    p1=z[e]['o'];p2=z[e2]['o'] if e2 is not None else None
    lanes={'FIRST100':[(1,p1)],'SPLIT50':[(.5,p1)]+([(.5,p2)] if p2 is not None else []),'FIRST50':[(.5,p1)],'SECOND100':[(1,p2)] if p2 is not None else []}
    # Intraday comparison: second only uses same structural stop; on same session assumed stop can occur after open.
    r=dict(status='EXECUTED',first_date=z[e]['date'],first_price=p1,stop=s,
      impulse_date=z[imp]['date'] if imp is not None else '',pull_date=z[down]['date'] if down is not None else '',
      second_confirm=z[k]['date'] if k is not None else '',second_date=z[e2]['date'] if e2 is not None else '',second_price=p2,second_status='EXECUTED' if e2 is not None else why,
      breach_date=z[breach]['date'] if breach is not None else '',exit_date=z[ex]['date'],exit_price=px,exit_reason=reason)
    for label,f in lanes.items():
        r[label+'_gross']=position_value(f,px)
        r[label+'_net']=position_value(f,px,.0015)
    f=lanes['SPLIT50']; qty=sum(w/p for w,p in f);cost=sum(w for w,p in f)
    r.update(split_avg=cost/qty,split_stop_distance_pct=100*(1-s/(cost/qty)),
             split_planned_capital_risk_pct=100*(cost-qty*s),actual_allocated_pct=100*cost)
    return r

def reentry_signals(z,a,s,b,h):
    # Each lane has a fixed first eligible confirmation only; no retry after gap reject.
    end=a+10
    observed_end=min(end,len(z)-1)
    def first(start,predicate,guard=False):
        for k in range(start,observed_end+1):
            if guard and z[k]['c']<b:return None,'STRUCTURE_BROKEN'
            if predicate(z[k]):return k,'CONFIRMED'
        return None,'NO_TRIGGER' if observed_end==end else 'CENSORED'
    support=lambda x:x['l']<=s<=x['c'] and x['c']>x['o']
    a0=first(a,support); retest=first(a+1,support,True)
    def hold(pair,low=False):
        k,why=pair
        if k is None:return pair
        if k+1>end:return None,'NO_TRIGGER'
        if k+1>=len(z):return None,'CENSORED'
        x=z[k+1]
        return (k+1,'CONFIRMED') if x['c']>=s and (not low or x['l']>=z[k]['l']) else (None,'NO_TRIGGER')
    return {'R1':(a,'CONFIRMED'),'WIDE':(a,'CONFIRMED'),'SUPPORT':a0,'SUPPORT_GAP5':a0,'SUPPORT_GAP5_RISK8':a0,
       'HOLD':hold(a0),'HOLD_GAP5':hold(a0),'BREAK':first(a,lambda x:x['c']>h) if h is not None else (None,'MISSING_H'),
       'RETEST':retest,'RETEST_GAP5':retest,'RETEST_HOLD_CLOSE':hold(retest),'RETEST_HOLD_LOW':hold(retest,True)}

LANES=('R1','WIDE','SUPPORT','SUPPORT_GAP5','SUPPORT_GAP5_RISK8','HOLD','HOLD_GAP5','BREAK','RETEST','RETEST_GAP5','RETEST_HOLD_CLOSE','RETEST_HOLD_LOW')
def reentry_case(z,breach,exit_i,s,horizon):
    a=next((k for k in range(exit_i,min(exit_i+10,len(z))) if z[k]['c']>s),None)
    if a is None:
        why='NO_RECLAIM' if exit_i+9<len(z) else 'CENSORED'
        return [{'lane':lane,'status':why,'gross':0 if why=='NO_RECLAIM' else None,'net':0 if why=='NO_RECLAIM' else None} for lane in LANES]
    b=min(x['l'] for x in z[breach:a+1]); H=max(x['h'] for x in z[breach-20:breach]) if breach>=20 else None
    sig=reentry_signals(z,a,s,b,H)
    rows=[]
    for lane in LANES:
        k,why=sig[lane];stop=s if lane=='R1' else b
        r=dict(lane=lane,asof=z[a]['date'],S=s,B=b,H=H,stop=stop,confirm=z[k]['date'] if k is not None else '',status=why,gross=None,net=None)
        if lane!='R1' and not 0<b<s:r['status']='NO_DISTINCT_B';r.update(gross=0.,net=0.);rows.append(r);continue
        if k is None:
            if why in ('NO_TRIGGER','STRUCTURE_BROKEN'):r.update(gross=0.,net=0.)
            rows.append(r);continue
        if k+1>=len(z):r['status']='CENSORED';rows.append(r);continue
        p=z[k+1]['o'];gap=price_ret(z[k]['c'],p);risk=100*(1-stop/p)
        r.update(proposed_entry_date=z[k+1]['date'],proposed_entry_price=p,gap_pct=gap,risk_pct=risk)
        if p<=stop or ('GAP5' in lane and 100*p>=105*z[k]['c']) or ('RISK8' in lane and 100*(p-stop)>8*p):
            r.update(status='ENTRY_BLOCKED',gross=0.,net=0.);rows.append(r);continue
        t=close_exit(z,k+1,k+horizon,stop)
        if t is None:r['status']='CENSORED';rows.append(r);continue
        ex,px,reason,br=t
        # Actual held path: next-open exit day intraday high/low not observed while holding.
        span=z[k+1:ex if reason=='NEXT_OPEN' else ex+1]
        highs=[p,px]+[x['h'] for x in span];lows=[p,px]+[x['l'] for x in span]
        r.update(status='EXECUTED',entry_date=z[k+1]['date'],entry_price=p,exit_date=z[ex]['date'],exit_price=px,exit_reason=reason,
                 breach_date=z[br]['date'] if br is not None else '',gross=price_ret(p,px),net=position_value([(1,p)],px,.0015),MFE=price_ret(p,max(highs)),MAE=price_ret(p,min(lows)))
        rows.append(r)
    return rows

def main():
    import pandas as pd
    import numpy as np
    p=argparse.ArgumentParser();p.add_argument('--work',required=True,type=Path);p.add_argument('--baseline',required=True,type=Path);p.add_argument('--phase2',required=True,type=Path);p.add_argument('--out',required=True,type=Path);args=p.parse_args()
    W=args.work;O=args.out;O.mkdir(parents=True,exist_ok=True)
    sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
    audit=json.loads((args.baseline/'audit.json').read_text())
    for f,h in audit['input_sha'].items():
        if sha(W/f)!=h:raise ValueError('archive hash mismatch '+f)
    A=W/'nested-wave-study/input'
    cal=json.loads((A/'calendar.json').read_text())+['2026-12-21','2026-12-22','2026-12-23','2026-12-24'];ix={d:i for i,d in enumerate(cal)}
    assert len(cal)==len(ix)
    a=pd.read_csv(A/'verified_daily.csv',dtype={'code':str});assert a.ok.all()
    a=a.rename(columns={'open':'o','high':'h','low':'l','close':'c'})
    b=pd.read_csv(W/'recovered/unpacked/g80-structure-reentry/paired_daily.csv',dtype={'code':str});b=b[b.pair_ok&np.isclose(b.adj_ratio,1)]
    cols=['code','date','o','h','l','c'];d=pd.concat([a[cols],b[cols]],ignore_index=True)
    assert len(d)==108591 and d.code.nunique()==220 and not d.duplicated(['code','date']).any() and d.date.isin(ix).all()
    segments={}
    for code,g in d.groupby('code'):
        g=g.sort_values('date')
        for _,q in g.groupby(g.date.map(ix).diff().ne(1).cumsum()):
            z=q.to_dict('records');valid_bars(z)
            for j,row in enumerate(z):segments[(code,row['date'])]=(z,j)
    base=pd.read_csv(args.baseline/'events.csv',dtype={'code':str});assert len(base)==231 and not base.duplicated(['code','day']).any()
    # independently verify cohort membership against frozen v8 source (40-session cooldown).
    ev=pd.read_csv(W/'blue_v8/events.csv',dtype={'code':str}).sort_values(['code','day','cohort'])
    chosen=[];last={}
    for x in ev.itertuples():
        if ix[x.day]-last.get(x.code,-1000)>40:chosen.append((x.code,x.day));last[x.code]=ix[x.day]
    assert set(chosen)==set(zip(base.code,base.day))
    split=[]
    for x in base.itertuples():
        z,i=segments[(x.code,x.day)];s,v=structural_floor(z,i)
        assert s==x.cluster and v==x.votes and z[i+1]['o']==x.entry
        for h in (5,10,15):
            assert abs(price_ret(z[i+1]['o'],z[i+h]['c'])-getattr(x,f'base{h}'))<1e-8
            for mode in ('close','intraday'):
                r=split_case(z,i,s,h,mode)
                ref=getattr(x,f'{mode}{h}')
                if r['status']=='EXECUTED':assert abs(r['FIRST100_gross']-ref)<1e-8
                else:assert pd.isna(ref)
                split.append(dict(code=x.code,signal=x.day,year=x.year,cohort=x.lane,horizon=h,mode=mode,**r))
    q=pd.DataFrame(split);q.to_csv(O/'split_cases.csv',index=False)
    idx=pd.read_csv(args.phase2/'inputs/reentry_case_index.csv',dtype={'code':str});ref=pd.read_csv(args.phase2/'inputs/reentry_with_case_id.csv',dtype={'code':str});assert len(idx)==len(ref)==47
    rows=[]
    for x in idx.merge(ref,on=['case_id','code'],validate='one_to_one').itertuples():
        z,br=segments[(x.code,x.breach_day)];ze,ex=segments[(x.code,x.exit_day)];assert ze is z and ex==br+1
        for h in (5,10,15):
            rr=reentry_case(z,br,ex,x.floor,h)
            r=next(y for y in rr if y['lane']=='R1')
            assert r['gross'] is not None and abs(r['gross']-getattr(x,f'simple{h}'))<1e-8,(x.case_id,r)
            for y in rr:
                gross=y['gross'];y.update(case_id=x.case_id,code=x.code,signal=x.signal_day,horizon=h,first_stop_pct=x.first,
                       compound_pct=None if gross is None else 100*((1+x.first/100)*(1+gross/100)-1))
                rows.append(y)
    r=pd.DataFrame(rows);r.to_csv(O/'reentry_cases.csv',index=False)
    ss=[]
    for (mode,h),g in q.groupby(['mode','horizon']):
        t=g[g.status=='EXECUTED']
        for lane in ('FIRST100','SPLIT50','FIRST50','SECOND100'):
            v=t[lane+'_net'];gross=t[lane+'_gross']
            executed=len(t) if lane!='SECOND100' else int(t.second_status.eq('EXECUTED').sum())
            ss.append(dict(mode=mode,horizon=h,lane=lane,n=len(t),executed=executed,second_fills=int(t.second_status.eq('EXECUTED').sum()),gross_mean=gross.mean(),net_mean=v.mean(),net_median=v.median(),positive_share=(v>0).mean(),worst=v.min()))
    pd.DataFrame(ss).to_csv(O/'split_summary.csv',index=False)
    sr=[]
    for (lane,h),g in r.groupby(['lane','horizon']):
        t=g[g.status=='EXECUTED'];valid=g.net.notna()
        sr.append(dict(lane=lane,horizon=h,risk_set=len(g),known=int(valid.sum()),executed=len(t),missing=int((~valid).sum()),executed_mean_gross=t.gross.mean(),executed_median_gross=t.gross.median(),positive_share=(t.gross>0).mean() if len(t) else None,known_risk_set_mean_net=g.net.mean(),known_compound_mean_gross=g.compound_pct.mean()))
    pd.DataFrame(sr).to_csv(O/'reentry_summary.csv',index=False)
    (O/'audit.json').write_text(json.dumps(dict(status='DEVELOPMENT_REPLAY_NOT_OOS',source_sha=audit['input_sha'],baseline_sha=sha(args.baseline/'events.csv'),reentry_reference_sha=sha(args.phase2/'inputs/reentry_with_case_id.csv'),raw_rows=len(d),symbols=d.code.nunique(),baseline_cases=len(base),floor_checks=len(base),base_return_checks=231*3,stop_checks=231*3*2,reentry_R1_checks=47*3,split_rows=len(q),reentry_rows=len(r)),indent=2))
    print('PASS: 231 support and first-entry checks, 693 base returns, 1386 stop-or-skip checks, 141 R1 reentry checks')
if __name__=='__main__':main()
