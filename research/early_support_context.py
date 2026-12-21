"""Point-in-time early support diagnostic. No production imports or writes."""
import argparse,csv,hashlib,json,math,random,statistics
from collections import defaultdict,Counter
from decimal import Decimal as D,localcontext
from fractions import Fraction as F
from pathlib import Path

PINS={
 'context':'36473b34eeb2c0715bbafcf233d5c78323d644cbc657d3a31a1fd3e79aeea08f',
 'calendar':'dc9ff3ff232d0afa9985fd7bfb0f07350cd76ad2dfae024070cecda1f1a88c47',
 'ohlc':'a85b450718658ec51dcfe8176744a75e8894da4aa6d618d9a62a78e8a7d7852d',
 'env118':'22018c59abc46b0be0fba33d5b62c67868e6e43de6bb7e3c8e77ae7ba4844d25',
 'frozen118':'875c9880fc02bd237f0bc03b3db992f0249266799db4eaf69df0e6b8f6612a21',
 'protocol':'4a1c1c6899c40d18d7643b6c250296ab73868d7365a6d1d9bb8d7f19d167b5a8',
}
RULES=('BELOW_CROSS','BELOW_LOW','D0_RED','RED_DEEP','WEAK_WAVE','BELOW_CROSS_MARKET','AMOUNT_DEEP','FALL2_DEEP')
def load(p,k):
    b=p.read_bytes();assert hashlib.sha256(b).hexdigest()==PINS[k],(k,p)
    return json.loads(b)
def tri(*v):
    return False if False in v else True if all(x is True for x in v) else None
def valid(b):
    return len(b)>=4 and all(type(x) is int for x in b) and 0<b[2]<=min(b[0],b[3])<=max(b[0],b[3])<=b[1]
def tr_fraction(b):
    if len(b)!=21 or not all(valid(x) for x in b):return None
    v=statistics.median(F(max(c[1]-c[2],abs(c[1]-p[3]),abs(c[2]-p[3])),p[3]) for p,c in zip(b,b[1:]))
    return v if v>0 else None
def tr_decimal(b):
    if len(b)!=21 or not all(valid(x) for x in b):return None
    x=sorted((D(max(c[1],p[3]))-D(min(c[2],p[3])))/D(p[3]) for p,c in zip(b,b[1:]))
    v=(x[9]+x[10])/2
    return v if v>0 else None
def d0_features(b):
    assert len(b)>=2 and all(valid(x) for x in b)
    o,h,l,c=b[-1];prev=b[-2][3]
    tr=tr_fraction(b[-22:-1]);red=F(max(0,o-c),prev)
    return {'d0_tr':tr,'d0_bear':red,'d0_red_ratio':red/tr if tr is not None else None}
def extract(r,bar,ix):
    a,post=r['advance'],r['post'];age=ix[r['day']]-ix[r['peak_day']]-1
    assert 0<=age<=4 and age==len(post) and r['complete_pre20']
    assert len(bar)==41 and a and all(valid(x) for x in bar+a+post)
    start,peak=ix[r['cross_day']],ix[r['peak_day']]
    assert start<peak<ix[r['day']] and len(a)==peak-start+1
    pos=len(bar)-2-age
    assert bar[pos]==a[-1][:4] and bar[pos+1:-1]==[x[:4] for x in post]
    # Overlap with prior 41-bar source; no price inferred beyond it.
    for j,x in enumerate(a):
      off=ix[r['day']]-start-j
      if 0<off<len(bar):assert bar[-off-1]==x[:4]
    c0,l0,p=a[0][3],a[0][2],a[-1][3]
    assert p>c0
    assert p==max(x[3] for x in a)
    after=post+[bar[-1]]
    d0=bar[-1][3];trp=tr_fraction(bar[pos-20:pos+1])
    ret=F(max(0,p-d0),p-c0)
    gain=F(p-c0,c0)
    vol=None
    # Fractions avoid float median on monetary values.
    if len(post)>=2 and len(a)>=2 and all(x[4]>0 for x in a+post):
      vol=statistics.median([F(x[4]) for x in post])/statistics.median([F(x[4]) for x in a])
    close=[p]+[x[3] for x in after]
    m=d0_features(bar)
    m.update(age=age,cross_close=c0,cross_low=l0,peak_close=p,advance_bars=len(a),peak_tr=trp,
      retrace=ret,wave_gain=gain,wave_ratio=gain/trp if trp is not None else None,
      close_min=min(close[1:]),amount_ratio=vol,fall2=(close[-3]>close[-2]>close[-1]) if len(close)>=3 else None,
      market_down=(r['market_dir']=='DOWN') if r['market_dir'] in ('DOWN','NOT_DOWN') else None)
    return m
