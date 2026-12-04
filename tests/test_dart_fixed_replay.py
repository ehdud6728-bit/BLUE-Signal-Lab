import io,sys,unittest,zipfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from dart_fixed_replay import replay_one,fragment,section_spans,diagnostic_shape,EXPECTED,CONTROLS
from dart_theme_pilot import Reject
def zipped(s):
    b=io.BytesIO()
    with zipfile.ZipFile(b,"w") as z:z.writestr("report.xml",s.encode())
    return b.getvalue()
def doc(body="",after=""):
    return '<D><SECTION-1><TITLE>I. 회사의 개요</TITLE><P>회사</P></SECTION-1><SECTION-1><TITLE>II. 사업의 내용</TITLE><P>HBM '+'가 '*800+body+'</P></SECTION-1><SECTION-1><TITLE>III. 재무에 관한 사항</TITLE><P>ESS</P>'+after+'</SECTION-1></D>'
class TestReplay(unittest.TestCase):
    def test_control(self):
        r=replay_one(zipped(doc()));self.assertTrue(r["control_equal"]);self.assertEqual(r["candidate_labels"],["HBM"])
    def test_invalid_outside_chapter(self):
        r=replay_one(zipped(doc(after="<P><Q></P>")));self.assertNotEqual(r["whole_status"],"OK");self.assertEqual(r["fragment_status"],"OK");self.assertEqual(r["candidate_labels"],["HBM"])
    def test_invalid_inside_rejected(self):
        with self.assertRaises(Reject):fragment(zipped(doc(body="<P><Q></P>")))
    def test_duplicate_or_nonadjacent_heading_rejected(self):
        x=doc().replace("<TITLE>III. 재무에 관한 사항</TITLE>","<TITLE>II. 사업의 내용</TITLE>")
        with self.assertRaises(Reject):section_spans(x)
        x=doc().replace('<SECTION-1><TITLE>III.','<SECTION-1><TITLE>기타</TITLE></SECTION-1><SECTION-1><TITLE>III.')
        with self.assertRaises(Reject):section_spans(x)
    def test_mask(self):
        d=diagnostic_shape(b"<D>PRIVATE & NAME</D>")
        self.assertEqual(d["status"],"STRICT_ERROR");self.assertNotIn("PRIVATE",str(d));self.assertNotIn("NAME",str(d))
    def test_fixed_set(self):
        self.assertEqual(len(EXPECTED),20);self.assertEqual(len({r[0] for r in EXPECTED}),20);self.assertEqual(len(CONTROLS),5)
if __name__=="__main__":unittest.main()
