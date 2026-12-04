"""Limited read-only evidence pilot: 10 recovered and 20 holdout exact filings.
Source equality and business relevance are separate; no automatic theme assignments.
"""
import argparse,json,os,re,urllib.request
from pathlib import Path
from dart_theme_pilot import Dart,Stop,Reject,NoRedirect,require,sha,RULES
from dart_fixed_replay import EXPECTED
from dart_source_audit import RECOVERED,section_reader,get_html,viewer_params,rendered_text,compare_texts

# Frozen from actual run47283831263 artifact15816761081.
HOLDOUT_RAW="""322000|20261116000883|6c320f82c86c9b8b8f48ca00b11d15eb56ada95091f3e56ac6827f67eb247a60|6d201dd4fbf1fa6d5ffaa9eb98bd7163d646ad01d722d049ca6c243a4e1fe03b
011790|20261116001826|f1c4c1d79b069ccabb51a323b8506344bf0cd5956a7ae08f9dc3f6cd5523e58f|0655c19db5dc9e38bd08ae52d41b19f074efbd2348c3c09aa79fc67b5f4a23e7
017960|20261113001019|13a28728e003032de8a01a0f1f763b25f5390eefac1bb0ca13e278a7bd0e76b2|4cb44cdfd726034e777cd9ddb338448451bf831718e7ff8c1522a498b471887a
064960|20261111000243|e4337f02e48f4bdab63fc101c6d6fa8ed750011bc0e58e9edeb3c45063bed670|42021638e713cc5f1e14c96e79fb77155f3a04a44445651dc997588487018b2a
002350|20261116001124|3021cce508af536967e5c71531ab1eb155e559cc2ecc5ecb368b9fe089dfee91|3b54bb435dad2f145df49a9d0fd36d3124efb3f1fe3c84e966645b13807318fe
014830|20261116000428|132cd0e893f89ce147ca16a1b20976163f602d23ac7d686b7a74e9a17f51c8ec|b8f5bef50db826ac73bff6ff332769524148353d6e8bab98fd264aeab1706b87
136490|20261112000742|f7c0e11ca57627fc46b94c30e1f9d33eb068bb0ab7d87e9dec7f18b23c3495c0|93996e969629de7188c87b0bc8ee3543683c0c6e2d719c83c42b1b50d7e906e9
011150|20261116001100|dde3fb3d181d471489cab1e07591ade17758dcca84a79488e95eeb8f03ba749f|7321d468cec26b0599d838a699efe325502fa5f52f8953ddcb1083b3db59a296
003070|20261117000120|43fe171c359459c9836e90b9635be642e6c6d4f62cc803859dc5cdaa944126c3|447820c2b2fc4d7d05572eda70ad48909b9a9151959863ec4c974620df05755d
023350|20261116002075|0433025891a9b0be1e7bf4fa2a72ba2d4ceb311277c18b49f69a5764016099f7|32ebcfb5029c5e88a2fc67ee6e2dfc67458537666a134cd03ec02ec7cbb34c44
476830|20261116002085|f915022375e1c424b8c92fcb7323a889000236d082d32871723de546e9823b2e|81b08e188ecabcbf56cc7ab370bd801631a3ce6460fad4680a238fef71df19e9
274090|20261113001438|41bfaf7b2fea261fca17387b604c3d326a4b29457e7ca487594d1f97f1c3abd8|e9a5a901f274d9f82707fbc1e0fa530c1f7e024b69b5b1abfd78eff76155c24b
215200|20261116001240|ac81d5306ce33913b79c4ef6c082b528c71988a77a38c24dae48791011306b2e|db647b37e54d3cb21c66a6b83284d52cb5bad9dc4001c6116e4136cb57da1efe
396270|20261116001982|5f6317d3fe291311ec21f40a3b5925fe067b90fab0988407dd04397adeddf797|93828abb0fe3897d86c903de93e5c6f24c050380cc90da6b8144dbf2b3718eda
187790|20261116001284|3b7f9f6ee1f34f9e4c8d019f65154d06a0119f933b57b676f1adf8926404c4ad|efd08ad741d34e8b98291de6cc8e1e1011461420d41a74018260bd1d8510f7de
317850|20261113000013|e46111d3da0ddd934f8a54a417301d97e33cc052d09d74631ed2327b6a31b8cc|dd4d548728bdd6c577abb4bd6823d06ba4baa5de7017be89f9e6e69a24bd0033
241840|20261116001079|f9718b6260900ad2d590c52df12da0f9cd6f347b825d70807d037f10ebea4f10|dd2aee1d5d7e3f5c28ba5fae44782ce0030d53a691ebbdf337f13c5b02a44060
236810|20261111000329|d1efebb3a1f92955c52957d328baf4b44fb4a282ba24790ad9ead11fd8b8aa55|e55d624b15c4747f544f31c0be8a513d2c823cf8c654aed7dd6991b0f5a1bed0
039240|20261113000929|7365c57065fd560d5e03cedc2b4a9ff79b2f368c8d26d80395d672d5677f942a|30ca6c926a2e2fd1445ac0e6f0bb96586f6f3eb16547c1ad8888c5ffd29ecca3
016250|20261113000490|51c3043561e4cb410b695dadc8ab53350950b4f09aefa8b956795454b21da6fa|8c9f64c01304e9e12340f9d574635c51d3dd734dec8eb1971030b895f3e76f65"""
HOLDOUT=[tuple(s.split("|")) for s in HOLDOUT_RAW.splitlines()]
# Independent canonical manifest SHA256 computed directly from downloaded
# run47283831263 artifact15816761081 holdout.json, preserving row order.
HOLDOUT_MANIFEST_SHA256="83808695cd2d05d4b07ba1e4d27b8bfaf989fa646e5f4264ef095d0c97118ad0"
FIXED=[(code,receipt,digest,RECOVERED[code]) for code,receipt,digest in EXPECTED if code in RECOVERED]
HEADINGS=[
("OVERVIEW",r"사업의\s*개요"),("PRODUCTS",r"주요\s*제품\s*및\s*서비스"),
("INPUTS",r"원재료\s*및\s*생산\s*설비"),("SALES",r"매출\s*및\s*수주\s*상황"),
("RISK",r"위험\s*관리\s*및\s*파생\s*거래"),("RD",r"주요\s*계약\s*및\s*연구\s*개발\s*활동"),
("OTHER",r"기타\s*참고\s*사항")]
def subsections(text):
    anchors=[]
    for i,(label,pat) in enumerate(HEADINGS,1):
        hits=list(re.finditer(r"(?<![\w.])"+str(i)+r"\s*\.\s*"+pat+r"(?![가-힣A-Za-z])",text))
        if len(hits)!=1:return {}
        anchors.append((hits[0].start(),hits[0].end(),label))
    if [x[0] for x in anchors]!=sorted(x[0] for x in anchors):return {}
    result={}
    for i,(_,end,label) in enumerate(anchors):
        stop=anchors[i+1][0] if i+1<len(anchors) else len(text)
        if not end<=stop:return {}
        result[label]=text[end:stop].strip()
    return result
