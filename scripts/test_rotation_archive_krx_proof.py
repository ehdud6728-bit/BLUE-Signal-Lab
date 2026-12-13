import unittest
from unittest.mock import Mock, patch
from rotation_archive_krx_proof import electronics_candidate, prove

DAY="2026-12-11"
GROUP={"market":"KOSDAQ","code":"1028","name":"전기·전자","master_members":["000001","000002"]}
def fixture():
    stock=Mock()
    stock.get_index_ticker_list.return_value=["2072","2074"]
    stock.get_index_ticker_name.return_value="일반전기전자"
    stock.get_index_portfolio_deposit_file.return_value=["000001","000002","000003"]
    return stock
def no_wait(_): pass
class TestElectronics(unittest.TestCase):
    def test_candidate_exact_scope_date_and_members(self):
        s=fixture()
        r=electronics_candidate(GROUP,DAY,s,no_wait)
        self.assertEqual(r["identity_basis"],"Q3_1028_KRX_2072_CANDIDATE")
        s.get_index_ticker_list.assert_called_once_with("20261211",market="KOSDAQ")
        s.get_index_portfolio_deposit_file.assert_called_once_with("2072","20261211",alternative=False)
    def test_other_groups_never_use_candidate(self):
        s=fixture()
        self.assertIsNone(electronics_candidate({**GROUP,"code":"1029"},DAY,s,no_wait))
        self.assertIsNone(electronics_candidate({**GROUP,"market":"KOSPI"},DAY,s,no_wait))
        s.get_index_ticker_list.assert_not_called()
    def test_wrong_catalog_or_label_rejected(self):
        s=fixture()
        s.get_index_ticker_list.return_value=["2074"]
        self.assertEqual(electronics_candidate(GROUP,DAY,s,no_wait)["reason"],"Q3_ELECTRONICS_CODE_UNCONFIRMED")
        s.get_index_ticker_list.return_value=["2072"]
        s.get_index_ticker_name.return_value="반도체"
        self.assertEqual(electronics_candidate(GROUP,DAY,s,no_wait)["reason"],"Q3_ELECTRONICS_LABEL_UNCONFIRMED")
        s.get_index_portfolio_deposit_file.assert_not_called()
    def test_invalid_members_rejected(self):
        s=fixture()
        s.get_index_portfolio_deposit_file.return_value=["000001","000001"]
        self.assertEqual(electronics_candidate(GROUP,DAY,s,no_wait)["reason"],"Q3_ELECTRONICS_CONSTITUENTS_INVALID")
    def test_candidate_still_requires_history_and_member_equality(self):
        groups=[GROUP]+[{**GROUP,"code":str(1100+i),"name":"fixture"} for i in range(16)]
        lookup={"groups":[{"code":"1028","status":"MISSING","reason":"KRX_CROSS_CATALOG_INCOMPLETE"}]+[{"code":g["code"],"status":"AVAILABLE","krx_scope":"KOSDAQ","identity_basis":"LOCAL_EXACT_NAME","krx_code":"2074","members":["000001","000002"]} for g in groups[1:]],"catalog_counts":{}}
        req={"day":DAY,"eligible":["000001","000002"],"groups":groups}
        s=fixture()
        with patch("rotation_archive_krx_proof.resolve",return_value=lookup),patch("rotation_archive_krx_proof.verify_relative",return_value=None) as check:
            self.assertEqual(prove(req,s,no_wait)["status"],"PASS")
            self.assertEqual(check.call_count,17)
            check.side_effect=lambda g,*a: "INDEX_HISTORY_MISMATCH" if g["code"]=="1028" else None
            self.assertEqual(prove(req,s,no_wait)["status"],"UNVERIFIED")
            check.side_effect=None
            s.get_index_portfolio_deposit_file.return_value=["000001"]
            r=prove(req,s,no_wait)
            self.assertEqual(r["status"],"UNVERIFIED")
            self.assertEqual(r["groups"][0]["membership"],"MISMATCH")
if __name__=="__main__":
    unittest.main()
