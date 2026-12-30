"""Independent aggregate and frozen cohort parity audit; decrypted artifacts required.
No imports from the research engine. Dedup uses engine trading calendar and is not
independently reproduced by this verifier (calendar is represented by hash).
"""
import argparse,json,math,statistics as st
from datetime import date,timedelta
from collections import Counter
from pathlib import Path
ap=argparse.ArgumentParser();ap.add_argument('directory',type=Path);ap.add_argument('--prior-squeeze',type=Path,required=True);ap.add_argument('--prior-video',type=Path,required=True);args=ap.parse_args()
a=json.loads((args.directory/'aggregate.json').read_text());cases=json.loads((args.directory/'cases.dec.json').read_text())
old=json.loads(args.prior_squeeze.read_text());video=json.loads(args.prior_video.read_text())['observations']
checks=0
def cmp(x,y):
    global checks
    if isinstance(x,float) and isinstance(y,(int,float)):assert math.isclose(x,y,rel_tol=1e-10,abs_tol=1e-9),(x,y)
    else:assert x==y,(x,y)
    checks+=1
def verify(rows,s):
    cmp(len(rows),s['observed']);cmp(len(set(x['code'] for x in rows)),s['stocks']);cmp(len(set(x['day'] for x in rows)),s['dates'])
    for h in ('3','5','10','20'):
        q=[r for r in rows if h in r['out']];z=[r['out'][h] for r in q];t=s[h]
        cmp(len(z),t['n']);cmp(len(rows)-len(z),t['unavailable'])
        if not z:continue
        r=[x['ret'] for x in z];m=[x['mfe'] for x in z];b=[x['mae'] for x in z]
        for v,k in [(st.mean(r),'mean'),(st.median(r),'median'),(sum(x>0 for x in r),'win'),(sum(x<=-10 for x in r),'loss10'),(sum(x<=-20 for x in r),'loss20'),
                    (min(r),'worst'),(max(r),'max_close_return'),(st.mean(m),'mfe_mean'),(st.median(m),'mfe_median'),(max(m),'mfe_max'),
                    (sum(x>=20 for x in m),'mfe20'),(sum(x>=10 for x in m),'mfe10'),(sum(x>=5 for x in m),'mfe5'),(sum(x<=-20 for x in b),'mae20'),(st.median(b),'mae_median')]:cmp(v,t[k])
        if len(z)>1:cmp((sum(r)-max(r))/(len(r)-1),t['mean_excluding_max'])
        if h=='20':cmp(sum(x<=-20 for x in b)/len(z),t['mae20_rate'])
def label(x):
    return x['order']+'|'+x['continuity'] if x['order'] in ('LEAD','SAME_BLUE') else x['order']
def age(x):
    g=x['green'];n=g['lead_sessions']
    if g['order']!='LEAD':return 'NO_ACTIVE_LEAD'
    if not g['observed_after_224']:return 'WARMUP_CENSORED_LEAD'
    return '1_5' if n<=5 else '6_20' if n<=20 else '21_PLUS'
def gain(x):
    n=x['wave']['gain_atr']
    return 'INSUFFICIENT' if n is None else 'LT_1' if n<1 else '1_2' if n<2 else 'GE_2'
def bucket(x,y):
    if x is None:return 'NO_IDENTIFIED_OVERHEAD'
    if x<=0:return 'IN_RESISTANCE'
    if y is None:return 'INSUFFICIENT'
    return 'LE_1_ATR' if x<=y else '1_2_ATR' if x<=2*y else 'GT_2_ATR'
def functions():
    return {'green_order':lambda r:label(r['green']),'green_lead_age':age,'red_order':lambda r:label(r['red']),
            'wave_gain_atr':gain,'retrace':lambda r:r['wave']['retrace_band'],'line':lambda r:r['line']['state'],
            'green_retrace':lambda r:label(r['green'])+'|'+r['wave']['retrace_band'],
            'green_gain':lambda r:label(r['green'])+'|'+gain(r),'room':lambda r:r['room']['combined_bucket'],
            'profile_room':lambda r:r['room']['profile_bucket'],'cloud_room':lambda r:r['room']['cloud_bucket'],
            'lead_room':lambda r:('LEAD_HELD' if label(r['green'])=='LEAD|HELD' else 'OTHER')+'|'+r['room']['combined_bucket'],
            'room_retrace':lambda r:r['room']['combined_bucket']+'|'+r['wave']['retrace_band']}
