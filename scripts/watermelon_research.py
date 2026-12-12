"""G79 frozen G67 STRICT + G75 green_quiet. Research only, no DB/network."""
import numpy as np
import pandas as pd
import json
from pathlib import Path

VERSION='R1_G79_G75_FROZEN_V1'

def scan(raw, calendar, asof=None, overlay_sink=None):
    cols=['code','date','open','high','low','close','volume']
    d=raw[cols].copy(); d['code']=d.code.astype(str).str.zfill(6); d['date']=pd.to_datetime(d.date).dt.strftime('%Y-%m-%d')
    if asof: d=d[d.date<=asof].copy()
    d=d.sort_values(['code','date']).reset_index(drop=True)
    cal=sorted(set(str(v)[:10] for v in calendar)); d['cal']=d.date.map({v:i for i,v in enumerate(cal)})
    if d.duplicated(['code','date']).any() or d.cal.isna().any(): raise ValueError('DUPLICATE_OR_CALENDAR_MISSING')
    p=d[['open','high','low','close','volume']].astype(float)
    valid=np.isfinite(p).all(axis=1)&(p>0).all(axis=1)&(p.high>=p[['open','close','low']].max(axis=1))&(p.low<=p[['open','close','high']].min(axis=1))
    prev=d.groupby('code').close.shift(); gap=(d.open/prev-1).abs()>=.4
    d['seg']=(d.code.ne(d.code.shift())|gap|(d.groupby('code').cal.diff()>1)|~valid|~valid.shift(fill_value=False)).cumsum()
    results=[]; last={}; eligible=0
    for _,g in d[valid].groupby('seg',sort=False):
        g=g.reset_index(drop=True); n=len(g); code=g.code.iloc[0]
        if n<225: continue
        if not asof or g.date.iloc[-1]==asof: eligible+=1
        O,H,L,C,V=[g[k].astype(float) for k in ['open','high','low','close','volume']]
        P=(H+L+C)/3; B=(P.ewm(span=26,adjust=False).mean()+2.45*P.rolling(26).std(ddof=1)).shift(25); G=C.ewm(span=112,adjust=False).mean()
        legacy=(C.rolling(30).mean()+2*C.rolling(30).std(ddof=0)).shift(26)
        cross=(C>B)&(C.shift()<=B.shift())&(C>G)
        strict=(L<=B)&(B<=H)&(C>=B)&(C.shift()>=B.shift())&(C>G)
        bp=(C-O).abs()/C.shift(); rp=(H-L)/C.shift(); mb=bp.shift().rolling(20).median(); mr=rp.shift().rolling(20).median()
        short=(mb>0)&(bp<=.5*mb); narrow=(mr>0)&(rp<=.7*mr); doji=(H>L)&((C-O).abs()<=.1*(H-L)+1e-10)
        vr=V.rolling(3).mean()/V.shift(3).rolling(20).mean(); green=L>G; red=C>B
        quiet=(short.rolling(3).sum()>=2)&(narrow.rolling(3).sum()>=2)&(vr<=.7); combo=quiet&(green.rolling(3).sum()==3)
        def bar(k):
            return dict(t=g.date.iloc[k],o=float(O.iloc[k]),h=float(H.iloc[k]),l=float(L.iloc[k]),c=float(C.iloc[k]),v=float(V.iloc[k]),blue=float(B.iloc[k]),green=float(G.iloc[k]),legacy=float(legacy.iloc[k]),active=bool(green.iloc[k]),ripe=bool(red.iloc[k]),short=bool(short.iloc[k]),narrow=bool(narrow.iloc[k]),doji=bool(doji.iloc[k]),quiet=bool(quiet.iloc[k]))
        if overlay_sink is not None and asof and g.date.iloc[-1]==asof:
            overlay_sink.append(dict(code=code,day=asof,close=float(C.iloc[-1]),bars=[bar(k) for k in range(n-11,n)],history_start=g.date.iloc[0]))
        for i in np.flatnonzero(cross.to_numpy()&(np.arange(n)>=224)):
            t=int(g.cal.iloc[i])
            if t-last.get(code,-1000)<40: continue
            last[code]=t
            jj=np.flatnonzero(strict.iloc[i+1:min(i+21,n)].to_numpy())
            if not len(jj): continue
            j=i+1+int(jj[0])
            if asof and g.date.iloc[j]!=asof: continue
            if not combo.iloc[j]: continue
            bars=[bar(k) for k in range(max(55,j-29),j+1)]
            results.append(dict(code=code,day=g.date.iloc[j],anchor=g.date.iloc[i],close=float(C.iloc[j]),blue=float(B.iloc[j]),green=float(G.iloc[j]),volume_ratio=float(vr.iloc[j]),bars=bars,concrete=None,version=VERSION,history_start=g.date.iloc[0]))
    return results,dict(version=VERSION,observed=int(d.loc[d.date==asof,'code'].nunique()) if asof else int(d.code.nunique()),eligible=eligible,invalid_rows=int((~valid).sum()),history_start=str(d.date.min()),history_end=str(d.date.max()))


