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
def tag_name(e):
    return e.tag.split("}")[-1].upper() if isinstance(e.tag,str) else ""
def heading_kind(text):
    # Roman numerals may be Unicode or ASCII; spaces and punctuation vary.
    import unicodedata
    value=re.sub(r"[\s.．。·:：\-]+","",unicodedata.normalize("NFKC",text)).upper()
    if value=="II사업의내용": return "BUSINESS"
    if value=="III재무에관한사항": return "FINANCIAL"
    return None
def parse_report_xml(data,diag):
    """Strict XML first, then bounded character-token normalization with diagnostics.
    No arbitrary malformed-XML recovery, no external DTD/network fetch, no ignored bytes.
    """
    errors=[]
    def attempt(value,stage):
        try:
            return ET.fromstring(value)
        except (ET.ParseError,UnicodeError,LookupError,ValueError) as e:
            # Do not emit arbitrary exception strings (may contain source text).
            detail={"stage":stage,"type":type(e).__name__}
            if isinstance(e,ET.ParseError):
                detail.update(code=e.code,line=e.position[0],column=e.position[1])
            errors.append(detail)
            return None
    info={"errors":errors,"encoding":"UNSPECIFIED","mode":"FAILED","entity_replacements":{}}
    if len(diag.setdefault("parse_details",[]))<10: diag["parse_details"].append(info)
    # Only bounded, fixed encoding names are recorded, never raw document excerpts.
    match=re.match(br'\s*<\?xml[^?]{0,512}\bencoding\s*=\s*["\']([A-Za-z0-9_.-]{1,30})["\']',data[:1024],re.I)
    declared=match.group(1).decode("ascii").lower() if match else None
    codecs={"utf-8":"utf-8-sig","utf8":"utf-8-sig","euc-kr":"euc-kr","euc_kr":"euc-kr","ks_c_5601-1987":"cp949","cp949":"cp949","ms949":"cp949","uhc":"cp949","us-ascii":"ascii","ascii":"ascii","utf-16":"utf-16","utf-16le":"utf-16-le","utf-16be":"utf-16-be"}
    info["encoding"]=declared if declared in codecs else ("OTHER" if declared else "UNSPECIFIED")
    # Expat does not fetch external DTDs; reject explicit entity definitions
    # rather than resolve custom or external entities.
    if re.search(br'<!ENTITY\b',data,re.I):
        info["mode"]="REJECT_ENTITY_DECLARATION";return None
    root=attempt(data,"RAW_STRICT")
    if root is not None:
        info["mode"]="RAW_STRICT";return root
    encoding="utf-16" if data.startswith((b"\xff\xfe",b"\xfe\xff")) else codecs.get(declared,"utf-8-sig" if declared is None else None)
    if not encoding:return None
    try: decoded=data.decode(encoding,errors="strict")
    except (UnicodeError,LookupError):
        errors.append({"stage":"DECODE","type":"STRICT_DECODE_FAILED"});return None
    if re.search(r'<!ENTITY\b',decoded,re.I):
        info["mode"]="REJECT_ENTITY_DECLARATION";return None
    root=attempt(decoded,"UNICODE_STRICT")
    if root is not None:
        info["mode"]="UNICODE_STRICT";return root
    # V3 live reports all failed with code 4. Do not assume which token:
    # record only character category / punctuation and control counts.
    from dart_xml_compat import normalize_xml_tokens,error_profile
    err=errors[-1]
    if "line" in err:
        info["error_profile"]=error_profile(decoded,err["line"],err["column"])
    if err.get("code") not in (4,11):return None
    fixed,counts=normalize_xml_tokens(decoded)
    info["normalizations"]=counts
    info["entity_replacements"]={k.split(":",1)[1]:v for k,v in counts.items() if k.startswith("html_reference:")}
    if not counts:return None
    # Never use tolerant XML recovery. A second strict parse must succeed.
    only_entities=all(k.startswith("html_reference:") for k in counts)
    mode="HTML_CHARACTER_REFS_STRICT" if only_entities else "INVALID_TOKEN_NORMALIZED_STRICT"
    root=attempt(fixed,mode)
    if root is not None:
        info["mode"]=mode
        info["normalized_xml_sha256"]=sha(fixed.encode("utf-8"))
    elif "line" in errors[-1]:
        info["normalized_error_profile"]=error_profile(fixed,errors[-1]["line"],errors[-1]["column"])
    return root