def evidence_index(text):
    blocks=subsections(text);out=[]
    for label,pat in RULES.items():
        matches=list(re.finditer(pat,text,re.I))
        if not matches:continue
        counts={k:len(list(re.finditer(pat,v,re.I))) for k,v in blocks.items()}
        primary=sum(counts.get(k,0) for k in ("PRODUCTS","SALES"))
        out.append({"label":label,"chapter_mentions":len(matches),"matched_term":matches[0].group()[:100],
                    "subsection_mentions":counts,"review_priority":"PRODUCT_OR_SALES_MENTION" if primary else "CHAPTER_MENTION_ONLY",
                    "status":"UNVERIFIED_MENTION"})
    return {"subsections_valid":bool(blocks),"sections":{k:{"chars":len(v),"sha256":sha(v.encode())} for k,v in blocks.items()},
            "candidates":out,"no_rule_match":not out}
def difference_profile(a,b):
    a,b=(re.sub(r"\s+","",s) for s in (a,b))
    start=0
    while start<min(len(a),len(b)) and a[start]==b[start]:start+=1
    end=0
    while end<min(len(a),len(b))-start and a[-1-end]==b[-1-end]:end+=1
    return {"common_prefix_chars":start,"common_suffix_chars":end,
            "xml_unmatched_middle_chars":len(a)-start-end,"viewer_unmatched_middle_chars":len(b)-start-end,
            "length_delta":len(a)-len(b)}
