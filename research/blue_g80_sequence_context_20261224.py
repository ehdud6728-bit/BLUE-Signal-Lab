"""Research only: causal structural order, no production hooks or thresholds."""
from statistics import median
def states(b):
    return (b['l']>b['green'], b['c']>max(b['blue'],b['green']),b['c']>b['blue'])
def features(z,cross,peak,signal,level=None):
    assert 0<=cross<=peak<signal<len(z)
    p=z[:signal+1]; now=p[-1]; prev=p[-2]
    impulse=p[cross:peak+1]; pull=p[peak+1:signal]
    def mid(seq,key):return median(x[key] for x in seq) if seq else None
    def body(x):return abs(x['c']-x['o'])/x['c']
    def cmp(a,b):return None if a is None or b is None else a<b
    # The latest *observed* blue/green crossover, not a reconstructed original cloud.
    blue_up=[i for i in range(1,len(p)) if p[i-1]['blue']<=p[i-1]['green'] and p[i]['blue']>p[i]['green']]
    s=[states(b) for b in p]
    off=[i for i in range(peak+1,len(p)) if not s[i][2]]
    on=[i for i in range(peak+1,len(p)) if s[i][2] and not s[i-1][2]]
    lg=[i for i in range(1,len(p)) if s[i][0] and not s[i-1][0]]
    red=[i for i in range(1,len(p)) if s[i][1] and not s[i-1][1]]
    lastg=lg[-1] if lg else None; lastr=red[-1] if red else None
    order='UNOBSERVED'
    if s[-1][0] and s[-1][1] and lastg is not None and lastr is not None:
        order='GREEN_FIRST' if lastg<lastr else 'RED_FIRST' if lastg>lastr else 'SAME_DAY'
    elif not (s[-1][0] and s[-1][1]):order='NOT_BOTH_ACTIVE'
    else:order='LEFT_CENSORED'
    bn=median(body(x) for x in pull) if pull else None
    bi=median(body(x) for x in impulse)
    a=mid(pull,'amount');v=mid(pull,'v')
    return dict(blue_above_green=now['blue']>now['green'],blue_rising=now['blue']>prev['blue'],
      blue_cross_after_peak=any(i>peak for i in blue_up),watermelon_order=order,
      green_on=s[-1][0],upper_red=s[-1][1],lower_red=s[-1][2],
      g80_relight_after_off=bool(off and on and on[-1]>off[0] and s[-1][2]),
      breaks_prev_high=now['c']>prev['h'],prior_high_clear=now['c']>p[peak]['h'],
      body_contract=cmp(bn,bi),amount_contract=cmp(a,mid(impulse,'amount')),
      volume_contract=cmp(v,mid(impulse,'v')),
      amount_reexpand=None if a is None else now['amount']>a,
      volume_reexpand=None if v is None else now['v']>v,
      short_recovery_body=cmp(body(now),bi),
      origin_intact=min(b['l'] for b in p[peak+1:])>=p[cross]['l'],
      major_above=None if level is None else now['c']>=level,
      pull_days=len(pull),green_on_day=None if lastg is None else p[lastg]['t'],
      upper_red_on_day=None if lastr is None else p[lastr]['t'],
      blue_cross_day=p[blue_up[-1]]['t'] if blue_up else None)
def outcomes(z,i,h):
    if i+h>=len(z):return dict(ret=None,mfe=None,mae=None)
    f=z[i+1:i+h+1];q=f[0]['o']
    return dict(ret=100*(f[-1]['c']/q-1),mfe=100*(max(x['h'] for x in f)/q-1),mae=100*(min(x['l'] for x in f)/q-1))

def selftest():
    # Synthetic fixtures test logic only, never included in market results.
    def b(t,o,h,l,c,v,blue,green):return dict(t=str(t),o=o,h=h,l=l,c=c,v=v,blue=blue,green=green,amount=v*c)
    z=[b(0,9,12,8,12,100,10,9),b(1,12,15,11,14,120,11,9),b(2,11,12,10,11,30,12,10),b(3,11,14,10,13,130,12,10),b(4,13,14,1,2,500,12,10)]
    a=features(z,0,1,3,11)
    assert a==features(z[:4],0,1,3,11)
    assert a['g80_relight_after_off'] and a['origin_intact'] and a['body_contract'] and a['volume_contract'] and a['volume_reexpand']
    assert a['breaks_prev_high'] and a['upper_red'] and a['lower_red']
    assert not a['prior_high_clear']
    assert outcomes(z,3,5)['ret'] is None
    assert abs(outcomes(z,3,1)['ret']-100*(2/13-1))<1e-9
    assert features(z,0,1,2)['body_contract'] is None
    assert not features(z,0,1,4)['origin_intact']
    print('PASS: prefix invariance, contraction/expansion, relight, origin, censoring, next-open return')

if __name__=='__main__':selftest()
