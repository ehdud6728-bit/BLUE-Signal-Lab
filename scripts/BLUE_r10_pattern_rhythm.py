"""Fixed R11 pattern x R10 rhythm report. Research only, no live changes."""
import json
import hashlib
from pathlib import Path
import pandas as pd

PATTERNS=('BULL','NEGATIVE','BODY_30_50','AMOUNT10_LT05','AMOUNT5_1_15')
HORIZONS=(3,5,10)

def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()

def flags(bars):
    o,h,l,c,a=[int(bars[-1][k]) for k in ('open','high','low','close','amount')]
    span=h-l; body=abs(c-o); lower=min(o,c)-l; upper=h-max(o,c)
    bull=span>0 and c>o and 10*body>span and not (5*lower>=3*span and 20*upper<=3*span) and not (5*upper>=3*span and 20*lower<=3*span) and 10*body<7*span
    s10=sum(int(x['amount']) for x in bars[-11:-1]);s5=sum(int(x['amount']) for x in bars[-6:-1])
    return dict(BULL=bool(bull),NEGATIVE=bool(bull and c<int(bars[-2]['close'])),BODY_30_50=bool(bull and 10*body>=3*span and 2*body<span),AMOUNT10_LT05=bool(bull and s10>0 and 20*a<s10),AMOUNT5_1_15=bool(bull and s5>0 and 5*a>=s5 and 10*a<3*s5))

def contiguous(path,market):
    return all(x is not None and x['market']==market and 0<int(x['low'])<=min(int(x['open']),int(x['close']))<=max(int(x['open']),int(x['close']))<=int(x['high']) and int(x['amount'])>=0 for x in path) and all(5*abs(int(b['open'])-int(a['close']))<2*int(a['close']) for a,b in zip(path,path[1:]))

def build(bars,days,ledger):
    pos={d:i for i,d in enumerate(days)}
    if days!=sorted(set(days)) or bars.duplicated(['code','date']).any() or ledger.duplicated(['code','day']).any(): raise ValueError('DUPLICATE_OR_UNSORTED')
    wanted=set(ledger.code)
    raw={(x['code'],x['date']):x for x in bars[bars.code.isin(wanted)].to_dict('records')}
    observations=[];rows=[]
    for e in ledger.to_dict('records'):
        code,day,market=e['code'],e['day'],e['market'];i=pos[day]
        if i<10 or e['capture'] not in ('SAME_DAY_EOD','REPLAY') or e['rhythm'] not in ('FAST','OTHER','UNKNOWN'):raise ValueError('INVALID_EVENT')
        prior=[raw.get((code,d)) for d in days[i-10:i+1]]
        if not contiguous(prior,market):raise ValueError('INVALID_DISCOVERY_HISTORY')
        tags=flags(prior);entry=int(prior[-1]['close'])
        obs=dict(code=code,day=day,market=market,capture=e['capture'],issued_at=e['issued_at'],rhythm=e['rhythm'],market_down=bool(e['index_ret5']<0),**tags)
        observations.append(obs)
        for h in HORIZONS:
            status='PENDING';ret=None
            if i+h<len(days):
                path=[prior[-1]]+[raw.get((code,d)) for d in days[i+1:i+h+1]]
                if contiguous(path,market):status='MATURE';ret=100*(int(path[-1]['close'])/entry-1)
                else:status='CENSORED'
            rows.append(dict(**obs,h=h,status=status,ret=ret))
    cols=['code','day','market','capture','issued_at','rhythm','market_down',*PATTERNS]
    return pd.DataFrame(observations,columns=cols),pd.DataFrame(rows,columns=cols+['h','status','ret'])

def summarize(rows):
    result=[]
    for capture in ('SAME_DAY_EOD','REPLAY'):
        for h in HORIZONS:
            for pattern in PATTERNS:
                g=rows[(rows.capture==capture)&(rows.h==h)&rows[pattern]]
                m=g[g.status=='MATURE'];known=m[m.rhythm!='UNKNOWN']
                scopes={'ALL':m,'KNOWN':known,'FAST':known[known.rhythm=='FAST'],'OTHER':known[known.rhythm=='OTHER'],'UNKNOWN':m[m.rhythm=='UNKNOWN'],'COMBINED_WARN':known[(known.rhythm=='FAST')&(~known.market_down)],'NO_COMBINED_WARN':known[(known.rhythm!='FAST')|known.market_down]}
                for label,q in scopes.items():
                    result.append(dict(capture=capture,h=h,pattern=pattern,scope=label,observed=len(g),pending=int((g.status=='PENDING').sum()),censored=int((g.status=='CENSORED').sum()),n=len(q),dates=q.day.nunique(),stocks=q.code.nunique(),positive=int((q.ret>0).sum()),positive_pct=100*(q.ret>0).mean() if len(q) else None,mean=q.ret.mean(),median=q.ret.median()))
    return pd.DataFrame(result)

def main():
    out=Path('output/r10-forward');audit=json.loads((out/'audit.json').read_text())
    if audit['status']!='COMPUTED_RESEARCH_ONLY':raise ValueError('R10_NOT_READY')
    for name,h in audit['file_sha256'].items():
        if digest(out/name)!=h:raise ValueError('R10_FILE_HASH_MISMATCH')
    read=lambda p:pd.read_csv(p,dtype={'code':str},float_precision='round_trip')
    bars=pd.concat([read(out/'base/cohort_ohlcv.csv'),read(out/'extension.csv')],ignore_index=True)
    calendar=json.loads((out/'base/calendar.json').read_text())
    ix=read(out/'index_extension.csv');days=calendar+ix[ix.market.eq('KOSPI')].date.sort_values().tolist()
    days=[d for d in days if d<=audit['asof']]
    ledger=read(out/'ledger.csv');obs,rows=build(bars,days,ledger)
    prior=Path('input/prior');old=prior/'pattern_rhythm_observations.csv'
    if audit['prior_run']:
        if not old.exists():raise ValueError('PRIOR_JOINT_LEDGER_MISSING_NO_BACKFILL')
        p=read(old);pcols=obs.columns.tolist();keys=['code','day']
        matched=p.merge(obs,on=keys,suffixes=('_old','_new'),validate='one_to_one')
        if len(matched)!=len(p):raise ValueError('PRIOR_JOINT_LEDGER_LOST')
        for k in pcols:
            if k not in keys and not matched[k+'_old'].eq(matched[k+'_new']).all():raise ValueError('PRIOR_JOINT_LEDGER_CHANGED_'+k)
    for name,df in [('pattern_rhythm_observations.csv',obs),('pattern_rhythm_cases.csv',rows),('pattern_rhythm_summary.csv',summarize(rows))]:
        df.to_csv(out/name,index=False);audit['file_sha256'][name]=digest(out/name)
    audit['joint_research']={'status':'RESEARCH_ONLY','events':len(obs),'same_day':int((obs.capture=='SAME_DAY_EOD').sum()),'pattern_cutoff':'2026-11-30','scope':'R8_FIXED_550_ENV20_FIRST_CONTACT_ONLY','returns':'D0_CLOSE_TO_DH_CLOSE','horizons':list(HORIZONS),'limitations':['not all market signals','not V1.2 path forecast evaluation','no automatic recommendation or threshold change']}
    (out/'audit.json').write_text(json.dumps(audit,indent=2));print('R10_PATTERN_RHYTHM',json.dumps(audit['joint_research']))

if __name__=='__main__':main()
