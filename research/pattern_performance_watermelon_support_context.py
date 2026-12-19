"""Video context study, not G79 retuning, no scan/rank/LIVE production changes.
Exact G129 support/first support + G111 upper states, D-1 chart context.
Full point-in-date all-market pinned archive and read-only EOD/G80 audit.
"""
import argparse, hashlib, json, math
from collections import Counter, defaultdict
from io import BytesIO
from pathlib import Path
import numpy as np
import pandas as pd

ASOF='2026-12-18'; START='2024-01-02'; HORIZONS=(5,20,60); FEE=.3
PRICE=['open','high','low','close','volume']; COLS=['code','date','market',*PRICE,'amount']

def need(v,msg):
    if not v:raise ValueError(msg)
def sha(b):return hashlib.sha256(b).hexdigest()
def clean(x):
    if isinstance(x,dict):return {str(k):clean(v) for k,v in x.items()}
    if isinstance(x,(list,tuple)):return [clean(v) for v in x]
    if isinstance(x,(np.integer,)):return int(x)
    if isinstance(x,(np.floating,float)):return float(x) if math.isfinite(x) else None
    if isinstance(x,np.bool_):return bool(x)
    return x

def archive():
    from marcap_history_recovery import ARCHIVE,read_pinned_year
    from market_scan import normalise
    import requests
    frames=[]
    for y in (2024,2025,2026):
        d=normalise(pd.read_parquet(BytesIO(read_pinned_year(y,requests))))[COLS].copy()
        d['date']=d.date.dt.strftime('%Y-%m-%d');d['market']=d.market.astype(str).str.upper();frames.append(d)
    a=pd.concat(frames,ignore_index=True);need(a.date.min()==START and not a.duplicated(['date','code']).any(),'PIN_SCOPE');need(a.date.max()=='2026-12-03','PIN_END')
    for k in PRICE+['amount']:
        need(np.isfinite(a[k]).all() and (a[k]==np.floor(a[k])).all(),'PIN_NONINTEGER')
        a[k]=a[k].astype('int64')
    return a,{str(y):ARCHIVE[y][2] for y in (2024,2025,2026)}

def audited(root):
    proof=json.loads((root/'proof.json').read_text());need(proof['db_writes']==0 and proof['scope_end']==ASOF,'DB_SCOPE')
    days={x['day']:x for x in proof['days'] if x['status']=='VERIFIED'};hashes=defaultdict(hashlib.sha256);counts=Counter();rows=[]
    # Independent exact byte hash and count recheck after transfer.
    with (root/'ledger.jsonl').open('rb') as f:
        for line in f:
            r=json.loads(line);d=r['trade_day'];need(d in days,'EOD_DAY_UNKNOWN');hashes[d].update(line);counts[d]+=1
            rows.append(dict(code=r['code'],date=d,market=r['market'],**{k:int(r[k]) for k in PRICE+['amount']}))
    need(set(counts)==set(days) and all(counts[d]==x['count'] and hashes[d].hexdigest()==x['sha256'] for d,x in days.items()),'EOD_REHASH')
    raw=pd.DataFrame(rows,columns=COLS);need(not raw.duplicated(['date','code']).any(),'EOD_DUPLICATE')
    return raw,proof,days

