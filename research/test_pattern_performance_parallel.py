import json
import tempfile
import unittest
from pathlib import Path
from pattern_performance_parallel import run_task,run

class ParallelTest(unittest.TestCase):
    def test_computed_and_failed_are_distinct(self):
        with tempfile.TemporaryDirectory() as tmp:
            out=Path(tmp)/"ok.json"
            result=run_task("ok",["-c",f"from pathlib import Path; Path({str(out)!r}).write_text('{{}}')"],out)
            self.assertEqual(result["status"],"COMPUTED")
            self.assertEqual(len(result["sha256"]),64)
            bad=run_task("bad",["-c","raise SystemExit(7)"],Path(tmp)/"bad.json")
            self.assertEqual((bad["status"],bad["exit_code"]),("FAILED",7))
    def test_missing_output_is_not_success(self):
        with tempfile.TemporaryDirectory() as tmp:
            result=run_task("missing",["-c","pass"],Path(tmp)/"missing.json")
            self.assertEqual(result["status"],"INVALID_OR_MISSING_REPORT")
    def test_invalid_common_source_blocks_all_tasks(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"source.json"
            path.write_text(json.dumps({"format":"BLUE_TURSO_EXIT_SOURCE_V1","audits_readback_verified":True,"asof_day":"2026-11-30","eod_days":[{"day":"2026-11-30","expected":2000,"actual":1999}]}))
            with self.assertRaisesRegex(ValueError,"COMMON_SOURCE_INVALID"):
                run(path,Path(tmp))
            self.assertFalse((Path(tmp)/"parallel-study-manifest.json").exists())

if __name__=="__main__":unittest.main()
