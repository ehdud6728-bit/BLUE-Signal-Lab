"""Read-only replay of exact public filing receipts. No whole filings in public artifacts.
Compare existing full-document parser with independently bounded, strictly parsed chapter.
No production classification or mutation.
"""
import argparse, io, json, os, re, zipfile
from pathlib import Path
from xml.parsers import expat
from dart_theme_pilot import Dart, Stop, Reject, require, sha, MAX_XML, business_section, heading_kind, tag_name, parse_report_xml, candidates
from dart_xml_compat import normalize_xml_tokens

FIXTURES="""000660|20261116001715|698873f5578a127b86f6f6302f85fb20246d221321d09c3ba5b16acdd35a9656
005930|20261116001482|5104fc0e051b9d32cd9592356f1725b97352d41c70de27a655d5a2d77be5d947
267260|20261116001028|bd3578af1d94ba89b4fec8ab1173273b9d8c26461950efb54815d6e7aed555ef
034020|20261113000856|58e95a4b7534dec84ae3040076fcec5029c9c5d17075335d68124c3c442b9b8e
277810|20261116001655|fdc83e742b707f8a6f59434e4085ccd8baa4ebaf822db045f1be207298d3f528
042700|20261113001455|08019847a643a67acc21b6ceefb852c003b5fd82d1a3bda02be38621430a8e10
373220|20261113000421|003bdd1be4dc20ab9a21a6a7b04aae0b878c37dbd98a5047bc04245646f5b8eb
207940|20261116001659|f9fced5f5aec4d841700a79d267d953f8255de24ba84296b69cdfc288f200258
196170|20261116001577|69026c397e9ff0b3f638ed38dde193fbd3c6d1d64694e06649d8e228668a6f98
247540|20261116001828|0f3830e8654baa24d8fa62814e77281283711b5e19aa2dcf14b5f35da40c5c98
064400|20261116001319|647bf3bd85b5efb6713b4e00b5414544333e699770fd9110b5bb4212b284d6aa
006400|20261116002248|59e90f7a31478fd90ba699c5a05bd79374f194bf7c4fc67ec203cf5d37b69d55
028050|20261116001232|27eb1696d60c4318e53d0eef2fb51fd8cfa6505ccfb18864a6890cb748035b65
066570|20261116000748|bec806e15c58e8ddb809a0d0b7b1a4d9bb79ebdee2fc55798a4f5c08f6cf7776
353200|20261113001465|fb451a007b0d4aadc73b1c2705f89448cdf144c0b8526534c879adfa4494061f
263860|20261112000006|f347cc49d3b74b690e3ad7634fc9ef08c79b7ad285046553d9f8a5f7392605bd
271160|20261116001887|4b884e19001c208476514f1b22183f5590d0aeb1211957fc12a1e95e12b81f97
100790|20261113001394|3b856b04a6f5170459c4459c918b050d444123c6afb6a993b9dea8eb74b915bd
222800|20261113000938|59ddbcab7ccb9db0b74412a73e7bb7a01ac125649976e2eafe2bd55fceba552e
030530|20261116001785|e6ebd1c1563b25f03b4ea88d4ed7423b8e6fa476138f43b39c68626d1c29ec04"""
EXPECTED=[tuple(s.split("|")) for s in FIXTURES.splitlines()]
CONTROLS={"000660","042700","373220","247540","353200"}
# Lexical tokens: comments/CDATA/PI/DTD consumed whole; quoted '>' inside tags
# is not a delimiter. Only SECTION-1/TITLE tags are interpreted; no forgiving tree.
TOKENS=re.compile(r'<!--.*?-->|<!\[CDATA\[.*?\]\]>|<\?.*?\?>|<!DOCTYPE[^>]*>|</?[A-Za-z][A-Za-z0-9_.:-]*(?:\s+(?:[^<>"\']|"[^"]*"|\'[^\']*\')*)?\s*/?>',re.S)
SECTION=re.compile(r'^<(/?)SECTION-1(?:\s|>)',re.I)
TITLE=re.compile(r'^<(/?)TITLE(?:\s|>)',re.I)

