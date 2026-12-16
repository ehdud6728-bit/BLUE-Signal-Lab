import unittest, copy, json
from pathlib import Path
from tempfile import TemporaryDirectory
from datetime import date,timedelta
from pattern_performance_audited import analyze,recent_source
from pattern_performance_web_snapshot import convert
from pattern_performance_short_cases import build, capture_snapshot
class TestCases(unittest.TestCase):
    def test_exact_members_and_endpoint_only_cases(self):
        days=[(date(2026,9,1)+timedelta(days=i)).isoformat() for i in range(50)]
        codes=[f"{i:06d}" for i in range(1,11)]
        signal_days=[days[i] for i in (24,25,26,28,29)]
        src={"format":"BLUE_TURSO_EXIT_SOURCE_V1","audits_readback_verified":True,"asof_day":days[-1],
             "eod_days":[dict(day=d,expected=1700,actual=1700) for d in days],"research_audited_dates":signal_days,
             "research_audited_days":len(signal_days),"research_excluded_days":[],
             "signals":[dict(day=d,code=c,names=["ENV20_LOWER_TOUCH"],stock_name_at_signal=c) for d in signal_days for c in codes],
             "bars":[dict(day=d,code=c,market="KOSPI",open=98+i,high=103+i,low=96+i,close=100+i,amount=100)
                     for i,d in enumerate(days) for c in codes if not(i==27 and c==codes[0])]}
        snap=convert(analyze(recent_source(src,28)))
        result=build(src,snap)
        g=next(x for x in result["groups"] if x["group"]=="candle_rankings" and x["pattern"]=="ENV20_LOWER_TOUCH|BULL" and x["horizon"]==3)
        self.assertEqual(len(g["rows"]),49) # missing endpoint at d24+3, not other horizons
        missing=next(x for x in g["rows"] if x["day"]==days[26] and x["code"]==codes[0])
        self.assertIsNone(missing["path"]);self.assertEqual(missing["end_day"],days[29]);self.assertEqual(missing["end_close"],129)
        self.assertTrue(any(x["group"]=="rankings" for x in result["groups"]))
        bad=copy.deepcopy(snap);bad["rows"]["ENV20_LOWER_TOUCH"][0][1]+=1
        with self.assertRaisesRegex(ValueError,"CASE_SNAPSHOT_PARITY"):build(src,bad)
    def test_capture_archive_identity(self):
        with TemporaryDirectory() as tmp:
            old=Path(tmp)/"accepted.json"; new=Path(tmp)/"candidate.json"
            old.write_text('{"asof":"2026-12-14","rows":[1]}\n')
            new.write_text('{"asof":"2026-12-14","rows":[2]}\n')
            self.assertEqual(capture_snapshot(new,old),old.read_bytes())
            self.assertEqual(capture_snapshot(new),new.read_bytes())
            new.write_text('{"asof":"2026-12-15","rows":[3]}\n')
            self.assertEqual(capture_snapshot(new,old),new.read_bytes())
            new.write_text('{"asof":"2026-12-13","rows":[4]}\n')
            with self.assertRaisesRegex(ValueError,"CASE_STALE_CANDIDATE"):
                capture_snapshot(new,old)
    def test_60_session_source_preserves_28_session_turnover_context(self):
        days=[(date(2026,7,1)+timedelta(days=i)).isoformat() for i in range(75)]
        codes=[f"{i:06d}" for i in range(1,11)]
        signal_days=days[-28:-23]
        src={"format":"BLUE_TURSO_EXIT_SOURCE_V1","audits_readback_verified":True,"asof_day":days[-1],
             "eod_days":[dict(day=d,expected=1700,actual=1700) for d in days],"research_audited_dates":signal_days,
             "research_audited_days":len(signal_days),"research_excluded_days":[],
             "signals":[dict(day=d,code=c,names=["ENV20_LOWER_TOUCH"],stock_name_at_signal=c) for d in signal_days for c in codes],
             "bars":[dict(day=d,code=c,market="KOSPI",open=98+i,high=103+i,low=96+i,close=100+i,amount=1000 if d not in signal_days else 100)
                     for i,d in enumerate(days) for c in codes]}
        snap=convert(analyze(recent_source(src,28)))
        subset=set(days[-60:])
        sixty={**src,"eod_days":[x for x in src["eod_days"] if x["day"] in subset],"bars":[x for x in src["bars"] if x["day"] in subset]}
        self.assertEqual(build(sixty,snap),build(src,snap))
        self.assertTrue(any(x["group"]=="turnover_rankings" and "AMOUNT_20" in x["pattern"] for x in build(sixty,snap)["groups"]))
if __name__=="__main__":unittest.main()