def business_section(raw,diagnostic=None):
    # Keep the exact heading semantics. Support a heading nested in a wrapper,
    # and reports that put the next chapter at the same level as the heading.
    # A long arbitrary text slice or whole-document fallback is not evidence.
    diag={"xml_files":0,"xml_parsed":0,"xml_parse_failed":0,"business_headings":0,
          "financial_headings":0,"structural_candidates":0,"bounded_candidates":0}
    hits=[]
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        info=z.infolist()
        require(len(info)<=100 and sum(x.file_size for x in info)<=MAX_XML,"ZIP_LIMIT")
        for item in info:
            if not item.filename.lower().endswith(".xml"): continue
            diag["xml_files"]+=1
            data=z.read(item)
            root=parse_report_xml(data,diag)
            if root is None:
                diag["xml_parse_failed"]+=1
                continue
            diag["xml_parsed"]+=1
            parents={child:parent for parent in root.iter() for child in parent}
            headings=[]
            for e in root.iter():
                # TITLE or explicit HTML-style headings only, never generic
                # paragraph/cell mentions or table-of-contents link text.
                if tag_name(e) not in {"TITLE","H1","H2","H3","H4","H5","H6"}: continue
                kind=heading_kind("".join(e.itertext()))
                if kind:
                    headings.append((e,kind))
                    diag["business_headings" if kind=="BUSINESS" else "financial_headings"]+=1
            for e,kind in headings:
                if kind!="BUSINESS": continue
                ancestors=[];cur=e
                while cur in parents:
                    cur=parents[cur];ancestors.append(cur)
                if any(tag_name(x) in {"TABLE","TOC","TABLE-OF-CONTENTS","CONTENTS","A"} for x in ancestors): continue
                # Prefer a section container with no other chapter heading.
                for node in ancestors:
                    if not re.fullmatch(r"SECTION(?:-\d+)?",tag_name(node)): continue
                    inside=list(node.iter())
                    kinds=[k for h,k in headings if h in inside]
                    if kinds!=["BUSINESS"]: continue
                    text=re.sub(r"\s+"," "," ".join(node.itertext())).strip()
                    if 1000<=len(text)<=2000000:
                        hits.append((item.filename,text));diag["structural_candidates"]+=1;break
                else:
                    # Explicit II/III sibling bounds, including chapter wrappers.
                    # Never cross a missing/ambiguous financial boundary.
                    cur=e
                    while cur in parents:
                        par=parents[cur];children=list(par);start=children.index(cur)
                        # The start wrapper itself must not contain the financial chapter.
                        if any(k=="FINANCIAL" for h,k in headings if h in set(cur.iter())): break
                        ends=[]
                        for j in range(start+1,len(children)):
                            sub=set(children[j].iter())
                            if any(k=="FINANCIAL" and h in sub for h,k in headings): ends.append(j)
                        if len(ends)==1:
                            block=children[start:ends[0]]
                            nodes={x for n in block for x in n.iter()}
                            if [k for h,k in headings if h in nodes]==["BUSINESS"]:
                                text=re.sub(r"\s+"," "," ".join(" ".join(n.itertext()) for n in block)).strip()
                                if 1000<=len(text)<=2000000:
                                    hits.append((item.filename,text));diag["bounded_candidates"]+=1;break
                        cur=par
    if diagnostic is not None: diagnostic.update(diag)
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
def run(dart,universe,today,section_reader=business_section):
    stocks=universe["stocks"]
    require(universe.get("schema")=="BLUE_DART_THEME_PILOT_INPUT_V1" and universe.get("receipt_day")==today.isoformat() and 1<=len(stocks)<=20,"UNIVERSE_INVALID")
    require(len({s["code"] for s in stocks})==len(stocks),"DUPLICATE_INPUT")
    cmapraw=dart.zipped("corpCode.xml"); cmap=corp_map(cmapraw)
    out={"schema":"BLUE_DART_THEME_PILOT_V1","status":"INSPECT_ONLY","reference_day":universe["reference_day"],"eod_sha256":universe["eod_sha256"],"receipt_day":today.isoformat(),"corp_map_sha256":sha(cmapraw),"records":[],"writes":0,"rules_version":"MENTIONS_V1","section_parser_version":"STRUCTURAL_V4_TOKEN_COMPAT","limits":["NOT_THEME_MEMBERSHIP","NO_NEGATION_OR_REVENUE_VALIDATION","CALIBRATION_NOT_INDEPENDENT_ACCURACY","NO_RAW_REPORT_EXPORT"]}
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
            receipt=rep["rcept_no"]
            rec.update(corp_code=corp,rcept_no=receipt,report_nm=rep["report_nm"],rcept_dt=rep["rcept_dt"],source_url="https://dart.fss.or.kr/dsaf001/main.do?rcpNo="+receipt)
            raw=dart.zipped("document.xml",rcept_no=receipt)
            rec["document_sha256"]=sha(raw)
            rec["section_diagnostic"]={}
            _,text=section_reader(raw,rec["section_diagnostic"])
            rec.update(status="SECTION_VERIFIED",corp_code=corp,rcept_no=receipt,report_nm=rep["report_nm"],rcept_dt=rep["rcept_dt"],source_url="https://dart.fss.or.kr/dsaf001/main.do?rcpNo="+receipt,document_sha256=sha(raw),section_sha256=sha(text.encode()),section_chars=len(text),candidates=candidates(text))
        except Reject as e: rec.update(status=str(e))
        except Stop as e:
            rec.update(status=str(e));out["records"].append(rec);out["status"]="STOPPED";break
        out["records"].append(rec)
    out["calls"]=dart.calls;out["requested"]=len(stocks);out["processed"]=len(out["records"])
    verified=[r for r in out["records"] if r["status"]=="SECTION_VERIFIED"]
    out["verified_sections"]=len(verified);out["candidate_links"]=sum(len(r["candidates"]) for r in verified)
    out["section_success_rate"]=len(verified)/len(stocks)
    if out["status"]=="INSPECT_ONLY" and (len(verified)*10<len(stocks)*9 or not out["candidate_links"]): out["status"]="SECTION_QUALITY_GATE_FAILED"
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
