"""Manual read-only R8 run using the existing BLUE source adapter."""
import json, os
from datetime import date
from pathlib import Path
import numpy as np
import pandas as pd
from market_scan import load_marcap, normalise
from market_scan_r11 import upgraded_history, selected_provider
from BLUE_wave_r8_cohort import canonical, export, sha, CUTOFF, ANCHOR
from BLUE_wave_r8_evaluate import evaluate, summarize

OUT=Path('output/r8')
INDEX=Path('input/r8_index')
CAL_SHA='86931e03d6fff4ee6b11ad082f67c71c44b7a696b4d6f5829cca2147b1605340'
INDEX_SHA='f0903d028fe5cef83c81278a47de998241433b5785331f738843a31f2ecc0328'
EXPECTED_YEARS={'2024':'b0c38943e67637d5faf88429880092cf0f46a394be39860dd3bcd0b04231bccb','2025':'2bfd93c217eb74263bc5020b23fa6debb6b02531c11eaccc2826639bc191559e','2026':'9d5fb93ca4d9d5527e5b15a10b0289e7b15be65353636cb62fd1a01d442536d8'}

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    audit={'status':'STARTED','anchor':ANCHOR,'cutoff':CUTOFF,'writes_to_db':0,'mode':'HISTORICAL_TRANSFER_NOT_PROSPECTIVE_OOS','limits':['same-source unadjusted prices; independent price and corporate action certification pending','no transaction costs or real fills','available anchor universe only; missing outcomes censored, overlapping dates','not full production scanner or new trade rule']}
    def record(): (OUT/'audit.json').write_text(json.dumps(audit,indent=2,ensure_ascii=False))
    record()
    try:
        assert sha((INDEX/'calendar.json').read_bytes())==CAL_SHA
        assert sha((INDEX/'index_ohlc.csv').read_bytes())==INDEX_SHA
        cal=json.loads((INDEX/'calendar.json').read_text()); ix=pd.read_csv(INDEX/'index_ohlc.csv')
        assert cal==sorted(set(cal)) and len(cal)==709 and cal[0]=='2024-01-02' and cal[-1]=='2026-11-30'
        assert len(ix)==1418 and not ix.duplicated(['market','date']).any()
        for m in ('KOSPI','KOSDAQ'): assert ix[ix.market.eq(m)].date.tolist()==cal
        assert np.isfinite(ix[['open','high','low','close']]).all().all() and (ix[['open','high','low','close']]>0).all().all()
        audit.update(calendar_sha256=CAL_SHA,index_csv_sha256=INDEX_SHA)
        raw,hashes=load_marcap([2024,2025,2026]); audit['source_sha256_by_year']=hashes; audit['prior_source_sha256_by_year']=EXPECTED_YEARS; record()
        for y in ('2024','2025'):
            if hashes.get(y)!=EXPECTED_YEARS[y]: raise ValueError('HISTORICAL_SOURCE_HASH_CHANGED_'+y)
        key=os.getenv('KRX_AUTH_KEY','').strip(); has_account=bool((os.getenv('KRX_DATA_ID') or os.getenv('KRX_ID')) and (os.getenv('KRX_DATA_PW') or os.getenv('KRX_PW')))
        provider=selected_provider('auto',key,has_account)
        upgraded,days,source=upgraded_history(raw,date.fromisoformat(CUTOFF),False,provider,key,allow_verified_fallback=True,force_exact_day=True)
        del raw
        audit.update(supplemental_dates=days,target_day_source=source); record()
        d=normalise(upgraded); audit.update(raw_rows=len(upgraded),normalised_rows=len(d)); del upgraded
        d=d[d.date.le(pd.Timestamp(CUTOFF))]; d=canonical(d); dates=[t for t in cal if t<=CUTOFF]
        assert set(d.date)==set(dates)
        counts=d.groupby(['date','market']).size().unstack(fill_value=0).reindex(dates,fill_value=0)
        counts.to_csv(OUT/'market_coverage.csv')
        assert (counts.sum(axis=1)>=1700).all() and (counts[['KOSPI','KOSDAQ']]>0).all().all(), 'INCOMPLETE_SOURCE_DAILY_COVERAGE'
        expected=json.loads(Path('scripts/BLUE_wave_r8_reference_hashes.json').read_text())
        audit.update(export(d,cal,OUT,expected)); record()
        assert audit['selected']>0, 'EMPTY_COHORT'
        del d
        sample=pd.read_csv(OUT/'cohort_ohlcv.csv',dtype={'code':str})
        result=evaluate(sample,cal,ix[ix.date.le(CUTOFF)])
        if result.empty: raise ValueError('NO_VALID_250_BAR_SEGMENT')
        for k in (3,5,10):
            if f'fast{k}' not in result: result[f'fast{k}']=None
        if not result.mature5.any(): raise ValueError('NO_MATURE_OUTCOMES')
        summary=summarize(result,OUT)
        audit.update(status='COMPUTED_NOT_INDEPENDENTLY_CERTIFIED',observations=len(result),observed_codes=result.code.nunique(),contacts=int(result.event.sum()),mature_contacts=int((result.event&result.mature5).sum()),csv_sha256={p.name:sha(p.read_bytes()) for p in OUT.glob('*.csv')})
        record(); print(summary[(summary.scope=='contact')&(summary.stratum=='ALL')&(summary.nwaves==5)].to_string(index=False))
    except Exception as exc:
        audit.update(status='FAILED',error_type=type(exc).__name__);record();raise

if __name__=='__main__': main()
