"""R10 input bridge tests: no network, no changes to frozen strategy."""
import hashlib
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from BLUE_wave_r10_forward_run import read_saved_eod_days

DAYS=['2026-12-01','2026-12-02']
SOURCE='KRX_PYKRX_EXACT_DAY_VERIFIED'

def fixture(root,target,days,*,tamper=False,omit=False):
    for day in days:
        if omit and day==target: continue
        d=root/day;d.mkdir()
        rows=[dict(trade_day=day,code=f'{i:06}',market='KOSPI' if i<800 else 'KOSDAQ',
                   name='',open='100',high='110',low='90',close='105',
                   volume='1000',amount='105000',source=SOURCE) for i in range(1700)]
        payload=''.join(json.dumps(r,separators=(',',':'))+'\n' for r in rows).encode()
        digest=hashlib.sha256(payload).hexdigest()
        (d/'manifest.json').write_text(json.dumps(dict(format='BLUE_TURSO_VERIFIED_EOD_RANGE_V1',
            start_day=day,end_day=day,days=[dict(day=day,rows=1700,source=SOURCE,sha256=digest)],
            total_rows=1700,data_sha256=digest)))
        (d/'daily.jsonl').write_bytes(payload.replace(b'"close":"105"',b'"close":"106"',1)
                                       if tamper and day==target else payload)

class SavedEod(unittest.TestCase):
    def test_exact_two_days_and_original_proof(self):
        exporter=Mock(side_effect=fixture)
        result=read_saved_eod_days(DAYS,DAYS[-1],export=exporter)
        self.assertEqual(exporter.call_count,1)
        self.assertEqual(exporter.call_args.args[1:],(DAYS[-1],DAYS))
        self.assertEqual([x[0] for x in result],DAYS)
        for day,frame,source,digest in result:
            self.assertEqual(len(frame),1700)
            self.assertEqual(set(frame.date),{day})
            self.assertEqual(source,SOURCE)
            self.assertRegex(digest,r'^[0-9a-f]{64}$')
            self.assertTrue(frame.close.eq(105).all())
    def test_missing_or_changed_day_fails_closed(self):
        with self.assertRaises(FileNotFoundError):
            read_saved_eod_days(DAYS,DAYS[-1],export=lambda *a:fixture(*a,omit=True))
        with self.assertRaisesRegex(ValueError,'HISTORY_KRX_EOD_SOURCE_INVALID'):
            read_saved_eod_days(DAYS,DAYS[-1],export=lambda *a:fixture(*a,tamper=True))
    def test_dates_checked_before_export(self):
        exporter=Mock()
        for days,target in [([],DAYS[-1]),(DAYS,DAYS[0]),(DAYS[::-1],DAYS[-1]),(DAYS+[DAYS[-1]],DAYS[-1])]:
            with self.assertRaisesRegex(ValueError,'R10_INVALID_EOD_DATES'):
                read_saved_eod_days(days,target,export=exporter)
        exporter.assert_not_called()

if __name__=='__main__':unittest.main()
