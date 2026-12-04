"""Bounded product/sales table development pilot, not a theme classifier."""
import argparse,json,os,re,urllib.request
from pathlib import Path
from decimal import Decimal,InvalidOperation
from html.parser import HTMLParser
from collections import Counter
from dart_theme_pilot import Dart,Stop,Reject,NoRedirect,require,sha,parse_report_xml,tag_name
from dart_angle_replay import exact_fragment,normalize_angles,project
from dart_xml_compat import normalize_xml_tokens
from dart_source_audit import KNOWN,get_html,viewer_params,rendered_text
from dart_business_evidence_pilot import HOLDOUT,HOLDOUT_RAW,HOLDOUT_MANIFEST_SHA256

# Previously reviewed development examples; NOT an independent holdout.
CODES={"322000","011790","396270","002350"}
PRODUCT={"제품군","품목","제품명","주요제품","주요제품및서비스","제품및서비스","제품","제품및상품","상품명","서비스명"}
SALES={"매출액","매출금액","매출액(비율)","매출액(%)","매출액(백만원)","매출액(천원)","당기매출액"}
ENTITY={"회사명","법인명","종속회사","종속기업"}
SEGMENT={"사업부문","사업부분","사업구분","부문"}
USAGE={"구체적용도","용도","주요용도"}
TOTAL={"합계","총계","계","소계","총매출액","제품매출소계"}
SUBTOTAL={"소계","제품매출소계"}
ADJUSTMENT={"연결조정","연결조정액","연결조정금액"}
SHARE={"비율","비중","구성비","매출비율","매출비중","비율(%)","비중(%)","구성비(%)","매출비율(%)","매출비중(%)","비율%","비중%","(%)","%"}
MARKET={"수출","내수"}
def clean(s):return re.sub(r"\s+"," ",str(s)).strip()
def compact(s):return re.sub(r"\s+","",s)
def span(v):
    require(re.fullmatch(r"[1-9][0-9]?",str(v)) is not None,"INVALID_CELL_SPAN")
    return int(v)
def grid(rows):
    """Expand explicit spans, rejecting overlap, holes, overflow, ragged rows.
    Origin coordinates preserve the distinction between repeated and actual cells.
    """
    require(1<=len(rows)<=200,"ROW_LIMIT")
    cells={}
    for i,row in enumerate(rows):
        j=0
        for value,rs,cs in row:
            while (i,j) in cells:j+=1
            require(j+cs<=40 and i+rs<=len(rows),"CELL_SPAN_OUT_OF_RANGE")
            for r in range(i,i+rs):
                for c in range(j,j+cs):
                    require((r,c) not in cells,"CELL_OVERLAP")
                    cells[r,c]=(clean(value),i,j)
            j+=cs
    require(bool(cells),"EMPTY_GRID")
    width=max(c for _,c in cells)+1
    require(all((i,j) in cells for i in range(len(rows)) for j in range(width)),"RAGGED_GRID")
    return [[cells[i,j] for j in range(width)] for i in range(len(rows))]
def xml_rows(table):
    require(sum(tag_name(n)=="TABLE" for n in table.iter())==1,"NESTED_TABLE")
    rows=[]
    for tr in table.iter():
        if tag_name(tr)!="TR":continue
        row=[]
        for td in list(tr):
            if tag_name(td) not in {"TD","TH","TU","TE"}:continue
            a={k.upper():v for k,v in td.attrib.items()}
            row.append((" ".join(td.itertext()),span(a.get("ROWSPAN","1")),span(a.get("COLSPAN","1"))))
        rows.append(row)
    return rows
def heading(text):
    s=compact(text)
    m=re.match(r"^([1-7])\.(.*)$",s)
    if not m:return None
    expected={1:"사업의개요",2:"주요제품및서비스",3:"원재료및생산설비",4:"매출및수주상황",5:"위험관리및파생거래",6:"주요계약및연구개발활동",7:"기타참고사항"}
    return int(m[1]) if m[2]==expected[int(m[1])] else None
