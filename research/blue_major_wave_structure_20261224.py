"""Research-only nested swing classification. No trade rule, no production imports.
Supply a verified contiguous sequence of daily bars (date, o,h,l,c).
A level 1 pivot is strict against adjacent bars; levels 2/3 compare adjacent
confirmed pivots of the same type. 'known' is the right-neighbor confirmation.
A session's status uses pivots known strictly BEFORE that session.
No calendar, threshold, stop-loss or future trough assumption.
Call separately for each verified contiguous series; missing sessions are not inferred.
"""
from math import isfinite

def nested_pivots(bars, key):
    if key not in ('h','l'): raise ValueError('invalid key')
    days=[b['date'] for b in bars]
    if days!=sorted(set(days)): raise ValueError('duplicate or unordered session')
    for b in bars:
        if not all(isfinite(b[k]) and b[k]>0 for k in ('o','h','l','c')) or not b['l']<=min(b['o'],b['c'])<=max(b['o'],b['c'])<=b['h']:
            raise ValueError('invalid OHLC')
    sign=1 if key=='h' else -1
    a=[dict(scale=1,kind=key,date=days[i],price=float(bars[i][key]),known=days[i+1])
       for i in range(1,len(bars)-1)
       if sign*bars[i][key]>max(sign*bars[i-1][key],sign*bars[i+1][key])]
    out=list(a)
    for scale in (2,3):
        a=[dict(x,scale=scale,known=max(left['known'],x['known'],right['known']))
           for left,x,right in zip(a,a[1:],a[2:])
           if sign*x['price']>max(sign*left['price'],sign*right['price'])]
        out+=a
    return out

def structure_at(bar, ps):
    t=bar['date']; d=dict(date=t,close=float(bar['c']))
    for scale in (1,2,3):
        h=sorted((p for p in ps if p['scale']==scale and p['kind']=='h' and p['known']<t),key=lambda p:p['date'])
        l=sorted((p for p in ps if p['scale']==scale and p['kind']=='l' and p['known']<t),key=lambda p:p['date'])
        k=f'L{scale}'
        if len(h)<2 or len(l)<2:
            d[k]='UNCONFIRMED';continue
        h0,h1=h[-2:];l0,l1=l[-2:]
        d.update({k+'_high':h1['price'],k+'_high_date':h1['date'],k+'_low':l1['price'],k+'_low_date':l1['date']})
        d[k+'_event']='HIGH_BREAK' if bar['c']>h1['price'] else 'LOW_BREAK' if bar['c']<l1['price'] else 'INSIDE'
        d[k]='HH_HL' if h1['price']>h0['price'] and l1['price']>l0['price'] else 'LH_LL' if h1['price']<h0['price'] and l1['price']<l0['price'] else 'MIXED'
    return d

def _self_test():
    # Synthetic fixtures test software invariants only; never research performance.
    prices=[10,12,9,14,11,13,10,16,12,15,13,18,14,17,15,20,16,19,17,21,18]
    bars=[dict(date=f'2026-01-{i+1:02}',o=v,h=v,l=v,c=v) for i,v in enumerate(prices)]
    ps=nested_pivots(bars,'h')+nested_pivots(bars,'l')
    assert any(p['scale']==2 for p in ps)
    for i,b in enumerate(bars):
        pref=bars[:i+1];q=nested_pivots(pref,'h')+nested_pivots(pref,'l')
        assert [x for x in ps if x['known']<=b['date']]==q
        assert structure_at(b,ps)==structure_at(b,q)
    assert not nested_pivots([dict(x,o=10,h=10,l=10,c=10) for x in bars],'h')
    try: nested_pivots([bars[0],bars[0]],'h')
    except ValueError: pass
    else: raise AssertionError('duplicate dates accepted')
    print('PASS: nested pivot prefix invariance, strict ties, input validation')
if __name__=='__main__': _self_test()
