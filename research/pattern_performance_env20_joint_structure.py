"""Locked ENV20 population: G135 display-state onset x prior BB20 duration;
separate paired, stock-specific stop-only study. No production/DB writes.
"""
import argparse, hashlib, json, math
from collections import Counter, defaultdict
from io import BytesIO
from pathlib import Path
from statistics import mean, median
from pattern_performance_compression_duration import (ASOF,SNAPSHOT_SHA,select,duration,summary,load_index,need,contiguous,attach)
from pattern_performance_short_execution import geometry,exit_trade,stats,pct

PRICE=('open','high','low','close')
METHODS=('SIGNAL_LOW','CONFIRMED_PIVOT_LOW_2_2','RISING_TWO_PIVOT_SUPPORT','AMOUNT_BULL10_LOW','MA20')
COMBOS=('BOTH','WATER_ONLY','BLUE_ONLY','NEITHER','UNKNOWN')
DURATIONS=('NONE','SHORT_1_4','LONG_5_PLUS','UNKNOWN')

def digest(b):return hashlib.sha256(b).hexdigest()
def read(p):return json.loads(p.read_bytes())
def save(p,x):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(x,sort_keys=True,allow_nan=False,indent=2)+'\n')
def prepare(source,snapshot,out):
    raw=source.read_bytes();snap=snapshot.read_bytes();need(digest(snap)==SNAPSHOT_SHA,'SNAPSHOT_HASH')
    src=json.loads(raw);need(src['asof_day']=='2026-12-18' and len(src['eod_days'])==120,'SOURCE_WINDOW_MOVED')
    idx=load_index('2024-01-02',ASOF);cal=list(idx['KOSPI'])
    frozen,early,counts,_=select(src,json.loads(snap),cal)
    need(len(early)==166 and summary(early)['wins']==66 and summary(early)['loss10']==33 and summary(early)['loss20']==12 and abs(summary(early)['mean_pct']-(-2.21532380305175))<1e-9,'EARLIER_PARITY')
    for label,rows in [('FROZEN',frozen),('EARLIER',early)]:
        for r in rows:r['split']=label
    save(out,dict(rows=frozen+early,index=idx,selection=counts,source_sha256=digest(raw),snapshot_sha256=SNAPSHOT_SHA))

def classify(bars):
    need(len(bars)==11 and all(all(math.isfinite(b[k]) and b[k]>0 for k in ('c','blue','green')) for b in bars),'G135_POINTS')
    flags=[(b['blue']>b['green'] and b['c']>b['green'],b['blue']>b['green'] and b['c']>b['blue'],b['c']>b['blue']) for b in bars]
    on=[not a and b for a,b in zip(flags[-2],flags[-1])]
    water=on[0] or on[1];blue=on[2]
    return 'BOTH' if water and blue else 'WATER_ONLY' if water else 'BLUE_ONLY' if blue else 'NEITHER'

def verify_overlay(p,row,ledger,cal):
    c,d=row['code'],row['day'];i=cal.index(d);b=p['bars'];dates=cal[i-10:i+1]
    if len(b)!=11 or [x['t'] for x in b]!=dates or p['close']!=row['close']:return False
    if not isinstance(p.get('history_start'),str) or p['history_start']>dates[0]:return False
    for x in b:
        a=ledger.get((x['t'],c))
        if a is None or not all(x[k]==a[j] for k,j in zip(('o','h','l','c','v'),(*PRICE,'volume'))):return False
    return True

def load_archive(codes,cal):
    import pandas as pd, requests
    from marcap_history_recovery import ARCHIVE,read_pinned_year
    from market_scan import normalise
    frames=[]
    for y in (2024,2025,2026):
        r=pd.read_parquet(BytesIO(read_pinned_year(y,requests)))
        f=normalise(r);frames.append(f[['code','date',*PRICE,'volume','amount','market']]);del r,f
    frame=pd.concat(frames,ignore_index=True);frame['date']=frame.date.dt.strftime('%Y-%m-%d')
    need(frame.date.min()=='2024-01-02' and not frame.duplicated(['code','date']).any(),'ARCHIVE_SCOPE')
    end=frame.date.max();available=set(frame.date.unique());days=[d for d in cal if d<=end]
    need(set(days)==set(d for d in available if d<=cal[-1]),'ARCHIVE_CALENDAR_MISMATCH')
    frame=frame[frame.code.isin(codes)].copy()
    result={}
    for c,g in frame.groupby('code'):
        result[c]={x['date']:dict(x) for x in g.to_dict('records')}
    return result,end,{str(y):ARCHIVE[y][2] for y in (2024,2025,2026)}