def main():
    p=argparse.ArgumentParser();p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    a.output.parent.mkdir(parents=True,exist_ok=True);rows=[];status="INSPECT_ONLY"
    try:
        require(sha(HOLDOUT_RAW.encode('utf-8'))==HOLDOUT_MANIFEST_SHA256,'HOLDOUT_MANIFEST_HASH_MISMATCH')
        require(len(HOLDOUT)==20 and len(FIXED)==10 and len({r[0] for r in HOLDOUT+FIXED})==30,"FROZEN_SET_INVALID")
        require(all(re.fullmatch(r"[a-f0-9]{64}",x) for r in HOLDOUT+FIXED for x in r[2:]),"FROZEN_DIGEST_INVALID")
        api=Dart(os.environ.get("DART_API_KEY",""));opener=urllib.request.build_opener(NoRedirect())
        for code,receipt,expected,section_hash in FIXED+HOLDOUT:
            row={"code":code,"receipt":receipt,"group":"RECOVERED" if code in RECOVERED else "HOLDOUT",
                 "source_url":"https://dart.fss.or.kr/dsaf001/main.do?rcpNo="+receipt};rows.append(row)
            try:
                raw=api.zipped("document.xml",rcept_no=receipt)
                row["zip_sha256"]=sha(raw);require(row["zip_sha256"]==expected,"ORIGINAL_HASH_MISMATCH")
                _,xml=section_reader(raw,{})
                row["section_sha256"]=sha(xml.encode());require(row["section_sha256"]==section_hash,"SECTION_HASH_MISMATCH")
                row["xml_digest_match"]=True
                html,main_hash=get_html(opener,"/dsaf001/main.do",{"rcpNo":receipt})
                params=viewer_params(html,receipt);page,view_hash=get_html(opener,"/report/viewer.do",params)
                other=rendered_text(page)
                row.update(viewer_params=params,main_html_sha256=main_hash,viewer_html_sha256=view_hash,**compare_texts(xml,other))
                row["difference_profile"]=difference_profile(xml,other)
                row["viewer_evidence"]=evidence_index(other);row["xml_evidence"]=evidence_index(xml)
                row["status"]="TWO_REPRESENTATIONS_READ"
            except Reject as e:row["status"]=str(e)
            except Stop as e:row["status"]=str(e);status="STOPPED";break
            except (UnicodeError,ValueError):row["status"]="SOURCE_FORMAT_REJECTED"
    except (Stop,Reject) as e:status=str(e)
    except Exception:status="SANITIZED_FAILURE"
    ok=[r for r in rows if r.get("status")=="TWO_REPRESENTATIONS_READ"]
    report={"schema":"BLUE_DART_BUSINESS_EVIDENCE_PILOT_V1","status":status,"requested":30,"processed":len(rows),
        "both_representations_read":len(ok),"source_exact_matches":sum(r["exact_text_equal"] for r in ok),
        "source_differences":sum(not r["exact_text_equal"] for r in ok),
        "candidate_label_agreement":sum(r["xml_candidate_labels"]==r["viewer_candidate_labels"] for r in ok),
        "viewer_subsections_valid":sum(r["viewer_evidence"]["subsections_valid"] for r in ok),
        "viewer_product_or_sales_mentions":sum(c["review_priority"]=="PRODUCT_OR_SALES_MENTION" for r in ok for c in r["viewer_evidence"]["candidates"]),
        "viewer_no_rule_match":sum(r["viewer_evidence"]["no_rule_match"] for r in ok),
        "writes":0,"records":rows,"limits":["SOURCE_DIFFERENCES_NOT_RESOLVED","TWO_REPRESENTATIONS_SAME_FILING",
         "PRODUCT_OR_SALES_MENTION_NOT_BUSINESS_PROOF","NO_FULL_TEXT_EXPORT","NO_THEME_PUBLICATION"]}
    report["collection_gate_passed"]=status=="INSPECT_ONLY" and len(ok)==30
    a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("BLUE_DART_BUSINESS_EVIDENCE",json.dumps({k:v for k,v in report.items() if k!="records"},ensure_ascii=False))
    if not report["collection_gate_passed"]:raise SystemExit(1)
if __name__=="__main__":main()
