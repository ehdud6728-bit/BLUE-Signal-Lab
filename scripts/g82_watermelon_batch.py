"""Bounded G79 replay. Preserve the exact original per-day scanner and writers.
Only authenticated runners can read/write the audited EOD ledger.
"""
import argparse, hashlib, json, subprocess, sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import requests
from marcap_history_recovery import read_pinned_year, ARCHIVE
from market_scan_r11 import ensure_eod_request

KST=timezone(timedelta(hours=9))
def sessions(scope,end):
    import exchange_calendars as xc
    import pandas as pd
    cal=xc.get_calendar('XKRX')
    start=end.replace(day=1) if scope=='month' else end-timedelta(days=150)
    dates=[x.date() for x in cal.sessions_in_range(pd.Timestamp(start),pd.Timestamp(end))]
    if scope=='single':
        if end not in dates: raise ValueError('G82_NOT_CALENDAR_SESSION')
        dates=[end]
    elif scope=='last60':
        dates=dates[-60:]
        if len(dates)!=60: raise ValueError('G82_CALENDAR_INCOMPLETE')
    if not dates or any(d.year<2026 for d in dates): raise ValueError('G82_DATE_SCOPE')
    print('G82_CALENDAR_REFERENCE',xc.__version__,','.join(x.isoformat() for x in dates),flush=True)
    return dates

def run(cmd, allowed=(0,)):
    r=subprocess.run(cmd,check=False)
    if r.returncode not in allowed: raise RuntimeError('G82_STEP_FAILED:'+str(r.returncode)+':'+str(cmd[1]))
    return r.returncode

def cache_years(years,root):
    root.mkdir(parents=True,exist_ok=True)
    for y in years:
        p=root/f'marcap-{y}.parquet'
        blob=read_pinned_year(y,requests)
        h=hashlib.sha256(blob).hexdigest()
        if h!=ARCHIVE[y][2]: raise ValueError('G82_FROZEN_SOURCE_HASH_CHANGED:'+str(y))
        p.write_bytes(blob)
        print('G82_YEAR_CACHE',y,h,flush=True)

def process_day(day,root,cache,mode,provided=None):
    day=day.isoformat()
    folder=root/day;folder.mkdir(parents=True,exist_ok=True)
    eod=Path(provided) if provided else folder/'eod'
    if provided is None:
        rc=run(['node','tools/turso/g82-stored-eod.mjs',day,str(eod)],allowed=(0,3))
        if rc==3:
            run([sys.executable,'scripts/turso_verified_eod_range.py','--start',day,'--end',day,'--provider','auto','--out',str(eod)])
            run(['node','tools/turso/eod-range-import.mjs','--mode=dry_run','--input-dir='+str(eod)])
            if mode!='apply': raise RuntimeError('G82_EOD_NOT_STORED_DRY_RUN')
            run(['node','tools/turso/eod-range-import.mjs','--mode=apply','--input-dir='+str(eod)])
    years=','.join(str(y) for y in range(2024,int(day[:4])+1))
    out=folder/'snapshot.json'
    run([sys.executable,'scripts/market_scan_r11.py','--date',day,'--years',years,'--local-data-dir',str(cache),'--reuse-target-eod-dir',str(eod),'--daily-provider','auto','--watermelon-only-out',str(out)])
    run(['node','--experimental-strip-types','tools/turso/watermelon-research-import.mjs','--mode='+mode,'--file='+str(out),'--w03-file='+str(folder/'w03-input.json')])
    p=json.loads(out.read_text());a=p['audit']
    overlay=json.loads((folder/'overlay.json').read_text())
    excluded=a['observed']-a['eligible']
    return dict(day=day,status='STORED_VERIFIED' if mode=='apply' else 'DRY_RUN_VERIFIED',observed=a['observed'],eligible=a['eligible'],excluded=excluded,candidates=a['count'],candidate_codes=[x['code'] for x in p['items']],overlay_rows=len(overlay['rows']),source_day_sha256=a['source_day_sha256'])

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--scope',choices=['single','month','last60'],required=True)
    p.add_argument('--end',required=True)
    p.add_argument('--mode',choices=['dry_run','apply'],required=True)
    p.add_argument('--out',required=True)
    p.add_argument('--verified-eod-dir')
    a=p.parse_args();end=date.fromisoformat(a.end)
    ensure_eod_request(end,datetime.now(timezone.utc))
    if a.verified_eod_dir and a.scope!='single': raise ValueError('G82_PROVIDED_EOD_SINGLE_ONLY')
    dates=sessions(a.scope,end)
    root=Path(a.out);root.mkdir(parents=True,exist_ok=True)
    cache=Path('output/g82_year_cache')
    cache_years(range(2024,end.year+1),cache)
    results=[]
    for d in dates:
        try: row=process_day(d,root,cache,a.mode,a.verified_eod_dir)
        except Exception as exc: row=dict(day=d.isoformat(),status='FAILED',reason=str(exc) if isinstance(exc,RuntimeError) else type(exc).__name__)
        results.append(row)
        summary=dict(scope=a.scope,end=a.end,mode=a.mode,expected=len(dates),completed=len([r for r in results if r['status']!='FAILED']),results=results,calendar_basis='XKRX_REFERENCE_PLUS_EXACT_KRX_EOD_PROOF')
        (root/'SUMMARY.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
        print('G82_DAY_RESULT',json.dumps(row,ensure_ascii=False),flush=True)
    if any(r['status']=='FAILED' for r in results): raise SystemExit('G82_PARTIAL_OR_FAILED')
if __name__=='__main__': main()
