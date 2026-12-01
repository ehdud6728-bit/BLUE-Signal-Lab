"""Run existing approved audited studies in parallel on one immutable input.
No new strategy, no DB writes, no automatic promotion.
"""
import argparse
import concurrent.futures
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import time

TASKS = {
    "price_path": ("price_path_readiness.py", "--source", "price-path-readiness.json"),
    "patterns": ("pattern_performance_audited.py", "--input", "report.json"),
    "windows": ("pattern_performance_windows.py", "--input", "windows.json"),
    "market_regime": ("pattern_performance_market_regime.py", "--input", "market-regime.json"),
    "price_structure": ("pattern_performance_structure.py", "--input", "price-structure.json"),
    "discovery": ("pattern_performance_discovery.py", "--input", "discovery.json"),
    "high_returns": ("pattern_performance_high_returns.py", "--input", "high-return-profiles.json"),
}

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def run_task(name, args, output, timeout=900):
    start=time.monotonic()
    try:
        p=subprocess.run([sys.executable,*map(str,args)], capture_output=True,
                         text=True, timeout=timeout, check=False)
        for line in p.stdout.splitlines():
            if line.startswith('BLUE_'):
                print(line,flush=True)
        if p.returncode:
            return {"name":name,"status":"FAILED","exit_code":p.returncode,
                    "seconds":round(time.monotonic()-start,2)}
        result=json.loads(output.read_text(encoding="utf-8"))
        if not isinstance(result,dict):
            raise ValueError("REPORT_NOT_OBJECT")
        return {"name":name,"status":"COMPUTED","output":output.name,
                "sha256":sha(output),"seconds":round(time.monotonic()-start,2)}
    except subprocess.TimeoutExpired:
        return {"name":name,"status":"TIMEOUT"}
    except (OSError,ValueError):
        return {"name":name,"status":"INVALID_OR_MISSING_REPORT"}

def run(source, out, workers=2):
    root=Path(__file__).resolve().parent
    source=source.resolve()
    out=out.resolve()
    out.mkdir(parents=True,exist_ok=True)
    raw=json.loads(source.read_text(encoding="utf-8"))
    dates=[x["day"] for x in raw["eod_days"]]
    if (raw.get("format")!="BLUE_TURSO_EXIT_SOURCE_V1"
        or raw.get("audits_readback_verified") is not True
        or not dates or dates!=sorted(set(dates))
        or dates[-1]!=raw["asof_day"]
        or any(x["expected"]!=x["actual"] for x in raw["eod_days"])):
        raise ValueError("COMMON_SOURCE_INVALID")
    before=sha(source)
    results=[]
    # Delete only runner-local generated outputs, not source, archive or DB.
    for _,_,filename in TASKS.values():
        (out/filename).unlink(missing_ok=True)
    (out/"high-return-audit.json").unlink(missing_ok=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futures={pool.submit(run_task,name,[root/script,flag,source,"--output",out/file],out/file):name
                 for name,(script,flag,file) in TASKS.items()}
        for future in concurrent.futures.as_completed(futures):
            result=future.result()
            results.append(result)
            print("BLUE_PARALLEL_STUDY",json.dumps(result),flush=True)
    if next(r for r in results if r["name"]=="high_returns")["status"]=="COMPUTED":
        result=run_task("high_returns_audit",[root/"pattern_performance_high_returns_audit.py",
            "--source",source,"--report",out/"high-return-profiles.json",
            "--output",out/"high-return-audit.json"],out/"high-return-audit.json")
    else:
        result={"name":"high_returns_audit","status":"BLOCKED_BY_DEPENDENCY"}
    results.append(result)
    unchanged=before==sha(source)
    # A process exit code is not an independent verification of its statistics.
    complete=unchanged and all(r["status"]=="COMPUTED" for r in results)
    manifest={"schema":"BLUE_PARALLEL_EXISTING_STUDY_V1","asof":dates[-1],
        "source_sha256":before,"source_unchanged":unchanged,"workers":workers,
        "status":"COMPUTED_NOT_PROMOTED" if complete else "PARTIAL_OR_FAILED",
        "tasks":sorted(results,key=lambda r:r["name"]),
        "limits":["SAME_SOURCE_NOT_INDEPENDENT_PRICE_PROOF","NO_NEW_STRATEGY",
                  "FROZEN_3775_AND_R10_SEPARATE_INPUTS_REQUIRED","NO_PRODUCTION_PROMOTION"]}
    (out/"parallel-study-manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
    print("BLUE_PARALLEL_SUMMARY",json.dumps(manifest),flush=True)
    return complete

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--source",type=Path,required=True)
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--workers",type=int,choices=(1,2,3),default=2)
    a=p.parse_args()
    sys.exit(0 if run(a.source,a.out,a.workers) else 1)
