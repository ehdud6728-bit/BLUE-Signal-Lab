"""Research only. Fixed diagnostic comparisons; never writes scanner/DB."""
import argparse, hashlib, json, math, statistics as st
from pathlib import Path
import blue_execution_research_v14 as v14

def tr(z,k):
    x=z[k]; prev=z[k-1]['c'] if k else x['o']
    return max(x['h']-x['l'],abs(x['h']-prev),abs(x['l']-prev))
def body(x):return abs(x['c']-x['o'])
def wick(x):
    r=x['h']-x['l']
    return 1-body(x)/r if r else 0.
def ema(z,k,n):
    if k+1<2*n:return None
    a=2/(n+1);v=z[0]['c']
    for x in z[1:k+1]:v+=a*(x['c']-v)
    return v
def features(z,d,k,e,p1,s):
    assert 0<=d<k<e and e==k+1
    p2=z[e]['o']; q=z[d:k]
    pre=z[max(0,d-5):d]
    body0=st.median(map(body,pre)) if len(pre)==5 else None
    tr0=st.median(tr(z,j) for j in range(d-5,d)) if d>=6 else None
    br=st.median(map(body,q))/body0 if body0 else None
    rr=st.median(tr(z,j) for j in range(d,k))/tr0 if tr0 else None
    ww=st.median(map(wick,q))
    low=min(x['l'] for x in q)
    # EMA/ATR values known before pullback starts.
    em=ema(z,d-1,112); atr=st.mean(tr(z,j) for j in range(d-14,d)) if d>=15 else None
    contraction=len(q)>=2 and br is not None and rr is not None and br<1 and rr<1
    return dict(pull_days=len(q),body_ratio=br,tr_ratio=rr,wick_median=ww,pull_low=low,
        p2_vs_p1_pct=100*(p2/p1-1),p2_stop_distance_pct=100*(1-s/p2),
        first_stop_distance_pct=100*(1-s/p1),gap_pct=100*(p2/z[k]['c']-1),
        pull_history_bars=d,ema112=em,atr14=atr,nonchase=p2<=p1,gap5=100*p2<105*z[k]['c'],
        contraction=contraction,wick_ok=ww<=.5,
        near_ema=None if em is None or atr is None else abs(low-em)<=atr)
LANES={'ALL':(), 'NONCHASE':('nonchase',), 'GAP5':('gap5',),
 'CONTRACTION':('contraction',), 'NONCHASE_GAP5':('nonchase','gap5'),
 'NONCHASE_CONTRACTION':('nonchase','contraction'),
 'NONCHASE_ORDERLY':('nonchase','contraction','wick_ok'),
 'NONCHASE_EMA':('nonchase','near_ema'),
 'NONCHASE_GAP5_CONTRACTION':('nonchase','gap5','contraction')}
def lane_returns(r,f):
    out={}
    for lane,keys in LANES.items():
        add=f is not None and all(f[key] for key in keys)
        out[lane+'_added']=add
        out[lane+'_net']=r['SPLIT50_net'] if add else r['FIRST50_net']
    return out

