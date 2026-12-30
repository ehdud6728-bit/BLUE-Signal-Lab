"""RESEARCH_ONLY. Frozen first-support context from PR575; no production mutation.
Historical descriptive followup, not a new independently held-out sample.
"""
import argparse, json, math, hashlib
from pathlib import Path
from collections import Counter
import numpy as np
import pandas as pd
import pattern_performance_watermelon_support_context as base

H=20
FEE=.3
POLICIES=('HOLD','SIGNAL_LOW_TOUCH','SIGNAL_LOW_CLOSE','BLUE_CLOSE')
GROUPS=('A_FIRST_MAINTAIN_PRIOR_ON','B_FIRST_NO_UPPER','C_FIRST_OTHER_UPPER')
EXPECTED_BASE={'2025':(159,241),'2026':(51,195)}
SNAPSHOT='02adc26b48fae6e134cf613e602c91ba1c4dbd7eea2af5dce581c49634776242'
SOURCE='b72455bbba4e04bb7ca69c5c9b4f8c50628b026be79103c340329cafbb0c4aa1'
def need(v,msg):
    if not v:raise ValueError(msg)
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def stats(vals):
    v=np.array(vals,dtype=float)
    if not len(v):return {'n':0}
    return dict(n=len(v),mean=float(v.mean()),median=float(np.median(v)),win=int((v>0).sum()),loss10=int((v<=-10).sum()),loss20=int((v<=-20).sum()),worst=float(v.min()))
def evaluate_path(o,h,l,c,levels,mode):
    """All bars D1..Dh, entry D1 open, D0 low or daily known line.
    Gap-through at D1 means no entry for standing price stop. Gap after
    entry uses actual open, not optimistic level. Closing breach uses
    following open, only if before terminal day. No reentry.
    """
    n=len(o);need(n>0 and len(h)==len(l)==len(c)==len(levels)==n,'PATH_LENGTH')
    entry=float(o[0]);need(entry>0,'ENTRY')
    if mode=='SIGNAL_LOW_TOUCH':
        if entry<=levels[0]:return 0.,'SKIP_OPEN_BELOW',0
        for j in range(n):
            s=float(levels[j])
            if o[j]<=s:return 100*(o[j]/entry-1)-FEE,'GAP_EXIT',j+1
            if l[j]<=s:return 100*(s/entry-1)-FEE,'TOUCH_EXIT',j+1
    elif mode in ('SIGNAL_LOW_CLOSE','BLUE_CLOSE'):
        for j in range(n-1):
            if c[j]<levels[j]:return 100*(o[j+1]/entry-1)-FEE,'NEXT_OPEN_EXIT',j+2
    elif mode!='HOLD':raise ValueError(mode)
    return 100*(c[-1]/entry-1)-FEE,'HORIZON_CLOSE',n

