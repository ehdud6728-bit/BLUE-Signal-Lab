import sys,unittest,tempfile
from pathlib import Path
from datetime import date
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from g82_watermelon_batch import sessions,process_day
class G82(unittest.TestCase):
 def test_december_through_9(self):
  ds=sessions('month',date(2026,12,9))
  self.assertEqual([x.day for x in ds],[1,2,3,4,7,8,9])
 def test_last60(self):
  ds=sessions('last60',date(2026,12,9));self.assertEqual(len(ds),60);self.assertEqual(ds[-1],date(2026,12,9));self.assertEqual(ds,sorted(set(ds)))
 def test_missing_eod_dry_run_never_writes(self):
  with tempfile.TemporaryDirectory() as t,patch('g82_watermelon_batch.run',side_effect=[3,0,0]) as r:
   with self.assertRaisesRegex(RuntimeError,'G82_EOD_NOT_STORED_DRY_RUN'):
    process_day(date(2026,12,9),Path(t),Path(t),'dry_run')
   self.assertEqual(r.call_count,3)
   self.assertFalse(any('--mode=apply' in x.args[0] for x in r.call_args_list))
if __name__=='__main__':unittest.main()