def merge_inputs(a,l,days,cal):
    end=a.date.max();need(set(a.date.unique())==set(x for x in cal if x<=end),'ARCHIVE_EXCHANGE_CALENDAR')
    need(set(l.date.unique())<=set(cal),'LEDGER_EXCHANGE_CALENDAR')
    # Explicit preserve before archive end; only verified days beyond immutable archive supplement.
    left=a[a.date.isin(days)];common=left.merge(l,on=['date','code'],how='inner',suffixes=('_a','_l'),validate='one_to_one')
    eq=np.logical_and.reduce([(common[k+'_a']==common[k+'_l']).to_numpy() for k in PRICE+['market']]);am=(common.amount_a==common.amount_l).to_numpy()
    match=common.loc[eq,['date','code']].assign(audit_match=True)
    d=a.merge(match,on=['date','code'],how='left',validate='one_to_one');d['audit_match']=d.audit_match.eq(True)
    extra=l[l.date>end].copy();extra['audit_match']=True;d=pd.concat([d,extra],ignore_index=True)
    d['audit_conflict']=d.date.isin(days)&~d.audit_match
    # Original G79 segmentation: invalid bars, 40% opening gaps, missing exchange sessions.
    d=d.sort_values(['code','date']).reset_index(drop=True);need(not d.duplicated(['date','code']).any(),'MERGE_DUPLICATE')
    d['ci']=d.date.map({x:i for i,x in enumerate(cal)});need(d.ci.notna().all(),'MISSING_CALENDAR')
    p=d[PRICE].astype(float);valid=np.isfinite(p).all(axis=1)&(p>0).all(axis=1)&(p.high>=p[['open','close','low']].max(axis=1))&(p.low<=p[['open','close','high']].min(axis=1))
    prev=d.groupby('code').close.shift();gap=(d.open/prev-1).abs()>=.4
    d['seg']=(d.code.ne(d.code.shift())|gap|(d.groupby('code').ci.diff()>1)|~valid|~valid.shift(fill_value=False)).cumsum()
    info=dict(archive_rows=len(a),archive_end=end,ledger_rows=len(l),ledger_verified_days=len(days),overlap_rows=len(common),overlap_ohlcv_market_exact=int(eq.sum()),overlap_ohlcv_market_conflicts=int((~eq).sum()),overlap_amount_conflicts=int((~am).sum()),archive_only_overlap_dates=len(left)-len(common),ledger_only_overlap_dates=len(l[l.date<=end])-len(common),supplement_rows=len(extra),invalid_rows=int((~valid).sum()),calendar_sessions=len(cal))
    return d[valid].copy(),info

def roll(x,n,op):return getattr(pd.Series(x).rolling(n),op)().to_numpy()
def lag(x,k,fill=np.nan):
    a=np.asarray(x);out=np.full(len(a),fill,dtype=bool if isinstance(fill,(bool,np.bool_)) else float);out[k:]=a[:-k] if k else a;return out

def features(g):
    """Same B/G equations and warm-up as watermelon_research.scan (G79)."""
    o,h,l,c,v=[g[k].to_numpy(dtype=float) for k in PRICE];n=len(c);p=pd.Series((h+l+c)/3)
    b=(p.ewm(span=26,adjust=False).mean()+2.45*p.rolling(26).std(ddof=1)).shift(25).to_numpy();green=pd.Series(c).ewm(span=112,adjust=False).mean().to_numpy()
    pb=lag(b,1);pc=lag(c,1)
    cross=(c>b)&(pc<=pb);support=(pc>=pb)&(l<=b)&(b<=h)&(c>=b);above=(pc>pb)&(c>b)
    first=np.zeros(n,dtype=bool)
    for i in np.flatnonzero(support):
        if i<10:continue
        anchors=np.flatnonzero(cross[i-9:i]);
        if len(anchors):
            a=i-9+int(anchors[-1]);first[i]=np.all(c[a:i]>=b[a:i]) and not np.any(support[a+1:i])
    ug=(b>green)&(c>green);ur=(b>green)&(c>b)
    gon=ug&~lag(ug,1,False);ron=ur&~lag(ur,1,False);on=gon|ron;active=ug|ur
    # Existing G111 reappearance is per color: on today and any active in i-10..i-2.
    prior_g=roll(lag(ug.astype(float),2),9,'max')>0;prior_r=roll(lag(ur.astype(float),2),9,'max')>0
    reappear=(gon&prior_g)|(ron&prior_r)
    state=np.select([reappear,on,active,lag(active,1,False)],['REAPPEAR','ON','MAINTAIN','OFF'],default='NONE')
    recent_on=roll(lag(on.astype(float),1),10,'max')>0
    # Identical non-shifted BB20 width proxy from PR574, through D-1 only.
    width=4*pd.Series(c).rolling(20).std(ddof=0).to_numpy()/roll(c,20,'mean');prevw=lag(width,5)
    shrink=(width<prevw)&np.isfinite(prevw)
    # Exact integer normalized variance comparison at floating-point ties.
    ties=np.flatnonzero(np.isfinite(prevw)&np.isclose(width,prevw,atol=1e-12,rtol=1e-10))
    for k in ties:
        a=[int(x) for x in c[k-19:k+1]];z=[int(x) for x in c[k-24:k-4]];sa=sum(a);sz=sum(z)
        va=20*sum(x*x for x in a)-sa*sa;vz=20*sum(x*x for x in z)-sz*sz
        shrink[k]=va*sz*sz<vz*sa*sa
    streak=np.zeros(n,dtype=int);run=0
    for i,t in enumerate(shrink):
        run=min(15,run+1) if t else 0;streak[i]=run
    pre=lag(streak,1);duration=np.select([np.arange(n)<40,pre==0,pre<5],['UNKNOWN','NONE','SHORT_1_4'],default='LONG_5_PLUS')
    ma224=roll(c,224,'mean');m1=lag(ma224,1);m21=lag(ma224,21)
    trend=np.select([~np.isfinite(m21),(pc<m1)&(m1<m21),pc<m1],['UNKNOWN','DOWN224','BELOW224_NOT_DOWN'],default='OTHER')
    return dict(blue=b,green=green,support=support,above=above,first_support=first,cross=cross,upper_green=ug,upper_red=ur,active=active,on=on,state=state,recent_on=recent_on,duration=duration,trend=trend,streak=pre)