def assess(d,proof,cal,idx,days):
    # Reuse source replay including existing parity checks, then select exactly
    # the preregistered FIRST_SUPPORT subgroup of down224 / compression>=5.
    events,validation=base.observations(d,proof,cal,idx,days)
    need(validation['sample_total']==4288 and validation['sample_checks'].get('MATCH')==4288 and validation['receipt_membership']['exact_membership_days']==67 and validation['duration_mismatch']==0,'FROZEN_PARITY')
    need(validation['observations']==185580,'FROZEN_OBSERVATIONS')
    c=events[(events.event=='SUPPORT')&events['first']&(events.trend=='DOWN224')&(events.duration=='LONG_5_PLUS')].copy()
    for y,(a,b) in EXPECTED_BASE.items():
        q=c[c.day.str.startswith(y)&c.ret20.notna()]
        need((int(q.upper.sum()),int((~q.upper).sum()))==(a,b),'FIRST_SUPPORT_PARITY_'+y)
    c['group']=np.select([c.upper&(c.water_state=='MAINTAIN')&c.recent_on,~c.upper],GROUPS[:2],default=GROUPS[2])
    look={(r.code,r.day):r for r in c.itertuples()}; codes=set(c.code);rows=[]
    for _,g in d[d.code.isin(codes)].groupby('seg',sort=False):
        code=g.code.iloc[0];g=g.reset_index(drop=True)
        selected=[(i,look[code,day]) for i,day in enumerate(g.date) if (code,day) in look]
        if not selected:continue
        f=base.features(g)
        for i,r in selected:
            if not np.isfinite(r.ret20):continue
            need(i+H<len(g),'MATURE_MISMATCH')
            a=g.iloc[i+1:i+H+1]
            o,h,l,cl=[a[k].to_numpy(float) for k in ('open','high','low','close')]
            sl=np.full(H,float(g.low.iloc[i]));bl=f['blue'][i+1:i+H+1]
            need(np.isfinite(bl).all(),'BLUE_PATH')
            out={};why={}
            for policy in POLICIES:
                level=bl if policy=='BLUE_CLOSE' else sl
                out[policy],why[policy],_=evaluate_path(o,h,l,cl,level,policy)
            need(abs(out['HOLD']-r.ret20)<1e-9,'RETURN_PARITY')
            m=r.market;p=idx[m];j=cal.index(r.day)
            # Known at D0 close, simple predeclared market context.
            market_dir='DOWN' if p[r.day]<p[cal[j-1]] else 'NOT_DOWN'
            rows.append(dict(code=code,day=r.day,market=m,market_dir=market_dir,group=r.group,audit=bool(r.audit20),returns=out,reasons=why))
    need(len(rows)==sum(c.ret20.notna()),'MATURE_EVENT_COUNT')
    return rows,validation,dict(observed=len(c),mature=len(rows),unavailable=len(c)-len(rows),groups={g:int((c.group==g).sum()) for g in GROUPS})
def policy_summary(rows):
    hold=[r['returns']['HOLD'] for r in rows];b=stats(hold);out={}
    for pol in POLICIES:
        v=[r['returns'][pol] for r in rows];z=stats(v);z.update(reasons=dict(Counter(r['reasons'][pol] for r in rows)),winner_retained=sum(a>0 and x>0 for a,x in zip(hold,v)),baseline_winners=sum(a>0 for a in hold),baseline_hit10=sum(a<=-10 for a in hold),baseline_hit20=sum(a<=-20 for a in hold),rescued10=sum(a<=-10 and x>-10 for a,x in zip(hold,v)),rescued20=sum(a<=-20 and x>-20 for a,x in zip(hold,v)),new_loss10=sum(a>-10 and x<=-10 for a,x in zip(hold,v)),new_loss20=sum(a>-20 and x<=-20 for a,x in zip(hold,v)),mean_delta=(sum(v)-sum(hold))/len(rows) if rows else None)
        if rows:
            z['daily_equal_mean']=float(pd.DataFrame({'day':[r['day'] for r in rows],'ret':v}).groupby('day').ret.mean().mean())
        out[pol]=z
    return out
def compare_groups(rows,a,b):
    data=pd.DataFrame([dict(day=r['day'],market=r['market'],group=r['group'],ret=r['returns']['HOLD']) for r in rows])
    if data.empty:return dict(strata=0)
    m=data.groupby(['day','market','group']).ret.mean().unstack('group')
    if a not in m or b not in m:return dict(strata=0)
    delta=(m[a]-m[b]).dropna()
    return dict(strata=len(delta),mean_delta=float(delta.mean()) if len(delta) else None,positive=int((delta>0).sum()))
def split_report(rows):
    out={}
    for name in ('2025','2026','2026_AUDITED'):
        q=[r for r in rows if r['day'].startswith(name[:4]) and (name!='2026_AUDITED' or r['audit'])]
        d={}
        for g in GROUPS:
            sub=[r for r in q if r['group']==g]
            d[g]=dict(distinct_stocks=len({r['code'] for r in sub}),distinct_dates=len({r['day'] for r in sub}),policies=policy_summary(sub),market_context={m+'_'+z:policy_summary([r for r in sub if r['market']==m and r['market_dir']==z]) for m in ('KOSPI','KOSDAQ') for z in ('DOWN','NOT_DOWN')})
        d['matched_A_vs_B']=compare_groups(q,GROUPS[0],GROUPS[1]);d['matched_A_vs_C']=compare_groups(q,GROUPS[0],GROUPS[2]);out[name]=d
    return out