def decision(m):
    cross=m['close_min']<m['cross_close'];low=m['close_min']<m['cross_low']
    red=None if m['d0_red_ratio'] is None else m['d0_red_ratio']>=1
    deep=m['retrace']>=F(1,2)
    weak=None if m['wave_ratio'] is None else m['wave_ratio']<1
    amount=None if m['amount_ratio'] is None else m['amount_ratio']>=1
    return dict(BELOW_CROSS=cross,BELOW_LOW=low,D0_RED=red,RED_DEEP=tri(red,deep),
        WEAK_WAVE=weak,BELOW_CROSS_MARKET=tri(cross,m['market_down']),
        AMOUNT_DEEP=tri(amount,deep),FALL2_DEEP=tri(m['fall2'],deep))
def verify_d0(b,red):
    # Independent Decimal median + multiplication instead of normalized division.
    v=tr_decimal(b[-22:-1]);o,_,_,c=b[-1];prev=b[-2][3]
    if v is None:assert red is None
    else:assert red==(D(max(o-c,0))>=D(prev)*v)
def verify_rule(r,b,m,f):
    with localcontext() as ctx:
      ctx.prec=64
      a,post=r['advance'],r['post']
      p=a[-1][3];c0=a[0][3];l0=a[0][2];d0=b[-1][3]
      end=len(b)-2-m['age'];v=tr_decimal(b[end-20:end+1])
      gain=D(p-c0)/D(c0);deep=2*(p-d0)>=p-c0
      cross=any(x[3]<c0 for x in post+[b[-1]])
      low=any(x[3]<l0 for x in post+[b[-1]])
      verify_d0(b,f['D0_RED'])
      weak=None if v is None else D(p-c0)<D(c0)*v
      vol=None
      if len(post)>=2 and len(a)>=2 and all(x[4]>0 for x in a+post):
        vol=statistics.median([D(x[4]) for x in post])>=statistics.median([D(x[4]) for x in a])
      close=[p]+[x[3] for x in post]+[d0]
      fall=None if len(close)<3 else close[-1]<close[-2] and close[-2]<close[-3]
      expected={'BELOW_CROSS':cross,'BELOW_LOW':low,'D0_RED':f['D0_RED'],'RED_DEEP':tri(f['D0_RED'],deep),
       'WEAK_WAVE':weak,'BELOW_CROSS_MARKET':tri(cross,m['market_down']),'AMOUNT_DEEP':tri(vol,deep),'FALL2_DEEP':tri(fall,deep)}
      assert f==expected
      assert abs(gain-D(m['wave_gain'].numerator)/D(m['wave_gain'].denominator))<D('1e-58')
      return len(f)+1
def stats(rows,h='20'):
    z=[r['out'][h] for r in rows if h in r['out']];n=len(z)
    rs=[x['ret'] for x in z];a=[x['mae'] for x in z];m=[x['mfe'] for x in z]
    assert all(math.isfinite(v) for v in rs+a+m)
    return dict(n=n,observed=len(rows),unavailable=len(rows)-n,stocks=len({r['code'] for r in rows if h in r['out']}),
      dates=len({r['day'] for r in rows if h in r['out']}),positive=sum(x>0 for x in rs),
      mfe20=sum(x>=20 for x in m),mae20=sum(x<=-20 for x in a),both_extremes=sum(x>=20 and y<=-20 for x,y in zip(m,a)),
      mfe10=sum(x>=10 for x in m),mae10=sum(x<=-10 for x in a),loss20=sum(x<=-20 for x in rs),
      mean=math.fsum(rs)/n if n else None,median=statistics.median(rs) if n else None,
      max_close=max(rs,default=None),max_mfe=max(m,default=None),min_mae=min(a,default=None))
