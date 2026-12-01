"""Append verified EOD sessions to frozen R10 cohort; research only."""
import json, os, shutil, contextlib, io
from pathlib import Path
from datetime import datetime, date, time
from zoneinfo import ZoneInfo
import pandas as pd
import numpy as np
from BLUE_wave_r10_forward import START, BASE, SIGNAL_COLS, scan, outcomes, summary, sha
from BLUE_wave_r8_cohort import canonical, COLS
from market_scan import normalise
from market_scan_r11 import pykrx_verified_day, openapi_verified_day, selected_provider, SourcePending

OUT=Path('output/r10-forward')
BASE_HASHES={
 'cohort_ohlcv.csv':'1b0ac4220a7243c034beabb5ff39fd6b1c8640cf38e85f45612394ca1dbe568c',
 'cohort_manifest.csv':'b8ad63ecf0eb226cb1d39ded1d4c526f63421bd22cb4cdb3271c7bc8aea8c97e',
 'calendar.json':'86931e03d6fff4ee6b11ad082f67c71c44b7a696b4d6f5829cca2147b1605340',
 'index_ohlc.csv':'f0903d028fe5cef83c81278a47de998241433b5785331f738843a31f2ecc0328'}
KST=ZoneInfo('Asia/Seoul')
FIELDS={'시가':'open','고가':'high','저가':'low','종가':'close'}
def require(ok,msg):
    if not ok: raise ValueError(msg)
def check_file(p,h):
    require(sha(p.read_bytes())==h,'HASH_MISMATCH_'+p.name)
def read(p):
    return pd.read_csv(p,dtype={'code':str},float_precision='round_trip')