def history(row,archive,end,ledger,cal):
    c,d=row['code'],row['day'];i=cal.index(d);a=archive.get(c,{})
    previous={};overlap=0;conflicts=0
    # Archive is immutable basis, exact audited D0 and post-archive additions.
    # Do not splice an inconsistent historic price scale into G79 history.
    for t in cal[:i+1]:
        raw=a.get(t);l=ledger.get((t,c));
        if raw is not None and l is not None:
            overlap+=1
            if any(raw[k]!=l[k] for k in (*PRICE,'volume')):conflicts+=1
        if t==d or t>end:
            q=l
        else:q=raw
        if q is not None:
            previous[t]={**q,'date':t,'code':c,'market':str(q['market']).upper()}
    # At least 21 price/volume overlap and no scale conflicts, no missing
    # exchange days in the full archive universe through its end.
    return previous,overlap,conflicts

def replay_overlay(row,history,cal):
    import pandas as pd
    from watermelon_research import scan
    ov=[];d=row['day'];c=row['code']
    if not history:return None
    frame=pd.DataFrame(list(history.values()))
    scan(frame,cal,d,overlay_sink=ov)
    need(len(ov)<=1,'REPLAY_OVERLAY_DUPLICATE')
    return ov[0] if ov else None

def stop_levels(hist,market):
    levels,_=geometry(hist,market)
    a=hist[-20:];val=None
    if len(a)==20 and contiguous(a,market):
        piv=[j for j in range(2,18) if all(a[j]['low']<a[j+k]['low'] for k in (-2,-1,1,2))]
        if len(piv)>=2:
            k,j=piv[-2:];lo,hi=a[k]['low'],a[j]['low']
            if hi>lo:val=hi+(hi-lo)/(j-k)*(19-j)
    levels['RISING_TWO_PIVOT_SUPPORT']=val if val is not None and 0<val<hist[-1]['close'] else None
    return levels

def simulate(path,stop):
    e=path[0]['open'];hold=pct(path[-1]['close'],e)
    if stop is None:return None
    if stop>=e:return dict(ret=None,hold=hold,reason='NO_ENTRY',risk=None)
    ret,reason,_=exit_trade(path,stop)
    # Independent chronological fill check; no daily-close lookahead.
    fill=path[-1]['close'];kind='TIME'
    for b in path:
        if b['open']<=stop:fill=b['open'];kind='STOP_GAP';break
        if b['low']<=stop:fill=stop;kind='STOP';break
    need(reason==kind and abs(ret-100*(fill-e)/e)<1e-9,'STOP_FILL_PARITY')
    return dict(ret=ret,hold=hold,reason=reason,risk=100*(e-stop)/e)

def metric(vals):
    s=stats(vals);s['loss20']=sum(x<=-20 for x in vals);return s

