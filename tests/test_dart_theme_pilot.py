import io, sys, unittest, zipfile
from datetime import date
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from dart_theme_pilot import choose_report,business_section,candidates,Reject,Dart,Stop,heading_kind
def zipped(text):
    b=io.BytesIO()
    with zipfile.ZipFile(b,"w") as z:z.writestr("report.xml",text.encode())
    return b.getvalue()
class TestPilot(unittest.TestCase):
    def test_period_correction_and_identity(self):
        def row(n,report,day,code="005930"):
            return dict(corp_code="00126380",stock_code=code,corp_cls="Y",rcept_no=day+n,report_nm=report,rcept_dt=day)
        rows=[row("000001","사업보고서 (2025.12)","20260320"),row("000002","분기보고서 (2026.09)","20261114"),row("000003","[기재정정]분기보고서 (2026.09)","20261120"),row("000004","분기보고서 (2026.09)","20261205"),row("000005","분기보고서 (2026.09)","20261130","000660")]
        self.assertEqual(choose_report(rows,"00126380","005930","Y",date(2026,12,4))["rcept_no"],"20261120000003")
    def test_structural_extraction_and_mentions(self):
        content="HBM4와 파운드리 제품 "+"사업 내용 "*300
        raw=zipped("<DOCUMENT><SECTION-1><TITLE>I. 회사의 개요</TITLE><P>ESS</P></SECTION-1><SECTION-1><TITLE>II. 사업의 내용</TITLE><P>"+content+"</P></SECTION-1><SECTION-1><TITLE>III. 재무에 관한 사항</TITLE><P>변압기</P></SECTION-1></DOCUMENT>")
        _,text=business_section(raw)
        self.assertEqual({x["label"] for x in candidates(text)},{"HBM","파운드리"})
        self.assertTrue(all(x["status"]=="UNVERIFIED_MENTION" for x in candidates(text)))
    def test_no_fallback_or_ambiguous_section(self):
        with self.assertRaises(Reject):business_section(zipped("<DOCUMENT><P>II. 사업의 내용</P></DOCUMENT>"))
        sec="<SECTION-1><TITLE>II. 사업의 내용</TITLE><P>"+("가 "*600)+"</P></SECTION-1>"
        with self.assertRaises(Reject):business_section(zipped("<DOCUMENT>"+sec+sec+"</DOCUMENT>"))
    def test_nested_title_and_unicode_roman(self):
        diag={}
        raw=zipped("<DOCUMENT><SECTION-1><HEADER><TITLE>Ⅱ． 사업의 내용</TITLE></HEADER><P>HBM "+"가 "*800+"</P></SECTION-1><SECTION-1><TITLE>Ⅲ. 재무에 관한 사항</TITLE><P>ESS</P></SECTION-1></DOCUMENT>")
        _,text=business_section(raw,diag)
        self.assertEqual(diag["structural_candidates"],1)
        self.assertIn("HBM",text);self.assertNotIn("ESS",text)
    def test_exact_sibling_bounds(self):
        diag={}
        raw=zipped("<DOCUMENT><BODY><TITLE>II. 사업의 내용</TITLE><P>HBM "+"가 "*800+"</P><TITLE>III. 재무에 관한 사항</TITLE><P>ESS</P></BODY></DOCUMENT>")
        _,text=business_section(raw,diag)
        self.assertEqual(diag["bounded_candidates"],1)
        self.assertIn("HBM",text);self.assertNotIn("ESS",text)
    def test_diagnostic_and_no_toc(self):
        diag={}
        with self.assertRaises(Reject):business_section(zipped("<DOCUMENT><TABLE><TITLE>II. 사업의 내용</TITLE><P>"+"가 "*800+"</P></TABLE></DOCUMENT>"),diag)
        self.assertEqual(diag["business_headings"],1)
        self.assertEqual(diag["structural_candidates"],0)
        with self.assertRaises(Reject):business_section(zipped("<DOCUMENT><TITLE>II. 사업의 내용</TITLE><P>"+"가 "*800+"</P></DOCUMENT>"))
    def test_bad_key_stops_without_request(self):
        with self.assertRaises(Stop):Dart("")
if __name__=="__main__": unittest.main()
