"""Independent market price cohort then exact archived indicator overlay. Read-only study."""
from pathlib import Path
import json,sys,collections,statistics as st,math,csv
from blue_priority_wave_entry_20261224 import wave_turns, line_state, indicator_states
START='2026-11-23';END='2026-12-16';MINH=30
def read(name):return json.loads(Path(name).read_text())
def write(name,x):Path(name).write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')))
def split(p):
 cal=p['calendar'];ix={d:i for i,d in enumerate(cal)};assert len(ix)==len(cal)
 groups=collections.defaultdict(list);count=collections.Counter()
 for b in p['rows']:groups[b['code']].append(b)
 for code,seq in sorted(groups.items()):
  seq.sort(key=lambda b:b['date']);assert len({b['date'] for b in seq})==len(seq)
  seg=[]
  for b in seq:
   if seg and (ix[b['date']]!=ix[seg[-1]['date']]+1 or b['market']!=seg[-1]['market']):
    yield code,seg;seg=[]
   seg.append(b)
  if seg:yield code,seg
def scan():
 p=read('priority-prices.json');wanted=collections.defaultdict(set);episodes=[];eligible=collections.Counter();prefix=0
 for code,z in split(p):
  for i,b in enumerate(z):
   if START<=b['date']<=END:
    for n in [30,60,120]:
     if i>=n:eligible[(b['date'],n)]+=1
  if len(z)<=MINH:continue
  turns=wave_turns(z)
  for j,w in enumerate(turns):
   t=w['turn'];day=z[t]['date']
   if t<MINH or not START<=day<=END:continue
   assert wave_turns(z[:t+1])[-1]==w;prefix+=1
   nxt=turns[j+1]['turn'] if j+1<len(turns) else len(z)
   track=[]
   for k in range(t,nxt):
    if z[k]['date']>END or z[k]['c']<w['support']:break
    track.append(z[k]['date']);wanted[z[k]['date']].add(code)
   if not track:continue
   # Preserve actual past anchored path and follow-up, never select using outcomes.
   begin=max(0,w['A']-21);end=min(len(z),t+len(track)+15)
   episode={'code':code,'name':z[t]['name'],'market':z[t]['market'],'turnDay':day,'history':t,'track':track,'wave':{**w,**{k:z[w[k]]['date'] for k in ['A','B','C','R']},'turn':day},'bars':z[begin:end]}
   episodes.append(episode)
 out={'wanted':{d:sorted(c) for d,c in sorted(wanted.items())},'episodes':episodes,'eligible':[{'day':d,'history':n,'codes':v} for (d,n),v in sorted(eligible.items())],'prefix':prefix}
 write('priority-wanted.json',out);print(json.dumps({'type':'TURN_SCOPE','episodes':len(episodes),'codes':len({x['code'] for x in episodes}),'prefix':prefix,'history':dict(collections.Counter('120+' if x['history']>=120 else '60-119' if x['history']>=60 else '30-59' for x in episodes)),'eligible':out['eligible'],'wantedRows':sum(map(len,wanted.values()))},ensure_ascii=False))
def perf(z,j,h):
 if j+h>=len(z):return None
 f=z[j+1:j+h+1];e=f[0]['o']
 return dict(ret=100*(f[-1]['c']/e-1),mfe=100*(max(x['h'] for x in f)/e-1),mae=100*(min(x['l'] for x in f)/e-1),entry=f[0]['date'],end=f[-1]['date'])
def med(x):return st.median(x) if x else None
def rel(a,b):return a/b if a is not None and b is not None and b>0 else None
def stage_features(z,j,w,b,prev):
 loc={x['date']:i for i,x in enumerate(z)};cor=z[loc[w['B']]+1:loc[w['C']]+1];rise=z[loc[w['A']]+1:loc[w['B']]+1]
 body=lambda x:abs(x['c']-x['o'])
 median_body=med([body(x) for x in cor]);median_amount=med([x['amount'] for x in cor]) if all(x['amount'] is not None for x in cor) else None
 prior=z[max(0,j-3):j]
 return dict(**indicator_states(b),prevFlags=indicator_states(prev),blueRising=b['blue']>prev['blue'],bodyRelative=rel(body(b),median_body),amountRelative=rel(b['amount'],median_amount),pullVolumeRelative=rel(med([x['v'] for x in cor]),med([x['v'] for x in rise])),pullRangeRelative=rel(med([x['h']-x['l'] for x in cor]),med([x['h']-x['l'] for x in rise])),shortPrior=bool(prior and median_body is not None and med([body(x) for x in prior])<median_body),accumCandidate=bool(b['c']>b['o'] and median_body is not None and body(b)>median_body and median_amount is not None and b['amount'] is not None and b['amount']>median_amount),distance=(b['blue']-b['c'])/b['c']*100,dist112=(b['c']/b['green']-1)*100)