def xml_events(node):
    t=tag_name(node)
    if t=="TABLE":
        yield ("table",node);return
    if t in {"P","TITLE","H1","H2","H3","H4","H5","H6"} and not any(tag_name(x)=="TABLE" for x in node.iter()):
        yield ("text",clean(" ".join(node.itertext())));return
    for ch in node:yield from xml_events(ch)
def metadata(text):
    # Only literal context, no inferred year, scope, currency or business owner.
    units=sorted(set(re.findall(r"단위\s*[:：]\s*(백만원|천원|억원|원)(?![가-힣])",text)))
    periods=sorted(set(clean(x) for x in re.findall(r"20\d{2}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일(?:\s*현재)?|20\d{2}\s*년\s*[1-4]\s*분기(?:\s*\(누적\))?",text)))
    scopes=sorted(set(re.findall(r"(연결|별도)\s*기준",text)))
    return {"unit":units[0] if len(units)==1 else None,"period_literals":periods[:6],
            "scope":scopes[0] if len(scopes)==1 else None,"unit_conflict":len(units)>1,"scope_conflict":len(scopes)>1}
def number(value):
    """Only parse explicit numeric amount and optional parenthesized share."""
    m=re.fullmatch(r"(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(?:\(\s*(-?\d+(?:\.\d+)?)\s*%\s*\))?",clean(value))
    if not m:return None,None
    try:return str(Decimal(m[1].replace(",",""))),str(Decimal(m[2])) if m[2] is not None else None
    except InvalidOperation:return None,None
def header_layout(g):
    """Bounded first-three-row structural evidence; never export arbitrary cells."""
    out=[]
    for row in g[:3]:
        cells=[]
        for value,r,c in row[:20]:
            v=compact(value)
            if v in PRODUCT|SALES|ENTITY|SEGMENT|USAGE|TOTAL|SHARE|MARKET:
                label=v
            elif period_label(v) or v in {"매출유형","금액","당분기","전분기","당기","전기","당기수익","당분기말","전기말"} or re.fullmatch(r"\(?단위[:：](?:백만원|천원|억원|원)(?:,%)?\)?",v):
                label=v
            else:
                label="<EMPTY>" if not v else "<REDACTED>"
            cells.append({"label":label,"origin":[r+1,c+1]})
        out.append(cells)
    return out
def period_label(v):
    return bool(re.fullmatch(r"(?:20\d{2}년(?:도)?[1-4]분기(?:\(제\d+기\))?|제\d+기[1-4]분기)(?:\(누적\))?",compact(v)))
def split_share(v):
    m=re.fullmatch(r"(\d+(?:\.\d+)?)\s*%?",clean(v))
    if not m:return None
    n=Decimal(m[1])
    return str(n) if 0<=n<=100 else None
def multi_header(g):
    """Explicit layouts observed in fixed V2 reports. Never guess a year or currency."""
    top=[compact(c[0]) for c in g[0]]
    ps=[j for j,v in enumerate(top) if v in PRODUCT]
    if len(ps)!=1:return None
    p=ps[0]
    if sum(c[1:]==g[0][p][1:] for c in g[0])!=1:return None
    # One merged revenue header: geography label + separate value column.
    ms=[j for j,v in enumerate(top) if v=="매출액"]
    if len(ms)==2 and ms[1]==ms[0]+1 and g[0][ms[0]][1:]==g[0][ms[1]][1:]:
        market,s=ms
        observed={compact(row[market][0]) for row in g[1:]}
        if MARKET.issubset(observed):
            return (0,p,s,top,None,None,market,"MARKET_SPLIT")
    if len(g)<3:return None
    low=[compact(c[0]) for c in g[1]]
    if low[p] not in PRODUCT or g[1][p][1:]!=g[0][p][1:]:return None
    groups={}
    for j,v in enumerate(top):
        if period_label(v):groups.setdefault(g[0][j][1:],[]).append(j)
    # Current year explicitly labeled, or exactly one fiscal-period group.
    current=[cols for cols in groups.values() if top[cols[0]].startswith("2026년")]
    if len(current)==1:cols=current[0]
    elif not current and len(groups)==1 and top[next(iter(groups.values()))[0]].startswith("제"):cols=next(iter(groups.values()))
    else:return None
    if len(cols)!=2 or cols[1]!=cols[0]+1:return None
    amounts=[j for j in cols if low[j] in {"매출액","매출금액","금액"}]
    shares=[j for j in cols if low[j] in SHARE]
    if len(amounts)!=1 or len(shares)!=1:return None
    s,q=amounts[0],shares[0]
    if g[1][s][1:]==g[1][q][1:] or g[1][s][1]!=1 or g[1][q][1]!=1:return None
    # Generic amount is only a provisional revenue candidate when explicit
    # product, usage and revenue type are all present. Do not accept price tables.
    if low[s]=="금액" and not ("매출유형" in top and any(x in USAGE for x in top)):return None
    return (1,p,s,low,top[s],q,None,"PERIOD_AMOUNT_SHARE")
