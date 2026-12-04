import json,sys,unittest,copy
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from dart_product_holdout import MANIFEST,selection,frozen_parser
from dart_theme_pilot import Reject
class HoldoutTest(unittest.TestCase):
    def setUp(self):
        self.m=json.loads(MANIFEST.read_text(encoding="utf-8"))
    def test_exact_frozen_selection(self):
        self.assertEqual(len(selection(self.m)),10)
        self.assertIn("dart_product_table_pilot.py",frozen_parser())
    def test_modified_stock_or_order_rejected(self):
        m=copy.deepcopy(self.m);m["stocks"][0]["name"]="wrong"
        with self.assertRaises(Reject):selection(m)
        m=copy.deepcopy(self.m);m["stocks"].reverse()
        with self.assertRaises(Reject):selection(m)
    def test_changed_cutoff_rejected(self):
        self.m["receipt_day"]="2026-12-05"
        with self.assertRaises(Reject):selection(self.m)
if __name__=="__main__":unittest.main()