def stop_report(rows,name,fee):
    eligible=[(r,r['stops'][name]) for r in rows if r['stops'][name] is not None]
    filled=[(r,s) for r,s in eligible if s['ret'] is not None]
    h=[s['hold']-fee for r,s in eligible];z=[s['ret']-fee if s['ret'] is not None else 0 for r,s in eligible]
    hf=[s['hold']-fee for r,s in filled];zf=[s['ret']-fee for r,s in filled]
    winners=sum(x>0 for x in h);kept=sum(a>0 and b>0 for a,b in zip(h,z))
    big=sum(x>=10 for x in h);big_kept=sum(a>=10 and b>=10 for a,b in zip(h,z))
    daily=defaultdict(list)
    for (r,s),a,b in zip(eligible,h,z):daily[r['day']].append(b-a)
    return dict(total=len(rows),known=len(eligible),unknown=len(rows)-len(eligible),filled=len(filled),hold_same_known=metric(h),stop_cash_included=metric(z),hold_same_filled=metric(hf),stop_filled=metric(zf),
        winner_count=winners,winner_retained=kept,hold_big10_count=big,big10_retained=big_kept,stopped_later_hold_positive=sum(s['reason'] in ('STOP','STOP_GAP') and s['hold']-fee>0 for r,s in filled),
        loss10_avoided=sum(a<=-10 and b>-10 for a,b in zip(h,z)),loss20_avoided=sum(a<=-20 and b>-20 for a,b in zip(h,z)),new_loss10=sum(a>-10 and b<=-10 for a,b in zip(h,z)),
        exits=dict(Counter(s['reason'] for _,s in eligible)),median_risk_pct=median(s['risk'] for _,s in filled) if filled else None,equal_date_delta=mean(map(mean,daily.values())) if daily else None)

def describe(rows):
    s=summary(rows);s['mfe15']=sum(r['mfe']>=15 for r in rows);s['mfe20']=sum(r['mfe']>=20 for r in rows);return s

def report(rows):
    joint={d:{c:describe([r for r in rows if r['duration']==d and r['combo']==c]) for c in COMBOS} for d in DURATIONS}
    groups={c:describe([r for r in rows if r['combo']==c]) for c in COMBOS}
    # Same calendar day, market and pre-signal duration group; equal-stratum delta.
    a=defaultdict(lambda:[[],[]]);
    for r in rows:
        if r['combo']=='UNKNOWN' or r['duration']=='UNKNOWN':continue
        a[(r['day'],r['market'],r['duration'])][r['combo']!='BOTH'].append(r['ret'])
    dif=[mean(x)-mean(y) for x,y in a.values() if x and y]
    scope={'ALL':rows,'BOTH':[r for r in rows if r['combo']=='BOTH'],'LONG_BOTH':[r for r in rows if r['duration']=='LONG_5_PLUS' and r['combo']=='BOTH'],'MARKET_DOWN':[r for r in rows if r['market_state']=='DOWN'],'MARKET_NOT_DOWN':[r for r in rows if r['market_state']=='NOT_DOWN']}
    return dict(baseline=describe(rows),combos=groups,joint=joint,stored_only={c:describe([r for r in rows if r['basis']=='STORED_G80' and r['combo']==c]) for c in COMBOS},
        by_market={s:{c:describe([r for r in rows if r['market_state']==s and r['combo']==c]) for c in COMBOS} for s in ('DOWN','NOT_DOWN')},matched_strata=len(dif),matched_both_minus_other_mean=mean(dif) if dif else None,
        stops={s:{m:{str(f):stop_report(rr,m,f) for f in (.3,.5)} for m in METHODS} for s,rr in scope.items()},coverage=dict(Counter(r['basis'] for r in rows)),duration_counts=dict(Counter(r['duration'] for r in rows)))