def table_facts(rows,context,section,table_index,diagnostic=None):
    g=grid(rows);width=len(g[0]);chosen=None
    # Use only explicit product + revenue headers in the first 3 rows.
    # Do not guess period columns or infer amounts from arbitrary numerics.
    has_period_group=any(period_label(c[0]) for c in g[0])
    for i,row in enumerate(g[:3] if not has_period_group else []):
        heads=[compact(c[0]) for c in row]
        ps=[j for j,x in enumerate(heads) if x in PRODUCT]
        ss=[j for j,x in enumerate(heads) if x in SALES]
        if len(ps)==1 and len(ss)==1 and ps[0]!=ss[0]:
            p,s=ps[0],ss[0]
            if sum(c[1:]==row[p][1:] for c in row)!=1 or sum(c[1:]==row[s][1:] for c in row)!=1:continue
            chosen=(i,p,s,heads);break
    if diagnostic is not None:
        diagnostic.update(row_count=len(g),column_count=width,
                          header_layout=header_layout(g))
    period=q=market=None;layout="SINGLE_HEADER"
    if chosen is None:
        extended=multi_header(g)
        if extended is None:
            if diagnostic is not None:diagnostic["reason"]="NO_UNIQUE_EXPLICIT_HEADER"
            return None
        i,p,s,heads,period,q,market,layout=extended
    else:i,p,s,heads=chosen
    if diagnostic is not None:diagnostic["layout"]=layout
    if diagnostic is not None:diagnostic["selected_header_row"]=i+1
    def optional(labels):
        ix=[j for j,x in enumerate(heads) if x in labels]
        return ix[0] if len(ix)==1 else None
    e,b,u=optional(ENTITY),optional(SEGMENT),optional(USAGE)
    meta=metadata(context+" "+" ".join(c[0] for row in g[:i+1] for c in row))
    facts=[];totals=[];seen=set();skipped=0;subtotals=0;excluded=[];subtotal_checks=[];total_rows=[]
    for k,row in enumerate(g[i+1:],i+1):
        item=row[p][0];amount,share=number(row[s][0])
        market_label=compact(row[market][0]) if market is not None else None
        if q is not None:
            share=split_share(row[q][0]) if row[q][1]==k and (k+1==len(g) or g[k+1][q][1:]!=row[q][1:]) else None
        if layout!="SINGLE_HEADER" and (g[i][s][1:]==row[s][1:] or sum(c[1:]==row[s][1:] for c in row)!=1):
            skipped+=1;continue
        # Match exact observed summary labels, not substrings of a product name.
        labels={compact(c[0]) for c in row[:s]}
        if labels&ADJUSTMENT:
            excluded.append({"row":k+1,"kind":"CONSOLIDATION_ADJUSTMENT","amount":amount})
            skipped+=1;continue
        if market is not None and market_label not in MARKET:
            excluded.append({"row":k+1,"kind":"MARKET_SUMMARY_OR_OTHER","amount":amount})
            skipped+=1;continue
        if labels&TOTAL:
            summary_kind="SUBTOTAL" if labels&SUBTOTAL else "TOTAL"
            excluded.append({"row":k+1,"kind":summary_kind,"amount":amount,"reported_share_pct":share})
            if amount is None or row[s][1]!=k or (k+1<len(g) and g[k+1][s][1:]==row[s][1:]):
                skipped+=1;continue
            if summary_kind=="SUBTOTAL":
                subtotals+=1
                # One observed prefix subtotal. Never assume nested grouping.
                prefix=sum((Decimal(x["amount"]) for x in facts),Decimal(0))
                subtotal_checks.append("PREFIX_SUM_EXACT" if subtotals==1 and not skipped and not totals and facts and prefix==Decimal(amount) else "UNVERIFIED")
            else:
                totals.append(amount);total_rows.append(k)
            continue
        if amount is None or not item or compact(item) in {"-","–","—","해당없음","N/A"} or len(item)>100 or row[s][1]!=k or (k+1<len(g) and g[k+1][s][1:]==row[s][1:]):
            skipped+=1;continue
        # Never attach a repeated revenue cell to multiple products.
        if row[s][1:] in seen:skipped+=1;continue
        seen.add(row[s][1:])
        fact={"product":item,"amount":amount,"reported_share_pct":share,"amount_header":g[i][s][0],
              "entity_label":row[e][0] if e is not None and 0<len(row[e][0])<=100 else None,
              "segment_label":row[b][0] if b is not None and 0<len(row[b][0])<=100 else None,
              "usage_label":row[u][0] if u is not None and 0<len(row[u][0])<=100 else None,
              "row":k+1,"product_origin":[row[p][1]+1,row[p][2]+1],
              "amount_origin":[row[s][1]+1,row[s][2]+1],"status":"UNVERIFIED_DISCLOSED_ROW"}
        if layout!="SINGLE_HEADER":fact.update(period_header=period,market_label=market_label,layout=layout,share_origin=[row[q][1]+1,row[q][2]+1] if q is not None and share is not None else None)
        facts.append(fact)
    if diagnostic is not None:
        diagnostic.update(reason="EXTRACTED" if facts else "NO_ELIGIBLE_DATA_ROWS",
                          eligible_rows=len(facts),skipped_rows=skipped)
    if not facts:return None
    # Arithmetic is a consistency check, not proof of the reporting scope.
    amount_sum=str(sum((Decimal(x["amount"]) for x in facts),Decimal(0)))
    total_check="UNAVAILABLE"
    if market is None and len(totals)==1 and total_rows==[len(g)-1] and not skipped and (not subtotals or subtotal_checks==["PREFIX_SUM_EXACT"]):
        total_check="EXACT" if Decimal(amount_sum)==Decimal(totals[0]) else "DIFFERENT"
    return {"section":section,"table_index":table_index,"metadata":meta,"rows":facts,
            "skipped_rows":skipped,"subtotal_count":subtotals,"reported_totals":totals,
            "excluded_rows":excluded,"subtotal_checks":subtotal_checks,
            "row_amount_sum":amount_sum if market is None else None,"total_check":total_check,
            "table_grid_sha256":sha(json.dumps(g,ensure_ascii=False,separators=(",",":")).encode())}
