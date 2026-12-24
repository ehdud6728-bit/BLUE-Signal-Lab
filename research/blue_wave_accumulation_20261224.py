"""Research-only causal downwave -> reversal & accumulation-candle observation.
No orders, no fixed percentage, no inference of investor identity.
Use only contiguous verified daily OHLC; v is positive independently matched
volume or None; amount is exact stored venue amount or None.
"""
from statistics import median
from math import isfinite

def pivots(bars,key,scale):
    sign=1 if key=='h' else -1
    x=[(i,bars[i][key],i+1) for i in range(1,len(bars)-1)
       if sign*bars[i][key]>max(sign*bars[i-1][key],sign*bars[i+1][key])]
    for _ in range(1,scale):
        x=[(b[0],b[1],max(a[2],b[2],c[2])) for a,b,c in zip(x,x[1:],x[2:])
           if sign*b[1]>max(sign*a[1],sign*c[1])]
    return x

def validvol(x):return x is not None and isfinite(x) and x>0
def body(b):return abs(b['c']-b['o'])/b['c']
def candle_observation(z,h,l,end,trigger):
    ref=z[h+1:l+1]; start=l+1
    if len(ref)<2:return dict(acc='UNKNOWN',acc_day=None,acc_amount='UNKNOWN',acc_reason='REFERENCE_LT2')
    # Scan until first reversal close; no later bar can retroactively qualify.
    limit=end if trigger is None else trigger
    if limit<start:return dict(acc='NO',acc_day=None,acc_amount='NOT_APPLICABLE',acc_reason='NO_POST_LOW_BAR')
    if not all(validvol(b.get('v')) for b in ref+z[start:limit+1]):
        return dict(acc='UNKNOWN',acc_day=None,acc_amount='UNKNOWN',acc_reason='VOLUME_MISMATCH_OR_MISSING')
    bv=median(body(b) for b in ref); vv=median(b['v'] for b in ref)
    qualified=[j for j in range(start,limit+1) if z[j]['c']>max(z[j]['o'],z[j-1]['c']) and body(z[j])>bv and z[j]['v']>vv]
    if not qualified:return dict(acc='NO',acc_day=None,acc_amount='NOT_APPLICABLE',acc_reason='NO_QUALIFYING_BAR',ref_body=bv,ref_volume=vv)
    j=qualified[0]
    timing='PRE_TURN' if trigger is not None and j<trigger else 'TURN_DAY' if trigger==j else 'WAITING'
    am='UNKNOWN'
    if all(validvol(b.get('amount')) for b in ref+[z[j]]):
        am='EXPANDED' if z[j]['amount']>median(b['amount'] for b in ref) else 'NOT_EXPANDED'
    return dict(acc=timing,acc_day=z[j]['date'],acc_amount=am,acc_reason='QUALIFIED',ref_body=bv,ref_volume=vv,acc_body=body(z[j]),acc_volume=z[j]['v'])