def main():
    import pandas as pd
    import numpy as np
    p=argparse.ArgumentParser()
    for name in ('work','baseline','v14','out'):p.add_argument('--'+name,type=Path,required=True)
    a=p.parse_args();W=a.work;O=a.out;O.mkdir(parents=True,exist_ok=True)
    sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
    audit=json.loads((a.v14/'audit.json').read_text())
    for path,h in audit['source_sha'].items():
        if sha(W/path)!=h:raise ValueError('hash mismatch '+path)
    assert sha(a.baseline/'events.csv')==audit['baseline_sha']
    A=W/'nested-wave-study/input'
    cal=json.loads((A/'calendar.json').read_text())+['2026-12-21','2026-12-22','2026-12-23','2026-12-24'];ix={d:i for i,d in enumerate(cal)}
    cols=['code','date','o','h','l','c']
    x=pd.read_csv(A/'verified_daily.csv',dtype={'code':str});assert x.ok.all()
    x=x.rename(columns={'open':'o','high':'h','low':'l','close':'c'})
    y=pd.read_csv(W/'recovered/unpacked/g80-structure-reentry/paired_daily.csv',dtype={'code':str});y=y[y.pair_ok&np.isclose(y.adj_ratio,1)]
    d=pd.concat([x[cols],y[cols]],ignore_index=True)
    assert len(d)==108591 and d.code.nunique()==220 and not d.duplicated(['code','date']).any() and d.date.isin(ix).all()
    vv=pd.read_csv(W/'v5_inputs/unpacked/pullback-context/verified_volume.csv',dtype={'code':str})
    vv=vv[vv.ok & vv.volume.gt(0) & np.isfinite(vv.volume)].rename(columns={'open':'o','high':'h','low':'l','close':'c'})
    assert not vv.duplicated(['code','date']).any()
    dd=d.merge(vv[cols+['volume']],on=cols,how='left',validate='one_to_one')
    seg={}
    for code,g in dd.groupby('code'):
        g=g.sort_values('date')
        for _,q in g.groupby(g.date.map(ix).diff().ne(1).cumsum()):
            z=q.to_dict('records');v14.valid_bars(z)
            for j,row in enumerate(z):seg[(code,row['date'])]=(z,j)
    ref=pd.read_csv(a.v14/'split_cases.csv',dtype={'code':str})
    ref=ref[ref.horizon.eq(15)];assert len(ref)==462 and not ref.duplicated(['code','signal','mode']).any()
    results=[];timeline=[];checked=0
    for row in ref.to_dict('records'):
        z,i=seg[(row['code'],row['signal'])];s,_=v14.structural_floor(z,i)
        r=v14.split_case(z,i,s,15,row['mode'])
        assert r['status']==row['status']
        t={key:row[key] for key in ('code','signal','year','mode','status')}
        if r['status']!='EXECUTED':results.append(t);continue
        for key in ('FIRST100_net','FIRST50_net','SPLIT50_net','SECOND100_net'):
            assert abs(r[key]-row[key])<1e-8;checked+=1
        assert r['second_status']==row['second_status']
        t.update(r);f=None
        if r['second_status']=='EXECUTED':
            ind={x['date']:k for k,x in enumerate(z)}
            for key in ('first_date','second_date','second_confirm','pull_date','exit_date'):
                assert r[key]==row[key]
            f=features(z,ind[r['pull_date']],ind[r['second_confirm']],ind[r['second_date']],r['first_price'],s)
            t.update(f)
        em=ema(z,i,224);t['signal_history_bars']=i+1;t['signal_ema224']=em;t['below_ema224']=None if em is None else z[i]['c']<em
        v=[z[j]['volume'] for j in range(max(0,i-20),i)]
        t['prior20_volume_count']=sum(math.isfinite(n) and n>0 for n in v);t['signal_volume_available']=math.isfinite(z[i]['volume']);t['signal_volume_ratio']=z[i]['volume']/st.median(v) if len(v)==20 and all(math.isfinite(n) and n>0 for n in v+[z[i]['volume']]) else None
        t.update(lane_returns(r,f));results.append(t)
        if row['mode']=='close' and f is not None:
            for item in z[i:i+16]:
                marks=[key for key in ('first_date','impulse_date','pull_date','second_confirm','second_date','breach_date','exit_date') if r.get(key)==item['date']]
                timeline.append(dict(code=row['code'],signal=row['signal'],date=item['date'],o=item['o'],h=item['h'],l=item['l'],c=item['c'],stop=s,markers='|'.join(marks),after_exit=item['date']>r['exit_date']))
    pd.DataFrame(timeline).to_csv(O/'case_timeline.csv',index=False)
    q=pd.DataFrame(results);q.to_csv(O/'cases.csv',index=False)
    summary=[];rng=np.random.default_rng(215)
    for mode,g0 in q[q.status.eq('EXECUTED')].groupby('mode'):
        for year,g in [('ALL',g0)]+list(g0.groupby('year')):
            for lane in ['FIRST100','FIRST50']+list(LANES):
                v=g[lane+'_net']; delta=v-g.FIRST50_net
                adding=g[lane+'_added'].eq(True) if lane in LANES else pd.Series(False,index=g.index)
                # Cluster bootstrap: resample symbols, retain each cluster's total and count.
                clusters=pd.DataFrame({'code':g.code,'delta':delta}).groupby('code').delta.agg(['sum','count']).to_numpy()
                sample=rng.integers(0,len(clusters),size=(2000,len(clusters)))
                ci=clusters[sample].sum(axis=1);lo,hi=np.quantile(ci[:,0]/ci[:,1],[.025,.975])
                summary.append(dict(mode=mode,year=year,lane=lane,n=len(g),added=int(adding.sum()),net_mean=v.mean(),net_median=v.median(),positive_share=(v>0).mean(),worst=v.min(),increment_vs_cash=delta.mean(),increment_on_added=delta[adding].mean(),increment_ci_low=lo,increment_ci_high=hi))
    pd.DataFrame(summary).to_csv(O/'summary.csv',index=False)
    (O/'audit.json').write_text(json.dumps(dict(status='DEVELOPMENT_ONLY_NOT_OOS',source_sha=audit['source_sha'],baseline_sha=audit['baseline_sha'],v14_cases_sha=sha(a.v14/'split_cases.csv'),cases=len(q),net_checks=checked,volume_exact_matched=int(dd.volume.notna().sum()),raw_rows=len(dd)),indent=2))
    print('PASS',len(q),'rows,',checked,'v14 net return checks')
if __name__=='__main__':main()