def root_from_zip(raw):
    part=exact_fragment(raw);diag={}
    root=parse_report_xml(part.encode(),diag);method="ORIGINAL_OR_V4_STRICT"
    if root is None:
        angled,_=normalize_angles(part,KNOWN);fixed,_=normalize_xml_tokens(angled)
        root=parse_report_xml(fixed.encode(),{});method="PROVISIONAL_ANGLE"
    require(root is not None,"PRODUCT_ROOT_FAILED")
    return root,method,sha(project(root).encode())
def xml_tables(root):
    events=list(xml_events(root));section=None;found=[];errors=Counter();index=0;headings=[];layouts=[];examined=0;reasons=Counter()
    for i,(kind,value) in enumerate(events):
        if kind=="text":
            h=heading(value)
            if h is not None:
                headings.append(h);section=h
            continue
        index+=1
        if section not in (2,4):continue
        # Only adjacent text blocks (up to two), bounded; never another table.
        before=[]
        for t,v in reversed(events[max(0,i-2):i]):
            if t!="text" or heading(v) is not None:break
            before.insert(0,v[:240])
        after=[]
        if i+1<len(events) and events[i+1][0]=="text" and heading(events[i+1][1]) is None:
            v=events[i+1][1]
            if v.startswith(("※","주)","주석","주1)")):after=[v[:240]]
        examined+=1
        diag={"section":section,"table_index":index}
        try:
            fact=table_facts(xml_rows(value)," ".join(before+after),section,index,diag)
            if fact:found.append(fact)
        except Reject as e:
            errors[str(e)]+=1;diag["reason"]=str(e)
        reasons[diag.get("reason","UNKNOWN")]+=1
        if len(layouts)<24:layouts.append(diag)
    evidence={"tables_examined":examined,"layout_reason_counts":dict(reasons),"layout_samples":layouts,"layout_samples_truncated":examined>len(layouts)}
    # Exact heading sequence; duplicates/reversal require review, no export.
    if headings!=sorted(set(headings)) or not {2,3,4}.issubset(headings):
        return [],{"status":"AMBIGUOUS_SECTION_BOUNDARIES","headings":headings,"table_errors":dict(errors),**evidence}
    return found,{"status":"EXTRACTED" if found else "NO_SUPPORTED_PRODUCT_TABLE","headings":headings,"table_errors":dict(errors),**evidence}