def now(): return datetime.now(KST)
def main():
    OUT.mkdir(parents=True,exist_ok=True)
    audit={'status':'STARTED','writes_to_db':0,'frozen_start':START}
    def record(): (OUT/'audit.json').write_text(json.dumps(audit,indent=2))
    record()
    try:
        target=date.fromisoformat(os.environ['ASOF'])
        today=now()
        require(target>=date.fromisoformat(START) and target<=today.date(),'INVALID_TARGET')
        require(target<today.date() or today.time()>=time(15,40),'EOD_NOT_READY')
        last_target=target.isoformat()
        prior_id=os.getenv('PRIOR_RUN','').strip()
        audit.update(asof=last_target,prior_run=prior_id,run_id=os.getenv('GITHUB_RUN_ID','local'))
        core_hash=sha(Path(__file__).with_name('BLUE_wave_r10_forward.py').read_bytes())
        require(core_hash=='9a3fb2bf11874ca7d6863230e07b41d4f6d8e7987ebdfc5b05d14f90cf3287c9','FROZEN_CORE_CHANGED')
        audit['core_sha256']=core_hash
        base_dir=OUT/'base';base_dir.mkdir(exist_ok=True)
        if prior_id:
            p=Path('input/prior');old=json.loads((p/'audit.json').read_text())
            require(old['status']=='COMPUTED_RESEARCH_ONLY' and old['run_id']==prior_id and old['core_sha256']==core_hash,'INVALID_PRIOR_AUDIT')
            for name,h in old['file_sha256'].items():check_file(p/name,h)
            require(old['asof']<last_target,'TARGET_NOT_AFTER_PRIOR')
            for name in BASE_HASHES:shutil.copyfile(p/'base'/name,base_dir/name)
            ext=read(p/'extension.csv');iex=read(p/'index_extension.csv');ledger=read(p/'ledger.csv');cov=read(p/'coverage.csv')
            old_out=read(p/'outcomes.csv');last=old['asof']
        else:
            for name in BASE_HASHES:
                src=Path('input/index' if name in ('calendar.json','index_ohlc.csv') else 'input/cohort')/name
                shutil.copyfile(src,base_dir/name)
            ext=pd.DataFrame(columns=COLS);iex=pd.DataFrame(columns=['market','date','open','high','low','close'])
            ledger=pd.DataFrame(columns=SIGNAL_COLS);cov=pd.DataFrame();old_out=None;last=BASE
        for name,h in BASE_HASHES.items():check_file(base_dir/name,h)
        manifest=read(base_dir/'cohort_manifest.csv')
        codes=set(manifest.loc[manifest.status.eq('SELECTED'),'code'])
        require(len(codes)==550,'COHORT_CHANGED')
        base=canonical(read(base_dir/'cohort_ohlcv.csv'))
        require(len(base)==374255 and set(base.code)==codes and base.date.max()==BASE,'BASE_CHANGED')
        basecal=json.loads((base_dir/'calendar.json').read_text())
        ix0=read(base_dir/'index_ohlc.csv')
        require(len(basecal)==709 and basecal[-1]=='2026-11-30','BASE_CALENDAR_CHANGED')
        require((target-date.fromisoformat(last)).days<=45,'BACKFILL_TOO_LARGE')
        from pykrx import stock
        start=(pd.Timestamp(last)+pd.Timedelta(days=1)).strftime('%Y%m%d');end=target.strftime('%Y%m%d')
        frames=[];calendars=[]
        for market,ticker in [('KOSPI','1001'),('KOSDAQ','2001')]:
            with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
                x=stock.get_index_ohlcv(start,end,ticker)
            require(isinstance(x,pd.DataFrame) and set(FIELDS)<=set(x.columns),'INDEX_SCHEMA')
            x=x[list(FIELDS)].rename(columns=FIELDS)
            x.insert(0,'date',pd.to_datetime(x.index).strftime('%Y-%m-%d'))
            x.insert(0,'market',market);x=x.reset_index(drop=True)
            ds=x.date.tolist()
            require(ds==sorted(set(ds)) and ds and ds[-1]==last_target and all(last<t<=last_target for t in ds),'INDEX_DATE_RANGE')
            require(np.isfinite(x[list(FIELDS.values())]).all().all() and (x[list(FIELDS.values())]>0).all().all(),'INDEX_VALUES')
            require((x.high>=x[['open','low','close']].max(axis=1)).all() and (x.low<=x[['open','high','close']].min(axis=1)).all(),'INDEX_OHLC')
            frames.append(x);calendars.append(ds)
        require(calendars[0]==calendars[1],'INDEX_CALENDAR_CONFLICT')
        newix=pd.concat(frames,ignore_index=True);newdays=calendars[0]
        if '2026-11-30' in newdays:
            old=ix0[ix0.date.eq('2026-11-30')].sort_values('market').reset_index(drop=True)
            new=newix[newix.date.eq('2026-11-30')].sort_values('market').reset_index(drop=True)
            pd.testing.assert_frame_equal(old,new,check_dtype=False)
        key=os.getenv('KRX_AUTH_KEY','').strip()
        account=bool((os.getenv('KRX_DATA_ID') or os.getenv('KRX_ID')) and (os.getenv('KRX_DATA_PW') or os.getenv('KRX_PW')))
        provider=selected_provider('auto',key,account)
        additions=[];source=[]
        for day in newdays:
            try:
                raw=pykrx_verified_day(date.fromisoformat(day)) if provider=='pykrx' else openapi_verified_day(date.fromisoformat(day),key)
                used=provider
            except SourcePending:
                if provider!='pykrx' or not key:raise
                raw=openapi_verified_day(date.fromisoformat(day),key);used='openapi_exact_fallback'
            z=canonical(normalise(raw))
            require(set(z.date)=={day} and len(z)>=1700,'INCOMPLETE_EOD')
            additions.append(z[z.code.isin(codes)])
            source.append({'day':day,'provider':used,'market_rows':len(z),'cohort_rows':len(additions[-1]),'missing_codes':sorted(codes-set(additions[-1].code))})
        ext=canonical(pd.concat([ext,*additions],ignore_index=True))
        require(ext.date.gt(BASE).all() and set(ext.code)<=codes,'EXTENSION_INVALID')
        iex=pd.concat([iex,newix[newix.date.gt(basecal[-1])]],ignore_index=True)
        ix=pd.concat([ix0,iex],ignore_index=True).sort_values(['market','date']).reset_index(drop=True)
        ix=ix[ix.date.le(last_target)]
        cal=ix[ix.market.eq('KOSPI')].date.tolist()
        require(cal==sorted(set(cal)) and cal==ix[ix.market.eq('KOSDAQ')].date.tolist(),'CALENDAR_CONFLICT')
        require(not ix.duplicated(['market','date']).any() and set(ext.date)<=set(cal),'EXTENSION_CALENDAR')
        d=canonical(pd.concat([base,ext],ignore_index=True))
        fresh,newcov=scan(d,cal,ix,max(START,newdays[0]),last_target)
        issue=now()
        fresh['issued_at']=issue.isoformat(timespec='seconds')
        fresh['capture']=np.where(fresh.day.eq(issue.date().isoformat()) & (issue.time()>=time(15,40)), 'SAME_DAY_EOD','REPLAY')
        newcov['issued_at']=issue.isoformat(timespec='seconds')
        newcov['capture']=np.where(newcov.day.eq(issue.date().isoformat()) & (issue.time()>=time(15,40)), 'SAME_DAY_EOD','REPLAY')
        ledger=pd.concat([ledger,fresh],ignore_index=True)
        cov=pd.concat([cov,newcov],ignore_index=True)
        require(not ledger.duplicated(['code','day']).any() and not cov.day.duplicated().any(),'DUPLICATE_LEDGER')
        require(set(cov.day)==set(t for t in cal if t>=START),'COVERAGE_GAP')
        require(int(cov.contacts.sum())==len(ledger),'LEDGER_COVERAGE_MISMATCH')
        o=outcomes(d,cal,ledger)
        if old_out is not None:
            settled=old_out[old_out.status.ne('PENDING')]
            comp=settled.merge(o,on=['code','day','h'],suffixes=('_old','_new'),validate='one_to_one')
            require(len(comp)==len(settled),'MISSING_SETTLED_OUTCOME')
            for k in ['status','risk','success']:
                require((comp[k+'_old'].eq(comp[k+'_new'])|(comp[k+'_old'].isna()&comp[k+'_new'].isna())).all(),'SETTLED_CHANGED_'+k)
            for k in ['ret','peak','low']:
                require(np.allclose(pd.to_numeric(comp[k+'_old']),pd.to_numeric(comp[k+'_new']),equal_nan=True,rtol=1e-12,atol=1e-12),'SETTLED_CHANGED_'+k)
        for name,df in [('extension',ext),('index_extension',iex),('ledger',ledger),('coverage',cov),('outcomes',o)]:
            df.to_csv(OUT/(name+'.csv'),index=False)
        matched=[];offsets=[];pos={t:i for i,t in enumerate(cal)}
        for label in ['SAME_DAY_EOD','REPLAY']:
            sub=o[o.capture.eq(label)]
            summary(sub).to_csv(OUT/('summary_'+label.lower()+'.csv'),index=False)
            k=sub[sub.status.eq('MATURE') & sub.rhythm.ne('UNKNOWN') & sub.market_warn.eq(True)]
            for (h,day,market),g in k.groupby(['h','day','market']):
                a=g[g.rhythm.eq('FAST')];b=g[g.rhythm.eq('OTHER')]
                if len(a) and len(b):
                    matched.append(dict(capture=label,h=h,day=day,market=market,fast_n=len(a),other_n=len(b),ret_diff=a.ret.mean()-b.ret.mean(),risk_diff=a.risk.eq(True).mean()-b.risk.eq(True).mean(),success_diff=a.success.eq(True).mean()-b.success.eq(True).mean()))
            for h in (5,10,20):
                t=sub[sub.h.eq(h)]
                for off in range(h):
                    q=t[t.day.map(pos).mod(h).eq(off)]
                    for row in summary(q).query('h == @h').to_dict('records'):
                        offsets.append(dict(capture=label,offset=off,**row))
        pd.DataFrame(matched,columns=['capture','h','day','market','fast_n','other_n','ret_diff','risk_diff','success_diff']).to_csv(OUT/'matched.csv',index=False)
        pd.DataFrame(offsets).to_csv(OUT/'offsets.csv',index=False)
        audit.update(status='COMPUTED_RESEARCH_ONLY',cohort=len(codes),new_days=newdays,source=source,signals=len(ledger),same_day=int(ledger.capture.eq('SAME_DAY_EOD').sum()),replay=int(ledger.capture.eq('REPLAY').sum()),file_sha256={str(p.relative_to(OUT)):sha(p.read_bytes()) for p in OUT.rglob('*') if p.is_file() and p.name!='audit.json'},limits=['unadjusted same-source data, independent corporate actions and fill/cost checks pending','missing and 40 percent gap outcomes censored; no trading/DB writes','same-day timestamp is capture evidence, not independent provider certification'])
        record()
        print(json.dumps({k:audit[k] for k in ['status','asof','cohort','signals','same_day','replay']}))
    except Exception as e:
        audit.update(status='FAILED',error_type=type(e).__name__);record();raise

if __name__=='__main__':main()
