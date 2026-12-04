"""Experimental literal angle-label handling on fixed original DART receipts.
Never promote recovered text or candidate mentions to production. A strict
parse after a change is not proof that the change represents the source.
"""
import argparse, io, json, os, re, zipfile
from collections import Counter
from pathlib import Path
from dart_theme_pilot import Dart, Reject, Stop, require, sha, MAX_XML, parse_report_xml, heading_kind, tag_name, candidates
from dart_fixed_replay import EXPECTED, section_spans, diagnostic_shape, fragment
from dart_xml_compat import normalize_xml_tokens

BASELINE = {
 "000660":"7af2cfa939adced65610e1c42c7ce041361bf041ad72d76cd29558e97f6b6e36",
 "267260":"5d102f2eb82176a56c49d79b45a6776d58ffc1cbcdeadb4ba94a8b81e2f9ec30",
 "277810":"33c827e1845ade4dd9e9e7f1b927c48fc09416ef0cc462a0f976b8ce2c9954b0",
 "042700":"c05fc674b98c75e358a715956c05980504d412fead9229aa4455e16a083104f7",
 "373220":"04fc120e1cbd3cbb219bdd6ebff1f0997d7830ba8746c471019e1807cb3ca5e0",
 "207940":"e0c09ae62546f4e915cb1b40c7711ada354a1f6c2bea241fbc404045f6d819c9",
 "247540":"1fa95dd82d06ae8b5b205e7fe24fabe3b770cfcb672c6b9464bb6fce9d327e72",
 "006400":"66c5bd55d083cdf95d781390b81bb2d4238f48a3884d741b40634fc1e4fcb8af",
 "353200":"612f8e1a5f259e68fe1194e6fb990e61870770d4eb290a96eeeeeab6c0a481f4",
 "271160":"db3aa312d0e9ecc941b7d4c774d864d4c020f45f9f9c17b9b99cba58a336880e",
}
# Match well-formed tags separately from bounded text in angle brackets.
# Protect quoted attributes and comments/CDATA/PI. Do not repair tag nesting.
NAME=r"(?:[^\W\d]|_)[\w.:-]*"
MARKUP=re.compile(r'<!--.*?-->|<!\[CDATA\[.*?\]\]>|<\?.*?\?>|<!DOCTYPE[^>]*>|</?'+NAME+r'(?:\s+'+NAME+r'\s*=\s*(?:"[^"]*"|\'[^\']*\'))*\s*/?>',re.S)
ANGLE=re.compile(r'<[^<>\r\n]{1,180}>')
CLOSE=re.compile(r'</\s*('+NAME+r')\s*>')
LEADING=re.compile(r'^\s*('+NAME+r')')
LABEL=re.compile(r'[\w\s.,:·%()+\-~/&;]+',re.UNICODE)
def normalize_angles(text,known):
    """Keep actual tags, paired names and protected markup unchanged.
    Only classify simple unpaired Korean labels as provisional text, or
    escape '<' when followed by whitespace/digit (not an XML tag opener).
    No arbitrary deletion, stack repair, or unknown ASCII tag conversion.
    """
    closing={m.group(1).upper() for m in CLOSE.finditer(text)}
    counts=Counter(); out=[]; cursor=0
    while True:
        pos=text.find("<",cursor)
        if pos<0:
            out.append(text[cursor:]);break
        out.append(text[cursor:pos])
        m=MARKUP.match(text,pos)
        if m:
            token=m.group(); n=LEADING.match(token[1:])
            name=n.group(1).upper() if n else ""
            plain=(n and token[1:-1].strip()==n.group(1) and not token.endswith("/>"))
            # A valid XML tag can still be an ordinary bracketed heading in
            # these reports. Never rewrite known, paired or ASCII-only names.
            if plain and name not in known and name not in closing and re.search(r"[가-힣]",n.group(1)):
                counts["UNPAIRED_KOREAN_LABEL"]+=1
                out.append("&lt;"+token[1:-1]+"&gt;")
            else:out.append(token)
            cursor=m.end();continue
        a=ANGLE.match(text,pos)
        if a:
            token=a.group(); inner=token[1:-1]
            n=LEADING.match(inner); name=n.group(1).upper() if n else ""
            # Explicit space/digit opener cannot begin an XML tag.
            invalid_opener=bool(re.match(r"[\s0-9]",inner))
            plausible_label=(bool(re.search(r"[가-힣]",inner)) and bool(LABEL.fullmatch(inner)) and
                              name not in known and name not in closing and
                              not inner.lstrip().startswith(("/", "!", "?")))
            if invalid_opener or plausible_label:
                counts["INVALID_OPENER_LABEL" if invalid_opener else "UNPAIRED_KOREAN_LABEL"]+=1
                out.append("&lt;"+inner+"&gt;");cursor=a.end();continue
        # Bare comparison sign, e.g. '< 5', without a closing '>'.
        # Do not escape the '<' of unknown or broken markup.
        if pos+1<len(text) and re.match(r"[\s0-9]",text[pos+1]):
            counts["BARE_LESS_THAN"]+=1;out.append("&lt;")
        else:out.append("<")
        cursor=pos+1
    return "".join(out),dict(sorted(counts.items()))

def exact_fragment(raw):
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        info=z.infolist()
        require(len(info)<=100 and sum(x.file_size for x in info)<=MAX_XML,"ANGLE_ZIP_LIMIT")
        xs=[x for x in info if x.filename.lower().endswith(".xml")]
        require(len(xs)==1,"ANGLE_SINGLE_XML_REQUIRED")
        data=z.read(xs[0])
    text=data.decode("utf-8-sig",errors="strict")
    require(not re.search(r'<!ENTITY\b|<!DOCTYPE[^>]*\[',text,re.I|re.S),"ANGLE_ENTITY_DECLARATION")
    start,end=section_spans(text)
    return text[start:end]

