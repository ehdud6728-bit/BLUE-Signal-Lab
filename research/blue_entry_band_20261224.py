"""Research only: two distinct horizontal prices, same entry date, same endpoint.
H = confirmed prior pivot actually crossed during recorded initial wave.
S = distinct lower structural price available before D0. No percent gate.
All close decisions execute at following open; intraday model an idealized stop.
"""
def band(z,ps,cross,peak,i,scale):
    t=z[i]['date']; dates={b['date']:j for j,b in enumerate(z)}
    candidates=[]
    for p in ps:
        if p['kind']!='h' or p['scale']!=scale or p['known']>=t:continue
        H=p['price']; start=max(cross,1,dates[p['known']]+1)
        hit=next((j for j in range(start,peak+1) if z[j-1]['c']<=H<z[j]['c']),None)
        if hit is not None:candidates.append((p,hit))
    if not candidates:return dict(status='NO_CROSSED_PIVOT')
    p,j=max(candidates,key=lambda x:x[0]['date']);H=p['price']
    ls=[]
    if z[j]['l']<H:ls.append((j,z[j]['l'],'BREAKOUT_LOW'))
    for q in ps:
        if q['scale']==1 and q['kind']=='l' and q['known']<t and j<=dates[q['date']]<i and q['price']<H:
            ls.append((dates[q['date']],q['price'],'L1_LOW'))
    # A gap over resistance may leave no lower candle low; do not invent a lower line.
    if not ls:return dict(status='NO_LOWER_LINE',H=H,anchor_high=p['date'],break_day=z[j]['date'])
    k,S,kind=max(ls,key=lambda a:a[0])
    d=dict(H=H,S=S,anchor_high=p['date'],high_known=p['known'],break_day=z[j]['date'],anchor_low=z[k]['date'],low_kind=kind)
    if any(b['c']<S for b in z[k+1:i+1]):return dict(status='BASE_ALREADY_BROKEN',**d)
    return dict(status='READY',**d)

def signal(z,i,H):
    b=z[i];return b['c']>=H and (b['l']<=H or (i>0 and z[i-1]['c']<H))

def first_entry(z,i,end,H,S):
    if end>=len(z):return None,'UNMATURED',None
    for j in range(i,end):
        if z[j]['c']<S:return None,'BASE_BROKEN_BEFORE_ENTRY',None
        if signal(z,j,H):
            if z[j+1]['o']>=H:return j+1,'ENTERED',j
    return None,'NO_EXECUTABLE_CONTACT',None

def exit_path(z,e,end,level,mode):
    assert mode in ('HOLD','CLOSE','INTRADAY')
    price=z[e]['o'];x=end;px=z[end]['c'];reason='END_CLOSE'
    for i in range(e,end+1):
        if mode=='INTRADAY':
            if z[i]['o']<=level:x=i;px=z[i]['o'];reason='STOP_GAP_OPEN';break
            if z[i]['l']<=level:x=i;px=level;reason='STOP_ASSUMED_LEVEL';break
        if mode=='CLOSE' and i<end and z[i]['c']<level:
            x=i+1;px=z[x]['o'];reason='NEXT_OPEN';break
    return dict(ret=100*(px/price-1),exit_day=z[x]['date'],exit_price=px,exit_reason=reason)

def second_entry(z,e,end,H,S):
    # First full close below H, then close reclaim while lower structure intact.
    # We don't assume a second tranche is available before the first actual fill.
    below=False
    for j in range(e,end):
        if z[j]['c']<S:return None
        if z[j]['c']<H:below=True
        if below and z[j]['c']>=H and z[j+1]['o']>=H:return j+1
    return None

def evaluate(z,i,end,H,S):
    assert S<H
    e,status,sig=first_entry(z,i,end,H,S)
    if e is None:return dict(entry_status=status)
    a=dict(entry_status=status,signal_day=z[sig]['date'],entry_day=z[e]['date'],entry_price=z[e]['o'],gap_above_signal_high=z[e]['o']>z[sig]['h'],
       entry_offset=e-i,base_ret=exit_path(z,i+1,end,0,'HOLD')['ret'],risk_to_H=100*(1-H/z[e]['o']),risk_to_S=100*(1-S/z[e]['o']))
    for name,level,mode in [('hold',0,'HOLD'),('upper_close',H,'CLOSE'),('lower_close',S,'CLOSE'),('upper_intraday',H,'INTRADAY'),('lower_intraday',S,'INTRADAY')]:
        a.update({name+'_'+k:v for k,v in exit_path(z,e,end,level,mode).items()})
    a['mfe']=100*(max(b['h'] for b in z[e:end+1])/z[e]['o']-1)
    a['mae']=100*(min(b['l'] for b in z[e:end+1])/z[e]['o']-1)
    b=second_entry(z,e,end,H,S)
    if b is not None:
        a.update(second_day=z[b]['date'],second_price=z[b]['o'],second_price_vs_first=100*(z[b]['o']/z[e]['o']-1))
        a.update({'second_'+k:v for k,v in exit_path(z,b,end,S,'CLOSE').items()})
    return a

def _test():
    def b(i,o,h,l,c):return dict(date=str(i),o=o,h=h,l=l,c=c)
    z=[b(0,100,108,99,105),b(1,104,109,101,102),b(2,102,105,97,98),b(3,97,106,95,103),b(4,102,111,100,109),b(5,108,112,107,110)]
    r=evaluate(z,0,5,100,94)
    assert r['entry_day']=='1' and r['upper_close_exit_day']=='3' and r['upper_close_exit_price']==97
    assert r['lower_close_exit_price']==110 and r['second_day']=='4'
    assert r['upper_intraday_exit_price']==100 and r['lower_intraday_exit_price']==110
    assert first_entry(z,0,5,100,99)[0]==1
    assert second_entry(z,1,5,100,99) is None
    assert evaluate(z[:4],0,5,100,94)['entry_status']=='UNMATURED'
    assert evaluate(z,0,5,100,94)==evaluate(z[:6],0,5,100,94)
    print('PASS: real touch, lower-line invalidation, same entry/endpoint, next-open close exit, intraday gap, staged entry, maturity')
if __name__=='__main__':_test()
