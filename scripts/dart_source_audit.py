"""Post-replay technical validation only. No membership inference or production writes.
DART HTML view and API XML are two representations of the same filing, not
independent evidence of the company's commercial business.
"""
import argparse, json, os, re, time, urllib.request, urllib.parse, urllib.error
from pathlib import Path
from datetime import datetime
from html.parser import HTMLParser
from collections import Counter
from dart_theme_pilot import Dart, Stop, Reject, NoRedirect, require, sha, KST, run, parse_report_xml, candidates, heading_kind
from dart_angle_replay import exact_fragment, normalize_angles, project
from dart_fixed_replay import EXPECTED
from dart_xml_compat import normalize_xml_tokens

KNOWN=set("A COL COLGROUP IMAGE IMG IMG-CAPTION LIBRARY P PGBRK SECTION-1 SECTION-2 SPAN TABLE TBODY TD TH THEAD TITLE TR".split())
RECOVERED={
"005930":"e4ae923c8709a0533e1b570fab6ec44c7e5fe48d281a961c624fa9ae6e0b7e3e",
"028050":"8ecd567ae7fdc0eb51a5d3e01e343c33dd24bb5326b2f9638b92ab13436ad31b",
"030530":"9dc30d3f6042688eb1ed40d2e7ea2110bf8dc54e3f89fab5b4c0bc201283906c",
"034020":"085414e3113e5b32c724bce1605ee60eea519f198f10bc79344927b393e1b6fa",
"064400":"5e3af3490072e53ed73c6a45e420de282666bd3da6a15f325e7759aab7dc07e0",
"066570":"ee88dd8b99aa0e5c0409a3d9d461b162d9a172a86c40d99ad3ac7b33bd2f1400",
"100790":"36d76a0a9845d0c84d2c29dd3356de2401e6ecd89ca6b54d1001bcf27fa82725",
"196170":"bcbea32f0c414f1f029492fc7fc3a86e0f43cd2858c10f5bab41310a0a0f6867",
"222800":"e26fc580d62bb80567f104333fac49d047e633a71d8e520191d0b8bc362d8189",
"263860":"cef5839810e14019ead1380e8f2c55646932195505efa8b2ef0eabf2414ee9c9",
}
# Direct HTML navigation: only accept a unique exact business chapter with
# all explicit same-receipt numeric parameters. No JS execution, guessing
# document IDs, full-document fallback, login or access-control bypass.
Q=r"""["']"""
VALUE=r"""["']([^"'\r\n]{1,160})["']"""
FIELDS=("rcpNo","dcmNo","eleId","offset","length","dtd")
def viewer_params(html,receipt):
    found=[]
    node_text=re.compile(r"\b(node\d*|treeNode\d*)\s*\[\s*"+Q+r"text"+Q+r"\s*\]\s*=\s*"+VALUE+r"\s*;",re.I)
    hits=list(node_text.finditer(html))
    for i,m in enumerate(hits):
        if heading_kind(m.group(2))!="BUSINESS":continue
        block=html[m.end():hits[i+1].start() if i+1<len(hits) else min(len(html),m.end()+5000)]
        obj=m.group(1); vals={}
        for k in FIELDS:
            matches=re.findall(r"\b"+re.escape(obj)+r"\s*\[\s*"+Q+re.escape(k)+Q+r"\s*\]\s*=\s*"+VALUE+r"\s*;",block)
            if len(matches)==1:vals[k]=matches[0]
        if len(vals)==6:found.append(vals)
    # Older tree-object syntax, exact text plus subsequent viewDoc args.
    for m in re.finditer(r"\btext\s*:\s*"+VALUE+r"\s*,",html):
        if heading_kind(m.group(1))!="BUSINESS":continue
        block=re.split(r"\btext\s*:",html[m.end():m.end()+1800],maxsplit=1)[0]
        pattern=r"\bviewDoc\s*\(\s*"+r"\s*,\s*".join([VALUE]*6)+r"\s*\)"
        args=re.findall(pattern,block)
        if len(args)==1:found.append(dict(zip(FIELDS,args[0])))
    valid=[]
    for d in found:
        if d["rcpNo"]!=receipt or not all(re.fullmatch(r"\d{1,15}",d[k]) for k in FIELDS[:5]):continue
        if int(d["length"])<=0 or not re.fullmatch(r"dart[0-9]{1,2}\.xsd",d["dtd"]):continue
        if d not in valid:valid.append(d)
    require(len(valid)==1,"VIEWER_CHAPTER_NOT_UNIQUE_OR_UNSUPPORTED")
    return valid[0]

