import csv
import json
import sys
import tempfile
import unittest
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import research_fvg_kospi100_kis_audit as audit

def make_source():
    codes=[f"{i:06d}" for i in range(107)]
    calendar=[]
    rows=[]
    kis={}
    for i in range(242):
        day=f"2025-{(i//28)+1:02d}-{(i%28)+1:02d}"
        calendar.append({"day":day})
        members=[]
        daily_codes=codes[:100] if i<121 else codes[7:]
        for j,code in enumerate(daily_codes):
            no_trade=(i==0 and j==0)
            member={"code":code,"close":None if no_trade else 1000+i,
                    "volume":0 if no_trade else 10000+i,
                    "price_status":"NO_TRADE" if no_trade else "TRADED"}
            members.append(member)
            kis[(code,day)]={"code":code,"date":day,
                "status":"NO_TRADE" if no_trade else "TRADED",
                "close":"" if no_trade else str(1000+i),
                "volume":"0" if no_trade else str(10000+i)}
        rows.append({"day":day,"members":members})
    source={"schema":"BLUE_FVG_KOSPI100_SOURCE_V2_ANNUAL",
        "source":"KRX_VIA_PYKRX_1_2_9","start":"2025-01-02","end":"2025-12-31",
        "requested_sessions":242,"member_day_rows":24200,"annual_unique_codes":107,
        "calendar":calendar,"rows":rows}
    manifest={"revision":"BLUE_FVG_KOSPI100_2025_KIS_OHLCV_RESEARCH_ONLY",
        "fid_org_adj_prc":"1","price_basis":"ORIGINAL_UNADJUSTED",
        "status":"CAPTURE_COMPLETE_AUDIT_REQUIRED",
        "attempted_code_count":107,"captured_code_count":107,
        "unavailable_code_count":0,"no_history_code_count":0,"api_get_count":107,
        "universe_codes_sha256":"placeholder",
        "universe_source_zip_sha256":audit.EXPECTED_SOURCE_ZIP_SHA256,
        "turso_writes":0,"d1_writes":0,"writes":0,
        "kis_token_issuance_count":0,"orders_placed":0,"csv_sha256":"a"*64}
    return source,kis,manifest,codes