class HtmlTables(HTMLParser):
    """Independent HTML row/cell token reader. Explicit nesting only."""
    def __init__(self):
        super().__init__(convert_charrefs=True);self.depth=0;self.rows=[];self.row=None;self.cell=None;self.tables=[];self.bad=False;self.hidden=0
    def handle_starttag(self,tag,attrs):
        if tag in {"script","style","noscript","template"}:self.hidden+=1
        if self.hidden:return
        if tag=="table":
            self.depth+=1
            if self.depth==1:self.rows=[];self.row=None;self.cell=None;self.bad=False
            else:self.bad=True
        elif self.depth==1:
            if tag=="tr":
                if self.row is not None:self.bad=True
                self.row=[]
            elif tag in {"td","th"}:
                if self.row is None or self.cell is not None:self.bad=True;return
                a=dict(attrs)
                try:self.cell=[[],span(a.get("rowspan","1")),span(a.get("colspan","1"))]
                except Reject:self.bad=True
    def handle_endtag(self,tag):
        if tag in {"script","style","noscript","template"}:
            self.hidden=max(0,self.hidden-1);return
        if self.hidden:return
        if tag=="table" and self.depth:
            self.depth-=1
            if self.depth==0:
                if not self.bad and self.row is None and self.cell is None:self.tables.append(self.rows)
        elif self.depth==1:
            if tag in {"td","th"}:
                if self.cell is None or self.row is None:self.bad=True;return
                self.row.append((" ".join(self.cell[0]),self.cell[1],self.cell[2]));self.cell=None
            elif tag=="tr":
                if self.cell is not None or self.row is None:self.bad=True;return
                self.rows.append(self.row);self.row=None
    def handle_data(self,data):
        if not self.hidden and self.depth==1 and self.cell is not None:self.cell[0].append(data)
def viewer_facts(page,diagnostic=None):
    rendered_text(page) # unique chapter response checks from prior audit
    p=HtmlTables();p.feed(page);p.close();out=[];layouts=[];reasons=Counter()
    for i,rows in enumerate(p.tables,1):
        d={"table_index":i}
        try:
            t=table_facts(rows,"",None,i,d)
            if t:out.append(t)
        except Reject as e:d["reason"]=str(e)
        reasons[d.get("reason","UNKNOWN")]+=1
        if len(layouts)<24:layouts.append(d)
    if diagnostic is not None:
        diagnostic.update(tables_examined=len(p.tables),layout_reason_counts=dict(reasons),
                          layout_samples=layouts,layout_samples_truncated=len(p.tables)>len(layouts))
    return out
