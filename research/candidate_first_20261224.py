"""Candidate-first G80 research. No production or DB writes."""
import collections as co, statistics as st, json, sys
from pathlib import Path
from blue_priority_wave_entry_20261224 import wave_turns, line_state, indicator_states, pivots
ANCHORS=['2026-11-24','2026-12-01','2026-12-08','2026-12-15']
H=5
def read(n):return json.loads(Path(n).read_text())
def write(n,x):Path(n).write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')))
def med(a):return st.median(a) if a else None
def histories(p):
    ix={d:i for i,d in enumerate(p['calendar'])}; g=co.defaultdict(list)
    for b in p['rows']:g[b['code']].append(b)
    for code,z in g.items():
        z.sort(key=lambda b:b['date']);assert len({b['date'] for b in z})==len(z)
        seg=[]
        for b in z:
            if seg and (ix[b['date']]!=ix[seg[-1]['date']]+1 or b['market']!=seg[-1]['market']):yield code,seg;seg=[]
            seg.append(b)
        if seg:yield code,seg
def scale(z,i):
    return med([max(z[j]['h']-z[j]['l'],abs(z[j]['h']-z[j-1]['c']),abs(z[j]['l']-z[j-1]['c'])) for j in range(i-20,i)]) if i>=21 else None
def state(z,i,o):
    return line_state(dict(z[i],blue=o['blue']),dict(z[i-1],blue=o['prevBlue']),scale(z,i))
def feature(z,i,o,turns):
    b=z[i]; past=z[:i+1]
    w=next((x for x in reversed(turns) if x['turn']<=i),None)
    # Earlier broken support is never silently reinstated.
    active=w is not None and all(q['c']>=w['support'] for q in z[w['turn']:i+1])
    turn='UNKNOWN_HISTORY' if i<30 else ('ACTIVE_LOCAL_TURN' if active else ('BROKEN_TURN' if w else 'NO_CONFIRMED_TURN'))
    if i<30:active=False
    flags=indicator_states(dict(b,blue=o['blue'],green=o['green']))
    high=[x['p'] for x in pivots(past,'h')[1] if x['k']<i and x['p']>b['c']]
    overhead=min(high) if high else None
    prior=z[max(0,i-20):i]
    vols=[q['v'] for q in prior]; bodies=[abs(q['c']-q['o']) for q in prior]
    # Daily turnover proxy, NOT true price-by-volume or original cloud.
    weighted=sum(((q['h']+q['l']+q['c'])/3)*q['v'] for q in prior)/sum(vols) if len(prior)==20 else None
    elapsed=bool(active and i-w['B']>=w['up'])
    return dict(state=state(z,i,o),wave=turn,elapsed=elapsed,turnDay=z[w['turn']]['date'] if active else None,
      A=z[w['A']]['date'] if active else None,B=z[w['B']]['date'] if active else None,C=z[w['C']]['date'] if active else None,R=z[w['R']]['date'] if active else None,
      support=w['support'] if active else None,reclaim=w['resistance'] if active else None,majorHigh=z[w['B']]['h'] if active else None,
      majorReclaimed=bool(active and b['c']>z[w['B']]['h']),overhead=overhead,weightedPriceProxy=weighted,
      aboveWeightedProxy=(b['c']>weighted) if weighted is not None else None,blue=o['blue'],green=o['green'],blueRising=o['blue']>o['prevBlue'],
      shortPrior=(med(bodies[-3:])<med(bodies)) if len(bodies)==20 else None,
      accum=(b['c']>b['o'] and abs(b['c']-b['o'])>med(bodies) and b['v']>med(vols)) if len(vols)==20 else None,
      **flags,originalCloud='UNKNOWN',originalWatermelon='UNKNOWN')
def confirm(f,b):
    # Partial confirmation proxy, NOT entry authorization; no original cloud measurement.
    return f['wave']=='ACTIVE_LOCAL_TURN' and f['elapsed'] and f['candidate_upper_red'] and b['c']>f['reclaim']
def anchor():
    p=read('priority-prices.json'); wanted={d:sorted({b['code'] for b in p['rows'] if b['date']==d}) for d in ANCHORS}
    assert all(wanted.values());write('priority-wanted.json',{'wanted':wanted})
