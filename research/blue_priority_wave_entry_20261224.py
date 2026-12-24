"""Research-only: independent price-wave inception BEFORE G80, no production rules.
Scale2 A(low)-B(high); local confirmed R(high)-C(low) afterwards.
Break of R by close signals local change in direction, not proof of major reversal.
Time ratio runs A->B vs B->C; C is only recognized once confirmed.
"""
from bisect import bisect_left
from math import isfinite
from statistics import median
def pivots(bars,kind):
    sign=1 if kind=='h' else -1
    a=[dict(i=i,k=i+1,p=bars[i][kind]) for i in range(1,len(bars)-1)
       if sign*bars[i][kind]>max(sign*bars[i-1][kind],sign*bars[i+1][kind])]
    # Confirmation date of both adjacent pivots is needed.
    b=[dict(x,k=max(left['k'],x['k'],right['k'])) for left,x,right in zip(a,a[1:],a[2:])
       if sign*x['p']>max(sign*left['p'],sign*right['p'])]
    return a,b
def wave_turns(bars):
    for b in bars:
        if not all(isfinite(b[k]) and b[k]>0 for k in 'ohlc') or not b['l']<=min(b['o'],b['c'])<=max(b['o'],b['c'])<=b['h']:raise ValueError('OHLC')
    if [b['date'] for b in bars]!=sorted(set(b['date'] for b in bars)):raise ValueError('dates')
    h1,h2=pivots(bars,'h');l1,l2=pivots(bars,'l')
    # Dates of knowledge monotonically ordered for each scale.
    hs,ls,hl,ll=([x['k'] for x in p] for p in [h1,l1,h2,l2])
    seen=set();out=[]
    for i in range(1,len(bars)):
        j=bisect_left(hl,i)-1
        if j<0:continue
        B=h2[j]
        k=bisect_left(ll,i)-1
        while k>=0 and l2[k]['i']>=B['i']:k-=1
        if k<0:continue
        A=l2[k]
        c=bisect_left(ls,i)-1
        if c<0:continue
        C=l1[c]
        if C['i']<=B['i'] or C['p']>=B['p'] or A['p']>=B['p']:continue
        r=bisect_left(hs,i)-1
        while r>=0 and h1[r]['i']>=C['i']:r-=1
        if r<0:continue
        R=h1[r]
        if not B['i']<R['i']<C['i'] or not C['p']<R['p']<B['p']:continue
        key=(A['i'],B['i'],R['i'],C['i'])
        if key in seen:continue
        if not bars[i-1]['c']<=R['p']<bars[i]['c']:continue
        seen.add(key)
        out.append(dict(turn=i,A=A['i'],B=B['i'],C=C['i'],R=R['i'],support=C['p'],resistance=R['p'],
                        up=B['i']-A['i'],down=C['i']-B['i'],elapsed=i-B['i'],time_equal_or_after=i-B['i']>=B['i']-A['i'],
                        low_at_equal_or_after=C['i']-B['i']>=B['i']-A['i']))
    return out
def indicator_states(b):
    if any(not isfinite(b[k]) or b[k]<=0 for k in ['blue','green']):return None
    # Reference G111 plus two alternative candidates from prior research. Exact original video formula unverified.
    B,G,c,l=b['blue'],b['green'],b['c'],b['l']
    return dict(g111_upper_red=B>G and c>B, candidate_upper_red=c>G and c>B, strict_upper_red=l>G and c>B,
                lower_red=c>B,green_above=c>G,blue_above_green=B>G)
def line_state(b,p,range20):
    if not all(isfinite(x) and x>0 for x in [b['blue'],p['blue']]):return 'UNKNOWN'
    if p['c']<=p['blue'] and b['c']>b['blue']:return 'CROSS'
    if b['l']<=b['blue']<=b['h']:return 'TOUCH_ABOVE' if b['c']>=b['blue'] else 'TOUCH_BELOW'
    if b['c']>b['blue']:return 'ABOVE'
    if range20 and b['blue']-b['c']<=range20:return 'NEAR_BELOW'
    return 'BELOW'
def milestones(bars,turn,end=None):
    # Each stage observed first, never conditions on later events; new turn is a new event.
    # Stop tracking if price closes below confirmed C; not assumed trade execution.
    t=turn['turn'];out={}
    for i in range(t,len(bars) if end is None else end):
        b=bars[i]
        if b['c']<turn['support']:break
        tr=[max(bars[j]['h']-bars[j]['l'],abs(bars[j]['h']-bars[j-1]['c']),abs(bars[j]['l']-bars[j-1]['c'])) for j in range(max(1,i-20),i)]
        scale=median(tr) if len(tr)==20 else None
        state=line_state(b,bars[i-1],scale)
        if i==t:out['TURN']=(i,state)
        if state in ('NEAR_BELOW','TOUCH_BELOW') and 'APPROACH' not in out and 'CROSS' not in out and out['TURN'][1] not in ('ABOVE','TOUCH_ABOVE','CROSS'):out['APPROACH']=(i,state)
        if state=='CROSS' and 'CROSS' not in out:out['CROSS']=(i,state)
        # Above already at turn is a separate state, never a false breakout.
    return out
if __name__=='__main__':
    b=dict(o=9,h=11,l=8,c=10,blue=12,green=9)
    p=dict(b,c=9)
    assert line_state(b,p,2)=='NEAR_BELOW'
    assert line_state(dict(b,c=12,h=13),p,2)=='TOUCH_ABOVE'
    assert line_state(dict(b,c=13,h=14),p,2)=='CROSS'
    assert indicator_states(dict(b,c=13,h=14))['candidate_upper_red']
    assert not indicator_states(b)['lower_red']
    print('PASS: line distance, actual intersection, cross not inferred from already-above, flags')
