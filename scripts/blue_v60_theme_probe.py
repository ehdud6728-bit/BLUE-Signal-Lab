"""Bounded dated KRX theme constituent availability audit; never assert historical membership."""
from pathlib import Path
import json,hashlib,sys
from research_dated_classification import collect_theme_members
DAYS=['2025-01-06','2026-10-21','2026-12-29']
def test():
    class Fake:
        def get_index_ticker_list(self,date,market):return ['1234']
        def get_index_ticker_name(self,code):return 'test'
        def get_index_portfolio_deposit_file(self,code,date,alternative):return ['000001']
    p=collect_theme_members(Fake(),lambda _:None,days=DAYS)
    assert len(p['groups'])==3 and all(g['status']=='REQUESTED_DATE_MEMBERS_UNVERIFIED' for g in p['groups'])
    print('V60_THEME_TEST_PASS')
if __name__=='__main__':
    if '--test' in sys.argv:test()
    else:
        from pykrx import stock
        p=collect_theme_members(stock,days=DAYS)
        out=Path('output/v60-theme-probe.json');out.parent.mkdir(exist_ok=True)
        out.write_text(json.dumps(p,ensure_ascii=False,allow_nan=False))
        print('V60_THEME',p['coverage'],hashlib.sha256(out.read_bytes()).hexdigest())