def scan(z,scale=1):
    dates=[b['date'] for b in z]
    assert dates==sorted(set(dates))
    assert all(all(isfinite(b[k]) and b[k]>0 for k in 'ohlc') and b['l']<=min(b['o'],b['c'])<=max(b['o'],b['c'])<=b['h'] for b in z)
    ps={k:sorted(pivots(z,k,scale),key=lambda q:(q[2],q[0])) for k in 'hl'}
    hp=[];lp=[];at={'h':0,'l':0};ep=None;out=[]
    for i,b in enumerate(z):
        # only pivots confirmed strictly before current session
        for k,seq in [('h',hp),('l',lp)]:
            a=ps[k]
            while at[k]<len(a) and a[at[k]][2]<i:
                seq.append(a[at[k]]);at[k]+=1
        h=sorted(hp,key=lambda p:p[0]);l=sorted(lp,key=lambda p:p[0])
        state='UNCONFIRMED'
        if len(h)>=2 and len(l)>=2:
            state='HH_HL' if h[-1][1]>h[-2][1] and l[-1][1]>l[-2][1] else 'LH_LL' if h[-1][1]<h[-2][1] and l[-1][1]<l[-2][1] else 'MIXED'
            if state=='LH_LL' and h[-1][0]<l[-1][0] and (ep is None or l[-1][0]>ep['l']):
                ep=dict(h=h[-1][0],l=l[-1][0],known=i,trigger=None,failed=None)
        if ep is None:
            out.append(dict(structure=state,direction='NO_OBSERVED_DOWNWAVE',acc='NOT_APPLICABLE',acc_day=None,acc_amount='NOT_APPLICABLE',acc_reason='NO_EPISODE',anchor_high=None,anchor_low=None,anchor_known=None,trigger_day=None,failed_day=None,trigger_structure_confirmed=False))
            continue
        H=z[ep['h']]['h'];L=z[ep['l']]['l']
        if ep['failed'] is None:
            if b['c']<L:ep['failed']=i
            elif ep['trigger'] is None and i>0 and z[i-1]['c']<=H<b['c']:ep['trigger']=i
        tr=ep['trigger'];failed=ep['failed']
        direction='BROKEN' if failed is not None else 'TURNED' if tr is not None else 'ALREADY_ABOVE' if b['c']>H else 'WAIT'
        # require both later higher pivots before calling structural confirmation.
        confirmed=bool(tr is not None and state=='HH_HL' and h[-1][0]>=tr and l[-1][0]>=tr)
        # freeze observation at first break if it failed before turning
        end=failed if failed is not None else i
        f=candle_observation(z,ep['h'],ep['l'],end,tr)
        if f['acc_day'] is not None:f['acc_known_day']=max(f['acc_day'],z[ep['known']]['date'])
        out.append(dict(structure=state,direction=direction,**f,anchor_high=z[ep['h']]['date'],anchor_low=z[ep['l']]['date'],anchor_known=z[ep['known']]['date'],trigger_day=None if tr is None else z[tr]['date'],failed_day=None if failed is None else z[failed]['date'],trigger_structure_confirmed=confirmed,reversal_level=H,base_level=L,level_state='LOW_ABOVE' if b['l']>=H else 'CLOSE_RECLAIM' if b['c']>=H else 'CLOSE_BELOW'))
    return out

def outcomes(z,i,horizon):
    if i+horizon>=len(z):return dict(ret=None,mfe=None,mae=None,close_ret=None)
    future=z[i+1:i+horizon+1];entry=future[0]['o']
    return dict(ret=(future[-1]['c']/entry-1)*100,mfe=(max(b['h'] for b in future)/entry-1)*100,mae=(min(b['l'] for b in future)/entry-1)*100,close_ret=(future[-1]['c']/z[i]['c']-1)*100)

def selftest():
    # fixtures test timestamps/observation only; not investment samples
    z=[]
    for i,c in enumerate([12,18,11,16,10,14,9,10,11,13,15,17,18,19,20,7]):
        z.append(dict(date=f'{i:02d}',o=c-.2,c=c,h=c+.3,l=c-.3,v=100 if i not in (8,9,10) else 200,amount=None))
    for s in (1,2):
        full=scan(z,s)
        for i in range(len(z)):assert full[i]==scan(z[:i+1],s)[-1]
    a=scan(z)
    assert any(x['direction']=='TURNED' for x in a)
    assert a[-1]['direction']=='BROKEN'
    assert outcomes(z,len(z)-1,5)['ret'] is None
    # Directly test the accumulation rule and temporal attribution.
    w=[dict(date=str(i),o=o,h=h,l=l,c=c,v=v,amount=None) for i,(o,h,l,c,v) in enumerate([
       (20,21,19,20,100),(19,20,17,18,100),(17,18,15,16,80),(16,20,15,19,200),(19,22,18,21,150)])]
    assert candle_observation(w,0,2,4,4)['acc']=='PRE_TURN'
    assert candle_observation(w,0,2,3,3)['acc']=='TURN_DAY'
    assert candle_observation(w,0,2,2,None)['acc']=='NO'
    wm=[dict(b) for b in w];wm[1]['v']=None
    assert candle_observation(wm,0,2,4,4)['acc_reason']=='VOLUME_MISMATCH_OR_MISSING'
    assert candle_observation(w,1,2,4,4)['acc_reason']=='REFERENCE_LT2'
    print('PASS: pivot confirmation, causal prefix, reversal, broken, censoring; accumulation pre/turn/no/unknown')
if __name__=='__main__':selftest()
