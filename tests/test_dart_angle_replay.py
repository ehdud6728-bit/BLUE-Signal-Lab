import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from dart_angle_replay import normalize_angles,inspect_angles,BASELINE
from dart_theme_pilot import sha
KNOWN={"SECTION-1","TITLE","P","TABLE","TR","TD"}
def chapter(content):
    return "<SECTION-1><TITLE>II. 사업의 내용</TITLE><P>"+("가 "*800)+content+"</P></SECTION-1>"
class AngleReplay(unittest.TestCase):
    def test_no_change_valid_controls(self):
        s=chapter("HBM &amp; ESS <P>제품</P>")
        r=inspect_angles(s,KNOWN)
        self.assertEqual(r["status"],"EXPERIMENTAL_STRICT_OK")
        self.assertEqual(r["angle_changes"],{})
    def test_literal_labels(self):
        s=chapter("< 매출 현황 > <제품별매출> <연구 개발> HBM")
        r=inspect_angles(s,KNOWN)
        self.assertEqual(r["status"],"EXPERIMENTAL_STRICT_OK")
        self.assertEqual(sum(r["angle_changes"].values()),3)
        self.assertIn("HBM",r["candidate_labels"])
    def test_never_repair_known_unclosed_tag(self):
        r=inspect_angles(chapter("<TABLE>제품"),KNOWN)
        self.assertEqual(r["status"],"FRAGMENT_STRICT_FAILED")
    def test_never_repair_unknown_ascii_or_paired_name(self):
        for s in ("<CUSTOM>제품","<사용자>제품</사용자>","<CUSTOM value='x'>제품"):
            fixed,c=normalize_angles(s,KNOWN)
            self.assertEqual(fixed,s);self.assertEqual(c,{})
    def test_comparison_and_protected_text(self):
        s="<![CDATA[<제품>]]><!-- <상품> --><P v='x > y'>a < 5</P>"
        fixed,c=normalize_angles(s,KNOWN)
        self.assertIn("<![CDATA[<제품>]]>",fixed);self.assertIn("<!-- <상품> -->",fixed)
        self.assertIn("a &lt; 5",fixed)
        self.assertEqual(c,{"BARE_LESS_THAN":1})
    def test_fixed_baseline(self):
        self.assertEqual(len(BASELINE),10)
        self.assertTrue(all(len(v)==64 for v in BASELINE.values()))
if __name__=="__main__":unittest.main()