def candidate():
    p=read('priority-prices.json');a=read('priority-overlays.json');write('candidate-anchor-overlays.json',a)
    mp={(r['code'],r['date']):r for r in a['rows']};wanted=co.defaultdict(set);counts=co.Counter();episodes=[]
    for code,z in histories(p):
        for i,b in enumerate(z):
            if b['date'] not in ANCHORS:continue
            d=b['date'];counts[(d,'EOD')]+=1;o=mp.get((code,d))
            if not o or not i:counts[(d,'MISSING_G80')]+=1;continue
            s=state(z,i,o);counts[(d,s)]+=1
            if s not in ('CROSS','TOUCH_BELOW','NEAR_BELOW','TOUCH_ABOVE'):continue
            episodes.append([code,d]); 
            for q in z[i:min(i+H,len(z))]:wanted[q['date']].add(code)
    write('candidate-cohort.json',{'episodes':episodes,'counts':[dict(date=d,state=s,n=n) for (d,s),n in sorted(counts.items())]})
    write('priority-wanted.json',{'wanted':{d:sorted(c) for d,c in sorted(wanted.items())}})
    print('CANDIDATE_SCOPE',len(episodes),len(wanted),sum(map(len,wanted.values())))
def evaluate():
    p=read('priority-prices.json');a=read('candidate-anchor-overlays.json');o=read('priority-overlays.json');spec=read('candidate-cohort.json')
    keys={tuple(k) for k in spec['episodes']};mp={(x['code'],x['date']):x for x in o['rows']};am={(x['code'],x['date']):x for x in a['rows']}
    assert len(mp)==len(o['rows']);out=[]
    for code,z in histories(p):
        if not any((code,b['date']) in keys for b in z):continue
        turns=wave_turns(z)
        for i,b in enumerate(z):
            if (code,b['date']) not in keys:continue
            d=b['date'];anchor=am[(code,d)]
            track=[];first=None;gap=False
            for j in range(i,min(i+H,len(z))):
                q=z[j];ov=mp.get((code,q['date']))
                if j==i:
                    if ov is not None:assert ov==anchor
                    ov=anchor
                if ov is None:gap=True;track.append({'date':q['date'],'status':'UNKNOWN_G80'});continue
                f=feature(z,j,ov,turns)
                # Explicit prefix recomputation verifies no future use.
                assert feature(z,j,ov,wave_turns(z[:j+1]))==f
                hit=confirm(f,q)
                track.append(dict(date=q['date'],status='PARTIAL_CONFIRM' if hit else 'WATCH',**f))
                if hit and first is None and not gap:first=j
            complete=i+H<len(z)
            baseline=managed=None
            if complete:
                end=z[i+H]['c'];base=z[i+1]['o'];baseline=dict(ret=100*(end/base-1),mfe=100*(max(q['h'] for q in z[i+1:i+H+1])/base-1),mae=100*(min(q['l'] for q in z[i+1:i+H+1])/base-1))
                if first is not None:
                    entry=z[first+1]['o'];f=track[first-i];L=f['support']
                    if entry>L:
                        bars=z[first+1:i+H+1];hit=next((k for k,q in enumerate(bars) if q['c']<L),None)
                        exitbar=bars[-1] if hit is None or hit==len(bars)-1 else bars[hit+1];exitpx=exitbar['c'] if hit is None or hit==len(bars)-1 else exitbar['o']
                        managed=dict(entryDay=bars[0]['date'],entry=entry,ret=100*(end/entry-1),stopRet=100*(exitpx/entry-1),exitDay=exitbar['date'],exitPrice=exitpx,stop=L,mfe=100*(max(q['h'] for q in bars)/entry-1),mae=100*(min(q['l'] for q in bars)/entry-1))
            out.append(dict(code=code,name=b['name'],date=d,history=i,track=track,first=track[first-i]['date'] if first is not None else None,complete=complete,unknown=gap,baseline=baseline,managed=managed,bars=z[max(0,i-35):min(len(z),i+16)]))
    assert len(out)==len(keys)
    write('candidate-first-result.json',{'schema':'CANDIDATE_FIRST_V1','anchors':ANCHORS,'priceScope':p['scope'],'anchorScope':a['scope'],'followScope':o['scope'],'counts':spec['counts'],'events':out})
    print('RESULT',len(out),sum(x['first'] is not None for x in out),sum(x['managed'] is not None for x in out),sum(x['unknown'] for x in out))
def test():
    b=dict(c=101,l=99,h=102,o=100,blue=100,green=99);p=dict(b,c=99)
    assert line_state(b,p,2)=='CROSS'
    f=dict(wave='NO_CONFIRMED_TURN',elapsed=True,candidate_upper_red=True,reclaim=100)
    assert not confirm(f,b);f['wave']='ACTIVE_LOCAL_TURN';assert confirm(f,b)
    f['elapsed']=False;assert not confirm(f,b)
    print('PASS candidate capture separate from partial confirmation')
if __name__=='__main__':{'anchor':anchor,'candidate':candidate,'evaluate':evaluate,'test':test}[sys.argv[1]]()
