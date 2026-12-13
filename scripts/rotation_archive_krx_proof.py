"""Independent exact-date KRX identity and eligible membership comparison.
No fallback name guesses, no raw stock lists in output.
"""
import contextlib
import io
import json
import re
import sys
import time
from rotation_krx_members import resolve, verify_relative, norm

# Narrow candidate only: public FDR KRX index catalog lists 2072 as
# 일반전기전자. This is NOT proof of identity for the requested day.
# https://github.com/FinanceData/FinanceDataReader/wiki/한국거래소-지수/0618ab9b6574757e167100ac84309a86bcd4eb9e
def electronics_candidate(group, day, stock, wait):
    if (group.get("market"),group.get("code"),group.get("name"))!=("KOSDAQ","1028","전기·전자"):
        return None
    ticker="2072"
    item={"status":"MISSING","reason":"Q3_ELECTRONICS_CATALOG_UNAVAILABLE"}
    try:
        wait(1)
        catalog=stock.get_index_ticker_list(day.replace("-",""),market="KOSDAQ")
        if not isinstance(catalog,list) or not catalog or len(catalog)>600 or catalog.count(ticker)!=1:
            return {**item,"reason":"Q3_ELECTRONICS_CODE_UNCONFIRMED"}
        label=stock.get_index_ticker_name(ticker)
        if not isinstance(label,str) or norm(label) not in {norm(x) for x in ("일반전기전자","전기전자","전기·전자","일반전기·전자","코스닥 전기·전자","코스닥 일반전기전자")}:
            return {**item,"reason":"Q3_ELECTRONICS_LABEL_UNCONFIRMED","krx_code":ticker,"krx_label":label if isinstance(label,str) and len(label)<=70 else None}
        wait(1)
        codes=stock.get_index_portfolio_deposit_file(ticker,day.replace("-",""),alternative=False)
        if not isinstance(codes,list) or not codes or len(codes)>3000 or any(not isinstance(x,str) or not re.fullmatch(r"[0-9A-Z]{6}",x) for x in codes) or len(set(codes))!=len(codes):
            return {**item,"reason":"Q3_ELECTRONICS_CONSTITUENTS_INVALID","krx_code":ticker,"krx_label":label}
        return {"status":"AVAILABLE","reason":None,"krx_scope":"KOSDAQ","krx_code":ticker,"krx_label":label,"identity_basis":"Q3_1028_KRX_2072_CANDIDATE","members":codes}
    except Exception:
        return item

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
        original_reason=r.get("reason")
        if r.get("status")!="AVAILABLE" and original_reason in ("NO_EXACT_INDEX_NAME","KRX_CROSS_CATALOG_INCOMPLETE"):
            candidate=electronics_candidate(g,request["day"],stock,wait)
            if candidate is not None:
                r=candidate
        item={"code":g["code"],"name":g["name"],"history":"UNAVAILABLE","membership":"UNAVAILABLE","reason":r.get("reason")}
        if r.get("krx_label") is not None:
            item["krx_label"]=r["krx_label"]
        if r.get("identity_basis")=="Q3_1028_KRX_2072_CANDIDATE":
            item.update(identity_basis=r["identity_basis"],original_reason=original_reason)
        if r.get("status")=="AVAILABLE" and r.get("krx_scope")=="KOSDAQ" and r.get("identity_basis") in ("LOCAL_EXACT_NAME","Q3_1028_KRX_2072_CANDIDATE"):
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
