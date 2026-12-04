import io, sys, unittest, zipfile
from datetime import date
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from dart_theme_pilot import choose_report,business_section,candidates,Reject,Dart,Stop,heading_kind,parse_report_xml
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
    def test_declared_korean_encoding_is_strictly_decoded(self):
        diag={}
        text='<?xml version="1.0" encoding="EUC-KR"?><D>한글</D>'
        root=parse_report_xml(text.encode("euc-kr"),diag)
        self.assertEqual(root.text,"한글")
        self.assertEqual(diag["parse_details"][0]["mode"],"UNICODE_STRICT")
    def test_dart_html_entities_without_recovery(self):
        diag={}
        data=('<!DOCTYPE DOCUMENT SYSTEM "dart4.dtd"><DOCUMENT><SECTION-1><TITLE>II.&nbsp;사업의 내용</TITLE><P>HBM&nbsp;'+"가 "*800+'</P><P><![CDATA[&nbsp;]]></P></SECTION-1></DOCUMENT>').encode()
        b=io.BytesIO()
        with zipfile.ZipFile(b,"w") as z:z.writestr("report.xml",data)
        _,text=business_section(b.getvalue(),diag)
        self.assertIn("HBM",text);self.assertIn("&nbsp;",text)
        self.assertEqual(diag["parse_details"][0]["mode"],"HTML_CHARACTER_REFS_STRICT")
        self.assertEqual(diag["parse_details"][0]["entity_replacements"],{"nbsp":2})
    def test_bad_markup_and_unknown_entities_still_reject(self):
        for data in [b"<D>&notARealEntity;</D>",b"<D><P></D>",b"<D>\xff</D>",b'<!DOCTYPE D [<!ENTITY x SYSTEM "file:///etc/passwd">]><D>&x;</D>']:
            diag={};self.assertIsNone(parse_report_xml(data,diag))
            self.assertTrue(diag["parse_details"])
    def test_valid_xml_unchanged(self):
        diag={}
        self.assertEqual(parse_report_xml(b"<D>A &amp; B</D>",diag).text,"A & B")
        self.assertEqual(diag["parse_details"][0]["mode"],"RAW_STRICT")
    def test_invalid_token_preserves_literal_text(self):
        for raw,expected in [('<D>R&D A & B 삼성E&A</D>','R&D A & B 삼성E&A'),
                             ('<D v="R&D">A &nbsp; B</D>','A \xa0 B'),
                             ('<D>가\x0b나\x0c다</D>','가 나 다')]:
            diag={}
            root=parse_report_xml(raw.encode(),diag)
            self.assertIsNotNone(root)
            self.assertEqual(root.text,expected)
            d=diag["parse_details"][0]
            self.assertEqual(d["mode"],"INVALID_TOKEN_NORMALIZED_STRICT")
            self.assertIn("normalized_xml_sha256",d)
            self.assertIn("error_profile",d)
        self.assertEqual(parse_report_xml(b'<D v="R&D">test</D>',{}).attrib["v"],"R&D")
    def test_unknown_token_does_not_become_valid(self):
        for raw in ['<D>&#X;</D>','<D>&amp</D>','<D>\x00</D>','<D><P></D>']:
            self.assertIsNone(parse_report_xml(raw.encode(),{}))
    def test_protected_sections_not_rewritten(self):
        data=b'<D><!-- A&B --><![CDATA[A&B &nbsp;]]><P>R&D</P></D>'
        root=parse_report_xml(data,{})
        self.assertEqual(root.text,'A&B &nbsp;')
        self.assertEqual(root.find("P").text,"R&D")
    def test_bad_key_stops_without_request(self):
        with self.assertRaises(Stop):Dart("")
if __name__=="__main__": unittest.main()