class AuditTests(unittest.TestCase):
    def setUp(self):
        self.source,self.kis,self.manifest,self.codes=make_source()
        audit.EXPECTED_CODES_SHA256=audit.hashlib.sha256(
            json.dumps(self.codes,separators=(",",":")).encode()).hexdigest()
        audit.EXPECTED_ROWS_SHA256=audit.canonical_sha(self.source["rows"])
        audit.EXPECTED_CALENDAR_SHA256=audit.canonical_sha(self.source["calendar"])
        self.manifest["universe_codes_sha256"]=audit.EXPECTED_CODES_SHA256

    def test_exact_close_volume_parity_passes_and_zero_volume_is_separate(self):
        report=audit.audit_data(self.source,self.kis,Counter({"TRADED":24199,"NO_TRADE":1}),self.manifest)
        self.assertEqual(report["status"],"KIS_CLOSE_VOLUME_PARITY_PASS_OHLC_SECOND_SOURCE_UNVERIFIED")
        self.assertEqual(report["parity"]["close_and_volume_exact"],24199)
        self.assertEqual(report["membership"]["no_trade_expected"],1)

    def test_close_mismatch_blocks_parity(self):
        key=next(k for k,v in self.kis.items() if v["status"]=="TRADED")
        self.kis[key]["close"]=str(int(self.kis[key]["close"])+1)
        report=audit.audit_data(self.source,self.kis,Counter({"TRADED":24199,"NO_TRADE":1}),self.manifest)
        self.assertEqual(report["status"],"BLOCKED_KIS_CLOSE_VOLUME_PARITY")
        self.assertEqual(report["parity"]["close_or_volume_mismatch"]["CLOSE"],1)

    def test_missing_traded_kis_bar_blocks_parity(self):
        key=next(k for k,v in self.kis.items() if v["status"]=="TRADED")
        del self.kis[key]
        report=audit.audit_data(self.source,self.kis,Counter({"TRADED":24198,"NO_TRADE":1}),self.manifest)
        self.assertEqual(report["status"],"BLOCKED_KIS_CLOSE_VOLUME_PARITY")
        self.assertEqual(report["parity"]["missing_kis_for_krx_traded"],1)

    def test_partial_capture_is_rejected(self):
        self.manifest["captured_code_count"]=106
        with self.assertRaisesRegex(ValueError,"KIS_CAPTURE_NOT_COMPLETE"):
            audit.audit_data(self.source,self.kis,Counter({"TRADED":24199,"NO_TRADE":1}),self.manifest)

    def test_manifest_write_or_adjustment_mismatch_is_rejected(self):
        self.manifest["fid_org_adj_prc"]="0"
        with self.assertRaisesRegex(ValueError,"KIS_PRICE_BASIS_INVALID"):
            audit.audit_data(self.source,self.kis,Counter({"TRADED":24199,"NO_TRADE":1}),self.manifest)

    def test_kis_csv_validates_ohlc_no_trade_and_fixed_dates(self):
        fields=audit.EXPECTED_FIELDS
        traded={"date":"2025-01-02","code":self.codes[0],"status":"TRADED",
            "open":"1000","high":"1030","low":"990","close":"1010","volume":"1000","amount":"1010000",
            "provider_open":"1000","provider_high":"1030","provider_low":"990","provider_close":"1010"}
        no_trade={"date":"2025-01-03","code":self.codes[0],"status":"NO_TRADE",
            "open":"","high":"","low":"","close":"","volume":"0","amount":"",
            "provider_open":"1000","provider_high":"1030","provider_low":"990","provider_close":"1010"}
        with tempfile.NamedTemporaryFile("w",encoding="utf-8",newline="",delete=False) as f:
            writer=csv.DictWriter(f,fieldnames=fields);writer.writeheader();writer.writerows([traded,no_trade]);path=f.name
        try:
            rows,counts=audit.validate_kis_rows(path,set(self.codes))
            self.assertEqual(len(rows),2)
            self.assertEqual(counts["TRADED"],1)
            self.assertEqual(counts["NO_TRADE"],1)
        finally:
            Path(path).unlink(missing_ok=True)

    def test_kis_csv_rejects_out_of_scope_date_and_bad_ohlc(self):
        row={"date":"2026-03-02","code":self.codes[0],"status":"TRADED",
            "open":"1000","high":"1030","low":"990","close":"1010","volume":"1000","amount":"1010000",
            "provider_open":"1000","provider_high":"1030","provider_low":"990","provider_close":"1010"}
        with tempfile.NamedTemporaryFile("w",encoding="utf-8",newline="",delete=False) as f:
            writer=csv.DictWriter(f,fieldnames=audit.EXPECTED_FIELDS);writer.writeheader();writer.writerow(row);path=f.name
        try:
            with self.assertRaisesRegex(ValueError,"KIS_DATE_INVALID_OR_OUTSIDE_SCOPE"):
                audit.validate_kis_rows(path,set(self.codes))
        finally:
            Path(path).unlink(missing_ok=True)
        row["date"]="2025-01-02";row["high"]="900"
        with tempfile.NamedTemporaryFile("w",encoding="utf-8",newline="",delete=False) as f:
            writer=csv.DictWriter(f,fieldnames=audit.EXPECTED_FIELDS);writer.writeheader();writer.writerow(row);path=f.name
        try:
            with self.assertRaisesRegex(ValueError,"KIS_OHLC_SHAPE_INVALID"):
                audit.validate_kis_rows(path,set(self.codes))
        finally:
            Path(path).unlink(missing_ok=True)

if __name__=="__main__":
    unittest.main()