def frozen118(cohort,finance):
    x=json.loads(cohort.read_bytes());y=json.loads(finance.read_bytes())
    need(x['snapshot_sha256']==y['snapshot_sha256']==SNAPSHOT and x['source_sha256']==y['source_sha256']==SOURCE,'FROZEN_SOURCE_IDENTITY')
    rr=x['rows'];p=x['exact_paths']['groups'][0]['rows'];need(len(rr)==len(p)==118,'FROZEN_N')
    by={(r['day'],r['code']):r for r in rr};need(len(by)==118,'DUPLICATE')
    financial={(r['day'],r['code']):r for r in y['records']};need(len(financial)==len(y['records']),'FIN_DUPLICATE')
    need(all(k in by for k in financial),'FIN_ID_MISMATCH')
    inputs=[];old=[]
    for r in p:
        key=(r['day'],r['code']);s=by[key];q=r['path']
        need(len(q)==6 and q[0]['day']==s['day'] and q[-1]['day']==s['end_day'] and q[0]['close']==s['close'] and q[-1]['close']==s['end_close'],'ENDPOINT')
        need(all(z['low']<=min(z['open'],z['close'])<=max(z['open'],z['close'])<=z['high'] and z['low']>0 for z in q),'BAR_INVALID')
        ret=100*(q[-1]['close']/q[0]['close']-1);need(abs(ret-s['ret'])<1e-9,'PUBLISHED_RETURN')
        old.append(ret)
        a=q[1:];o,h,l,c=[np.array([z[k] for z in a],float) for k in ('open','high','low','close')];level=np.full(5,q[0]['low']);res={};why={}
        for policy in POLICIES[:3]:res[policy],why[policy],_=evaluate_path(o,h,l,c,level,policy)
        # BLUE_CLOSE unavailable: no actual D0..D5 blue series in frozen paths.
        inputs.append(dict(code=r['code'],day=r['day'],returns=res,reasons=why,f_risk=s['f_risk']))
    need((sum(v>0 for v in old),sum(v<=-10 for v in old),sum(v<=-20 for v in old))==(94,12,2),'FROZEN_TAILS')
    local={}
    for label,q in [('all',inputs),('F_RISK',[r for r in inputs if r['f_risk'] is True]),('NO_F_RISK',[r for r in inputs if r['f_risk'] is False]),('F_UNKNOWN',[r for r in inputs if r['f_risk'] is None])]:
        hold=[r['returns']['HOLD'] for r in q];local[label]={}
        for pol in POLICIES[:3]:
            v=[r['returns'][pol] for r in q];z=stats(v);z.update(winner_retained=sum(a>0 and b>0 for a,b in zip(hold,v)),baseline_winners=sum(a>0 for a in hold),rescued10=sum(a<=-10 and b>-10 for a,b in zip(hold,v)),rescued20=sum(a<=-20 and b>-20 for a,b in zip(hold,v)),new_loss10=sum(a>-10 and b<=-10 for a,b in zip(hold,v)),new_loss20=sum(a>-20 and b<=-20 for a,b in zip(hold,v)),reasons=dict(Counter(r['reasons'][pol] for r in q)))
            local[label][pol]=z
    # Prior DART filings, receipt date strictly BEFORE signal. No new DART requests;
    # no extrapolation from selected severe cases and 3 matched positives.
    for key,r in financial.items():
        if r.get('status')!='FINANCIAL_COLLECTED':continue
        need(r['rcept_dt'] < key[0].replace('-',''),'FUTURE_FIN')
        f=r['financial'];need(all(f.get(k) is not None for k in ('assets','liabilities','equity')) and abs(f['assets']-f['liabilities']-f['equity'])<=max(1,abs(f['assets'])*.00001),'BALANCE_IDENTITY')
    def finance_summary(q):
        v=[r for r in q if r.get('status')=='FINANCIAL_COLLECTED'];out=dict(requested=len(q),collected=len(v),business_status=dict(Counter(r.get('business_review','UNKNOWN') for r in q)))
        for k in ('revenue','operating_income','op_margin_pct','debt_equity_pct','operating_cf'):
            a=[r['financial'][k] for r in v if r['financial'].get(k) is not None]
            out[k]=dict(n=len(a),median=float(np.median(a)) if a else None,negative=sum(z<0 for z in a))
        return out
    pairs=[]
    for z in x['severe_pairs']:
        if z['control'] is None:continue
        a,b=tuple(z['loss']),tuple(z['control']);need(a in by and b in by and a[0]==b[0] and by[a]['market']==by[b]['market'],'MATCH_ID')
        if a in financial and b in financial:pairs.append((financial[a],financial[b]))
    return dict(status='RESEARCH_ONLY',input_sha256=dict(cohort=digest(cohort),finance=digest(finance)),historical_D0_close=stats(old),D1_open_net=local,finance={'severe':finance_summary([r for k,r in financial.items() if by[k]['ret']<=-10]),'matched_winners':finance_summary([r for k,r in financial.items() if by[k]['ret']>0]),'matched_pairs':len(pairs),'matched_loss':finance_summary([a for a,b in pairs]),'matched_win':finance_summary([b for a,b in pairs])},limits=['Frozen same historical cohort, no independent test','D0 low price level not wick measure, not fixed percent','D1 open execution approximation, no liquidity, costs fixed 0.3pp on filled trade','15 selected dated DART evidence records, technology/business not verified; no value exclusion rule'])