def ts_state(flag,i):
    now=bool(flag[i]);prev=bool(flag[i-1]);on=now and not prev
    return dict(on=on,maintain=now and prev,off=not now and prev,reappear=on and bool(np.any(flag[i-10:i-1])),active=now)

def compare_sample(g,f,i,s):
    if i<224:return 'INELIGIBLE_REPLAY'
    x=g.iloc[i-10:i+1];bs=s['bars'];
    if list(x.date)!=[v['t'] for v in bs] or any(not np.array_equal(x[k].to_numpy(dtype=float),np.array([v[j] for v in bs])) for k,j in zip(PRICE,['o','h','l','c','v'])):return 'INPUT_OHLCV_MISMATCH'
    if g.date.iloc[0]!=s['history_start']:return 'HISTORY_START_MISMATCH'
    if any(not np.allclose(f[k][i-10:i+1],[v[k] for v in bs],atol=1e-6,rtol=1e-8) for k in ('blue','green')):return 'LINE_MISMATCH'
    if any(bool(f[k][i])!=s[j] for k,j in [('support','support'),('first_support','first_support'),('above','above'),('cross','breakout')]):return 'STATE_MISMATCH'
    for k in ('upper_green','upper_red'):
        if ts_state(f[k],i)!=s[k]:return 'STATE_MISMATCH'
    return 'MATCH'

