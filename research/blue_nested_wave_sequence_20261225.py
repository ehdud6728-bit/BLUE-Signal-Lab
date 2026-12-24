"""Offline research only. Causal medium break, first retest and small turn.
Does not implement original video indicators or production search.
Bars must be verified, consecutive and split outside this module.
"""
from collections import defaultdict
from blue_major_wave_structure_20261224 import nested_pivots

def direction(h,l):
 if len(h)<2 or len(l)<2:return 'UNKNOWN'
 return 'UP' if h[-1]['price']>h[-2]['price'] and l[-1]['price']>l[-2]['price'] else 'DOWN' if h[-1]['price']<h[-2]['price'] and l[-1]['price']<l[-2]['price'] else 'MIXED'
def calc(b,i,n):
 if i+n>=len(b):return {}
 e=b[i+1]['o'];f=b[i+1:i+n+1];c=f[-1]['c'];hi=max(x['h'] for x in f);lo=min(x['l'] for x in f)
 return {f'ret{n}':100*(c/e-1),f'mfe{n}':100*(hi/e-1),f'mae{n}':100*(lo/e-1),f'end{n}':f[-1]['date'],'entry':e}
def stop(b,i,n,line):
 if i+n>=len(b) or line is None:return None
 e=b[i+1]['o'];f=b[i+1:i+n+1]
 if e<=line:return None
 for k,x in enumerate(f):
  if x['c']<line:return 100*((f[k+1]['o'] if k+1<len(f) else x['c'])/e-1)
 return 100*(f[-1]['c']/e-1)
def scan(b,code,with_return=True,name=None):
 if not b:return [],[]
 ps=nested_pivots(b,'h')+nested_pivots(b,'l')
 ps=sorted(ps,key=lambda p:(p['known'],p['date'],p['scale'],p['kind']))
 seen=defaultdict(list);j=0;active=None;ev=[];daily=[]
 for i,x in enumerate(b):
  t=x['date'];c=x['c'];p=b[i-1]['c'] if i else None
  while j<len(ps) and ps[j]['known']<t:
   z=ps[j]; seen[z['scale'],z['kind']].append(z);j+=1
  state=dict(code=code,date=t,history=i+1)
  for k in (1,2,3):
   h=seen[k,'h'];l=seen[k,'l'];state[f'L{k}']=direction(h,l)
   for kn,a in [('H',h),('S',l)]:
    if a:
     s=a[-1];state.update({f'L{k}{kn}':s['price'],f'L{k}{kn}_date':s['date'],f'L{k}{kn}_known':s['known']})
  h=seen[2,'h'];l=seen[2,'l']
  if active and i>active['break_i'] and active['retouch']=='NOT_YET' and x['l']<=active['H']:
   # A gap below the level is not a touch. H touched with equal close separately from close above.
   cls='GAP_BELOW' if x['h']<active['H'] else 'RECOVER' if c>active['H'] else 'EQUAL' if c==active['H'] else 'FAIL'
   active.update(retouch=cls,touch_day=t,touch_i=i,touch_close=c,touch_low=x['l'],touch_high=x['h'],touch_small=state['L1'],touch_medium=state['L2'],touch_parent=state['L3'],touch_L1S=state.get('L1S'),touch_L1S_known=state.get('L1S_known'),touch_L1S_date=state.get('L1S_date'))
   if with_return:
    for n in (5,15):
     active.update({f'touch_{k}':v for k,v in calc(b,i,n).items()})
     active[f'touch_stop_low_{n}']=stop(b,i,n,x['l'])
     active[f'touch_stop_medium_{n}']=stop(b,i,n,active['S'])
    if i<active['break_i']+15<len(b) and i+1<len(b):
     e=b[i+1]['o'];v=b[active['break_i']+15]['c'];active['touch_common15']=100*(v/e-1)
  # Record first touch before invalidation/supersession, including failed touch below S.
  # Invalidate by close, not retrospective minimum.
  if active and c<active['S']:
   active['invalidated']=t;active=None
  if h and l and p is not None:
   H=h[-1];S=l[-1]
   if H['price']>S['price'] and p<=H['price']<c and (active is None or H['date']!=active['H_date']):
    if active:active['superseded']=t
    active=dict(code=code,name=name or code,break_day=t,break_i=i,parent=state['L3'],medium=state['L2'],small=state['L1'],H=H['price'],H_date=H['date'],H_known=H['known'],S=S['price'],S_date=S['date'],S_known=S['known'],S_after_H=S['date']>H['date'],history=i+1,break_close=c,retouch='NOT_YET')
    if with_return:
     for n in (5,15):active.update({f'break_{k}':v for k,v in calc(b,i,n).items()})
    ev.append(active)
  # After a first medium test, require an independently confirmed small high/low structure.
  # The small low must follow its high and be on/after the touch; closing break, not intraday hindsight.
  if active and active.get('touch_day','9999')<t and p is not None:
   sh=seen[1,'h'];sl=seen[1,'l']
   if sh and sl:
    sh=sh[-1];sl=sl[-1]
    if sh['date']>=active['break_day'] and sl['date']>sh['date'] and sl['date']>=active['touch_day'] and sh['price']>sl['price'] and p<=sh['price']<c:
     for key in ('small_turn','small_turn_above'):
      if key=='small_turn_above' and c<=active['H']:continue
      if key+'_day' not in active:
       active.update({key+'_day':t,key+'_i':i,key+'_H':sh['price'],key+'_H_known':sh['known'],key+'_S':sl['price'],key+'_S_known':sl['known'],key+'_close':c})
       if with_return:
        active.update({key+'_'+k:v for k,v in calc(b,i,5).items()})
        active[key+'_stop5']=stop(b,i,5,sl['price'])
  if active:
   state.update(active=True,break_day=active['break_day'],parent_at_break=active['parent'],H=active['H'],S=active['S'],H_date=active['H_date'],S_date=active['S_date'],H_known=active['H_known'],S_known=active['S_known'],phase='BREAK_DAY' if t==active['break_day'] else 'WAIT_TOUCH' if active['retouch']=='NOT_YET' else 'TOUCH_'+active['retouch'] if t==active.get('touch_day') else 'AFTER_'+active['retouch'],above_H=c>active['H'],touch_day=active.get('touch_day'),touch_low=active.get('touch_low'))
  else:state.update(active=False,phase='NO_ACTIVE')
  daily.append(state)
 if with_return:
  for active in ev:
   end_i=active['break_i']+15
   if end_i>=len(b):continue
   for key,idx,line in [('retest',active.get('touch_i') if active['retouch']=='RECOVER' else None,active.get('touch_low')),('small_turn',active.get('small_turn_i'),active.get('small_turn_S')),('small_turn_above',active.get('small_turn_above_i'),active.get('small_turn_above_S'))]:
    if idx is not None and idx<end_i and b[idx+1]['o']>line:
     f=b[idx+1:end_i+1];e=f[0]['o'];active[key+'_common_ret']=100*(f[-1]['c']/e-1)
     active[key+'_common_stop']=stop(b,idx,end_i-idx,line)
 return daily,ev