def wilson(k,n):
    if not n:return None
    p=k/n;z=1.95996398454;den=1+z*z/n;mid=(p+z*z/(2*n))/den;d=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den
    return [max(0,mid-d),min(1,mid+d)]
def diff_boot(rows,rule,h):
    month=defaultdict(lambda:[0,0,0,0])
    for r in rows:
      x=r['_f'].get(rule)
      if x is None or h not in r['out']:continue
      m=month[r['day'][:7]];i=0 if x else 2
      m[i]+=1;m[i+1]+=r['out'][h]['mae']<=-20
    groups=list(month.values())
    if len(groups)<5:return None
    rng=random.Random(20261221);d=[]
    for _ in range(1000):
      a=b=c=e=0
      for _ in groups:
        x=groups[rng.randrange(len(groups))];a+=x[0];b+=x[1];c+=x[2];e+=x[3]
      if a and c:d.append(b/a-e/c)
    if len(d)<800:return None
    d.sort()
    return {'month_blocks':len(groups),'replicates':len(d),'risk_difference_ci':[d[math.floor(.025*(len(d)-1))],d[math.ceil(.975*(len(d)-1))]]}
def section(rows,rules=RULES,h='20',bootstrap=False):
    b=stats(rows,h);out={'base':b}
    frac=lambda a,b:a/b if b else None
    for rule in rules:
      hi=[r for r in rows if r['_f'].get(rule) is True]
      lo=[r for r in rows if r['_f'].get(rule) is False]
      un=[r for r in rows if r['_f'].get(rule) is None]
      f,n,u,k=stats(hi,h),stats(lo,h),stats(un,h),stats(lo+un,h)
      for key in ('n','mae20','positive','mfe20','both_extremes'):
        assert b[key]==f[key]+n[key]+u[key] and b[key]==f[key]+k[key]
      pr=frac(k['positive'],b['positive']);mr=frac(k['mfe20'],b['mfe20']);tc=frac(f['mae20'],b['mae20'])
      rr=1-(k['mae20']/k['n'])/(b['mae20']/b['n']) if k['n'] and b['mae20'] else None
      metrics=[pr,mr,tc,rr]
      out[rule]=dict(flag=f,known_no=n,unknown=u,retained=k,positive_retention=pr,mfe20_retention=mr,
        severe_capture=tc,relative_risk_reduction=rr,flag_rate_ci=wilson(f['mae20'],f['n']),known_no_rate_ci=wilson(n['mae20'],n['n']),
        severe_capture_ci=wilson(f['mae20'],b['mae20']),risk_difference_bootstrap=diff_boot(rows,rule,h) if bootstrap else None,
        meets_descriptive=(all(x is not None and x>=t for x,t in zip(metrics,(.9,.9,.2,.1))) and f['n']>=30 and f['mae20']>=10))
    return out
def test():
    # Simple exact boundaries and no-data propagation; no future information.
    b=[[100,103,98,100]]*21+[[105,105,100,100]]
    m=d0_features(b);assert m['d0_tr']==F(1,20) and m['d0_red_ratio']==1
    verify_d0(b,True);assert d0_features(b[:-1]+[b[0]])['d0_red_ratio']==0
    assert d0_features([[100,100,100,100]]*22)['d0_red_ratio'] is None
    assert tri(None,False) is False and tri(None,True) is None and tri(True,True) is True
    m=dict(close_min=100,cross_close=100,cross_low=95,d0_red_ratio=F(1),retrace=F(1,2),wave_ratio=F(1),market_down=True,amount_ratio=None,fall2=None)
    f=decision(m);assert f==dict(BELOW_CROSS=False,BELOW_LOW=False,D0_RED=True,RED_DEEP=True,WEAK_WAVE=False,BELOW_CROSS_MARKET=False,AMOUNT_DEEP=None,FALL2_DEEP=None)
    # Perturbing future outcome must not alter features/flags; decision takes only known inputs.
    fc=decision(dict(m,out={'20':{'ret':999,'mfe':999,'mae':-999}}));assert fc==f
    print('7 synthetic boundary, tri-state, missing and leakage checks PASS')