def observations(d,proof,cal,index,days):
    sm=defaultdict(dict)
    for s in proof['samples']:
        need(s['day'] not in sm[s['code']],'DUP_SAMPLE');sm[s['code']][s['day']]=s
    receipts={x['day']:set(x['rows']) for x in proof['ids']};expected_sample=len(proof['samples']);sample_checks=Counter();eligible_receipts=defaultdict(set);all_events=[];eligible_days=Counter()
    duration_check=0;duration_mismatch=0
    # Use independent exact integer width recomputation on selected real rows.
    def exact_duration(c):
        terms=[]
        for j in range(20,len(c)):
            a=[int(x) for x in c[j-20:j]];s=sum(a);terms.append((20*sum(x*x for x in a)-s*s,s*s))
        z=[a[0]*b[1]<b[0]*a[1] for a,b in zip(terms[5:],terms[:-5])];run=0
        for st in reversed(z[-15:]):
            if not st:break
            run+=1
        return 'NONE' if run==0 else 'SHORT_1_4' if run<5 else 'LONG_5_PLUS'
    for _,g in d.groupby('seg',sort=False):
        g=g.reset_index(drop=True);n=len(g);code=g.code.iloc[0]
        if n<225:
            for day in set(g.date)&set(sm.get(code,{})):sample_checks['INELIGIBLE_REPLAY']+=1;del sm[code][day]
            continue
        f=features(g);days_arr=g.date.to_numpy();mk=g.market.to_numpy();pos={x:i for i,x in enumerate(days_arr)}
        for day in set(pos)&set(sm.get(code,{})):
            s=sm[code].pop(day);sample_checks[compare_sample(g,f,pos[day],s)]+=1
        eligible=np.arange(n)>=224
        for day in set(pos)&set(receipts):
            if pos[day]>=224:eligible_receipts[day].add(code)
        eligible &= days_arr>='2025-01-01'
        eligible_days.update(days_arr[eligible]);pick=np.flatnonzero(eligible&(f['support']|f['above']))
        if not len(pick):continue
        c=g.close.to_numpy(float);o=g.open.to_numpy(float);hi=g.high.to_numpy(float);lo=g.low.to_numpy(float)
        for i in pick:
            if duration_check<2000 and int(hashlib.sha256((code+days_arr[i]).encode()).hexdigest()[:8],16)%97==0 and i>=40:
                duration_check+=1;duration_mismatch+=exact_duration(c[i-40:i+1])!=f['duration'][i]
        match=g.audit_match.to_numpy(bool);conflict=g.audit_conflict.to_numpy(bool)
        hist_ok=(roll(match.astype(float),41,'sum')>=21)&(roll(conflict.astype(float),41,'sum')==0)
        stored=np.array([code in receipts.get(day,set()) for day in days_arr],dtype=bool)
        e=pd.DataFrame(dict(code=code,day=days_arr[pick],market=mk[pick],event=np.where(f['support'][pick],'SUPPORT','ABOVE_ONLY'),first=f['first_support'][pick],upper=f['active'][pick],water_state=f['state'][pick],recent_on=f['recent_on'][pick],duration=f['duration'][pick],trend=f['trend'][pick],audit_anchor=match[pick]&hist_ok[pick]&stored[pick]))
        # Later outcomes are computed separately; no future flags enter categories.
        market_change=np.r_[False,mk[1:]!=mk[:-1]];pentry=o[np.minimum(pick+1,n-1)]
        for h in HORIZONS:
            idx=np.minimum(pick+h,n-1);ok=(pick+h<n)&(roll(market_change.astype(float),h,'sum')[idx]==0)
            mfe=roll(hi,h,'max')[idx];mae=roll(lo,h,'min')[idx]
            e['ret'+str(h)]=np.where(ok,100*(c[idx]/pentry-1)-FEE,np.nan)
            e['mfe'+str(h)]=np.where(ok,100*(mfe/pentry-1),np.nan)
            e['mae'+str(h)]=np.where(ok,100*(mae/pentry-1),np.nan)
            full=roll(match.astype(float),h+1,'sum')[idx]==h+1
            e['audit'+str(h)]=ok&full&e.audit_anchor.to_numpy()
        all_events.append(e)
    sample_checks['MISSING_REPLAY']+=sum(len(x) for x in sm.values());need(sum(sample_checks.values())==expected_sample,'SAMPLE_PARTITION');need(duration_check>50 and duration_mismatch==0,'DURATION_PARITY_FAILED')
    receipt_compare=dict(days=len(receipts),exact_membership_days=sum(receipts[day]==eligible_receipts[day] for day in receipts),stored_total=sum(map(len,receipts.values())),replay_total=sum(map(len,eligible_receipts.values())),stored_missing_replay=sum(len(ident-eligible_receipts[day]) for day,ident in receipts.items()),replay_missing_stored=sum(len(eligible_receipts[day]-ident) for day,ident in receipts.items()))
    events=pd.concat(all_events,ignore_index=True);need(not events.duplicated(['code','day']).any(),'EVENT_DUPLICATE')
    return events,dict(sample_checks=dict(sample_checks),sample_total=expected_sample,receipt_membership=receipt_compare,duration_exact_checks=duration_check,duration_mismatch=duration_mismatch,eligible_stock_days=sum(eligible_days.values()),eligible_signal_dates=len(eligible_days),observations=len(events))

def stats(rows,h):
    x=rows['ret'+str(h)];valid=rows[x.notna()];v=valid['ret'+str(h)]
    out=dict(observed=len(rows),mature=len(valid),unavailable=len(rows)-len(valid),distinct_stocks=valid.code.nunique(),distinct_dates=valid.day.nunique())
    if not len(v):return out
    out.update(mean=v.mean(),median=v.median(),positive_pct=100*(v>0).mean(),loss10=int((v<=-10).sum()),loss20=int((v<=-20).sum()),loss10_pct=100*(v<=-10).mean(),loss20_pct=100*(v<=-20).mean(),hit20=int((valid['mfe'+str(h)]>=20).sum()),hit20_pct=100*(valid['mfe'+str(h)]>=20).mean(),mae20_pct=100*(valid['mae'+str(h)]<=-20).mean(),median_mfe=valid['mfe'+str(h)].median(),median_mae=valid['mae'+str(h)].median(),net20=int((v>=20).sum()),fee05_mean=v.mean()-.2,equal_date_mean=valid.groupby('day')['ret'+str(h)].mean().mean())
    return out

def dedup(rows,ci,h):
    keep=[];last={}
    for r in rows.sort_values(['day','code']).itertuples():
        i=ci[r.day]
        if i-last.get(r.code,-10**9)>=h:last[r.code]=i;keep.append(r.Index)
    return rows.loc[keep]

