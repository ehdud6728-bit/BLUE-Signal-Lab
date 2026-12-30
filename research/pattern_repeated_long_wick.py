"""Research-only replay of authenticated bilateral-wick OHLC ledgers.
No production imports, API access, DB writes, stop, score or search changes.
Definitions fixed in docs/BLUE_REPEATED_LONG_WICK_PROTOCOL_20261220_KO.md.
"""
import argparse, hashlib, json, math, statistics as st
from collections import defaultdict, Counter
from pathlib import Path

HASHES={
    'env118':'22018c59abc46b0be0fba33d5b62c67868e6e43de6bb7e3c8e77ae7ba4844d25',
    'water':'a85b450718658ec51dcfe8176744a75e8894da4aa6d618d9a62a78e8a7d7852d',
    'water_aggregate':'00fa6032626067b03f4cbf1afe7d5257b5c438768bdc18f60e4b7ded7f943ba0',
    'prior_wave':'a14e8c773005c50b2689c5a624f81abf40962f11e4ee5090e093174e2e24dccf'
}
RULES=('BASE_BOTH5','MIXED5','MIXED10','MIX2_5','MIX3_5','ALTERNATING','CLUSTER','PERSISTENT',
       'STRONG_PERSISTENT','ABS_MIXED5','DOJI_INCL_MIXED5','BILATERAL2_5','MIXED5_PRE10','MIXED5_PRE40',
       'POST_PEAK','PRE_PEAK')
def read(p,key=None):
    b=Path(p).read_bytes()
    if key:assert hashlib.sha256(b).hexdigest()==HASHES[key],key+' INPUT_HASH'
    return json.loads(b)
def body_wicks(b):
    assert all(type(x) in (int,float) and math.isfinite(x) and int(x)==x and x>0 for x in b), 'INVALID_BAR'
    o,h,l,c=map(int,b)
    assert l<=min(o,c)<=max(o,c)<=h,'OHLC_ORDER'
    return abs(o-c),h-max(o,c),min(o,c)-l,h-l

def flags(bars,k=1,doji=False,absolute=False):
    d=[body_wicks(b) for b in bars]
    p=[w[3] for w in d if w[3]>0]
    mm=st.median(p) if p else 0
    return [(int((b>0 or doji) and u>k*b and (not absolute or u*2>=mm)) |
             (2*int((b>0 or doji) and l>k*b and (not absolute or l*2>=mm)))) for b,u,l,_ in d]

def counts(f):
    return dict(any=sum(x!=0 for x in f),up=sum(bool(x&1) for x in f),down=sum(bool(x&2) for x in f),
                both=f.count(3),up_only=f.count(1),down_only=f.count(2))
def mixed(f,half=False,phase=False):
    c=counts(f);n=len(f)
    return c['any']>=max(3 if phase else 0,math.ceil(n*(.5 if half else .25))) and min(c['up'],c['down'])>=max(2 if phase else 0,math.ceil(n*(.25 if half else .15)))
def dense(f):
    c=counts(f);return c['any']>=3 and min(c['up'],c['down'])>=1
def metrics(f):
    c=counts(f);events=[(i,x) for i,x in enumerate(f) if x]
    switches=sum(0<j-i<=3 and {x,y}=={1,2} for ((i,x),(j,y)) in zip(events,events[1:]))
    cluster=any(dense(f[i:i+5]) for i in range(len(f)-4))
    blocks=sum(dense(f[i:i+5]) for i in range(0,len(f)-4,5))
    return c|dict(switches=switches,cluster=cluster,blocks=blocks)

def features(pre,signal,phase=None):
    # signal not used by any rule; retained in API for explicit lookahead test.
    result=dict.fromkeys(RULES);extra={}
    if len(pre)>=20:
        b=pre[-20:];f=flags(b);f2=flags(b,2);f3=flags(b,3);fm=flags(b,absolute=True);fd=flags(b,doji=True)
        a=metrics(f);a2=metrics(f2)
        result.update(BASE_BOTH5=a['both']>=5,MIXED5=mixed(f),MIXED10=mixed(f,half=True),
            MIX2_5=mixed(f2),MIX3_5=mixed(f3),
            ALTERNATING=a['any']>=5 and min(a['up_only'],a['down_only'])>=2 and a['switches']>=2,
            CLUSTER=mixed(f) and a['cluster'],PERSISTENT=mixed(f) and a['blocks']>=2,
            STRONG_PERSISTENT=mixed(f2) and a2['blocks']>=2,
            ABS_MIXED5=mixed(fm),DOJI_INCL_MIXED5=mixed(fd),BILATERAL2_5=a2['both']>=5)
        extra=dict(k1=a,k2=a2,k3=metrics(f3),absolute=metrics(fm),doji=metrics(fd),
                   median_range_pct=st.median(100*(bar[1]-bar[2])/bar[3] for bar in b),previous_close=pre[-1][3])
        if phase is not None:
            assert len(phase)==20
            for name,select in [('POST_PEAK',True),('PRE_PEAK',False)]:
                z=[x for x,p in zip(f,phase) if p==select]
                result[name]=mixed(z,phase=True) if len(z)>=5 else None
                extra[name]=dict(n=len(z),**counts(z))
    for n in (10,40):
        if len(pre)>=n:result[f'MIXED5_PRE{n}']=mixed(flags(pre[-n:]))
    return result,extra