def w03_seed(o):
    # Conservative D0 necessary conditions; final W03 gates are unchanged.
    a,b=o['bars'][-2:]
    def ge(x,y): return x>=y-max(1e-7,abs(x)*1e-7,abs(y)*1e-7)
    return abs(b['blue']/b['legacy']-1)*100<=1+1e-6 and ge(b['l'],b['green']) and any(ge(b[k],b['l']) and ge(b['h'],b[k]) and ge(b['c'],b[k]) and ge(a['c'],a[k]) for k in ('blue','legacy'))

def export_w03_input(d, overlays, audit):
    # Reuse exact G79 source segment, not a shorter EMA warmup from Turso.
    # No future bars, no new data fetch, no mutation of G79 output.
    wanted={o['code']:o for o in overlays if w03_seed(o)}
    calendar=sorted(d.date.dt.strftime('%Y-%m-%d').unique().tolist())
    segments=[]
    for code,g in d[d.code.isin(wanted)].groupby('code',sort=True):
        o=wanted[code]; g=g[g.date>=pd.Timestamp(o['history_start'])].sort_values('date')
        bars=[]
        for x in g[['date','open','high','low','close','volume','amount','market']].itertuples(index=False,name=None):
            bars.append(dict(t=x[0].strftime('%Y-%m-%d'),market=str(x[-1]).upper(),**{k:float(v) if pd.notna(v) and np.isfinite(v) else None for k,v in zip(('o','h','l','c','v','amount'),x[1:-1])}))
        segments.append(dict(code=code,bars=bars))
    if set(wanted)!={x['code'] for x in segments}: raise ValueError('G150_SEGMENT_SCOPE')
    return dict(version='G150_W03_INPUT_V1',day=audit['day'],source_day_sha256=audit['source_day_sha256'],source_sha256_by_year=audit['source_sha256_by_year'],calendar=calendar,segments=segments)

def export_research(raw, verified, day, hashes, manifest, out):
    # Exact current audited source, unadjusted history, no old scanner mutation.
    from market_scan import normalise
    d=normalise(raw); d=d[d.date<=pd.Timestamp(day)].copy()
    e=normalise(verified); e=e[e.date==pd.Timestamp(day)]
    fields=['code','open','high','low','close','volume','amount']
    left=d[d.date==pd.Timestamp(day)][fields].sort_values('code').reset_index(drop=True)
    right=e[fields].sort_values('code').reset_index(drop=True)
    if len(right)<1700 or len(left)!=len(right) or not (left==right).all().all(): raise ValueError('G79_TARGET_SOURCE_MISMATCH')
    if str(d.date.min().date())!='2024-01-02': raise ValueError('G79_FIXED_HISTORY_START_REQUIRED')
    days=[x for x in manifest['days'] if x['day']==day]
    if len(days)!=1: raise ValueError('G79_AUDIT_DAY_MISSING')
    overlays=[]
    rows,audit=scan(d,d.date.unique(),day,overlay_sink=overlays)
    audit.update(day=day,source_sha256_by_year=hashes,source_day_sha256=days[0]['sha256'],source=days[0]['source'],calendar_basis='SOURCE_UNION_NOT_INDEPENDENT_EXCHANGE_CALENDAR',price_basis='UNADJUSTED_RESEARCH',count=len(rows))
    p=Path(out);p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(dict(day=day,audit=audit,items=rows),ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf-8')
    candidate_codes={r['code'] for r in rows}
    overlays.sort(key=lambda x:x['code'])
    if len(overlays)!=audit['eligible'] or len({x['code'] for x in overlays})!=len(overlays) or not candidate_codes.issubset({x['code'] for x in overlays}):
        raise ValueError('G80_OVERLAY_SCOPE_MISMATCH')
    for x in overlays: x['candidate']=x['code'] in candidate_codes
    p.with_name('overlay.json').write_text(json.dumps(dict(version='G80_OVERLAY_V1',day=day,audit=audit,rows=overlays),ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf-8')
    w03=export_w03_input(d,overlays,audit)
    p.with_name('w03-input.json').write_text(json.dumps(w03,ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf-8')
    print('G150_W03_INPUT_READY',day,len(w03['segments']))
    print('G80_OVERLAY_READY',day,len(overlays),len(candidate_codes))
    print('G79_RESEARCH_READY',day,len(rows),audit['eligible'],audit['observed'])
