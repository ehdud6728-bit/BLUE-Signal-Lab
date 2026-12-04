"""Frozen V5 extraction on ten previously unused identities. No theme prediction."""
import argparse, hashlib, json, os, urllib.request, re
from datetime import date, timedelta
from pathlib import Path
from dart_theme_pilot import Dart, Stop, Reject, NoRedirect, require, sha, corp_map, choose_report, norm
from dart_fixed_replay import EXPECTED
from dart_business_evidence_pilot import HOLDOUT
from dart_product_table_pilot import root_from_zip, xml_tables, viewer_facts, corroborate, metadata_evidence
from dart_source_audit import get_html, viewer_params, rendered_text
from dart_angle_replay import project

ROOT=Path(__file__).resolve().parents[1]
MANIFEST=ROOT/"docs/research/dart-product-holdout-selection-20261204.json"
SELECTION_SHA="eafcdb6d66b1644fec4a715ab23fa99c4edc930a5474119b432c27eb07b4cf60"
V5_BLOB="e662ce2626d58553f13dea6a0b40fd93301dd6ad"
CUTOFF=date(2026,12,4)
def selection(m):
    stocks=m.get("stocks",[])
    require(m.get("schema")=="BLUE_DART_PRODUCT_HOLDOUT_FROZEN_V1" and m.get("selection_sha256")==SELECTION_SHA and m.get("receipt_day")==CUTOFF.isoformat(),"SELECTION_MANIFEST_INVALID")
    require(len(stocks)==10 and sha(json.dumps(stocks,ensure_ascii=False,separators=(",",":")).encode())==SELECTION_SHA,"SELECTION_HASH_MISMATCH")
    codes={r["code"] for r in stocks}
    require(len(codes)==10 and not codes.intersection(x[0] for x in EXPECTED+HOLDOUT),"SELECTION_OVERLAP")
    for market in ("KOSPI","KOSDAQ"):
        require(sorted(r["turnover_quintile"] for r in stocks if r["market"]==market)==[1,2,3,4,5],"SELECTION_STRATA_INVALID")
    return stocks

def frozen_parser():
    raw=(ROOT/"scripts/dart_product_table_pilot.py").read_bytes()
    blob=hashlib.sha1(("blob %d\0"%len(raw)).encode()+raw).hexdigest()
    require(blob==V5_BLOB,"V5_PARSER_CHANGED")
    return {p.name:sha(p.read_bytes()) for p in (ROOT/"scripts").glob("dart_*.py")}

def run(api,stocks):
    cmapraw=api.zipped("corpCode.xml");cmap=corp_map(cmapraw)
    records=[];status="INSPECT_ONLY"
    opener=urllib.request.build_opener(NoRedirect())
    for stock in stocks:
        rec={k:stock[k] for k in ("code","name","market","turnover_quintile")};records.append(rec)
        try:
            code=stock["code"];market={"KOSPI":"Y","KOSDAQ":"K"}[stock["market"]]
            require(code in cmap,"CORP_CODE_MISSING");corp=cmap[code]
            info=api.js("company.json",corp_code=corp)
            require(info and info.get("corp_code")==corp and info.get("stock_code")==code and info.get("corp_cls")==market and norm(info.get("stock_name"))==norm(stock["name"]),"COMPANY_IDENTITY_MISMATCH")
            listing=api.js("list.json",corp_code=corp,bgn_de=(CUTOFF-timedelta(days=730)).strftime("%Y%m%d"),end_de=CUTOFF.strftime("%Y%m%d"),pblntf_ty="A",last_reprt_at="Y",page_count=100,page_no=1)
            require(listing and str(listing.get("total_page"))=="1" and isinstance(listing.get("list"),list),"REPORT_LIST_EMPTY_OR_INCOMPLETE")
            rep=choose_report(listing["list"],corp,code,market,CUTOFF);require(rep,"NO_VALID_PERIODIC_REPORT")
            receipt=rep["rcept_no"]
            rec.update(corp_code=corp,receipt=receipt,report_nm=rep["report_nm"],rcept_dt=rep["rcept_dt"],source_url="https://dart.fss.or.kr/dsaf001/main.do?rcpNo="+receipt)
            raw=api.zipped("document.xml",rcept_no=receipt);rec["zip_sha256"]=sha(raw)
            root,method,digest=root_from_zip(raw);rec.update(parser_method=method,section_sha256=digest)
            tables,diag=xml_tables(root);rec["diagnostic"]=diag
            count=sum(len(t["rows"]) for t in tables);require(count<=100,"FACT_OUTPUT_LIMIT")
            rec.update(tables=tables,row_count=count)
            html,mh=get_html(opener,"/dsaf001/main.do",{"rcpNo":receipt});params=viewer_params(html,receipt)
            page,vh=get_html(opener,"/report/viewer.do",params)
            vd={};other=viewer_facts(page,vd)
            rec.update(viewer_layout_diagnostic=vd,viewer_html_sha256=vh,main_html_sha256=mh,viewer_params=params,viewer_supported_tables=len(other),matched_pairs=corroborate(tables,other))
            metadata_evidence(tables,other,diag,vd)
            x=re.sub(r"\s+","",project(root));h=re.sub(r"\s+","",rendered_text(page))
            rec.update(full_text_exact=x==h,viewer_compact_sha256=sha(h.encode()),xml_compact_sha256=sha(x.encode()),status="COLLECTED_FOR_REVIEW")
        except Reject as e:rec["status"]=str(e)
        except Stop as e:rec["status"]=str(e);status="STOPPED";break
        except (UnicodeError,ValueError):rec["status"]="SOURCE_FORMAT_REJECTED"
    ok=[r for r in records if r.get("status")=="COLLECTED_FOR_REVIEW"]
    result={"schema":"BLUE_DART_PRODUCT_HOLDOUT_EXTRACTION_V1","status":status,"selection_sha256":SELECTION_SHA,"cutoff":CUTOFF.isoformat(),"corp_map_sha256":sha(cmapraw),"calls":api.calls,"requested":10,"processed":len(records),"collected":len(ok),"companies_with_rows":sum(r["row_count"]>0 for r in ok),"companies_with_viewer_pairs":sum(r["matched_pairs"]>0 for r in ok),"rows":sum(r["row_count"] for r in ok),"unique_viewer_pairs":sum(r["matched_pairs"] for r in ok),"full_text_exact":sum(r["full_text_exact"] for r in ok),"writes":0,"theme_predictions":0,"records":records}
    result["collection_gate_passed"]=status=="INSPECT_ONLY" and len(ok)==10
    result["structure_gate_passed"]=result["collection_gate_passed"] and result["companies_with_viewer_pairs"]>=8
    return result

def main():
    p=argparse.ArgumentParser();p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    a.output.parent.mkdir(parents=True,exist_ok=True)
    try:
        stocks=selection(json.loads(MANIFEST.read_text(encoding="utf-8")));hashes=frozen_parser()
        report=run(Dart(os.environ.get("DART_API_KEY","")),stocks);report["source_hashes"]=hashes
    except (Reject,Stop) as e:report={"status":str(e),"collection_gate_passed":False,"structure_gate_passed":False,"writes":0,"theme_predictions":0}
    except Exception:report={"status":"SANITIZED_FAILURE","collection_gate_passed":False,"structure_gate_passed":False,"writes":0,"theme_predictions":0}
    a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("BLUE_DART_PRODUCT_HOLDOUT",json.dumps({k:v for k,v in report.items() if k not in ("records","source_hashes")},ensure_ascii=False))
    if not report["structure_gate_passed"]:raise SystemExit(1)
if __name__=="__main__":main()
