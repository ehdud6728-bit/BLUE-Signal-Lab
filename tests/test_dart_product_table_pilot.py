import sys,unittest
from pathlib import Path
from xml.etree import ElementTree as ET
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from dart_product_table_pilot import grid,table_facts,xml_tables,HtmlTables,corroborate,metadata,number,Reject
def cell(v,r=1,c=1):return(v,r,c)
# Numeric factual reference from KIND 2025-11-14 HD Hyundai Energy Solutions
# quarterly report. Synthetic layout based on that published table, not raw XML.
ROWS=[
 [cell("사업부문"),cell("매출유형"),cell("품 목"),cell("구체적 용도"),cell("매출액 (비율)")],
 [cell("그린 에너지",3),cell("제품판매 및 수주계약",3),cell("태양광모듈"),cell("모듈"),cell("249,864 (73.5%)")],
 [cell("제어시스템"),cell("PCS, ESS"),cell("61,164 (18.0%)")],
 [cell("수주계약"),cell("수주계약"),cell("25,546 (7.5%)")],
 [cell("기타"),cell("용역수익 外"),cell("용역수익 外"),cell("O&M 수익 外"),cell("3,440 (1.0%)")],
 [cell("합 계",1,4),cell("340,014 (100.0%)")]
]
class ProductTables(unittest.TestCase):
    def test_reference_numbers_and_combined_product(self):
        t=table_facts(ROWS,"2025년 09월 30일 현재 (단위 : 백만원) 연결기준",2,1)
        self.assertEqual(t["row_amount_sum"],"340014");self.assertEqual(t["total_check"],"EXACT")
        self.assertEqual(t["metadata"]["unit"],"백만원");self.assertEqual(t["metadata"]["scope"],"연결")
        r=t["rows"][1];self.assertEqual(r["product"],"제어시스템");self.assertEqual(r["usage_label"],"PCS, ESS")
        self.assertEqual(r["amount"],"61164");self.assertIsNone(r["entity_label"])
        self.assertFalse(any(x["product"]=="ESS" for x in t["rows"]))
    def test_missing_and_conflicting_metadata(self):
        self.assertIsNone(metadata("")["unit"]);self.assertIsNone(metadata("연결기준 별도기준")["scope"])
        self.assertTrue(metadata("(단위: 원) (단위: 백만원)")["unit_conflict"])
        self.assertEqual(number("-"),(None,None));self.assertEqual(number("12,34"),(None,None))
    def test_bad_grid_and_non_sales_table(self):
        with self.assertRaises(Reject):grid([[cell("a",2)]])
        with self.assertRaises(Reject):grid([[cell("a"),cell("b")],[cell("c")]])
        self.assertIsNone(table_facts([[cell("품목"),cell("단가")],[cell("타이어"),cell("100")]],"",2,1))
    def test_structure_and_independent_html_pairs(self):
        x=ET.fromstring("<SECTION-1><TITLE>II. 사업의 내용</TITLE><SECTION-2><TITLE>2. 주요 제품 및 서비스</TITLE><P>(단위: 백만원)</P><TABLE><TR><TH>품목</TH><TH>매출액</TH></TR><TR><TD>타이어</TD><TD>100</TD></TR></TABLE></SECTION-2><TITLE>3. 원재료 및 생산설비</TITLE><TITLE>4. 매출 및 수주상황</TITLE></SECTION-1>")
        out,d=xml_tables(x);self.assertEqual(d["status"],"EXTRACTED")
        p=HtmlTables();p.feed("<table><tr><th>품목</th><th>매출액</th></tr><tr><td>타이어</td><td>100</td></tr></table>");p.close()
        h=[table_facts(p.tables[0],"",None,1)]
        self.assertEqual(corroborate(out,h),1)
        self.assertEqual(corroborate(out,h+h),0)
    def test_repeated_amount_not_multiplied(self):
        t=table_facts([[cell("품목"),cell("매출액")],[cell("제품A"),cell("100",2)],[cell("제품B")]],"",2,1)
        self.assertIsNone(t)
    def test_heading_ambiguity(self):
        root=ET.fromstring("<SECTION-1><TITLE>2. 주요 제품 및 서비스</TITLE><TITLE>2. 주요 제품 및 서비스</TITLE><TITLE>3. 원재료 및 생산설비</TITLE><TITLE>4. 매출 및 수주상황</TITLE></SECTION-1>")
        self.assertEqual(xml_tables(root)[1]["status"],"AMBIGUOUS_SECTION_BOUNDARIES")
    def test_diagnostic_does_not_relax_gate(self):
        d={}
        self.assertIsNone(table_facts([[cell("품목"),cell("당분기"),cell("전분기")],
            [cell("제품A"),cell("123456"),cell("654321")]],"",2,1,d))
        self.assertEqual(d["reason"],"NO_UNIQUE_EXPLICIT_HEADER")
        self.assertEqual(d["header_layout"][0][0]["label"],"품목")
        self.assertNotIn("123456",str(d))
        self.assertEqual(d["row_count"],2)
    def test_diagnostic_shared_amount_still_rejected(self):
        d={}
        self.assertIsNone(table_facts([[cell("품목"),cell("매출액")],
            [cell("제품A"),cell("100",2)],[cell("제품B")]],"",2,1,d))
        self.assertEqual(d["reason"],"NO_ELIGIBLE_DATA_ROWS")
        self.assertEqual(d["skipped_rows"],2)
    def test_diagnostic_extraction_unchanged(self):
        d={}
        self.assertEqual(table_facts(ROWS,"",2,1),table_facts(ROWS,"",2,1,d))
        self.assertEqual(d["reason"],"EXTRACTED")
        self.assertEqual(d["eligible_rows"],4)
    def test_multiperiod_product_group(self):
        rows=[
            [cell("제품군",2),cell("2026년도 3분기(제8기)",1,2),cell("2025년도 3분기(제7기)",1,2)],
            [cell("매출액"),cell("비율"),cell("매출액"),cell("비율")],
            [cell("제품A"),cell("120"),cell("60.0"),cell("110"),cell("55")],
            [cell("제품B"),cell("80"),cell("40%"),cell("90"),cell("45")],
            [cell("합계"),cell("200"),cell("100"),cell("200"),cell("100")]]
        t=table_facts(rows,"단위: 백만원",2,1)
        self.assertEqual(t["row_amount_sum"],"200")
        self.assertEqual(t["total_check"],"EXACT")
        self.assertEqual(t["rows"][0]["period_header"],"2026년도3분기(제8기)")
        self.assertEqual(t["rows"][0]["reported_share_pct"],"60.0")
        self.assertEqual(t["rows"][0]["amount"],"120")
        h=table_facts(rows,"",None,1)
        self.assertEqual(corroborate([t],[h]),2)
        h["rows"][0]["period_header"]="2025년도3분기(제7기)"
        self.assertEqual(corroborate([t],[h]),1)
    def test_fiscal_period_amount_with_revenue_context(self):
        rows=[[cell("사업부문",2),cell("매출유형",2),cell("품목",2),cell("구체적 용도",2),cell("제69기3분기",1,2)],
            [cell("금액"),cell("비율(%)")],[cell("부문A"),cell("제품"),cell("타이어"),cell("자동차"),cell("100"),cell("100")]]
        t=table_facts(rows,"",2,1)
        self.assertEqual(t["rows"][0]["period_header"],"제69기3분기")
        self.assertEqual(t["rows"][0]["amount"],"100")
        self.assertIsNone(table_facts([[cell("품목",2),cell("제69기3분기",1,2)],[cell("금액"),cell("비율")],[cell("원자재"),cell("100"),cell("100")]],"",2,1))
    def test_market_split_without_double_count(self):
        rows=[[cell("품목"),cell("매출액",1,2),cell("비율")],
              [cell("제품A",3),cell("수출"),cell("60"),cell("100",3)],
              [cell("내수"),cell("40")],[cell("합계"),cell("100")]]
        t=table_facts(rows,"",2,1)
        self.assertEqual([r["market_label"] for r in t["rows"]],["수출","내수"])
        self.assertEqual([r["amount"] for r in t["rows"]],["60","40"])
        self.assertTrue(all(r["reported_share_pct"] is None for r in t["rows"]))
        self.assertIsNone(t["row_amount_sum"])
        self.assertEqual(t["total_check"],"UNAVAILABLE")
    def test_ambiguous_period_and_shared_value_rejected(self):
        rows=[[cell("제품군",2),cell("2026년도3분기",1,2),cell("2026년도2분기",1,2)],
            [cell("매출액"),cell("비율"),cell("매출액"),cell("비율")],
            [cell("제품A"),cell("10"),cell("100"),cell("20"),cell("100")]]
        self.assertIsNone(table_facts(rows,"",2,1))
        rows=[[cell("제품군",2),cell("2026년도3분기",1,2)],
            [cell("매출액"),cell("비율")],[cell("제품A"),cell("10",2),cell("50")],[cell("제품B"),cell("50")]]
        self.assertIsNone(table_facts(rows,"",2,1))
if __name__=="__main__":unittest.main()
