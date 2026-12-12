"""Explicit G150 recovery: reuse archived audited EOD and frozen G82 history.
Only the separate W03 table may be inserted, after preflight for every date.
"""
import os, sys
from pathlib import Path
from datetime import date, datetime, timezone
from g82_watermelon_batch import cache_years, run, sessions, ensure_eod_request

def main():
    mode=os.environ['MODE']
    if mode not in ('dry_run','apply') or (mode=='apply' and os.environ.get('CONFIRM_WRITE')!='blue-w03-snapshot-apply'):
        raise ValueError('G150_WRITE_NOT_AUTHORIZED')
    values=os.environ['TRADE_DAYS'].split(',')
    days=[date.fromisoformat(x.strip()) for x in values]
    if not 1<=len(days)<=5 or len(set(days))!=len(days) or any(d.year!=2026 for d in days):
        raise ValueError('G150_RECOVERY_DATE_SCOPE')
    for day in days:
        ensure_eod_request(day,datetime.now(timezone.utc))
        sessions('single',day)
    root=Path('output/w03-recovery');cache=root/'year-cache'
    cache_years(range(2024,2027),cache)
    commands=[]
    for day in sorted(days):
        d=day.isoformat();folder=root/d;folder.mkdir(parents=True,exist_ok=True)
        eod=folder/'eod';out=folder/'snapshot.json'
        # Missing audited EOD stops; no fallback importer and no old-table writes.
        run(['node','tools/turso/g82-stored-eod.mjs',d,str(eod)])
        run([sys.executable,'scripts/market_scan_r11.py','--date',d,'--years','2024,2025,2026','--local-data-dir',str(cache),'--reuse-target-eod-dir',str(eod),'--daily-provider','auto','--watermelon-only-out',str(out)])
        cmd=['node','--experimental-strip-types','tools/turso/watermelon-research-import.mjs','--w03-only','--file='+str(out),'--w03-file='+str(folder/'w03-input.json')]
        run(cmd+['--mode=dry_run'])
        commands.append(cmd)
    if mode=='apply':
        for cmd in commands: run(cmd+['--mode=apply'])
    print('G150_RECOVERY_COMPLETE',mode,','.join(x.isoformat() for x in days),flush=True)

if __name__=='__main__': main()