def evaluate(src,sel,readback,out):
    raw=src.read_bytes();p=read(sel);rb=read(readback);need(digest(raw)==p['source_sha256'] and rb['writes']==0,'SOURCE_CHANGED')
    source=json.loads(raw);rows=p['rows'];idx=p['index'];cal=list(idx['KOSPI']);ci={d:i for i,d in enumerate(cal)}
    sourcebars={(x['day'],x['code']):x for x in source['bars']};ledger={(x['day'],x['code']):x for x in rb['ledger']};ov={(x['day'],x['code']):x for x in rb['overlays']}
    need(len(ledger)==len(rb['ledger']) and len(ov)==len(rb['overlays']),'READBACK_DUPLICATE')
    codes={r['code'] for r in rows};diagnostics=Counter()
    try:archive,end,hashes=load_archive(codes,cal)
    except Exception as e:
        print('JOINT_ARCHIVE_UNAVAILABLE',type(e).__name__,flush=True)
        archive,end,hashes={},'9999-12-31',{};diagnostics['archive_unavailable']=1
    for r in rows:
        d,c,m=r['day'],r['code'],r['market'];i=ci[d]
        for t in cal[i-20:i+6]:
            a=sourcebars.get((t,c));b=ledger.get((t,c))
            if a is not None:need(b and all(a[k]==b[k] for k in (*PRICE,'amount','market')),'LEDGER_REEXPORT_MISMATCH')
        path=[sourcebars.get((t,c)) for t in cal[i+1:i+6]];need(len(path)==5 and contiguous(path,m),'PATH')
        hist=[sourcebars.get((t,c)) for t in cal[i-19:i+1]]
        r['stops']={k:simulate(path,v) for k,v in stop_levels(hist,m).items()}
        r['market_state']='DOWN' if idx[m][d]<idx[m][cal[i-1]] else 'NOT_DOWN'
        allhist,overlap,conflict=history(r,archive,end,ledger,cal)
        # Duration on exact ledger when present; otherwise archived OHLC with
        # minimum 21 overlapping bars, matching prior recovery contract.
        ts=cal[i-40:i+1];seq=[sourcebars.get((t,c)) for t in ts];f=duration(seq,m)
        if f is None:
            rec=[];common=0;bad=False
            for t in ts:
                a=allhist.get(t);b=sourcebars.get((t,c))
                if a is None:bad=True;break
                if b is not None:
                    common+=1
                    if any(a[k]!=b[k] for k in PRICE):bad=True;break
                if any(not math.isfinite(a[k]) or int(a[k])!=a[k] for k in PRICE):bad=True;break
                rec.append({**{k:int(a[k]) for k in PRICE},'market':a['market']})
            if not bad and common>=21:f=duration(rec,m)
        r['duration']=f['group'] if f else 'UNKNOWN';r['combo']='UNKNOWN';r['basis']='UNKNOWN'
        stored=ov.get((d,c));verified=stored is not None and verify_overlay(stored,r,ledger,cal)
        if stored is not None and not verified:diagnostics['stored_anchor_mismatch']+=1
        reconstructed=None
        if overlap>=21 and conflict==0:
            candidate=replay_overlay(r,allhist,cal)
            if candidate is not None and verify_overlay(candidate,r,ledger,cal):reconstructed=candidate
        else:diagnostics['archive_overlap_conflict_or_short']+=1
        if verified:
            r['combo']=classify(stored['bars']);r['basis']='STORED_G80'
            if reconstructed:
                diagnostics['replay_vs_stored_compared']+=1
                if classify(reconstructed['bars'])!=r['combo'] or any(not math.isclose(a[k],b[k],rel_tol=1e-8,abs_tol=1e-6) for a,b in zip(reconstructed['bars'],stored['bars']) for k in ('blue','green')):diagnostics['replay_vs_stored_mismatch']+=1
        elif stored is None and reconstructed is not None and rb['receipt_status'].get(d) not in ('BAD_RECEIPT','VERIFIED_RECEIPT'):
            r['combo']=classify(reconstructed['bars']);r['basis']='PINNED_REPLAY_NOT_STORED'
        else:diagnostics['unknown_overlay']+=1
    # Any independent stored vs replay mismatch disqualifies replay from primary group.
    if diagnostics['replay_vs_stored_mismatch'] or diagnostics['replay_vs_stored_compared']==0:
        for r in rows:
            if r['basis']=='PINNED_REPLAY_NOT_STORED':r['combo']='UNKNOWN';r['basis']='UNVALIDATED_REPLAY'
    expected={'FROZEN':{'NONE':79,'SHORT_1_4':17,'LONG_5_PLUS':20,'UNKNOWN':2},'EARLIER':{'NONE':124,'SHORT_1_4':12,'LONG_5_PLUS':27,'UNKNOWN':3}}
    pre_counts={s:dict(Counter(r['duration'] for r in rows if r['split']==s)) for s in expected}
    # Use the exact earlier KRX recovery routine if archive grouping differs.
    duration_recovery=None
    if any(any(pre_counts[s].get(k,0)!=v for k,v in expected[s].items()) for s in expected):
        duration_recovery=attach(rows,sourcebars,cal)
        for r in rows:r['duration']=r['feature']['group'] if r['feature'] else 'UNKNOWN'
    result={s:report([r for r in rows if r['split']==s]) for s in expected}
    duration_parity={s:all(result[s]['duration_counts'].get(k,0)==v for k,v in expected[s].items()) for s in expected}
    status='RESEARCH_ONLY' if all(duration_parity.values()) else 'DURATION_GROUP_PARITY_UNCONFIRMED_RESEARCH_ONLY'
    outdata=dict(status=status,authority='NO_PROMOTION',source_sha256=p['source_sha256'],snapshot_sha256=p['snapshot_sha256'],readback_sha256=digest(readback.read_bytes()),index_sha256=digest(json.dumps(idx,sort_keys=True).encode()),archive_hashes=hashes,archive_last_day=end if hashes else None,duration_group_count_parity=duration_parity,archive_duration_counts=pre_counts,duration_recovery=duration_recovery,diagnostics=dict(diagnostics),receipt_status_counts=dict(Counter(rb['receipt_status'].values())),splits=result,
        limits=['G135 onset definitions, not literal proprietary indicator; stored G80 readback vs separately labeled pinned replay.', 'D0 close selection and D1 open execution are different endpoints.','No fixed percentage stop, no reentry, no optimized selection. Existing levels fixed in price at D0; no moving trailing stop evaluated.','Stop gaps filled at open, intraday stop at theoretical level, no liquidity/tick/corporate-action certification.','D0 index sign only; no market threshold tuning.','Historical earlier split not blind future OOS; clustered stock/date events, descriptive only.','Duration aggregate parity is count parity, not row-level parity to prior aggregate.','No changes to scanner, ranking, UI, DB or LIVE.'])
    save(out,outdata)
    print('JOINT_RESULT',json.dumps({k:v for k,v in outdata.items() if k!='splits'},sort_keys=True))
    for s,res in result.items():print('JOINT_SUMMARY',s,json.dumps({k:res[k] for k in ('baseline','combos','joint','coverage','duration_counts','matched_strata','matched_both_minus_other_mean')},sort_keys=True))