def pair_key(r):
    return (compact(r["product"]),r["amount"],r["reported_share_pct"],r.get("period_header"),r.get("market_label"),r.get("layout"))
def prior_unit(table,diagnostic):
    """An immediately preceding table in the parsed table order is only a candidate."""
    previous=table["table_index"]-1
    items=[x for x in diagnostic.get("layout_samples",[]) if x.get("table_index")==previous]
    if len(items)!=1:return None
    item=items[0]
    if table.get("section") is not None and item.get("section")!=table["section"]:return None
    if item.get("row_count")!=1 or item.get("reason")!="NO_UNIQUE_EXPLICIT_HEADER":return None
    matches={}
    for c in item.get("header_layout",[[]])[0]:
        m=re.fullmatch(r"\(?단위[:：](백만원|천원|억원|원)(?:,%)?\)?",c["label"])
        if m:matches[tuple(c["origin"])]=m[1]
    if len(matches)!=1:return None
    origin,unit=next(iter(matches.items()))
    return {"unit":unit,"table_index":previous,"origin":list(origin)}
def metadata_evidence(xml,html,xd,hd):
    """Require a unique full table pairing before comparing preceding unit labels.
    Table-order agreement is not proof of attribution, fiscal period, or scope.
    Never promote the candidate to the existing metadata.unit field.
    """
    signature=lambda t:Counter(pair_key(r) for r in t["rows"])
    for t in xml:
        sig=signature(t)
        matches=[h for h in html if signature(h)==sig]
        unique=len(matches)==1 and sum(signature(x)==sig for x in xml)==1 and all(r.get("viewer_pair_status")=="UNIQUE_EXACT_PAIR" for r in t["rows"])
        ev={"status":"UNPAIRED_TABLE","xml_prior_unit":prior_unit(t,xd),"html_prior_unit":None,
            "unit_candidate":None,"period_status":"UNVERIFIED","scope_status":"UNVERIFIED"}
        if unique:
            h=matches[0];ev["viewer_table_index"]=h["table_index"]
            ev["html_prior_unit"]=prior_unit(h,hd)
            a,b=ev["xml_prior_unit"],ev["html_prior_unit"]
            ev["status"]="UNIT_CAPTION_MISSING_OR_AMBIGUOUS"
            if a and b:
                declared=[t["metadata"].get("unit"),h["metadata"].get("unit")]
                conflict=any(x and x!=a["unit"] for x in declared) or any(x["metadata"].get("unit_conflict") for x in (t,h))
                if a["unit"]==b["unit"] and not conflict:
                    ev["status"]="MATCHED_PRECEDING_UNIT_CANDIDATE";ev["unit_candidate"]=a["unit"]
                else:ev["status"]="UNIT_CONFLICT"
            periods={r.get("period_header") for r in t["rows"]}
            if len(periods)==1 and None not in periods:
                ev["period_status"]="MATCHED_LITERAL_HEADER_NOT_CALENDAR_SCOPE"
                ev["period_header"]=next(iter(periods))
        t["metadata_evidence"]=ev
def corroborate(xml,html):
    # Compare exact product, numeric amount and explicit percentage fields.
    # Different HTML table order and metadata are NOT proof of scope equality.
    key=pair_key
    hc=Counter(key(r) for t in html for r in t["rows"])
    xc=Counter(key(r) for t in xml for r in t["rows"])
    matched=0
    for t in xml:
        for r in t["rows"]:
            same=hc[key(r)]==1 and xc[key(r)]==1
            r["viewer_pair_status"]="UNIQUE_EXACT_PAIR" if same else "UNCONFIRMED_OR_DUPLICATE"
            matched+=int(same)
    return matched
