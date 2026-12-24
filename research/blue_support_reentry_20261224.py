"""Research only. Frozen structural price levels, close decisions, next-open execution.
No fixed percentage or duration as a signal; horizon is evaluation only.
Inputs: audited consecutive bars with o/h/l/c/blue/green/v/amount, D0 first.
"""
from math import isfinite

def levels_at(history,pivots,cross,peak,contact):
    # history ends at contact, candidate pivots known strictly before contact
    dates={x['date']:i for i,x in enumerate(history)}
    assert history[-1]['date']==contact and cross in dates and peak in dates
    levels={'CONTACT_LOW':(history[-1]['l'],contact),'CROSS_LOW':(history[dates[cross]]['l'],cross)}
    past=[p for p in pivots if p['known']<contact and p['date']<contact]
    local=[p for p in past if p['scale']==1 and p['kind']=='l' and cross<=p['date']<contact]
    if local:
        a=max(local,key=lambda p:p['date']);levels['LOCAL_LOW']=(a['price'],a['date'])
    # Latest major high which was known then actually surpassed by a close before D0.
    # Only a resistance broken during/before the recorded up-wave, not a future high.
    major=[]
    for p in past:
        if p['scale']!=2 or p['kind']!='h' or p['date']>=peak:continue
        if any(p['known']<b['date']<=peak and b['c']>p['price'] for b in history):major.append(p)
    if major:
        a=max(major,key=lambda p:p['date']);levels['MAJOR_HIGH']=(a['price'],a['date'])
    return levels

def milestones(bars,level):
    # D0 available at close; later touch never requires a future confirmation.
    first_below=next((i for i,b in enumerate(bars) if b['c']<level),None)
    touch=next((i for i,b in enumerate(bars) if b['l']<=level and b['c']>=level),None)
    retest=next((i for i,b in enumerate(bars[1:],1) if b['l']<=level and b['c']>=level and bars[i-1]['c']>=level),None)
    recover=next((i for i,b in enumerate(bars) if first_below is not None and i>first_below and b['c']>=level and bars[i-1]['c']<level),None)
    blue=None
    if recover is not None:
        # A fresh recovery may occur after another failure; don't carry an invalidated recovery.
        for i in range(recover,len(bars)):
            b=bars[i]
            if b['c']>=level and b['c']>=b['blue']:
                blue=i;break
    return dict(touch=touch,retest=retest,below=first_below,recover=recover,recover_blue=blue)

def simulate(bars,level,h,mode):
    """One unit of notional, close decisions executed next open. Missed entry = cash.
    Exits and reentries allowed only after D0. If next open already below support, skip buy.
    Baseline is next open to D+h close. No costs; no intraday stop execution."""
    if len(bars)<=h:return None
    if mode not in ('BASE','SUPPORT','SUPPORT_BLUE'):raise ValueError(mode)
    cash=1.; shares=0.; trades=[]; mark=[1.]
    pending='BUY' if mode=='BASE' or bars[0]['c']>=level else None
    # When D0 is below, wait for actual recovery, not an arbitrary elapsed period.
    waiting=mode!='BASE' and bars[0]['c']<level
    for i in range(1,h+1):
        b=bars[i];o=b['o']
        if pending=='SELL' and shares:
            cash=shares*o;shares=0.;trades.append((i,'SELL',o));waiting=True
        if pending=='BUY' and not shares:
            if mode=='BASE' or o>=level:
                shares=cash/o;cash=0.;trades.append((i,'BUY',o));waiting=False
            else:
                waiting=True
        mark.append(cash+shares*b['c'])
        pending=None
        if mode=='BASE':continue
        if shares and b['c']<level:pending='SELL'
        elif not shares and waiting and b['c']>=level and (mode=='SUPPORT' or b['c']>=b['blue']):
            pending='BUY'
    value=cash+shares*bars[h]['c']
    buys=sum(x[1]=='BUY' for x in trades);sells=sum(x[1]=='SELL' for x in trades)
    return dict(ret=100*(value-1),buys=buys,sells=sells,trades=trades,mark_min=100*(min(mark)-1))

def _test():
    def b(o,c,l=None,blue=100):return dict(o=o,c=c,h=max(o,c),l=min(o,c) if l is None else l,blue=blue)
    z=[b(100,102),b(103,98),b(96,97),b(97,101),b(102,105),b(105,108)]
    assert milestones(z,100)==dict(touch=0,retest=None,below=1,recover=3,recover_blue=3)
    a=simulate(z,100,5,'SUPPORT')
    assert a['trades']==[(1,'BUY',103),(2,'SELL',96),(4,'BUY',102)]
    assert abs(a['ret']-100*(96/103*108/102-1))<1e-9
    assert simulate(z,100,6,'SUPPORT') is None
    assert simulate(z,100,5,'BASE')['trades']==[(1,'BUY',103)]
    q=[b(100,99),b(98,102),b(99,101),b(101,103)]
    assert simulate(q,100,3,'SUPPORT')['trades']==[(3,'BUY',101)]
    # D0 below and line recovered, blue still above price: defer until jointly above.
    q=[b(100,99,blue=105),b(99,102,blue=105),b(102,106,blue=105),b(106,107,blue=105)]
    assert simulate(q,100,3,'SUPPORT_BLUE')['trades']==[(3,'BUY',106)]
    print('PASS: close/next-open chronology, gap skip, reentry, incomplete horizon, blue gate')
if __name__=='__main__':_test()