def tests():
    o=np.array([100.,93.,105.]);h=np.array([103.,102.,110.]);l=np.array([97.,90.,104.]);c=np.array([99.,101.,109.]);s=np.full(3,95.)
    v,why,j=evaluate_path(o,h,l,c,s,'SIGNAL_LOW_TOUCH');need(abs(v+7.3)<1e-9 and why=='GAP_EXIT' and j==2,'GAP')
    v,why,j=evaluate_path(o,h,l,c,np.full(3,98.),'SIGNAL_LOW_TOUCH');need(abs(v+2.3)<1e-9 and why=='TOUCH_EXIT','TOUCH')
    need(evaluate_path(o,h,l,c,np.full(3,101.),'SIGNAL_LOW_TOUCH')==(0.,'SKIP_OPEN_BELOW',0),'SKIP')
    v,why,j=evaluate_path(o,h,l,c,np.full(3,100.),'SIGNAL_LOW_CLOSE');need(abs(v+7.3)<1e-9 and j==2 and why=='NEXT_OPEN_EXIT','CLOSE_NEXT_OPEN')
    v,why,j=evaluate_path(o,h,l,c,np.array([90.,90.,150.]),'BLUE_CLOSE');need(abs(v-8.7)<1e-9 and why=='HORIZON_CLOSE','LAST_DAY')
    print('STRUCTURE_POLICY_TESTS_PASS')
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--test',action='store_true');ap.add_argument('--private',type=Path);ap.add_argument('--out',type=Path);ap.add_argument('--cohort',type=Path);ap.add_argument('--finance',type=Path);a=ap.parse_args()
    if a.test:tests();return
    if a.cohort:
        result=frozen118(a.cohort,a.finance)
    else:
        from pattern_performance_env20_amount20_downside import load_index
        idx=load_index(base.START,base.ASOF);cal=list(idx['KOSPI']);need(cal[0]==base.START and cal[-1]==base.ASOF,'INDEX_SCOPE')
        ar,hashes=base.archive();l,p,days=base.audited(a.private);d,info=base.merge_inputs(ar,l,days,cal);del ar,l
        print('FOCUS_SOURCE',json.dumps(base.clean(info)),flush=True)
        rows,validation,pop=assess(d,p,cal,idx,days);del d
        result=dict(status='RESEARCH_ONLY',authority='NO_PROMOTION',source=info,archive_hashes=hashes,ledger_sha256=digest(a.private/'ledger.jsonl'),proof_sha256=digest(a.private/'proof.json'),calendar_sha256=base.sha(json.dumps(idx,sort_keys=True).encode()),validation=validation,population=pop,splits=split_report(rows),limits=['Historical subgroup selected after PR575 results, not blind OOS','Same D0 eligibility and D1 open to D20 close paths, fixed structural policies only','No transaction/corporate action certainty, stop fills only modeled, no reinvestment','Market direction D0 only; no market prediction or production use'])
        print('FOCUS_RESULT',json.dumps({'population':pop,'validation':validation}),flush=True)
    a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(base.clean(result),indent=2,sort_keys=True,allow_nan=False)+'\n')
if __name__=='__main__':main()