def fmt(x):
    if x is None:return ''
    if isinstance(x,bool):return 'TRUE' if x else 'FALSE'
    if isinstance(x,F):return round(float(x),9)
    return x
def evidence(r,cohort,bar,h):
    f=r['_f'];m=r['_m'];row={'cohort':cohort,'code':r['code'],'day':r['day'],'market':r['market'],'market_dir':r.get('market_dir',''),
      'cross_day':r.get('cross_day',''),'peak_day':r.get('peak_day',''),'trend':r.get('trend',''),'duration':r.get('duration',''),
      'd0_open':bar[-1][0],'d0_high':bar[-1][1],'d0_low':bar[-1][2],'d0_close':bar[-1][3],'d_minus1_close':bar[-2][3],
      **{k:fmt(m.get(k)) for k in ('age','cross_close','cross_low','peak_close','close_min','advance_bars','peak_tr','d0_tr','d0_bear','d0_red_ratio','wave_gain','wave_ratio','retrace','amount_ratio','fall2')},
      **{k:'UNKNOWN' if f.get(k) is None else fmt(f[k]) for k in RULES},'horizon':h}
    for n in ('3','5','10','20'):
      out=r['out'].get(n,{})
      for x in ('ret','mfe','mae'):row['D'+n+'_'+x]=out.get(x,'')
    return row
