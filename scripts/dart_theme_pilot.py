"""Bounded OpenDART pilot. Never writes production data; never prints keys or raw reports."""
import argparse, hashlib, io, json, os, re, time, urllib.parse, urllib.request, zipfile
from datetime import datetime, date, timezone, timedelta
from pathlib import Path
import xml.etree.ElementTree as ET

BASE="https://opendart.fss.or.kr/api/"
KST=timezone(timedelta(hours=9))
CODE=re.compile(r"[0-9A-Z]{6}")
CORP=re.compile(r"[0-9]{8}")
RECEIPT=re.compile(r"[0-9]{14}")
MAX_ZIP=40*1024*1024
MAX_XML=60*1024*1024
RULES={
 "HBM":r"(?<![A-Za-z])HBM[234]?(?:E)?(?![A-Za-z])|고대역폭\s*메모리",
 "파운드리":r"파운드리|(?<![A-Za-z])foundry(?![A-Za-z])",
 "반도체 장비":r"반도체\s*(?:제조|공정|생산)?\s*장비",
 "로봇":r"협동\s*로봇|산업용\s*로봇|휴머노이드|자율이동\s*로봇",
 "협동로봇":r"협동\s*로봇",
 "2차전지":r"[2이]\s*차\s*전지|리튬이온\s*(?:전지|배터리)",
 "ESS":r"에너지\s*저장\s*(?:장치|시스템)|(?<![A-Za-z])ESS(?![A-Za-z])",
 "양극재":r"양극\s*(?:활물질|재)",
 "피하주사 제형":r"피하\s*주사|히알루로니다제",
 "CDMO":r"(?<![A-Za-z])CDMO(?![A-Za-z])|위탁\s*개발\s*생산",
 "원자력":r"원자력\s*발전|원전\s*(?:기자재|설비|사업)",
 "가스터빈":r"가스\s*터빈",
 "변압기":r"변압기",
}
STOP_CODES={"010","011","012","020","901"}
class Stop(Exception): pass
class Reject(Exception): pass
def require(ok,reason):
    if not ok: raise Reject(reason)
def sha(b): return hashlib.sha256(b).hexdigest()
def norm(s): return re.sub(r"\s+","",str(s or "")).upper()
def valid_day(v):
    try: return isinstance(v,str) and date.fromisoformat(v).isoformat()==v
    except (ValueError,TypeError): return False
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): raise Stop("HTTP_REDIRECT")
class Dart:
    def __init__(self,key):
        if not re.fullmatch(r"[A-Za-z0-9]{40}",key): raise Stop("DART_KEY_MISSING_OR_INVALID_FORMAT")
        self.key=key; self.calls=0; self.opener=urllib.request.build_opener(NoRedirect())
    def get(self,path,**params):
        if self.calls>=100: raise Stop("CALL_BUDGET")
        if self.calls: time.sleep(.4)
        self.calls+=1
        url=BASE+path+"?"+urllib.parse.urlencode(dict(params,crtfc_key=self.key))
        try:
            with self.opener.open(url,timeout=45) as r: raw=r.read(MAX_ZIP+1)
        except Stop: raise
        except urllib.error.HTTPError as e:
            if e.code in (401,403,429): raise Stop("HTTP_AUTH_OR_LIMIT") from None
            raise Stop("HTTP_FAILURE") from None
        except Exception: raise Stop("TRANSPORT_FAILURE") from None
        if len(raw)>MAX_ZIP: raise Reject("RESPONSE_TOO_LARGE")
        return raw
    def status(self,j):
        status=str(j.get("status",""))
        if status in STOP_CODES: raise Stop("DART_STATUS_"+status)
        if status=="013": return False
        require(status=="000","DART_RESPONSE_REJECTED")
        return True
    def js(self,path,**params):
        try: j=json.loads(self.get(path,**params))
        except (ValueError,UnicodeError): raise Reject("INVALID_JSON") from None
        require(isinstance(j,dict),"INVALID_JSON")
        return j if self.status(j) else None
    def zipped(self,path,**params):
        raw=self.get(path,**params)
        if not zipfile.is_zipfile(io.BytesIO(raw)):
            try: status=ET.fromstring(raw).findtext("status")
            except ET.ParseError: raise Reject("ZIP_INVALID") from None
            if status in STOP_CODES: raise Stop("DART_STATUS_"+status)
            raise Reject("ZIP_API_REJECTED")
        return raw
