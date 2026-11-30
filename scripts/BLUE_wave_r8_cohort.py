"""R8 fixed retrospective cohort export. No trade or database writes."""
import hashlib, json
from pathlib import Path
import numpy as np
import pandas as pd

ANCHOR='2024-12-30'
CUTOFF='2026-11-27'
AMOUNT=3_000_000_000
REFERENCE={'195870','039440','004990','060480','067900','465770'}
EXCLUDED=REFERENCE|{'397810'}
COLS=['date','code','market','open','high','low','close','volume','amount']
NUM=COLS[3:]

def sha(b): return hashlib.sha256(b).hexdigest()

def canonical(d):
    d=d[COLS].copy()
    d['date']=pd.to_datetime(d.date).dt.strftime('%Y-%m-%d')
    d['code']=d.code.astype(str).str.upper().str.zfill(6)
    d['market']=d.market.astype(str).str.upper()
    for k in NUM:
        d[k]=pd.to_numeric(d[k],errors='raise')
        if not np.isfinite(d[k]).all() or not d[k].mod(1).eq(0).all():
            raise ValueError('NON_INTEGER_OR_NONFINITE_RAW_'+k)
        d[k]=d[k].astype('int64')
    if d.duplicated(['code','date']).any(): raise ValueError('DUPLICATE_CODE_DATE')
    if not d.code.str.fullmatch('[0-9A-Z]{6}').all(): raise ValueError('INVALID_CODE')
    if not d.market.isin(['KOSPI','KOSDAQ']).all(): raise ValueError('INVALID_MARKET')
    if not (d[['open','high','low','close']]>0).all().all() or not (d[['volume','amount']]>=0).all().all(): raise ValueError('INVALID_PRICE_OR_TURNOVER')
    if not (d.high>=d[['open','low','close']].max(axis=1)).all() or not (d.low<=d[['open','high','close']].min(axis=1)).all(): raise ValueError('OHLC_RANGE')
    return d.sort_values(['code','date']).reset_index(drop=True)

def select(d,calendar):
    assert calendar==sorted(set(calendar)) and ANCHOR in calendar and CUTOFF in calendar
    window=calendar[calendar.index(ANCHOR)-19:calendar.index(ANCHOR)+1]
    assert len(window)==20
    w=d[d.date.isin(window)].copy()
    anchor=d[d.date.eq(ANCHOR)][['code','market']].set_index('code')
    assert anchor.index.is_unique
    g=w.groupby('code').agg(bars=('date','size'),mean20=('amount','mean'),markets=('market','nunique'))
    result=anchor.join(g).reset_index()
    result['status']=np.select([result.code.isin(EXCLUDED),result.bars.ne(20),result.markets.ne(1),result.mean20.lt(AMOUNT)],['PREVIOUSLY_REVIEWED','MISSING_20','MARKET_CHANGE','BELOW_AMOUNT'],default='SELECTED')
    return result.sort_values(['market','code']).reset_index(drop=True)

def reference_hashes(d):
    return {c:sha(d[d.code.eq(c)].to_csv(index=False,lineterminator='\n').encode()) for c in sorted(REFERENCE)}

def export(d,calendar,out,expected):
    d=canonical(d)
    d=d[d.date.between(calendar[0],CUTOFF)].reset_index(drop=True)
    if not set(d.date)<=set(calendar): raise ValueError('OUTSIDE_KRX_CALENDAR')
    m=select(d,calendar)
    actual=reference_hashes(d)
    if actual!=expected: raise ValueError('R7_REFERENCE_PRICE_OR_VOLUME_MISMATCH '+json.dumps({c:actual[c] for c in actual if actual[c]!=expected.get(c)}))
    cohort=set(m.loc[m.status.eq('SELECTED'),'code'])
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    m.to_csv(out/'cohort_manifest.csv',index=False)
    subset=d[d.code.isin(cohort)].copy()
    subset.to_csv(out/'cohort_ohlcv.csv',index=False)
    counts=subset.groupby('code').agg(rows=('date','size'),first=('date','min'),last=('date','max')).reset_index()
    counts.to_csv(out/'cohort_coverage.csv',index=False)
    assert set(counts.code)==cohort and not cohort&EXCLUDED
    return {'selected':len(cohort),'markets':m[m.status.eq('SELECTED')].market.value_counts().to_dict(),'manifest_status':m.status.value_counts().to_dict(),'rows':len(subset),'reference_hashes':actual,'csv_sha256':{p.name:sha(p.read_bytes()) for p in out.glob('*.csv')}}
