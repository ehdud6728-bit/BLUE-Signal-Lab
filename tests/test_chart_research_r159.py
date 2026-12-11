"""R159 unit checks; offline only. These never call KIS or mutate D1."""
import sys, unittest, math, json, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'))
import numpy as np
import pandas as pd
from market_scan import normalise, enrich
from chart_research_r10 import _feature_matrix, backtest, chart_rows, _case_examples
from market_scan_r08_diagnostics import ma_event_diagnostics
from csv_to_d1 import pattern_highlights


def sample(count=300, final=150):
    dates=pd.bdate_range('2025-01-02',periods=count)
    close=np.full(count,100.,dtype=float)
    close[-1]=final
    return pd.DataFrame({'Date':dates,'Code':['005930']*count,
        'Open':[x*.995 for x in close], 'High':[x*1.02 for x in close],
        'Low':[x*.98 for x in close],'Close':close,
        'Volume':[1000000]*count,'Amount':[100000000]*count,'Market':['KOSPI']*count})

class R159(unittest.TestCase):
    def test_cross_and_up_transition_use_both_dates(self):
        s=normalise(sample())
        d=enrich(s)
        actual=ma_event_diagnostics(d)
        self.assertTrue(actual['ma_to_up'])
        self.assertTrue(actual['ma50_cross'])
        self.assertTrue(actual['ma60_cross'])
        self.assertTrue(actual['ma112_cross'])
        self.assertTrue(actual['ma224_cross'])
        self.assertFalse(actual['ma_down'])
        features,anchors=_feature_matrix(d)
        for key in ('MA_TO_UP','MA112_CROSS','MA224_CROSS'):
            self.assertIn(key,anchors)
            self.assertTrue(features[key][-1],key)
            self.assertFalse(features[key][-2],key)

    def test_case_dates_and_matured_outcomes(self):
        s=normalise(sample(final=115))
        ix=np.array([250,260,280,299],dtype=np.int64)
        rows=_case_examples(s,ix,10)
        self.assertEqual(len(rows),3)
        self.assertEqual(rows[0]['signal_day'],str(s.date.iloc[250].date()))
        self.assertEqual(rows[0]['entry_day'],str(s.date.iloc[251].date()))
        self.assertEqual(rows[0]['exit_day'],str(s.date.iloc[260].date()))
        self.assertTrue(all(x['exit_day']<=str(s.date.iloc[-1].date()) for x in rows))

    def test_chart_data_has_ma112_and_ma224(self):
        s=normalise(sample())
        chart=chart_rows(s,str(s.date.iloc[-1].date()))
        self.assertGreater(chart['bars'][-1]['ma112'],0)
        self.assertGreater(chart['bars'][-1]['ma224'],0)

    def test_price_lines_match_independent_population_std_and_sma(self):
        from statistics import mean, pstdev
        raw=sample(300);raw['Close']=np.arange(100,400,dtype=float)
        raw['Open']=raw.Close;raw['High']=raw.Close;raw['Low']=raw.Close
        s=normalise(raw);day=str(s.date.iloc[-1].date())
        bar=chart_rows(s,day)['bars'][-1];c=list(s.close)
        for n in (20,30,40):
            window=c[-26-n:-26]
            self.assertAlmostEqual(bar[f'bb{n}'],round(mean(window)+2*pstdev(window),2),places=2)
            self.assertAlmostEqual(bar[f'bb{n}Lower'],round(mean(window)-2*pstdev(window),2),places=2)
        for n in (50,60):
            self.assertAlmostEqual(bar[f'ma{n}'],mean(c[-n:]),places=2)
        self.assertFalse(ma_event_diagnostics(enrich(s))['ma50_cross'])
        self.assertFalse(ma_event_diagnostics(enrich(s))['ma60_cross'])
        # Full and truncated as-of values must agree; do not use future candles.
        asof=str(s.date.iloc[-2].date())
        self.assertEqual(chart_rows(s,asof),chart_rows(s.iloc[:-1],asof))

    def test_pattern_highlights_from_three_real_cases(self):
        with tempfile.TemporaryDirectory() as t:
            folder=Path(t)
            setups=[{'label':'high but tiny','horizons':{'10':{'n':4,'up_pct':100,'mean_return_pct':8,'median_return_pct':7}}},
                    {'label':'qualified','horizons':{'10':{'n':10,'up_pct':70,'mean_return_pct':3,'median_return_pct':2}}}]
            (folder/'chart_snapshots.jsonl').write_text(json.dumps({'code':'005930','day':'2026-11-11','stats':{'setups':setups}})+'\n',encoding='utf-8')
            val=pattern_highlights(folder)
            self.assertEqual(val[('005930','2026-11-11')]['r159_pattern_up_10d'],100)
            self.assertEqual(val[('005930','2026-11-11')]['r159_pattern_n_10d'],4)
            setups.pop()
            (folder/'chart_snapshots.jsonl').write_text(json.dumps({'code':'005930','day':'2026-11-11','stats':{'setups':setups}})+'\n',encoding='utf-8')
            self.assertEqual(pattern_highlights(folder)[('005930','2026-11-11')]['r159_pattern_n_10d'],4)
            # Two cases remain below the verified analysis floor even when the user opts into 3.
            setups[:]=[{'label':'too few','horizons':{'10':{'n':2,'up_pct':100}}}]
            (folder/'chart_snapshots.jsonl').write_text(json.dumps({'code':'005930','day':'2026-11-11','stats':{'setups':setups}})+'\n',encoding='utf-8')
            self.assertEqual(pattern_highlights(folder),{})

    def test_provisional_outcomes_exclude_today_even_when_signal_is_active(self):
        from unittest.mock import patch
        s=normalise(sample(count=300,final=115))
        day=str(s.date.iloc[-1].date())
        ref=str(s.date.iloc[-2].date())
        features,anchors=_feature_matrix(enrich(s))
        for values in features.values():
            values[:]=False
        features['RSI_GC'][[249,259,269,279,289,299]]=True
        with patch('chart_research_r10._feature_matrix',return_value=(features,anchors)):
            confirmed=backtest(s,day)
            provisional=backtest(s,day,outcome_cutoff=ref)
        h=provisional['setups'][0]['horizons']['10']
        self.assertEqual(confirmed['setups'][0]['horizons']['10']['n'],5)
        self.assertEqual(h['n'],4)
        self.assertEqual(provisional['history_end'],ref)
        self.assertTrue(all(x['exit_day']<=ref for x in h['cases']))

    def test_asof_no_lookahead(self):
        s=normalise(sample())
        asof=str(s.date.iloc[-2].date())
        full=backtest(s,asof)
        cut=backtest(s.iloc[:-1],asof)
        self.assertEqual(full,cut)


    def test_g127_ema224_uses_full_history_and_preserves_sma(self):
        raw=sample(520)
        raw['Close']=np.arange(100,620,dtype=float)
        raw['Open']=raw.Close;raw['High']=raw.Close+1;raw['Low']=raw.Close-1
        h=normalise(raw);day=str(h.date.iloc[-1].date())
        bars=chart_rows(h,day)['bars']
        self.assertEqual(len(bars),180)
        expected=float(h.close.iloc[0])
        for c in h.close.iloc[1:]:
            expected+=(2/225)*(float(c)-expected)
        self.assertAlmostEqual(bars[-1]['ema224_v1'][0],expected,places=9)
        self.assertEqual(bars[-1]['ema224_v1'][1],520)
        self.assertAlmostEqual(bars[-1]['ma224'],float(h.close.iloc[-224:].mean()),places=2)
        self.assertNotAlmostEqual(expected,float(h.close.tail(180).ewm(span=224,adjust=False).mean().iloc[-1]),places=3)
        cut=h.iloc[:-1];asof=str(cut.date.iloc[-1].date())
        self.assertEqual(chart_rows(h,asof),chart_rows(cut,asof))
        short=h.iloc[:223]
        self.assertNotIn('ema224_v1',chart_rows(short,str(short.date.iloc[-1].date()))['bars'][-1])
        # A large open jump invalidates old seed continuity.
        jumped=h.copy()
        jumped.loc[jumped.index[-2],['open','high','low','close']]*=2
        self.assertNotIn('ema224_v1',chart_rows(jumped,day)['bars'][-1])

if __name__=='__main__':unittest.main()