def project(root):
    require(root is not None and tag_name(root)=="SECTION-1","ANGLE_ROOT_INVALID")
    titles=[heading_kind("".join(e.itertext())) for e in root.iter() if tag_name(e)=="TITLE"]
    require([x for x in titles if x]==["BUSINESS"],"ANGLE_CHAPTER_INVALID")
    value=re.sub(r"\s+"," "," ".join(root.itertext())).strip()
    require(1000<=len(value)<=2000000,"ANGLE_LENGTH_INVALID")
    return value

def inspect_angles(part,known):
    # Keep existing normalizations and raw/normalized evidence separate.
    # Normalizing angle tokens before ampersands protects real markup.
    angled,counts=normalize_angles(part,known)
    fixed,token_counts=normalize_xml_tokens(angled)
    diag={}
    root=parse_report_xml(fixed.encode("utf-8"),diag)
    result={"angle_changes":counts,"token_changes":token_counts,
            "original_fragment_sha256":sha(part.encode("utf-8")),
            "normalized_fragment_sha256":sha(fixed.encode("utf-8")),
            "original_syntax":diagnostic_shape(part.encode("utf-8")),
            "normalized_syntax":diagnostic_shape(fixed.encode("utf-8")),
            "parser":diag}
    if root is None:
        result["status"]="FRAGMENT_STRICT_FAILED"
        return result
    try:value=project(root)
    except Reject as e:result["status"]=str(e);return result
    result.update(status="EXPERIMENTAL_STRICT_OK",section_sha256=sha(value.encode("utf-8")),
                  section_chars=len(value),candidate_labels=[x["label"] for x in candidates(value)])
    return result

def main():
    p=argparse.ArgumentParser();p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    a.output.parent.mkdir(parents=True,exist_ok=True)
    rows=[];status="INSPECT_ONLY";known=set();control_parts=[]
    try:
        api=Dart(os.environ.get("DART_API_KEY",""))
        # Learn structural names only from the ten exact baseline chapters.
        # All reference digests must match before testing any new recovery.
        for code,receipt,expected in sorted(EXPECTED,key=lambda r:(r[0] not in BASELINE,r[0])):
            row={"code":code,"receipt":receipt,"expected_zip_sha256":expected,"control":code in BASELINE}
            rows.append(row)
            try:
                raw=api.zipped("document.xml",rcept_no=receipt)
                row["actual_zip_sha256"]=sha(raw)
                require(row["actual_zip_sha256"]==expected,"ORIGINAL_HASH_MISMATCH")
                row["original_match"]=True
                part=exact_fragment(raw)
                if code in BASELINE:
                    value,_=fragment(raw)
                    require(sha(value.encode())==BASELINE[code],"BASELINE_SECTION_HASH_MISMATCH")
                    root=parse_report_xml(part.encode("utf-8"),{})
                    require(root is not None,"BASELINE_PARSE_FAILED")
                    known.update(tag_name(e) for e in root.iter() if tag_name(e))
                    row["baseline_match"]=True;control_parts.append((row,part))
                else:
                    require(len(control_parts)==len(BASELINE),"BASELINE_INCOMPLETE")
                    # Process every control using the full learned set before
                    # using the experimental path on failed source chapters.
                    if not all("comparison" in r for r,_ in control_parts):
                        for r,cp in control_parts:
                            r["comparison"]=inspect_angles(cp,known)
                            r["control_equal"]=r["comparison"].get("section_sha256")==BASELINE[r["code"]]
                    require(all(r.get("control_equal") for r,_ in control_parts),"BASELINE_REGRESSION")
                    row["comparison"]=inspect_angles(part,known)
            except Reject as e:row["status"]=str(e)
            except (UnicodeError,zipfile.BadZipFile):row["status"]="DECODE_OR_ZIP_FAILURE"
            except Stop as e:row["status"]=str(e);status="STOPPED";break
    except Stop as e:status=str(e)
    except Exception:status="SANITIZED_FAILURE"
    good=[r for r in rows if r.get("comparison",{}).get("status")=="EXPERIMENTAL_STRICT_OK"]
    recovered=[r for r in good if not r["control"]]
    report={"schema":"BLUE_DART_ANGLE_REPLAY_V1","status":status,"requested":len(EXPECTED),"processed":len(rows),
            "exact_zip_matches":sum(bool(r.get("original_match")) for r in rows),
            "baseline_matches":sum(bool(r.get("baseline_match")) for r in rows),
            "controls_equal":sum(bool(r.get("control_equal")) for r in rows),
            "fragment_strict_ok":len(good),"recovered_provisional":len(recovered),"known_tags":sorted(known),
            "writes":0,"rows":rows,"limits":["EXPERIMENT_ONLY","CONTROL_HASH_NOT_INDEPENDENT_SOURCE_VERIFICATION",
                "LITERAL_LABEL_HYPOTHESIS_REQUIRES_SOURCE_COMPARISON","NO_RAW_REPORT_EXPORT","NO_THEME_VALIDATION"]}
    a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("BLUE_DART_ANGLE_REPLAY",json.dumps({k:v for k,v in report.items() if k not in ("rows","known_tags")}))
    if status!="INSPECT_ONLY" or report["exact_zip_matches"]!=20 or report["controls_equal"]!=10 or len(good)<18:raise SystemExit(1)
if __name__=="__main__":main()