def contrast(a,b,h,ci):
    col='ret'+str(h);x=a.groupby(['day','market'])[col].mean().dropna();y=b.groupby(['day','market'])[col].mean().dropna();diff=x.subtract(y).dropna()
    aa=stats(a,h);bb=stats(b,h)
    sufficient=all(v['mature']>=30 and v['distinct_stocks']>=20 and v['distinct_dates']>=10 for v in (aa,bb)) and len(diff)>=10
    passed=bool(sufficient and aa['mean']>bb['mean'] and aa['median']>bb['median'] and aa['hit20_pct']>bb['hit20_pct'] and aa['loss10_pct']<=bb['loss10_pct'] and aa['loss20_pct']<=bb['loss20_pct'] and diff.mean()>0)
    return dict(a=aa,b=bb,matched_strata=len(diff),matched_equal_stratum_mean_delta=diff.mean() if len(diff) else None,matched_positive_strata=int((diff>0).sum()),dedup_a=stats(dedup(a,ci,h),h),dedup_b=stats(dedup(b,ci,h),h),criteria='MET_DESCRIPTIVE' if passed else 'NOT_MET' if sufficient else 'INSUFFICIENT')

def report(events,cal,index):
    ci={x:i for i,x in enumerate(cal)};reports={}
    # Every split is retrospective. 2026_AUDITED is nested in 2026, not another independent holdout.
    for year in ('2025','2026','2026_AUDITED'):
        base=events[events.day.str.startswith(year[:4])]
        out={}
        for h in HORIZONS:
            r=base if year!='2026_AUDITED' else base[base['audit'+str(h)]]
            context=r[(r.trend=='DOWN224')&(r.duration=='LONG_5_PLUS')];support=context[context.event=='SUPPORT'];above=context[context.event=='ABOVE_ONLY'];a=support[support.upper];b=support[~support.upper];c=above[above.upper]
            states={k:stats(support[support.water_state==k],h) for k in ('ON','REAPPEAR','MAINTAIN','OFF','NONE')}
            # Secondary fixed descriptive comparisons, not optimized. Context buckets not filtered by future.
            all_support=r[r.event=='SUPPORT'];context_part={t:{d:stats(all_support[(all_support.trend==t)&(all_support.duration==d)],h) for d in ('NONE','SHORT_1_4','LONG_5_PLUS','UNKNOWN')} for t in ('DOWN224','BELOW224_NOT_DOWN','OTHER','UNKNOWN')}
            down={m:dict(KOSPI={},KOSDAQ={}) for m in ('DOWN','NOT_DOWN')}
            for market in ('KOSPI','KOSDAQ'):
                vals=index[market];down_dates={d for i,d in enumerate(cal) if i and vals[d]<vals[cal[i-1]]}
                for lab,rr in [('DOWN',a[(a.market==market)&a.day.isin(down_dates)]),('NOT_DOWN',a[(a.market==market)&~a.day.isin(down_dates)])]:down[lab][market]=stats(rr,h)
            out[str(h)]=dict(all_observations=len(r),support=stats(all_support,h),above_only=stats(r[r.event=='ABOVE_ONLY'],h),context=stats(context,h),context_support=stats(support,h),context_upper_support=stats(a,h),context_first_support_upper=stats(a[a['first']],h),context_first_support_without_upper=stats(b[b['first']],h),context_states=states,prior10_on=stats(a[a.recent_on],h),no_prior10_on=stats(a[~a.recent_on],h),context_partition=context_part,market_context=down,
                support_upper_vs_support_no_upper=contrast(a,b,h,ci),support_upper_vs_above_upper=contrast(a,c,h,ci))
        reports[year]=out
    return reports

def tests():
    # Real original equations checked against stored payload in the authenticated run.
    def mk(closes):
        c=np.asarray(closes,float);return pd.DataFrame(dict(open=c,high=c+3,low=c-3,close=c,volume=1000))
    g=mk([100]*300);f=features(g);need(f['duration'][-1]=='NONE','FLAT_WIDTH');need(np.isfinite(f['blue'][-1]) and abs(f['blue'][-1]-100)<1e-10,'FLAT_BLUE')
    h=mk(np.linspace(200,100,300));f=features(h);need(f['trend'][-1]=='DOWN224','DOWN_CONTEXT')
    altered=h.copy();altered.loc[299,['open','high','low','close']]=[400,403,397,400];z=features(altered);need(z['trend'][-1]==f['trend'][-1] and z['duration'][-1]==f['duration'][-1] and z['blue'][-1]==f['blue'][-1],'NO_FUTURE_OR_D0_LEAK')
    flag=np.array([True]+[False]*9+[True]);need(ts_state(flag,10)==dict(on=True,maintain=False,off=False,reappear=True,active=True),'REAPPEAR')
    flag=np.array([False]*10+[True]);need(ts_state(flag,10)['on'] and not ts_state(flag,10)['reappear'],'NEW_ON')
    rr=pd.DataFrame(dict(code=['000001','000001','000002'],day=['2026-01-02','2026-01-05','2026-01-05']));need(len(dedup(rr,{'2026-01-02':0,'2026-01-05':1},20))==2,'DEDUP')
    # D+1 to D+h outcome slicing, not signal-close or same-day extreme.
    h=np.array([999.,102.,105.,103.,95.]);lo=np.array([1.,98.,97.,92.,89.]);need(roll(h,3,'max')[3]==105 and roll(lo,3,'min')[3]==92,'FORWARD_1_THROUGH_H')
    print('TRANSITION_CONTEXT_TESTS_PASS')