def tests():
    b=lambda c,blue,green:dict(c=c,blue=blue,green=green)
    need(classify([b(9,10,8)]*10+[b(12,10,8)])=='BOTH','BOTH')
    need(classify([b(8,10,11)]*10+[b(12,10,11)])=='BLUE_ONLY','BLUE')
    need(classify([b(6,10,8)]*10+[b(9,10,8)])=='WATER_ONLY','WATER')
    need(classify([b(12,10,8)]*11)=='NEITHER','MAINTAIN_NOT_ON')
    p=[dict(open=100,low=96,high=110,close=108),dict(open=88,low=85,high=100,close=99)]
    need(simulate(p,95)['reason']=='STOP_GAP' and abs(simulate(p,95)['ret']+12)<1e-8,'GAP')
    need(simulate(p,101)['ret'] is None,'NO_ENTRY')
    need(simulate(p,97)['reason']=='STOP','STOP')
    need(simulate(p,None) is None,'UNKNOWN')
    h=[dict(open=100,high=110,low=85 if j==8 else 90 if j==15 else 98,close=101,market='KOSPI',amount=10) for j in range(20)]
    need(abs(stop_levels(h,'KOSPI')['RISING_TWO_PIVOT_SUPPORT']-(90+5/7*4))<1e-9,'PIVOT_PROJECTION')
    need(stop_report([],METHODS[0],.3)['known']==0,'EMPTY')
    print('JOINT_STRUCTURE_TESTS_PASS')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--test',action='store_true');p.add_argument('--prepare',action='store_true')
    for k in ('source','snapshot','selection','readback','out'):p.add_argument('--'+k,type=Path)
    a=p.parse_args()
    if a.test:tests()
    elif a.prepare:prepare(a.source,a.snapshot,a.selection)
    else:evaluate(a.source,a.selection,a.readback,a.out)