def summary(rows,h):
    z=[r['out'][h] for r in rows if h in r['out']]
    base=dict(observed=len(rows),n=len(z),stocks=len({r['code'] for r in rows}),dates=len({r['day'] for r in rows}))
    if not z:return base|dict(win=0,mfe20=0,mae20=0,loss10=0,loss20=0,mean=None,median=None,max_mfe=None,max_close=None,mae_rate=None)
    ret=[x['ret'] for x in z];m=[x['mfe'] for x in z];a=[x['mae'] for x in z]
    return base|dict(win=sum(x>0 for x in ret),mfe20=sum(x>=20 for x in m),mae20=sum(x<=-20 for x in a),
        loss10=sum(x<=-10 for x in ret),loss20=sum(x<=-20 for x in ret),mean=st.mean(ret),median=st.median(ret),
        max_mfe=max(m),max_close=max(ret),mae_rate=sum(x<=-20 for x in a)/len(z))
def compare(rows,h,base,rule):
    lists={True:[],False:[],None:[]}
    for r in rows:lists[r['rules'][rule]].append(r)
    high,low,unk,keep=[summary(z,h) for z in (lists[True],lists[False],lists[None],lists[False]+lists[None])]
    def ratio(n,d):return n/d if d else None
    mw,mm,mt=ratio(keep['win'],base['win']),ratio(keep['mfe20'],base['mfe20']),ratio(high['mae20'],base['mae20'])
    mr=1-keep['mae_rate']/base['mae_rate'] if base['mae_rate'] and keep['mae_rate'] is not None else None
    ok=None if None in (mw,mm,mt,mr) else mw>=.9 and mm>=.9 and mt>=.2 and mr>=.1
    return dict(high=high,low=low,unknown=unk,retained=keep,win_retained=mw,mfe20_retained=mm,mae20_removed=mt,risk_reduction=mr,meets_descriptive_targets=ok)

def section(rows,h,rules=RULES):
    b=summary(rows,h)
    return dict(base=b,rules={k:compare(rows,h,b,k) for k in rules})
def annotate(rows,cal=None,old=None):
    ix={d:i for i,d in enumerate(cal or [])};keys=set();out=[]
    for r in rows:
        key=r['code'],r['day'];assert key not in keys,'DUPLICATE';keys.add(key)
        phase=None; pre=r['bars'][:-1]
        if cal:
            prior=old[key]
            assert all(r[k]==prior[k] for k in ('out','market','market_dir','prior','trend','duration','cross_day','peak_day','water')),'PRIOR_PARITY'
            i=ix[r['day']];p=ix[r['peak_day']];assert 0<=ix[r['cross_day']]<=p<=i and i>=len(pre),'PEAK_DATE'
            if len(pre)>=20:phase=[j>p for j in range(i-20,i)]
        f,m=features(pre,r['bars'][-1],phase)
        if len(pre)>=20:
            assert m['k1']['both']==r['wick']['pre20']['non_doji'],'PRIOR_NONZERO_BILATERAL'
            assert m['doji']['both']==r['wick']['pre20']['count'],'PRIOR_BILATERAL_DOJI'
        x={k:v for k,v in r.items() if k not in ('bars','wick')};x['rules']=f;x['measures']=m
        if cal:x['wave_gain_atr']=prior['wave']['gain_atr']
        if 'f_risk' in r:
            f['F_EXISTING']=r['f_risk'] is True
            for k in RULES:
                if k in ('POST_PEAK','PRE_PEAK'):continue
                f['F_OR_'+k]=True if r['f_risk'] is True else None if f[k] is None else f[k]
        out.append(x)
    return out
