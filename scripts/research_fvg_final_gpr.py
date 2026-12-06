"""Collect original publisher GPR files; no automatic threshold or retrospective selection."""
import hashlib,json,urllib.request,datetime,sys
from pathlib import Path
OUT=Path(sys.argv[1] if len(sys.argv)>1 else "output/fvg-final/gpr");OUT.mkdir(parents=True,exist_ok=True)
urls=["https://www.matteoiacoviello.com/gpr_files/data_gpr_daily_recent.xls","https://raw.githubusercontent.com/iacoviel/iacoviel.github.io/master/gpr_files/data_gpr_daily_recent.xls"]
attempts=[]
for url in urls:
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"BLUE research source audit"}),timeout=60) as r:
            data=r.read(20_000_001)
        if not 0<len(data)<=20_000_000 or not data.startswith(bytes.fromhex("d0cf11e0a1b11ae1")):raise ValueError("NOT_XLS")
        (OUT/"data_gpr_daily_recent.xls").write_bytes(data)
        result={"status":"RAW_SOURCE_CAPTURED_NEEDS_CONTENT_AUDIT","source_url":url,"sha256":hashlib.sha256(data).hexdigest(),"bytes":len(data),"download_utc":datetime.datetime.now(datetime.timezone.utc).isoformat(),"attempts":attempts,"limitations":["Retrospective source vintage; no real-time historical availability claim.","No automatic geopolitical risk filter or trading result."]}
        break
    except Exception as e:attempts.append({"url":url,"error_type":type(e).__name__})
else:result={"status":"SOURCE_UNAVAILABLE","attempts":attempts}
(OUT/"manifest.json").write_text(json.dumps(result,indent=2)+"\n")
print("FVG_FINAL_GPR",result["status"])