for period,rows in cases.items():
    cmp(len(rows),len({(r['code'],r['day']) for r in rows}))
    p={(r['code'],r['day']):r for r in rows if r['prior']};q={(r['code'],r['day']):r for r in old[period]}
    cmp(set(p),set(q))
    for k,r in p.items():
        x=q[k]
        for field in ('out','cross_day','onset_day','market','market_dir','trend','duration','water'):cmp(r[field],x[field])
        cmp(r['wave']['gain_pct'],x['wave_gain'])
        cmp(r['wave']['volume_ratio'],x['volume_ratio'])
        # independently express retracement using prior percentage fields.
        g=x['wave_gain']/100;pb=x['pullback_pct']/100
        cmp(r['wave']['retrace'],-pb*(1+g)/g)
        z=r['room'];obs=[max(0,u) for u in (z['cloud_room'],z['profile_room']) if u is not None]
        cmp(z['nearest_room'],min(obs) if obs else None)
        for n,k2 in [('combined','nearest_room'),('cloud','cloud_room'),('profile','profile_room')]:cmp(z[n+'_bucket'],bucket(z[k2],z['atr_pct']))
    for r in rows:
        w=r['wave'];cmp(w['retrace_band'],'LE_50' if w['retrace']<=.5 else '50_100' if w['retrace']<=1 else 'GT_100')
        cmp(w['holds_cross_close'],w['retrace']<=1+1e-12)
        for color in ('green','red'):
            x=r[color]
            if x['order']=='LEAD':cmp(x['at_blue'],True);assert x['lead_sessions']>0
            if x['order']=='SAME_BLUE':cmp(x['at_blue'],True);cmp(x['lead_sessions'],0)
    for year,cohorts in a[period].items():
        z=[r for r in rows if year=='ALL' or r['day'].startswith(year)];p=[r for r in z if r['prior']]
        cohorts2={'ALL_WAVE_HELD':z,'PRIOR_HELD':p,'WITHOUT_PRIOR_HELD':[r for r in z if not r['prior']],
                  'DOWN224':[r for r in p if r['trend']=='DOWN224'],'NARROW':[r for r in p if r['trend']=='DOWN224' and r['duration']=='LONG_5_PLUS']}
        for co,s in cohorts.items():
            t=cohorts2[co];verify(t,s['base'])
            for dim,g in s['groups'].items():
                fn=functions()[dim];cmp(set(map(fn,t)),set(g))
                for label_,agg in g.items():verify([r for r in t if fn(r)==label_],agg)
    print(period,'all held',len(rows),'prior held parity',len(q),flush=True)
prev={(r['code'],r['day']):r for r in video if r['held']}
now={(r['code'],r['day']):r for r in cases['reference']}
common=prev.keys()&now.keys()
old_only=Counter();common_horizons=Counter()
edge=date.fromisoformat(max(r['day'] for r in cases['reference']))
for k in common:
    x,y=prev[k],now[k]
    for h in set(x['out'])&set(y['out']):
        cmp(x['out'][h],y['out'][h]);common_horizons[h]+=1
    cmp(set(y['out'])-set(x['out']),set())
    for h in set(x['out'])-set(y['out']):
        # Weekday count is an upper bound on exchange sessions before the archive cutoff.
        day=date.fromisoformat(y['day']);dd=(edge-day).days
        possible=sum((day+timedelta(days=j)).weekday()<5 for j in range(1,dd+1))
        assert possible<int(h),(k,h,possible);old_only[h]+=1
    cmp(x['classification'].startswith('WAVE_PRIOR_UPPER'),y['prior'])
    cmp(x['upper_green'],y['green']['at_touch']);cmp(x['upper_red'],y['red']['at_touch'])
    cmp(x['cross_day'],y['cross_day']);cmp(x['peak_day'],y['peak_day'])
    if y['prior']:
        cmp(100*(x['cloud_upper']/x['close']-1),y['room']['cloud_upper_gap'])
        cmp(100*(x['cloud_lower']/x['close']-1),y['room']['cloud_lower_gap'])
print('INDEPENDENT_COLOR_WAVE_ROOM_CHECKS',checks,'prior video common',len(common),'reference all',len(now),'prior video all',len(prev),'common_horizons',dict(common_horizons),'right_edge_old_only',dict(old_only))