def main():
    p=argparse.ArgumentParser();p.add_argument('--test',action='store_true');p.add_argument('--private',type=Path);p.add_argument('--out',type=Path);a=p.parse_args()
    if a.test:tests();return
    from pattern_performance_env20_amount20_downside import load_index
    idx=load_index(START,ASOF);cal=list(idx['KOSPI']);need(cal[0]==START and cal[-1]==ASOF,'INDEX_EXACT_SCOPE')
    ar,hashes=archive();l,proof,days=audited(a.private);d,info=merge_inputs(ar,l,days,cal);del ar,l
    print('TRANSITION_SOURCE',json.dumps(clean(info),sort_keys=True),flush=True)
    events,diagnostics=observations(d,proof,cal,idx,days);del d
    print('TRANSITION_INDICATOR_PARITY',json.dumps(clean(diagnostics),sort_keys=True),flush=True)
    checks=diagnostics['sample_checks'];n=diagnostics['sample_total'];matched=checks.get('MATCH',0);hard=checks.get('LINE_MISMATCH',0)+checks.get('STATE_MISMATCH',0)
    ready=matched>=320 and matched/n>=.95 and hard==0
    reps=report(events,cal,idx)
    met=ready and all(reps[y]['20']['support_upper_vs_support_no_upper']['criteria']=='MET_DESCRIPTIVE' and reps[y]['20']['support_upper_vs_above_upper']['criteria']=='MET_DESCRIPTIVE' for y in ('2025','2026','2026_AUDITED'))
    result=dict(status='RESEARCH_ONLY' if ready else 'INDICATOR_PARITY_INCOMPLETE_RESEARCH_ONLY',authority='NO_PROMOTION',all_primary_descriptive_criteria_met=met,archive_hashes=hashes,ledger_sha256=sha((a.private/'ledger.jsonl').read_bytes()),proof_sha256=sha((a.private/'proof.json').read_bytes()),calendar_sha256=sha(json.dumps(idx,sort_keys=True).encode()),source=info,validation=diagnostics,splits=reps,limits=['G79/G129/G111 repository proxies, not proprietary original. No G79 strict/quiet re-optimization or W03, rejected slope/pattern prediction research.','Full 2025/2026 historical point-in-date archive, unadjusted prices; 40% discontinuity/gaps excluded by original segmentation, not independent corporate-action certification.','2026_AUDITED nested subset, not new blind OOS; requires verified D0…Dh ledger equality, G80 receipt identity, >=21 of 41 past matching bars no audited conflict. Samples deterministic hash, not every payload.','D-1 below SMA224 and SMA224 below D-21 (one trading month) research context, pre-D0 BB20 compression unchanged; no new trade signal.','D1 open to D5/20/60 close net 0.3pp and cost sensitivity 0.5pp, intrahorizon raw high/low relative to entry; no stops, orders, tick/liquidity proof.','Mature missing path excluded and counted, potentially biased; overlapping events, equal-date/market and chronological within-group dedup sensitivity.','No production files, ranking, UI, database writes, deployment or automatic strategy promotion.'])
    a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(clean(result),indent=2,sort_keys=True,allow_nan=False)+'\n')
    print('TRANSITION_FINAL',json.dumps(clean({k:v for k,v in result.items() if k!='splits'}),sort_keys=True),flush=True)
    for y,r in reps.items():
        h=r['20'];print('TRANSITION_PRIMARY',y,json.dumps(clean({k:h[k] for k in ('context','context_support','context_upper_support','context_first_support_upper','context_states','support_upper_vs_support_no_upper','support_upper_vs_above_upper')}),sort_keys=True),flush=True)
if __name__=='__main__':main()