class Visible(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.body=False;self.hidden=[];self.parts=[]
    def handle_starttag(self,tag,attrs):
        if tag=="body":self.body=True
        if tag in ("script","style","noscript","template","head"):self.hidden.append(tag)
    def handle_endtag(self,tag):
        if tag in self.hidden:
            while self.hidden:
                if self.hidden.pop()==tag:break
        if tag=="body":self.body=False
    def handle_data(self,data):
        if self.body and not self.hidden:self.parts.append(data)
def rendered_text(html):
    parser=Visible();parser.feed(html);parser.close()
    result=re.sub(r"\s+"," "," ".join(parser.parts)).strip()
    require(1000<=len(result)<=2000000,"VIEWER_BODY_LENGTH")
    # Accept only a chapter-specific response, not error page or other chapter.
    prefix=re.sub(r"\s+","",result[:120])
    require(bool(re.match(r"(?:II|Ⅱ)[.．]?\s*사업의내용",prefix)),"VIEWER_HEADING_MISSING")
    return result

def get_html(opener,path,params):
    url="https://dart.fss.or.kr"+path+"?"+urllib.parse.urlencode(params)
    time.sleep(1)
    try:
        req=urllib.request.Request(url,headers={"User-Agent":"BLUE-Signal-Lab research audit","Accept":"text/html"})
        with opener.open(req,timeout=30) as r:
            raw=r.read(15*1024*1024+1)
            require(len(raw)<=15*1024*1024,"VIEWER_SIZE")
            charset=r.headers.get_content_charset() or "utf-8"
            require(charset.lower() in ("utf-8","utf8","euc-kr","cp949"),"VIEWER_ENCODING")
        return raw.decode(charset,errors="strict"),sha(raw)
    except urllib.error.HTTPError as e:
        if e.code in (401,403,429):raise Stop("VIEWER_ACCESS_OR_RATE_LIMIT") from None
        raise Reject("VIEWER_HTTP_ERROR") from None
    except (Stop,Reject):raise
    except Exception:raise Reject("VIEWER_UNAVAILABLE") from None

def compare_texts(xml,html):
    # No punctuation/letter removal. Whitespace-only normalization.
    compact=lambda s:re.sub(r"\s+","",s)
    a,b=compact(xml),compact(html)
    require(len(a)>=500 and len(b)>=500,"COMPARISON_TOO_SHORT")
    # Similarity is descriptive only; only full normalized equality counts.
    grams=lambda s:Counter(s[i:i+4] for i in range(len(s)-3))
    g,h=grams(a),grams(b)
    overlap=sum((g&h).values())
    return {"exact_text_equal":a==b,"xml_compact_sha256":sha(a.encode()),"viewer_compact_sha256":sha(b.encode()),
            "xml_chars":len(a),"viewer_chars":len(b),"xml_4gram_coverage":round(overlap/sum(g.values()),6),
            "viewer_4gram_coverage":round(overlap/sum(h.values()),6),
            "xml_candidate_labels":[x["label"] for x in candidates(xml)],
            "viewer_candidate_labels":[x["label"] for x in candidates(html)]}

def section_reader(raw,diag):
    part=exact_fragment(raw)
    # Strict original section first; only use the frozen experimental
    # normalization if it fails. Keep transformation counts and hashes.
    strict_diag={}
    root=parse_report_xml(part.encode(),strict_diag)
    diag["original_fragment_sha256"]=sha(part.encode());diag["initial_parser"]=strict_diag
    if root is not None:
        diag["method"]="ORIGINAL_OR_V4_STRICT"
        return "",project(root)
    angled,angles=normalize_angles(part,KNOWN)
    fixed,tokens=normalize_xml_tokens(angled)
    diag.update(method="PROVISIONAL_ANGLE",angle_changes=angles,token_changes=tokens,
                normalized_fragment_sha256=sha(fixed.encode()))
    recovered_diag={};root=parse_report_xml(fixed.encode(),recovered_diag)
    diag["recovered_parser"]=recovered_diag
    require(root is not None,"HOLDOUT_FRAGMENT_FAILED")
    return "",project(root)

def fixed_audit(api):
    rows=[];opener=urllib.request.build_opener(NoRedirect())
    for code,receipt,expected in EXPECTED:
        if code not in RECOVERED:continue
        row={"code":code,"receipt":receipt,"source_url":"https://dart.fss.or.kr/dsaf001/main.do?rcpNo="+receipt};rows.append(row)
        try:
            raw=api.zipped("document.xml",rcept_no=receipt)
            require(sha(raw)==expected,"ORIGINAL_HASH_MISMATCH")
            _,text=section_reader(raw,{})
            require(sha(text.encode())==RECOVERED[code],"RECOVERED_DIGEST_MISMATCH")
            row["xml_digest_match"]=True
            html,main_hash=get_html(opener,"/dsaf001/main.do",{"rcpNo":receipt})
            params=viewer_params(html,receipt)
            view,view_hash=get_html(opener,"/report/viewer.do",params)
            other=rendered_text(view)
            row.update(main_html_sha256=main_hash,viewer_html_sha256=view_hash,viewer_params=params,**compare_texts(text,other))
            row["status"]="EXACT_TEXT_MATCH" if row["exact_text_equal"] else "REVIEW_DIFFERENCE"
        except Stop as e:row["status"]=str(e);break
        except Reject as e:row["status"]=str(e)
        except (UnicodeError,ValueError):row["status"]="SOURCE_FORMAT_REJECTED"
    return {"schema":"BLUE_DART_VIEWER_AUDIT_V1","requested":len(RECOVERED),"processed":len(rows),
            "xml_digest_matches":sum(bool(r.get("xml_digest_match")) for r in rows),
            "exact_matches":sum(r.get("exact_text_equal") is True for r in rows),
            "writes":0,"records":rows,"limits":["SAME_FILING_DIFFERENT_REPRESENTATION","NO_THEME_ACCURACY_VALIDATION","NO_RAW_EXPORT"]}

def main():
    p=argparse.ArgumentParser();p.add_argument("--mode",choices=("viewer","holdout"),required=True);p.add_argument("--input",type=Path);p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    a.output.parent.mkdir(parents=True,exist_ok=True)
    try:
        api=Dart(os.environ.get("DART_API_KEY",""))
        if a.mode=="viewer":
            report=fixed_audit(api)
            passed=report["exact_matches"]==10
        else:
            universe=json.loads(a.input.read_text(encoding="utf-8"))
            require(len(universe["stocks"])==20 and not ({s["code"] for s in universe["stocks"]}&{r[0] for r in EXPECTED}) and all(s["group"]=="HOLDOUT" for s in universe["stocks"]),"HOLDOUT_CONTAMINATED")
            report=run(api,universe,datetime.now(KST).date(),section_reader=section_reader)
            report["schema"]="BLUE_DART_UNSEEN_EXTRACTION_V1"
            report["section_parser_version"]="FROZEN_ANGLE_HOLDOUT_V1"
            report["provisional_extractions"]=report.get("verified_sections",0)
            report["limits"].append("EXTRACTION_ONLY_NOT_SOURCE_OR_THEME_VERIFIED")
            for row in report["records"]:
                if row["status"]=="SECTION_VERIFIED":row["status"]="PROVISIONAL_EXTRACTED"
            passed=report["provisional_extractions"]>=18 and report["processed"]==20
        report["gate_passed"]=passed
    except (Reject,Stop) as e:report={"status":str(e),"gate_passed":False,"writes":0}
    except Exception:report={"status":"SANITIZED_FAILURE","gate_passed":False,"writes":0}
    a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("BLUE_DART_SOURCE_AUDIT",json.dumps({k:v for k,v in report.items() if k not in ("records","calibration_overlap")},ensure_ascii=False))
    if not report["gate_passed"]:raise SystemExit(1)
if __name__=="__main__":main()