def main():
    p=argparse.ArgumentParser();p.add_argument("--output",type=Path,required=True);a=p.parse_args()
    a.output.parent.mkdir(parents=True,exist_ok=True);records=[];status="INSPECT_ONLY"
    try:
        require(sha(HOLDOUT_RAW.encode())==HOLDOUT_MANIFEST_SHA256,"HOLDOUT_MANIFEST_HASH_MISMATCH")
        selected=[x for x in HOLDOUT if x[0] in CODES]
        require(len(selected)==4 and {x[0] for x in selected}==CODES,"PRODUCT_SAMPLE_INVALID")
        api=Dart(os.environ.get("DART_API_KEY",""));opener=urllib.request.build_opener(NoRedirect())
        for code,receipt,expected,section_hash in selected:
            row={"code":code,"receipt":receipt,"source_url":"https://dart.fss.or.kr/dsaf001/main.do?rcpNo="+receipt};records.append(row)
            try:
                raw=api.zipped("document.xml",rcept_no=receipt)
                row["zip_sha256"]=sha(raw);require(row["zip_sha256"]==expected,"ORIGINAL_HASH_MISMATCH")
                root,method,digest=root_from_zip(raw)
                require(digest==section_hash,"SECTION_HASH_MISMATCH")
                row.update(section_sha256=digest,parser_method=method)
                tables,diag=xml_tables(root);row["diagnostic"]=diag
                count=sum(len(t["rows"]) for t in tables)
                require(count<=100,"FACT_OUTPUT_LIMIT")
                row["tables"]=tables;row["row_count"]=count
                html,mh=get_html(opener,"/dsaf001/main.do",{"rcpNo":receipt});params=viewer_params(html,receipt)
                page,vh=get_html(opener,"/report/viewer.do",params)
                viewer_diag={};other=viewer_facts(page,viewer_diag);row["viewer_layout_diagnostic"]=viewer_diag
                row.update(viewer_html_sha256=vh,main_html_sha256=mh,viewer_params=params,
                           viewer_supported_tables=len(other),matched_pairs=corroborate(tables,other))
                metadata_evidence(tables,other,diag,viewer_diag)
                row["status"]="COLLECTED_FOR_REVIEW"
            except Reject as e:row["status"]=str(e)
            except Stop as e:row["status"]=str(e);status="STOPPED";break
    except (Reject,Stop) as e:status=str(e)
    except Exception:status="SANITIZED_FAILURE"
    ok=[r for r in records if r.get("status")=="COLLECTED_FOR_REVIEW"]
    report={"schema":"BLUE_DART_PRODUCT_TABLE_PILOT_V5","status":status,"requested":4,"processed":len(records),
            "collected":len(ok),"companies_with_rows":sum(r["row_count"]>0 for r in ok),
            "companies_with_viewer_pairs":sum(r["matched_pairs"]>0 for r in ok),
            "rows":sum(r["row_count"] for r in ok),"unique_viewer_pairs":sum(r["matched_pairs"] for r in ok),
            "writes":0,"records":records,"limits":["DEVELOPMENT_SAMPLE_NOT_HOLDOUT","SAME_FILING_DIFFERENT_REPRESENTATIONS",
            "UNRESOLVED_FULL_TEXT_DIFFERENCES","NO_AUTOMATIC_THEME_ASSIGNMENT","MISSING_UNIT_PERIOD_SCOPE_NOT_INFERRED"]}
    report["companies_with_matching_unit_candidates"]=sum(any(t.get("metadata_evidence",{}).get("status")=="MATCHED_PRECEDING_UNIT_CANDIDATE" for t in r["tables"]) for r in ok)
    report["unit_attribution_verified"]=False
    report["collection_gate_passed"]=status=="INSPECT_ONLY" and len(ok)==4
    # Proposed feasibility threshold, not classification accuracy.
    report["structure_gate_passed"]=report["collection_gate_passed"] and report["companies_with_viewer_pairs"]>=3
    a.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("BLUE_DART_PRODUCT_TABLE",json.dumps({k:v for k,v in report.items() if k!="records"},ensure_ascii=False))
    if not report["structure_gate_passed"]:raise SystemExit(1)
if __name__=="__main__":main()
