import unittest
from datetime import date,timedelta
from pattern_performance_audited import analyze,recent_source
from pattern_performance_web_snapshot import convert
from pattern_performance_weekly import build

def fixture():
    days=[(date(2026,10,1)+timedelta(days=i)).isoformat() for i in range(30)]
    bars=[];signals=[]
    for i,d in enumerate(days):
        for j in range(10):
            code=f'{j+1:06d}';c=1000+i*10+j
            bars.append(dict(day=d,code=code,open=c-4,high=c+5,low=c-5,close=c,amount=1000000000))
            signals.append(dict(day=d,code=code,names=['ENV20_LOWER_TOUCH']))
    source=dict(format='BLUE_TURSO_EXIT_SOURCE_V1',audits_readback_verified=True,asof_day=days[-1],research_audited_days=len(days),research_audited_dates=days,research_excluded_days=[],eod_days=[dict(day=d,expected=1700,actual=1700) for d in days],signals=signals,bars=bars)
    return days,source,convert(analyze(recent_source(source,28)))

class TestWeekly(unittest.TestCase):
    def test_exact_mature_five(self):
        days,source,snapshot=fixture()
        out=build(source,snapshot)
        self.assertEqual(out['signal_days'],days[-8:-3])
        self.assertEqual(out['status'],'READY')
        r=next(r for r in out['rows'] if r['pattern']=='ENV20_LOWER_TOUCH')
        self.assertEqual((r['n'],r['wins'],r['dates'],r['stocks'],r['tier']),(50,50,5,10,'SHORT_RECOMMENDATION'))
        self.assertEqual([x['n'] for x in r['daily']],[10]*5)
        self.assertTrue(all('AMOUNT_' not in x['pattern'] for x in out['rows']))
    def test_missing_audit_no_fallback(self):
        days,source,snapshot=fixture()
        source['research_audited_dates']=[d for d in days if d!=days[-5]]
        out=build(source,snapshot)
        self.assertEqual(out['status'],'INSUFFICIENT_COVERAGE')
        self.assertFalse(out['rows'])
    def test_no_future_and_watch(self):
        days,source,snapshot=fixture()
        source['signals']=[s for s in source['signals'] if s['day'] not in days[-8:-3] or s['code'] in ('000001','000002')]
        r=next(r for r in build(source,snapshot)['rows'] if r['pattern']=='ENV20_LOWER_TOUCH')
        self.assertEqual((r['n'],r['tier']),(10,'WATCH'))
    def test_independent_of_28_day_recommendations(self):
        days,source,snapshot=fixture()
        snapshot['recommendations']=[]
        out=build(source,snapshot)
        self.assertTrue(any(r['pattern']=='ENV20_LOWER_TOUCH' and r['tier']=='SHORT_RECOMMENDATION' for r in out['rows']))
    def test_asof_mismatch(self):
        days,source,snapshot=fixture()
        snapshot['asof']=days[-2]
        with self.assertRaisesRegex(ValueError,'WEEKLY_SOURCE_CONFLICT'):build(source,snapshot)

if __name__=='__main__':unittest.main()