def diagnostic_shape(data):
    """Exact parser error code and masked nearby syntax, no disclosure text."""
    p=expat.ParserCreate()
    p.ExternalEntityRefHandler=lambda *args:0
    try:
        p.Parse(data,True)
        return {"status":"STRICT_OK"}
    except expat.ExpatError as e:
        pos=p.ErrorByteIndex
        if not 0<=pos<=len(data):return {"status":"STRICT_ERROR","code":e.code}
        # ASCII punctuation and whitespace only. All letters/digits/non-ASCII
        # bytes are mapped to X. No original names, attributes, values or prose.
        keep=b'<>&;=/"\'[]!?-.: \r\n\t'
        mask=lambda v:"".join(chr(c) if c in keep else "X" for c in v)
        return {"status":"STRICT_ERROR","code":e.code,"line":e.lineno,"column":e.offset,
                "byte_index":pos,"before_shape":mask(data[max(0,pos-48):pos]),
                "after_shape":mask(data[pos:pos+48])}

def section_spans(text):
    """Find explicit top-level section spans and unique chapter title anchors.
    Reject nested SECTION-1, unmatched section/title, TOC or multiple anchors.
    """
    spans=[]; active=None; title_start=None; titles=[]
    for m in TOKENS.finditer(text):
        token=m.group()
        sec=SECTION.match(token)
        title=TITLE.match(token)
        if sec:
            if sec.group(1):
                require(active is not None and title_start is None,"REPLAY_SECTION_UNBALANCED")
                spans.append((active,m.end(),titles));active=None;titles=[]
            else:
                require(active is None and not token.endswith("/>"),"REPLAY_SECTION_NESTED")
                active=m.start();titles=[]
        elif title and active is not None:
            if title.group(1):
                require(title_start is not None,"REPLAY_TITLE_UNBALANCED")
                # Only explicit headings, no inferred paragraph matches.
                raw=text[title_start:m.start()]
                if "<" not in raw and "&" not in raw:
                    kind=heading_kind(raw)
                    if kind: titles.append(kind)
                title_start=None
            else:
                require(title_start is None and not token.endswith("/>"),"REPLAY_TITLE_NESTED")
                title_start=m.end()
    require(active is None and title_start is None,"REPLAY_SECTION_UNBALANCED")
    b=[i for i,s in enumerate(spans) if "BUSINESS" in s[2]]
    fin=[i for i,s in enumerate(spans) if "FINANCIAL" in s[2]]
    require(len(b)==1 and len(fin)==1 and fin[0]==b[0]+1,"REPLAY_UNIQUE_ADJACENT_CHAPTERS_REQUIRED")
    start,end,kinds=spans[b[0]]
    require(kinds==["BUSINESS"] and spans[fin[0]][2]==["FINANCIAL"],"REPLAY_CHAPTER_AMBIGUOUS")
    return start,end

def fragment(raw):
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        info=z.infolist()
        require(len(info)<=100 and sum(x.file_size for x in info)<=MAX_XML,"ZIP_LIMIT")
        xs=[x for x in info if x.filename.lower().endswith(".xml")]
        require(len(xs)==1,"REPLAY_SINGLE_XML_REQUIRED")
        data=z.read(xs[0])
    text=data.decode("utf-8-sig",errors="strict")
    require(not re.search(r'<!ENTITY\b|<!DOCTYPE[^>]*\[',text,re.I|re.S),"REPLAY_ENTITY_DECLARATION")
    start,end=section_spans(text)
    part=text[start:end]
    require(0<len(part)<=MAX_XML,"REPLAY_FRAGMENT_LIMIT")
    # Exact fragment from original document; use existing bounded strict
    # compatibility parser, not a recover/HTML tree. Validate chapter again.
    diag={}
    root=parse_report_xml(part.encode("utf-8"),diag)
    require(root is not None and tag_name(root)=="SECTION-1","REPLAY_FRAGMENT_STRICT_FAILED")
    titles=[heading_kind("".join(e.itertext())) for e in root.iter() if tag_name(e)=="TITLE"]
    require([x for x in titles if x]==["BUSINESS"],"REPLAY_FRAGMENT_TITLE_MISMATCH")
    value=re.sub(r"\s+"," "," ".join(root.itertext())).strip()
    require(1000<=len(value)<=2000000,"REPLAY_FRAGMENT_LENGTH")
    return value,{"source_xml_sha256":sha(data),"fragment_sha256":sha(part.encode("utf-8")),
                  "fragment_start_char":start,"fragment_end_char":end,"parser":diag}

