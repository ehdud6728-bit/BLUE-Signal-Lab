import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from dart_source_audit import viewer_params,rendered_text,compare_texts,RECOVERED
from dart_theme_pilot import Reject
R="20261116001482"
class AuditTests(unittest.TestCase):
    def test_explicit_node(self):
        p={"rcpNo":R,"dcmNo":"123","eleId":"3","offset":"50","length":"2000","dtd":"dart3.xsd"}
        page='node1["text"]="II. 사업의 내용";'+''.join('node1["%s"]="%s";'%x for x in p.items())
        self.assertEqual(viewer_params(page,R),p)
        with self.assertRaises(Reject):viewer_params(page,"20261116001483")
    def test_legacy(self):
        page='text: "II. 사업의 내용", listeners: {click:function(){viewDoc("'+R+'","123","3","50","2000","dart3.xsd");}}'
        self.assertEqual(viewer_params(page,R)["eleId"],"3")
    def test_body_and_comparison(self):
        text="II. 사업의 내용 "+"HBM 제품 "+("가나다 "*400)
        page="<html><head><script>private</script></head><body><h1>II. 사업의 내용</h1><p>HBM 제품 "+("가나다 "*400)+"</p><script>private</script></body></html>"
        actual=rendered_text(page)
        self.assertTrue(compare_texts(text,actual)["exact_text_equal"])
        self.assertFalse(compare_texts(text,actual+"나")["exact_text_equal"])
        self.assertNotIn("private",actual)
        with self.assertRaises(Reject):rendered_text("<body>"+("가나다 "*400)+"</body>")
    def test_reference_count(self):
        self.assertEqual(len(RECOVERED),10)
if __name__=="__main__":unittest.main()