def stratified(rows,cal):
    h='20';ix={d:i for i,d in enumerate(cal)}
    p=[r for r in rows if r['prior']];klist=RULES
    groups={'all_wave_held':rows,'prior_held':p,'without_prior_held':[r for r in rows if not r['prior']],
            'down224':[r for r in p if r['trend']=='DOWN224'],
            'narrow':[r for r in p if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS']}
    result={k:section(z,h,klist) for k,z in groups.items()}
    f=defaultdict(list);last={};non=[]
    for r in sorted(p,key=lambda r:(r['day'],r['code'])):
        if ix[r['day']]-last.get(r['code'],-1000)>20:non.append(r);last[r['code']]=ix[r['day']]
        f['year_'+r['day'][:4]].append(r);f['market_'+r['market_dir']].append(r)
        f['wave_'+('GE2' if r['wave_gain_atr']>=2 else 'LT2')].append(r)
        m=r['measures']
        if m:
            v=m['median_range_pct'];close=m['previous_close']
            f['range_'+('LT3' if v<3 else '3_6' if v<6 else 'GE6')].append(r)
            f['price_'+('LT5000' if close<5000 else '5000_30000' if close<30000 else 'GE30000')].append(r)
        else:f['range_unknown'].append(r);f['price_unknown'].append(r)
    f['nonoverlap']=non
    result['strata']={k:section(z,h,klist) for k,z in sorted(f.items())}
    return result

def test():
    # Candles: balanced, upper only, lower only, zero body, equality, flat.
    u=[100,110,100,102];d=[100,102,90,102];b=[100,110,90,102];e=[100,104,98,102]
    o=[100,110,90,100];flat=[100,100,100,100];normal=[100,105,100,105]
    assert flags([u,d,b,e,o,flat,normal])==[1,2,3,0,0,0,0]
    assert flags([u,d,b,e,o,flat,normal],doji=True)==[1,2,3,0,3,0,0]
    assert flags([[100,106,96,102]],2)==[0] and flags([[100,107,95,102]],2)==[3]
    pre=[u,d,u,d,b]+[normal]*15
    z,_=features(pre,normal);assert z['MIXED5'] and z['ALTERNATING'] and z['CLUSTER'] and not z['PERSISTENT'] and not z['BASE_BOTH5']
    assert not features([u]*20,b)[0]['MIXED5'] and not features([d]*20,b)[0]['MIXED5']
    assert not features([b,b]+[normal]*18,b)[0]['MIXED5']
    q=[u,d,b,normal,normal]*4;assert features(q,normal)[0]['PERSISTENT']
    assert features([o]*20,normal)[0]['DOJI_INCL_MIXED5'] and not features([o]*20,normal)[0]['MIXED5']
    assert features(pre,normal)==features(pre,b) # D0 mutation
    assert features(pre[:9],normal)[0]['MIXED5_PRE10'] is None
    assert features(pre,normal,[False]*5+[True]*15)[0]['PRE_PEAK'] and not features(pre,normal,[False]*5+[True]*15)[0]['POST_PEAK']
    assert features(pre,normal,[False]*4+[True]*16)[0]['PRE_PEAK'] is None
    assert metrics([1,0,0,0,2])['switches']==0 and metrics([1,3,2])['switches']==0
    assert metrics([1,0,0,2])['switches']==1
    print('REPEATED_WICK_SYNTHETIC_PASS')
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--test',action='store_true');ap.add_argument('--env',type=Path);ap.add_argument('--water',type=Path)
    ap.add_argument('--water-aggregate',type=Path);ap.add_argument('--prior-wave',type=Path);ap.add_argument('--out',type=Path);a=ap.parse_args()
    test()
    if a.test:return
    e=read(a.env,'env118')['env118'];w=read(a.water,'water');agg=read(a.water_aggregate,'water_aggregate');old=read(a.prior_wave,'prior_wave')
    assert len(e)==118 and len(w['historical'])==4051 and len(w['reference'])==3278
    ef=annotate(e);wf={}
    for k,z in w.items():
        p={(r['code'],r['day']):r for r in old[k]}
        assert len(p)==len(z) and set(p)=={(r['code'],r['day']) for r in z}
        wf[k]=annotate(z,agg['calendar'][k],p)
    env_rules=tuple(k for k in ef[0]['rules'] if k not in ('POST_PEAK','PRE_PEAK'))
    aggregate=dict(status='RESEARCH_ONLY',authority='NO_PROMOTION',input_decoded_sha256=HASHES,env118=section(ef,'5',env_rules))
    for k,z in wf.items():aggregate[k]=stratified(z,agg['calendar'][k])
    eligible=[k for k in RULES if k not in ('POST_PEAK','PRE_PEAK') and all(s['rules'][k]['meets_descriptive_targets'] is True for s in [aggregate['env118'],aggregate['historical']['prior_held'],aggregate['reference']['prior_held']])]
    aggregate['descriptive_targets_met_all_three']=eligible
    a.out.mkdir(exist_ok=True,parents=True)
    (a.out/'aggregate.json').write_text(json.dumps(aggregate,indent=2,sort_keys=True,allow_nan=False)+'\n')
    (a.out/'features.private.json').write_text(json.dumps({'env118':ef}|wf,separators=(',',':'),allow_nan=False)+'\n')
    print('REPLAY_COMPLETE',len(ef),*[len(z) for z in wf.values()],'ALL_THREE_TARGETS',eligible)
if __name__=='__main__':main()