def replay_one(raw):
    out={}
    try:
        _,whole=business_section(raw)
        out["whole_status"]="OK";out["whole_section_sha256"]=sha(whole.encode())
    except Reject as e:out["whole_status"]=str(e)
    try:
        value,meta=fragment(raw)
        out.update(fragment_status="OK",fragment=meta,section_chars=len(value),
                   fragment_section_sha256=sha(value.encode()),candidate_labels=[c["label"] for c in candidates(value)])
        if out["whole_status"]=="OK":
            out["control_equal"]=out["whole_section_sha256"]==out["fragment_section_sha256"]
    except Reject as e:out["fragment_status"]=str(e)
    except (UnicodeError,zipfile.BadZipFile):out["fragment_status"]="REPLAY_DECODE_OR_ZIP_FAILURE"
    # Reproduce whole-document failure directly on original and normalized bytes.
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        xs=[x for x in z.infolist() if x.filename.lower().endswith(".xml")]
        if len(xs)==1 and xs[0].file_size<=MAX_XML:
            data=z.read(xs[0]);out["original_syntax"]=diagnostic_shape(data)
            try:
                text=data.decode("utf-8-sig",errors="strict")
                fixed,counts=normalize_xml_tokens(text)
                out["normalized_syntax"]=diagnostic_shape(fixed.encode("utf-8"))
                out["normalizations"]=counts
            except UnicodeError:out["normalized_syntax"]={"status":"DECODE_FAILED"}
    return out

def main():
    p=argparse.ArgumentParser();p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    a.output.parent.mkdir(parents=True,exist_ok=True)
    records=[];status="INSPECT_ONLY"
    try:
        api=Dart(os.environ.get("DART_API_KEY",""))
        for code,receipt,expected in EXPECTED:
            row={"code":code,"receipt":receipt,"expected_zip_sha256":expected,"control":code in CONTROLS}
            try:
                raw=api.zipped("document.xml",rcept_no=receipt)
                actual=sha(raw);row["actual_zip_sha256"]=actual
                if actual!=expected:
                    # Exact raw ZIP not matched; do not call it the same input.
                    row["status"]="ORIGINAL_HASH_MISMATCH"
                else:
                    row["status"]="ORIGINAL_HASH_MATCH";row.update(replay_one(raw))
            except Reject as e:row["status"]=str(e)
            except Stop as e:
                row["status"]=str(e);records.append(row);status="STOPPED";break
            records.append(row)
    except Stop as e:status=str(e)
    except Exception:status="SANITIZED_FAILURE"
    matched=[r for r in records if r.get("status")=="ORIGINAL_HASH_MATCH"]
    controls=[r for r in matched if r["control"]]
    recovered=[r for r in matched if not r["control"] and r.get("whole_status")!="OK" and r.get("fragment_status")=="OK"]
    report={"schema":"BLUE_DART_FIXED_REPLAY_V1","status":status,"requested":len(EXPECTED),
            "processed":len(records),"exact_zip_matches":len(matched),
            "whole_ok":sum(r.get("whole_status")=="OK" for r in matched),
            "fragment_ok":sum(r.get("fragment_status")=="OK" for r in matched),
            "controls_equal":sum(r.get("control_equal") is True for r in controls),
            "recovered":len(recovered),"writes":0,"records":records,
            "limits":["EXPERIMENT_ONLY","NO_RAW_FILINGS_EXPORTED","NOT_THEME_VALIDATION"]}
    a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("BLUE_DART_FIXED_REPLAY",json.dumps({k:v for k,v in report.items() if k!="records"}))
    if status!="INSPECT_ONLY" or len(matched)!=len(EXPECTED) or report["controls_equal"]!=len(CONTROLS) or report["fragment_ok"]<18:
        raise SystemExit(1)
if __name__=="__main__":main()
