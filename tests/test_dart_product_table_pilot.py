import sys,unittest
from pathlib import Path
from xml.etree import ElementTree as ET
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from dart_product_table_pilot import metadata_evidence,prior_unit,grid,table_facts,xml_tables,HtmlTables,corroborate,metadata,number,Reject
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
    def test_nextchip_disclosed_values_no_double_count(self):
        # Numeric rows from V3 artifact 15849803554; synthetic table shape.
        rows=[[cell("제품군",2),cell("2026년도3분기(제8기)",1,2)],
              [cell("매출액"),cell("비율")]]
        for name,amount,share in [
            ("ISP","28395","74.29"),("AHD","7056","18.46"),
            ("ADAS SoC","183","0.48"),("로봇","75","0.20"),("기타","53","0.14"),
            ("제품매출 소계","35762","93.57"),("상품매출","5","0.01"),
            ("용역매출","2418","6.33"),("로열티 매출","36","0.09"),
            ("총 매출액","38221","100.00")]:
            rows.append([cell(name),cell(amount),cell(share)])
        t=table_facts(rows,"",2,3)
        self.assertEqual(len(t["rows"]),8)
        self.assertEqual(t["row_amount_sum"],"38221")
        self.assertEqual(t["reported_totals"],["38221"])
        self.assertEqual(t["subtotal_checks"],["PREFIX_SUM_EXACT"])
        self.assertEqual(t["total_check"],"EXACT")
        self.assertEqual([x["kind"] for x in t["excluded_rows"]],["SUBTOTAL","TOTAL"])
        self.assertEqual(corroborate([t],[table_facts(rows,"",None,3)]),8)
        rows[7]=[cell("제품매출 소계"),cell("35761"),cell("93.57")]
        self.assertEqual(table_facts(rows,"",2,3)["total_check"],"UNAVAILABLE")
    def test_consolidation_adjustment_not_product(self):
        rows=[[cell("사업부문"),cell("품목"),cell("매출액",1,2)],
              [cell("소재",2),cell("전지박",2),cell("수출"),cell("60")],
              [cell("내수"),cell("40")],
              [cell("연결조정"),cell("-"),cell("수출"),cell("10")]]
        t=table_facts(rows,"",2,1)
        self.assertEqual(len(t["rows"]),2)
        self.assertEqual(t["excluded_rows"][0]["kind"],"CONSOLIDATION_ADJUSTMENT")
        self.assertIsNone(t["row_amount_sum"])
        self.assertEqual(t["total_check"],"UNAVAILABLE")
    def test_exact_summary_labels_and_invalid_product(self):
        rows=[[cell("품목"),cell("매출액")],[cell("합계관리서비스"),cell("100")],
              [cell("-"),cell("10")],[cell("총 매출액"),cell("110")]]
        t=table_facts(rows,"",2,1)
        self.assertEqual([r["product"] for r in t["rows"]],["합계관리서비스"])
        self.assertEqual(t["skipped_rows"],1)
        self.assertEqual(t["total_check"],"UNAVAILABLE")
    def test_unit_candidate_requires_unique_table_and_matching_labels(self):
        x=table_facts(ROWS,"",2,2);h=table_facts(ROWS,"",None,4)
        def caption(i,unit,section=None):
            return {"table_index":i,"section":section,"row_count":1,
                    "reason":"NO_UNIQUE_EXPLICIT_HEADER",
                    "header_layout":[[{"label":"(단위:"+unit+")","origin":[1,1]}]]}
        xd={"layout_samples":[caption(1,"백만원",2)]}
        hd={"layout_samples":[caption(3,"백만원")]}
        corroborate([x],[h]);metadata_evidence([x],[h],xd,hd)
        self.assertEqual(x["metadata_evidence"]["unit_candidate"],"백만원")
        self.assertIsNone(x["metadata"]["unit"])
        hd={"layout_samples":[caption(3,"원")]}
        metadata_evidence([x],[h],xd,hd)
        self.assertEqual(x["metadata_evidence"]["status"],"UNIT_CONFLICT")
        self.assertIsNone(x["metadata_evidence"]["unit_candidate"])
        metadata_evidence([x],[h,h],xd,hd)
        self.assertEqual(x["metadata_evidence"]["status"],"UNPAIRED_TABLE")
    def test_unit_caption_does_not_cross_section_or_intervening_table(self):
        t=table_facts(ROWS,"",2,3)
        d={"layout_samples":[{"table_index":1,"section":2,"row_count":1,
            "reason":"NO_UNIQUE_EXPLICIT_HEADER",
            "header_layout":[[{"label":"(단위:원,%)","origin":[1,1]}]]}]}
        self.assertIsNone(prior_unit(t,d))
        d["layout_samples"][0]["table_index"]=2
        d["layout_samples"][0]["section"]=1
        self.assertIsNone(prior_unit(t,d))
        d["layout_samples"][0]["section"]=2
        self.assertEqual(prior_unit(t,d)["unit"],"원")
        d["layout_samples"][0]["header_layout"][0].append({"label":"(단위:천원)","origin":[1,2]})
        self.assertIsNone(prior_unit(t,d))
if __name__=="__main__":unittest.main()
