"""Independent exact-date KRX identity and eligible membership comparison.
No fallback name guesses, no raw stock lists in output.
"""
import contextlib
import io
import json
import sys
import time
from rotation_krx_members import resolve, verify_relative

def prove(request, stock, wait=time.sleep):
    groups=request["groups"]
    eligible=set(request["eligible"])
    if len(groups)!=17 or len({g["code"] for g in groups})!=17 or not eligible:
        raise ValueError("BAD_REQUEST")
    lookup=resolve({"day":request["day"],"groups":groups},stock,wait)
    by_code={g["code"]:g for g in lookup["groups"]}
    cache={}
    results=[]
    for g in groups:
        r=by_code.get(g["code"],{})
        item={"code":g["code"],"name":g["name"],"history":"UNAVAILABLE","membership":"UNAVAILABLE","reason":r.get("reason")}
        if r.get("status")=="AVAILABLE" and r.get("krx_scope")=="KOSDAQ" and r.get("identity_basis")=="LOCAL_EXACT_NAME":
            issue=verify_relative(g,r["krx_code"],stock,wait,cache)
            item["history"]=issue or "PASS"
            a=set(g["master_members"]); b=set(r["members"]) & eligible
            item.update(krx_code=r["krx_code"],master_count=len(a),krx_eligible_count=len(b),intersection=len(a&b),master_only=len(a-b),krx_only=len(b-a),membership="PASS" if a and a==b else "MISMATCH")
        results.append(item)
    return {"day":request["day"],"status":"PASS" if all(g["history"]=="PASS" and g["membership"]=="PASS" for g in results) else "UNVERIFIED","groups":results,"catalog_counts":lookup["catalog_counts"]}

if __name__=="__main__":
    try:
        request=json.load(sys.stdin)
        with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()):
            from pykrx import stock
            result=prove(request,stock)
        print(json.dumps(result,ensure_ascii=False))
    except Exception:
        print(json.dumps({"status":"UNAVAILABLE","groups":[]}))