def main():
    p=argparse.ArgumentParser()
    for k in ('context','calendar','ohlc','env118','frozen118','protocol','out','evidence'):p.add_argument('--'+k,type=Path,required=True)
    a=p.parse_args();proto=a.protocol.read_bytes();assert hashlib.sha256(proto).hexdigest()==PINS['protocol']
    test();data=load(a.context,'context');ref=load(a.calendar,'calendar');old=load(a.ohlc,'ohlc');env=load(a.env118,'env118');frozen=load(a.frozen118,'frozen118')
    out={'pins':PINS,'periods':{},'cross_checks':{},'research_only':True}
    assert [len(data[k]) for k in ('historical','reference')]==[4051,3278]
    ev=[];checks=0;identity=0;ids=set();allrows=[]
    for k,rs in data.items():
      ix={d:i for i,d in enumerate(ref['calendar'][k])};assert len(ix)==len(ref['calendar'][k])
      bmap={(r['code'],r['day']):r for r in old[k]};assert len(bmap)==len(rs)==len({(r['code'],r['day']) for r in rs})
      early=[];prior=[];observed=[];ages=Counter()
      for r in rs:
        key=(r['code'],r['day']);b=bmap[key]
        for field in ('out','market','market_dir','prior','water','trend','duration','cross_day','peak_day'):assert r[field]==b[field]
        identity+=1;ids.add(key)
        if not r['prior']:continue
        age=ix[r['day']]-ix[r['peak_day']]-1;assert age>=0
        r['_f']=dict.fromkeys(RULES)
        if age<=4 and r['complete_pre20']:
          assert r['context']['repeat'] is None
          m=extract(r,b['bars'],ix);r['_m']=m;r['_f']=decision(m);checks+=verify_rule(r,b['bars'],m,r['_f'])
          observed.append(r);ages[age]+=1
          if '20' in r['out']:
            early.append(r);ev.append(evidence(r,k,b['bars'],'20'));allrows.append(r)
        if '20' in r['out']:prior.append(r)
      assert len(early)==(1486 if k=='historical' else 1350)
      s=section(early,bootstrap=True)
      assert s['base']['mae20']==(146 if k=='historical' else 198)
      assert len(prior)==(2067 if k=='historical' else 1934)
      assert stats(prior)['mae20']==(217 if k=='historical' else 295)
      last={};non=[]
      for r in sorted(early,key=lambda x:(x['day'],x['code'])):
        i=ix[r['day']]
        if i-last.get(r['code'],-1000)>20:non.append(r);last[r['code']]=i
      groups={'early':s,'full_prior':section(prior),'nonoverlap':section(non,bootstrap=True),
       'down224':section([r for r in early if r['trend']=='DOWN224']),
       'narrow':section([r for r in early if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS']),
       'horizons':{h:section(early,h=h) for h in ('3','5','10')},
       'observed':len(observed),'right_censored_d20':len(observed)-len(early),'ages_observed':dict(ages)}
      for field,keyfn in [('age',lambda r:r['_m']['age']),('market',lambda r:r['market_dir']),('year',lambda r:r['day'][:4])]:
        groups[field]={str(x):section([r for r in early if keyfn(r)==x]) for x in sorted({keyfn(r) for r in early})}
      # actual feature distribution; group overlap is intentionally retained
      groups['feature_distribution']={}
      for col in ('d0_red_ratio','retrace','wave_ratio','amount_ratio'):
        d={}
        for label,fn in [('severe',lambda r:r['out']['20']['mae']<=-20),('positive',lambda r:r['out']['20']['ret']>0),('mfe20',lambda r:r['out']['20']['mfe']>=20)]:
          g=[r for r in early if fn(r)];v=[r['_m'][col] for r in g if r['_m'][col] is not None]
          d[label]={'n':len(g),'known':len(v),'median':float(statistics.median(v)) if v else None}
        groups['feature_distribution'][col]=d
      out['periods'][k]=groups
    # Separate ENV118 exact D5 paths; do not impute G80 cross/peak.
    er=env['env118'];fs={(r['code'],r['day']):r for r in frozen['rows']};assert len(fs)==len(er)==118
    paths={(r['code'],r['day']):r['path'] for g in frozen['exact_paths']['groups'] for r in g['rows']}
    envchecks=0
    for r in er:
      key=(r['code'],r['day']);q=fs[key];path=paths[key]
      assert r['bars'][-1]==[path[0][f] for f in ('open','high','low','close')]
      for n in (3,5):
        part=path[1:n+1];entry=D(path[1]['open']);x=r['out'][str(n)]
        for a0,b0 in [(D(100)*(D(part[-1]['close'])/entry-1)-D('.3'),x['ret']),(D(100)*(D(max(z['high'] for z in part))/entry-1),x['mfe']),(D(100)*(D(min(z['low'] for z in part))/entry-1),x['mae'])]:
          assert math.isclose(float(a0),b0,abs_tol=1e-9,rel_tol=1e-10);envchecks+=1
      m=d0_features(r['bars']);red=None if m['d0_red_ratio'] is None else m['d0_red_ratio']>=1
      with localcontext() as ctx:ctx.prec=64;verify_d0(r['bars'],red)
      envchecks+=1;r['_m']=m;r['_f']={'D0_RED':red}
      ev.append(evidence(r,'ENV118',r['bars'],'5'))
    out['env118']={'sample':section(er,('D0_RED',),h='5'),'env_wave_overlap_by_identity':len(set(fs)&ids),'d3':section(er,('D0_RED',),h='3'),'anchor_available':False,'selection':'frozen IN_SAMPLE_ONLY'}
    out['cross_checks']={'source_identity_and_outcome_parity':identity,'fraction_decimal_feature_checks':checks,'env118_raw_path_and_flag_checks':envchecks,'synthetic_checks':7}
    a.out.write_text(json.dumps(out,ensure_ascii=False,indent=2,allow_nan=False)+'\n')
    with a.evidence.open('w',encoding='utf-8-sig',newline='') as f:
      w=csv.DictWriter(f,fieldnames=list(ev[0]));w.writeheader();w.writerows(ev)
    print('PASS',out['cross_checks'],'evidence rows',len(ev),'ENV anchor identity overlap',out['env118']['env_wave_overlap_by_identity'])
    for k,g in out['periods'].items():
      print(k,'observed',g['observed'],'D20',g['early']['base'],'right_censored',g['right_censored_d20'])
      for rule in RULES:
        q=g['early'][rule]
        print(rule,'flag',q['flag']['n'],'severe',q['flag']['mae20'],'unknown',q['unknown']['n'],'retain/capture/reduction', [round(100*q[x],2) if q[x] is not None else None for x in ('positive_retention','mfe20_retention','severe_capture','relative_risk_reduction')],'PASS',q['meets_descriptive'])
    print('ENV118 D5',out['env118']['sample']['base'],out['env118']['sample']['D0_RED']['flag'])
if __name__=='__main__':main()
