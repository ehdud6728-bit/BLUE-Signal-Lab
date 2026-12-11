import sys,unittest,tempfile,hashlib
from pathlib import Path
from datetime import date
from unittest.mock import patch, Mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from g82_watermelon_batch import sessions,process_day,cache_years
from marcap_history_recovery import read_pinned_year,read_year,ARCHIVE_URL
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
 def test_pinned_bytes_and_no_live_request(self):
  blob=b'frozen history'
  proof=(len(blob),hashlib.sha1(b'blob '+str(len(blob)).encode()+b'\0'+blob).hexdigest(),hashlib.sha256(blob).hexdigest())
  session=Mock()
  session.get.return_value.content=blob
  with patch.dict('marcap_history_recovery.ARCHIVE',{2026:proof},clear=True):
   self.assertEqual(read_pinned_year(2026,session),blob)
   session.get.assert_called_once_with(ARCHIVE_URL.format(2026),timeout=90)
   session.get.return_value.content=b'changed data'
   with self.assertRaisesRegex(ValueError,'MARCAP_PINNED_RECOVERY_HASH_MISMATCH'):
    read_pinned_year(2026,session)
   with self.assertRaisesRegex(ValueError,'MARCAP_PINNED_YEAR_NOT_AVAILABLE'):
    read_pinned_year(2027,session)
 def test_live_reader_keeps_existing_behavior(self):
  session=Mock()
  session.get.return_value.status_code=200
  session.get.return_value.content=b'new live history'
  self.assertEqual(read_year(2026,'https://example.invalid/{}',session),b'new live history')
  session.get.assert_called_once_with('https://example.invalid/2026',timeout=90)
 def test_batch_rejects_changed_bytes_before_write(self):
  blob=b'frozen history'
  proof=(len(blob),'unused',hashlib.sha256(blob).hexdigest())
  with tempfile.TemporaryDirectory() as t,patch.dict('g82_watermelon_batch.ARCHIVE',{2026:proof},clear=True),patch('g82_watermelon_batch.read_pinned_year',return_value=blob) as r:
   cache_years([2026],Path(t))
   r.assert_called_once()
   self.assertEqual((Path(t)/'marcap-2026.parquet').read_bytes(),blob)
   r.return_value=b'changed'
   with self.assertRaisesRegex(ValueError,'G82_FROZEN_SOURCE_HASH_CHANGED'):
    cache_years([2026],Path(t))
   self.assertEqual((Path(t)/'marcap-2026.parquet').read_bytes(),blob)
if __name__=='__main__':unittest.main()