def xml_parts(raw):
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            info=z.infolist()
            require(len(info)<=100 and sum(x.file_size for x in info)<=MAX_XML,"ZIP_LIMIT")
            for x in info:
                if x.filename.lower().endswith(".xml"):
                    require(x.file_size<=MAX_XML,"XML_LIMIT")
                    try: yield x.filename,ET.fromstring(z.read(x))
                    except (ET.ParseError,UnicodeError): continue
    except (zipfile.BadZipFile,RuntimeError): raise Reject("ZIP_INVALID") from None
def corp_map(raw):
    roots=list(xml_parts(raw));require(len(roots)==1,"CORP_XML_INVALID")
    result={};ambiguous=set()
    for e in roots[0][1].iter("list"):
        code=(e.findtext("stock_code") or "").strip();corp=(e.findtext("corp_code") or "").strip()
        if not CODE.fullmatch(code) or not CORP.fullmatch(corp): continue
        if code in result and result[code]!=corp: ambiguous.add(code)
        result[code]=corp
    for c in ambiguous: result.pop(c,None)
    require(len(result)>=1700,"CORP_MAP_TOO_SMALL")
    return result
def choose_report(rows,corp,stock,market,today):
    candidates=[]
    for r in rows:
        m=re.search(r"(사업보고서|반기보고서|분기보고서)\s*\((\d{4})\.(\d{2})\)",str(r.get("report_nm","")))
        if not m or r.get("corp_code")!=corp or r.get("stock_code")!=stock or r.get("corp_cls")!=market: continue
        rd=str(r.get("rcept_dt",""));rn=str(r.get("rcept_no",""))
        if not RECEIPT.fullmatch(rn) or not re.fullmatch(r"\d{8}",rd) or rn[:8]!=rd: continue
        try: filing=datetime.strptime(rd,"%Y%m%d").date(); period=date(int(m[2]),int(m[3]),1)
        except ValueError: continue
        if filing>today or period>filing or (today-period).days>730: continue
        candidates.append((period,filing,rn,r))
    if not candidates: return None
    # Last report only is requested; latest exact report period, then filing date/no.
    return max(candidates,key=lambda x:x[:3])[3]
def business_section(raw):
    hits=[]
    for filename,root in xml_parts(raw):
        for e in root.iter():
            tag=e.tag.split("}")[-1].upper() if isinstance(e.tag,str) else ""
            if tag not in ("SECTION-1","SECTION-2"): continue
            titles=[re.sub(r"\s+"," ","".join(t.itertext())).strip() for t in list(e) if isinstance(t.tag,str) and t.tag.split("}")[-1].upper()=="TITLE"]
            if not any(re.fullmatch(r"(?:II|Ⅱ)\s*\.?\s*사업의\s*내용",t) for t in titles): continue
            text=re.sub(r"\s+"," "," ".join(e.itertext())).strip()
            if 1000<=len(text)<=2000000: hits.append((filename,text))
    require(len(hits)==1,"BUSINESS_SECTION_MISSING_OR_AMBIGUOUS")
    return hits[0]
def candidates(text):
    out=[]
    for label,pat in RULES.items():
        matches=list(re.finditer(pat,text,re.I))
        if matches:
            # Record only a bounded exact matched term, not proprietary bulk text.
            out.append(dict(label=label,matched_term=matches[0].group()[:100],occurrences=len(matches),status="UNVERIFIED_MENTION"))
    return out
