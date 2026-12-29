import sys
from pathlib import Path
import unittest
import tempfile,json
from unittest.mock import Mock,patch
import pandas as pd
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from provisional_history import prepare,load_versioned_marcap,saved_reference_upgrade

class HistoryTests(unittest.TestCase):
    def fixture(self,end="2026-11-23"):
        days=pd.bdate_range(end=end,periods=230)
        rows=[(d,"000001","Sample","KOSPI",100,110,90,105,1000,105000) for d in days]
        rows.extend((days[-1],str(i).zfill(6),"Sample","KOSPI",100,110,90,105,1000,105000) for i in range(2,1701))
        return pd.DataFrame(rows,columns=["Date","Code","Name","Market","Open","High","Low","Close","Volume","Amount"])
    def test_reference_and_future_exclusion(self):
        raw=self.fixture()
        future=raw.iloc[:1].copy()
        future["Date"]=pd.Timestamp("2026-11-24")
        def upgrade(base,target,today,provider,key,**kwargs):
            self.assertEqual(base.Date.max(),pd.Timestamp(target))
            self.assertTrue(kwargs["force_exact_day"])
            return base,[str(target)],"mock exact KRX"
        _,meta=prepare(pd.concat([raw,future]),"2026-11-23","openapi","",upgrade)
        self.assertEqual(meta["sessions"],230)
        self.assertFalse(meta["calendar_verified"])
    def test_short_history_rejected(self):
        raw=self.fixture()
        with self.assertRaisesRegex(ValueError,"INSUFFICIENT_PRIOR_HISTORY"):
            prepare(raw[raw.Date.eq(raw.Date.max())],"2026-11-23","openapi","",lambda base,*a,**k:(base,[],"mock"))
    def test_incomplete_reference_rejected(self):
        raw=self.fixture()
        with self.assertRaisesRegex(ValueError,"INCOMPLETE_REFERENCE"):
            prepare(raw[raw.Code.eq("000001")],"2026-11-23","openapi","",lambda base,*a,**k:(base,[],"mock"))
    def test_saved_reference_replaces_target_without_network(self):
        raw=self.fixture()
        reference="2026-11-23"
        verified=raw[raw.Date.eq(reference)].copy()
        verified["Close"]=106
        export=Mock()
        with patch("provisional_history.load_verified_day",return_value=(verified,"KRX_PYKRX_EXACT_DAY_VERIFIED")):
            combined,meta=prepare(raw,reference,"saved","",upgrade=lambda *a,**k:saved_reference_upgrade(*a,export=export,**k))
        self.assertEqual(export.call_args.args[2],[reference])
        self.assertTrue(combined.loc[combined.Date.eq(reference),"Close"].eq(106).all())
        self.assertEqual(meta["reference_source"],"IMMUTABLE_TURSO_KRX_EOD_READBACK_HASH_EQUAL")
        self.assertTrue(raw.loc[raw.Date.eq(reference),"Close"].eq(105).all())
    def test_saved_reference_requires_each_missing_weekday(self):
        raw=self.fixture()
        raw=raw[raw.Date.lt("2026-11-20")]
        exporter=Mock(side_effect=ValueError("PROVISIONAL_SAVED_DAY_MISSING"))
        with self.assertRaisesRegex(ValueError,"PROVISIONAL_SAVED_DAY_MISSING"):
            prepare(raw,"2026-11-23","saved","",upgrade=lambda *a,**k:saved_reference_upgrade(*a,export=exporter,**k))
        self.assertEqual(exporter.call_args.args[2],["2026-11-20","2026-11-23"])
    def test_saved_reference_skips_documented_christmas_but_not_missing_session(self):
        raw=self.fixture(end="2026-12-24")
        self.assertEqual(raw.Date.max(),pd.Timestamp("2026-12-24"))
        exporter=Mock(side_effect=ValueError("PROVISIONAL_SAVED_DAY_MISSING"))
        with self.assertRaisesRegex(ValueError,"PROVISIONAL_SAVED_DAY_MISSING"):
            prepare(raw,"2026-12-28","saved","",upgrade=lambda *a,**k:saved_reference_upgrade(*a,export=exporter,**k))
        self.assertEqual(exporter.call_args.args[2],["2026-12-28"])
        raw=raw[raw.Date.lt("2026-12-24")]
        self.assertEqual(raw.Date.max(),pd.Timestamp("2026-12-23"))
        with self.assertRaisesRegex(ValueError,"PROVISIONAL_SAVED_DAY_MISSING"):
            prepare(raw,"2026-12-28","saved","",upgrade=lambda *a,**k:saved_reference_upgrade(*a,export=exporter,**k))
        self.assertEqual(exporter.call_args.args[2],["2026-12-24","2026-12-28"])

    def test_versioned_raw_cache_hit_integrity_and_revision(self):
        years=[2025,2026]; revision="a"*40
        session=Mock()
        def response(url,timeout):
            self.assertIn("/"+revision+"/",url)
            r=Mock();r.content=url.encode();return r
        session.get.side_effect=response
        def reader(stream):
            return pd.DataFrame({"blob":[stream.read().decode()]})
        with tempfile.TemporaryDirectory() as tmp:
            raw,hashes,state=load_versioned_marcap(years,revision,tmp,session,reader)
            self.assertEqual(state,"MISS")
            self.assertEqual(session.get.call_count,2)
            hit,h2,state=load_versioned_marcap(years,revision,tmp,session,reader)
            self.assertEqual(state,"HIT")
            self.assertEqual(session.get.call_count,2)
            pd.testing.assert_frame_equal(raw,hit)
            self.assertEqual(hashes,h2)
            (Path(tmp)/"marcap-2025.parquet").write_bytes(b"corrupt")
            repaired,h3,state=load_versioned_marcap(years,revision,tmp,session,reader)
            self.assertEqual(state,"MISS")
            self.assertEqual(session.get.call_count,4)
            self.assertEqual(hashes,h3)
            pd.testing.assert_frame_equal(raw,repaired)
            revision="b"*40
            changed,h4,state=load_versioned_marcap(years,revision,tmp,session,reader)
            self.assertEqual(state,"MISS")
            self.assertEqual(session.get.call_count,6)
            self.assertNotEqual(hashes,h4)
            self.assertTrue(changed.blob.str.contains(revision).all())
    def test_failed_download_never_returns_stale_or_partial_cache(self):
        session=Mock()
        def response(url,timeout):
            if "2026" in url:raise RuntimeError("network failure")
            r=Mock();r.content=b"first file";return r
        session.get.side_effect=response
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(RuntimeError,"network failure"):
                load_versioned_marcap([2025,2026],"a"*40,tmp,session,lambda f:pd.DataFrame({"x":[1]}))
            self.assertFalse((Path(tmp)/"manifest.json").exists())
            with self.assertRaisesRegex(ValueError,"INVALID_MARCAP_REVISION"):
                load_versioned_marcap([2025,2026],"master",tmp,session)
if __name__=="__main__":unittest.main()
