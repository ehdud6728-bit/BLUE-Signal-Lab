import unittest,copy
from datetime import date,timedelta
from pattern_performance_doji_lower_wick import analyze,doji_bin,BINS,reconcile_calendar
def fixture():
    days=[(date(2026,7,1)+timedelta(days=i)).isoformat() for i in range(60)]
    bars=[];signals=[]
    for j,d in enumerate(days):
        for i,w in enumerate((20,30,50,70,90),1):
            c=f"{i:06d}";v=1000+j
            b=dict(day=d,code=c,market="KOSPI",open=v,close=v,low=v-w,high=v+100-w,amount=100)
            bars.append(b)
            if j in (25,35,45,58): signals.append(dict(day=d,code=c,names=["ENV20_LOWER_TOUCH"]))
    return dict(format="BLUE_TURSO_EXIT_SOURCE_V1",storage="TURSO",audits_readback_verified=True,asof_day=days[-1],eod_days=[dict(day=d,expected=5,actual=5) for d in days],research_audited_days=len(days),research_audited_dates=days,research_excluded_days=[],bars=bars,signals=signals)
class Test(unittest.TestCase):
    def test_frozen_krx_holiday_reconciliation(self):
        stored=["2026-07-16","2026-07-20"]
        corrected,proof=reconcile_calendar(stored,["2026-07-16","2026-07-17","2026-07-20"])
        self.assertEqual(corrected,stored)
        self.assertEqual(proof["library_removed"],["2026-07-17"])
        corrected,proof=reconcile_calendar(["2026-07-15","2026-07-20"],["2026-07-15","2026-07-20"])
        self.assertEqual(corrected,["2026-07-15","2026-07-16","2026-07-20"])
        self.assertEqual(proof["library_added"],["2026-07-16"])
        with self.assertRaisesRegex(ValueError,"STORED_DATE_CONFLICTS_WITH_CALENDAR"):
            reconcile_calendar(["2026-07-16","2026-07-17","2026-07-20"],["2026-07-16","2026-07-17","2026-07-20"])
    def test_exact_edges(self):
        for w,expect in zip((0,30,50,70,90),BINS):
            self.assertEqual(doji_bin(dict(open=1000,close=1000,low=1000-w,high=1100-w)),expect)
        self.assertIsNone(doji_bin(dict(open=1000,close=1000,high=1000,low=1000)))
        self.assertIsNone(doji_bin(dict(open=1000,close=1011,high=1050,low=950)))
        self.assertEqual(doji_bin(dict(open=1000,close=1010,high=1050,low=950)),"50_70")
    def test_windows_and_returns(self):
        src=fixture();r=analyze(src, [x['day'] for x in src['eod_days']], {'provider':'SYNTHETIC_TEST'});self.assertEqual(r["doji_events"],20)
        w=r["windows"]["3"]["all"];self.assertEqual(w["all"]["n"],15);self.assertEqual(w["coverage"]["pending"],5);self.assertEqual(w["all"]["wins"],15)
        self.assertEqual(w["all"]["full_path_n"],15);self.assertEqual(w["bins"]["GE90"]["n"],3)
        e=r["windows"]["3"]["earlier"];l=r["windows"]["3"]["later"]
        self.assertLess(max(e["signal_days"]),min(l["signal_days"]));self.assertEqual(e["all"]["n"],10);self.assertEqual(l["all"]["n"],5)
        self.assertEqual(r["primary"]["earlier"]["status"],"INSUFFICIENT_SAMPLE")
        self.assertEqual(len(r["windows"]["3"]["recent5_mature"]["signal_days"]),5)
        self.assertEqual(r["windows"]["3"]["forward_since_2026_12_17"]["all"]["n"],0)
    def test_invalid_and_missing(self):
        src=fixture();bad=copy.deepcopy(src);bad["bars"].append(bad["bars"][0])
        with self.assertRaisesRegex(ValueError,"BAR_INVALID"):analyze(bad, [x['day'] for x in bad['eod_days']], {'provider':'SYNTHETIC_TEST'})
        days=[x["day"] for x in src["eod_days"]]
        src["bars"]=[x for x in src["bars"] if not(x["code"]=="000001" and x["day"]==days[26])]
        w=analyze(src, [x['day'] for x in src['eod_days']], {'provider':'SYNTHETIC_TEST'})["windows"]["3"]["all"];self.assertEqual(w["all"]["n"],15);self.assertEqual(w["all"]["full_path_n"],14)
        src["bars"]=[x for x in src["bars"] if not(x["code"]=="000001" and x["day"]==days[28])]
        w=analyze(src, [x['day'] for x in src['eod_days']], {'provider':'SYNTHETIC_TEST'})["windows"]["3"]["all"];self.assertEqual(w["all"]["n"],14);self.assertEqual(w["coverage"]["missing_endpoint"],1)
    def test_calendar_gap_does_not_shift_endpoint_or_use_later_bar(self):
        src=fixture()
        # A real exchange session exists between two stored rows: the exact D+1 is missing.
        orig=[x["day"] for x in src["eod_days"]]
        # Remap fixture dates to alternate calendar days, then insert one absent session.
        mapping={d:(date(2026,1,1)+timedelta(days=2*i)).isoformat() for i,d in enumerate(orig)}
        for key in ("eod_days","bars","signals"):
            for row in src[key]: row["day"]=mapping[row["day"]]
        src["research_audited_dates"]=[mapping[d] for d in orig];src["asof_day"]=mapping[orig[-1]]
        stored=[x["day"] for x in src["eod_days"]]
        missing=(date.fromisoformat(stored[25])+timedelta(days=1)).isoformat()
        cal=sorted(stored+[missing])
        report=analyze(src,cal,{"provider":"SYNTHETIC_TEST"})
        self.assertEqual(report["missing_eod_dates"],[missing])
        self.assertEqual(report["windows"]["1"]["all"]["coverage"]["missing_endpoint"],5)
        self.assertEqual(report["windows"]["1"]["all"]["all"]["n"],15)
        # D+3 endpoint may exist, but the missing intervening session blocks risk-path calculations.
        w=report["windows"]["3"]["all"]
        self.assertEqual(w["all"]["n"],15)
        self.assertEqual(w["all"]["full_path_n"],10)
        with self.assertRaisesRegex(ValueError,"CALENDAR_MISMATCH"):
            analyze(src,cal[1:],{"provider":"SYNTHETIC_TEST"})
if __name__=="__main__":unittest.main()