def run(dart,universe,today):
    stocks=universe["stocks"]
    require(universe.get("schema")=="BLUE_DART_THEME_PILOT_INPUT_V1" and universe.get("receipt_day")==today.isoformat() and 1<=len(stocks)<=20,"UNIVERSE_INVALID")
    require(len({s["code"] for s in stocks})==len(stocks),"DUPLICATE_INPUT")
    cmapraw=dart.zipped("corpCode.xml"); cmap=corp_map(cmapraw)
    out={"schema":"BLUE_DART_THEME_PILOT_V1","status":"INSPECT_ONLY","reference_day":universe["reference_day"],"eod_sha256":universe["eod_sha256"],"receipt_day":today.isoformat(),"corp_map_sha256":sha(cmapraw),"records":[],"writes":0,"rules_version":"MENTIONS_V1","limits":["NOT_THEME_MEMBERSHIP","NO_NEGATION_OR_REVENUE_VALIDATION","CALIBRATION_NOT_INDEPENDENT_ACCURACY","NO_RAW_REPORT_EXPORT"]}
    for s in stocks:
        rec={k:s[k] for k in ("code","name","market","group","reference_labels")}
        try:
            code=s["code"];market={"KOSPI":"Y","KOSDAQ":"K"}[s["market"]]
            require(CODE.fullmatch(code) and code in cmap,"CORP_CODE_MISSING");corp=cmap[code]
            info=dart.js("company.json",corp_code=corp)
            require(info and info.get("corp_code")==corp and info.get("stock_code")==code and info.get("corp_cls")==market and norm(info.get("stock_name"))==norm(s["name"]),"COMPANY_IDENTITY_MISMATCH")
            listing=dart.js("list.json",corp_code=corp,bgn_de=(today-timedelta(days=730)).strftime("%Y%m%d"),end_de=today.strftime("%Y%m%d"),pblntf_ty="A",last_reprt_at="Y",page_count=100,page_no=1)
            require(listing and str(listing.get("total_page"))=="1" and isinstance(listing.get("list"),list),"REPORT_LIST_EMPTY_OR_INCOMPLETE")
            rep=choose_report(listing["list"],corp,code,market,today);require(rep,"NO_VALID_PERIODIC_REPORT")
            receipt=rep["rcept_no"];raw=dart.zipped("document.xml",rcept_no=receipt)
            _,text=business_section(raw)
            rec.update(status="SECTION_VERIFIED",corp_code=corp,rcept_no=receipt,report_nm=rep["report_nm"],rcept_dt=rep["rcept_dt"],source_url="https://dart.fss.or.kr/dsaf001/main.do?rcpNo="+receipt,document_sha256=sha(raw),section_sha256=sha(text.encode()),section_chars=len(text),candidates=candidates(text))
        except Reject as e: rec.update(status=str(e))
        except Stop as e:
            rec.update(status=str(e));out["records"].append(rec);out["status"]="STOPPED";break
        out["records"].append(rec)
    out["calls"]=dart.calls;out["requested"]=len(stocks);out["processed"]=len(out["records"])
    verified=[r for r in out["records"] if r["status"]=="SECTION_VERIFIED"]
    out["verified_sections"]=len(verified);out["candidate_links"]=sum(len(r["candidates"]) for r in verified)
    out["calibration_overlap"]=[{"code":r["code"],"reference_labels":r["reference_labels"],"overlap":sorted(set(r["reference_labels"])&{c["label"] for c in r["candidates"]})} for r in verified if r["group"]=="CALIBRATION"]
    return out
def main():
    p=argparse.ArgumentParser();p.add_argument("--input",type=Path,required=True);p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    today=datetime.now(KST).date();a.output.parent.mkdir(parents=True,exist_ok=True)
    try: report=run(Dart(os.environ.get("DART_API_KEY","")),json.loads(a.input.read_text(encoding="utf-8")),today)
    except (Stop,Reject) as e: report={"status":str(e),"writes":0}
    except Exception: report={"status":"SANITIZED_FAILURE","writes":0}
    a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("BLUE_DART_THEME_PILOT",json.dumps({k:v for k,v in report.items() if k not in ("records","calibration_overlap")},ensure_ascii=False))
    if report["status"]!="INSPECT_ONLY" or not report.get("verified_sections"): raise SystemExit(1)
if __name__=="__main__": main()