def evaluate():
 s=read('priority-wanted.json');o=read('priority-overlays.json');mp={(x['code'],x['date']):x for x in o['rows']};assert len(mp)==len(o['rows'])
 output=[];cases=[];unknown=0
 for e in s['episodes']:
  z=e['bars'];w=e['wave'];loc={b['date']:i for i,b in enumerate(z)};rows=[];flags=set();initial=None;incomplete=False
  for day in e['track']:
   j=loc[day];x=mp.get((e['code'],day))
   if not x:incomplete=True;break
   b=dict(z[j],blue=x['blue'],green=x['green']);prev=dict(z[j-1],blue=x['prevBlue'],green=x['prevGreen'])
   tr=[max(z[k]['h']-z[k]['l'],abs(z[k]['h']-z[k-1]['c']),abs(z[k]['l']-z[k-1]['c'])) for k in range(j-20,j)] if j>=21 else []
   state=line_state(b,prev,med(tr));stages=[]
   if initial is None:initial=state;stages.append('TURN')
   if state in ('NEAR_BELOW','TOUCH_BELOW') and 'APPROACH' not in flags and 'CROSS' not in flags and initial not in ('ABOVE','TOUCH_ABOVE','CROSS'):stages.append('APPROACH')
   if state=='CROSS' and 'CROSS' not in flags:stages.append('CROSS')
   for stage in stages:
    flags.add(stage);data={'code':e['code'],'name':e['name'],'market':e['market'],'turnDay':e['turnDay'],'day':day,'stage':stage,'state':state,'initial':initial,'history':e['history'],'timeAfterAtTurn':w['time_equal_or_after'],'lowAfter':w['low_at_equal_or_after'],'timeAfterAtStage':loc[day]-loc[w['B']]>=w['up'],'up':w['up'],'down':w['down'],'A':w['A'],'B':w['B'],'C':w['C'],'R':w['R'],'support':w['support'],'resistance':w['resistance'],'blue':b['blue'],'green':b['green'],'c':b['c'],'features':stage_features(z,j,w,b,prev),'d5':perf(z,j,5),'d15':perf(z,j,15)}
    rows.append(data);output.append(data)
  unknown+=incomplete
  cases.append({'code':e['code'],'turnDay':e['turnDay'],'history':e['history'],'completeTrack':not incomplete,'lastObserved':rows[-1]['day'] if rows else None,'events':len(rows),'bars':z,'wave':w,'overlay':[{**mp[(e['code'],d)]} for d in e['track'] if (e['code'],d) in mp]})
 def summarize(g):
  r=[x['d5']['ret'] for x in g if x['d5']];u=[x['d15']['ret'] for x in g if x['d15']]
  return dict(n=len(g),n5=len(r),positive=sum(x>0 for x in r),mean=st.mean(r) if r else None,median=med(r),worst=min(r) if r else None,n15=len(u),median15=med(u))
 summary=[]
 for stage in ['TURN','APPROACH','CROSS']:
  for history in [30,60,120]:
   for period in ['ALL','AFTER','BEFORE']:
    g=[x for x in output if x['stage']==stage and x['history']>=history and (period=='ALL' or x['timeAfterAtTurn']==(period=='AFTER'))]
    summary.append(dict(stage=stage,history=history,period=period,**summarize(g)))
 features=[]
 for stage in ['APPROACH','CROSS']:
  g=[x for x in output if x['stage']==stage and x['timeAfterAtTurn']]
  for f in ['green_above','blue_above_green','g111_upper_red','candidate_upper_red','strict_upper_red','blueRising','shortPrior','accumCandidate']:
   for yes in [True,False]:features.append(dict(stage=stage,feature=f,value=yes,**summarize([x for x in g if x['features'][f]==yes])))
 write('priority-universe-result.json',{'schema':'BLUE_PRIORITY_UNIVERSE_V1','calendar':read('priority-prices.json')['calendar'],'priceScope':read('priority-prices.json')['scope'],'overlayScope':o['scope'],'eligible':s['eligible'],'prefix':s['prefix'],'episodeCount':len(s['episodes']),'unknownTracks':unknown,'events':output,'cases':cases,'summary':summary,'features':features})
 print(json.dumps({'type':'RESULT','episodes':len(s['episodes']),'unknownTracks':unknown,'eventRows':len(output),'summary':summary,'features':features},ensure_ascii=False))
if __name__=='__main__':
 if sys.argv[1]=='scan':scan()
 elif sys.argv[1]=='evaluate':evaluate()
 else:raise ValueError('mode')
