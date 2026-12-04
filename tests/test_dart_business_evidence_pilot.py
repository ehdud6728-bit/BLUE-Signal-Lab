import sys,unittest,re
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from dart_business_evidence_pilot import subsections,evidence_index,difference_profile,FIXED,HOLDOUT,HOLDOUT_RAW,HOLDOUT_MANIFEST_SHA256
TEXT="II. 사업의 내용 1. 사업의 개요 HBM 시장 2. 주요 제품 및 서비스 HBM 제품 3. 원재료 및 생산설비 소재 4. 매출 및 수주상황 HBM 매출 5. 위험관리 및 파생거래 위험 6. 주요계약 및 연구개발활동 ESS 개발 7. 기타 참고사항 로봇 시장"
class Tests(unittest.TestCase):
    def test_sections(self):
        d=subsections(TEXT);self.assertEqual(d["PRODUCTS"],"HBM 제품");self.assertEqual(d["SALES"],"HBM 매출")
    def test_no_ambiguous_or_missing(self):
        self.assertEqual(subsections(TEXT+" 2. 주요 제품 및 서비스 중복"),{})
        self.assertEqual(subsections(TEXT.replace("4. 매출 및 수주상황","매출")), {})
    def test_evidence_never_assigns_relation(self):
        r=evidence_index(TEXT);c={x["label"]:x for x in r["candidates"]}
        self.assertEqual(c["HBM"]["review_priority"],"PRODUCT_OR_SALES_MENTION")
        self.assertEqual(c["ESS"]["review_priority"],"CHAPTER_MENTION_ONLY")
        self.assertTrue(all(x["status"]=="UNVERIFIED_MENTION" for x in c.values()))
    def test_profile(self):
        self.assertEqual(difference_profile("a bXcd","abcd")["length_delta"],1)
        self.assertEqual(difference_profile("a bXcd","abcd")["xml_unmatched_middle_chars"],1)
        self.assertEqual(difference_profile("a b","ab")["xml_unmatched_middle_chars"],0)
    def test_original_artifact_manifest_digest(self):
        import hashlib
        self.assertEqual(hashlib.sha256(HOLDOUT_RAW.encode('utf-8')).hexdigest(),HOLDOUT_MANIFEST_SHA256)
    def test_fixed_inputs(self):
        self.assertEqual(len(FIXED),10);self.assertEqual(len(HOLDOUT),20)
        self.assertEqual(len({r[0] for r in FIXED+HOLDOUT}),30)
        self.assertTrue(all(re.fullmatch("[a-f0-9]{64}",x) for r in FIXED+HOLDOUT for x in r[2:]))
if __name__=="__main__":unittest.main()
