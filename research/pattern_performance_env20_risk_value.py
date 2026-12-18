"""Frozen ENV20 D5 risk/value continuation. No production logic or public case rows."""
import argparse, hashlib, json, math, os, re
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path
from statistics import mean, median
from pattern_performance_env20_amount20_downside import (
    ASOF, PATTERN, GROUP, H, N, pct, verify_published, load_index, summary)
from pattern_performance_short_execution import exact_snapshot_population, contiguous, need

def geometry(history, market):
    # Strict complete 21-bar history ending D0; all measurements known at D0.
    if len(history)!=21 or not contiguous(history,market): return {}
    c=[b["close"] for b in history]; b=history[-1]
    changes=[pct(y,x) for x,y in zip(c,c[1:])]
    path=sum(abs(y-x) for x,y in zip(c,c[1:]))
    signs=[1 if x>0 else -1 for x in changes if x]
    # Use open as denominator for bearish body, not candle range/wick.
    bear=[max(0,100*(x["open"]-x["close"])/x["open"]) for x in history]
    j=max(range(21),key=lambda i:(bear[i],i))
    highs=[x["high"] for x in history[:-1]]; lows=[x["low"] for x in history[:-1]]
    ma5=mean(c[-5:]);ma10=mean(c[-10:]);ma20=mean(c[-20:])
    # Confirm pivots using only history through D0. No forward D1 bars.
    pivots=[(i,"H") for i in range(2,19) if all(history[i]["high"]>history[i+k]["high"] for k in (-2,-1,1,2))]
    pivots += [(i,"L") for i in range(2,19) if all(history[i]["low"]<history[i+k]["low"] for k in (-2,-1,1,2))]
    pivots.sort()
    return dict(efficiency20=abs(c[-1]-c[0])/path if path else 0,
        direction_changes20=sum(x!=y for x,y in zip(signs,signs[1:])),
        ma_spread_pct=100*(max(ma5,ma10,ma20)-min(ma5,ma10,ma20))/ma20,
        return20=pct(c[-1],c[0]),drawdown20=pct(c[-1],max(highs)),
        range_position20=100*(c[-1]-min(lows))/(max(highs)-min(lows)) if max(highs)>min(lows) else None,
        prior_runup_pct=max(0,max(pct(c[j],min(c[:j])) for j in range(1,20))),
        max_bear_body_pct=bear[j],max_bear_age=20-j if bear[j]>0 else None,
        max_bear_position_pct=100*(history[j]["open"]-min(lows))/(max(highs)-min(lows)) if bear[j]>0 and max(highs)>min(lows) else None,
        signal_bear_body_pct=bear[-1],pivot_highs=sum(k=="H" for _,k in pivots),
        pivot_lows=sum(k=="L" for _,k in pivots),
        last_pivot_type=pivots[-1][1] if pivots else None)

def extract(source,snapshot,index_loader=load_index):
    need(snapshot["asof"]==ASOF,"FROZEN_ASOF")
    limited,days,groups,report,mismatch=exact_snapshot_population(source,snapshot)
    need(not mismatch,"EXACT_SNAPSHOT_PARITY")
    rec=next(r for r in snapshot["recommendations"] if r["group"]==GROUP and r["pattern"]==PATTERN and r["horizon_trading_days"]==H and r["tier"]=="SHORT_RECOMMENDATION")
    bars={(b["day"],b["code"]):b for b in limited["bars"]}
    ix={d:i for i,d in enumerate(days)}
    names={(s["day"],s["code"]):s.get("stock_name_at_signal") for s in limited["signals"]}
    rows=[]
    for code,d,p,close,future in groups[GROUP]:
        if p!=PATTERN or future.get(H) is None:continue
        day=d.isoformat();i=ix[day];end=days[i+H];b=bars[day,code];z=bars[end,code]
        need(b["close"]==close and z["close"]==future[H],"ENDPOINT_PARITY")
        rows.append(dict(code=code,day=day,end_day=end,name=names.get((day,code)),market=b["market"],close=close,end_close=z["close"],ret=pct(z["close"],close)))
    baseline=verify_published(rows,rec)
    start=(date.fromisoformat(min(x["day"] for x in rows))-timedelta(days=60)).isoformat()
    index=index_loader(start,ASOF)
    calendar=list(index["KOSPI"]);ci={d:i for i,d in enumerate(calendar)}
    need(calendar==sorted(set(calendar))==list(index["KOSDAQ"]),"INDEX_CALENDAR")
    private=[]
    for x in sorted(rows,key=lambda r:(r["day"],r["code"])):
        c,d,e,m=x["code"],x["day"],x["end_day"],x["market"]
        need(d in ci and e in ci and ci[e]-ci[d]==H,"EXACT_D5_CALENDAR")
        i=ci[d];p=index[m]
        hist=[bars.get((t,c)) for t in calendar[max(0,i-20):i+1]]
        path=[bars.get((t,c)) for t in calendar[i:i+H+1]]
        need(len(path)==6 and contiguous(path,m),"FULL_PATH_REQUIRED")
        need(path[0]["close"]==x["close"] and path[-1]["close"]==x["end_close"],"PATH_ENDPOINT")
        x.update(geometry(hist,m))
        x["index_pre5"]=pct(p[d],p[calendar[i-5]]) if i>=5 else None
        x["index_post5"]=pct(p[e],p[d])
        x["excess_post5"]=x["ret"]-x["index_post5"]
        x["mae"]=min(0,min(pct(z["low"],x["close"]) for z in path[1:]))
        x["mfe"]=max(0,max(pct(z["high"],x["close"]) for z in path[1:]))
        private.append({k:x[k] for k in ("code","day","name","market","close","end_day","end_close")}|{"path":[{k:z[k] for k in ("day","open","high","low","close")} for z in path]})
    need(len(rows)==N and summary(rows)["loss10"]==12 and summary(rows)["loss20"]==2,"FROZEN_TAIL_PARITY")
    bundle=dict(schema="BLUE_PRIVATE_SHORT_CASES_V1",asof=ASOF,window_start=snapshot["window_start"],groups=[dict(group=GROUP,pattern=PATTERN,horizon=H,published=rec,rows=private)])
    return rows,baseline,bundle,hashlib.sha256(json.dumps(index,sort_keys=True,separators=(",",":")).encode()).hexdigest()

FEATURES=("efficiency20","direction_changes20","ma_spread_pct","return20","drawdown20","range_position20","prior_runup_pct","max_bear_body_pct","max_bear_age","max_bear_position_pct","signal_bear_body_pct","pivot_highs","pivot_lows","index_pre5")
def distributions(rows):
    return {k:{"n":len(v),"median":median(v) if v else None} for k in FEATURES for v in [[r[k] for r in rows if r.get(k) is not None]]}

# Fixed descriptive hypotheses only, not optimized combinations. Missing => retain.
RULES=(("BEAR_BODY_GE10_RECENT5",lambda x: x.get("max_bear_body_pct") is not None and x.get("max_bear_age") is not None and x["max_bear_body_pct"]>=10 and x["max_bear_age"]<=5),
       ("DRAW_DOWN_GE25",lambda x:x.get("drawdown20") is not None and x["drawdown20"]<=-25),
       ("ROUGH20",lambda x:x.get("direction_changes20") is not None and x.get("efficiency20") is not None and x["direction_changes20"]>=12 and x["efficiency20"]<=.2),
       ("INDEX_PRE5_GE3",lambda x:x.get("index_pre5") is not None and x["index_pre5"]>=3))
def compare(rows):
    baseline=summary(rows); outcomes={"WIN":[x for x in rows if x["ret"]>0],"LOSS":[x for x in rows if x["ret"]<0],"LOSS10":[x for x in rows if x["ret"]<=-10],"LOSS20":[x for x in rows if x["ret"]<=-20]}
    tests=[]
    for label,rule in RULES:
        rejected=[r for r in rows if rule(r)];kept=[r for r in rows if not rule(r)]
        rs,ks=summary(rejected),summary(kept)
        # Denominator always the original 118; missing retained, no fabricated results.
        tests.append(dict(rule=label,excluded=rs,retained=ks,retained_win_pct=100*ks.get("wins",0)/baseline["wins"],
          removed_loss10=rs.get("loss10",0),removed_loss20=rs.get("loss20",0),
          cash_included_mean_pct=sum(r["ret"] for r in kept)/len(rows),
          equal_date_cash_mean_pct=mean([sum(r["ret"] for r in kept if r["day"]==d)/sum(r["day"]==d for r in rows) for d in sorted({r["day"] for r in rows})])))
    return dict(groups={k:{"outcome":summary(v),"features":distributions(v)} for k,v in outcomes.items()},rules=tests)

def matched_pairs(rows):
    # Deterministic same day + market controls, without reuse, no ranking by future return.
    used=set();pairs=[]
    for bad in sorted((r for r in rows if r["ret"]<=-10),key=lambda r:(r["day"],r["code"])):
        controls=sorted((r for r in rows if r["ret"]>0 and r["day"]==bad["day"] and r["market"]==bad["market"] and (r["day"],r["code"]) not in used),key=lambda r:r["code"])
        good=controls[0] if controls else None
        if good:used.add((good["day"],good["code"]))
        pairs.append((bad,good))
    return pairs

ACCOUNTS={"revenue":("ifrs-full_Revenue",),"operating_income":("dart_OperatingIncomeLoss",),
          "assets":("ifrs-full_Assets",),"liabilities":("ifrs-full_Liabilities",),"equity":("ifrs-full_Equity",),
          "operating_cf":("ifrs-full_CashFlowsFromUsedInOperatingActivities",)}
def extract_financial(rows,receipt,corp,year,report):
    # Refuse restated data whose receipt differs from the actual pre-signal filing.
    need(bool(rows) and all(str(r.get("rcept_no"))==receipt and r.get("corp_code")==corp and str(r.get("bsns_year"))==year and str(r.get("reprt_code"))==report for r in rows),"FIN_RECEIPT_OR_ID_MISMATCH")
    result={}
    for name,ids in ACCOUNTS.items():
        statements=("IS","CIS") if name in ("revenue","operating_income") else ("CF",) if name=="operating_cf" else ("BS",)
        field="thstrm_add_amount" if name in ("revenue","operating_income") and report!="11011" else "thstrm_amount"
        candidates=[r for r in rows if r.get("sj_div") in statements and r.get("account_id") in ids and r.get("currency")=="KRW"]
        vals={int(v) for r in candidates for v in [str(r.get(field,"")).replace(",","").strip()] if re.fullmatch(r"-?\d+",v)}
        result[name]=next(iter(vals)) if len(vals)==1 else None
    a,l,e=result["assets"],result["liabilities"],result["equity"]
    if all(v is not None for v in (a,l,e)) and (a<=0 or l<0 or abs(a-l-e)>max(1,abs(a)*.00001)):
        raise ValueError("BALANCE_IDENTITY")
    rev,op=result["revenue"],result["operating_income"]
    result["op_margin_pct"]=100*op/rev if rev is not None and rev>0 and op is not None else None
    result["debt_equity_pct"]=100*l/e if l is not None and e is not None and e>0 else None
    return result

def collect_finance(pairs):
    from dart_theme_pilot import Dart, Stop, Reject, corp_map, choose_report, business_section, sha
    allrows=[r for pair in pairs for r in pair if r is not None]
    records=[];cache={};api=None;status="COLLECTED"
    try:
        api=Dart(os.environ.get("DART_API_KEY",""))
        cmap=corp_map(api.zipped("corpCode.xml"))
        for x in allrows:
            key=(x["day"],x["code"])
            if key in cache:continue
            r={"day":x["day"],"code":x["code"],"name":x["name"],"status":"UNKNOWN"};cache[key]=r;records.append(r)
            try:
                corp=cmap.get(x["code"]);need(corp,"CORP_UNMAPPED")
                cutoff=date.fromisoformat(x["day"])-timedelta(days=1)
                market={"KOSPI":"Y","KOSDAQ":"K"}[x["market"]]
                listing=api.js("list.json",corp_code=corp,bgn_de=(cutoff-timedelta(days=730)).strftime("%Y%m%d"),end_de=cutoff.strftime("%Y%m%d"),pblntf_ty="A",last_reprt_at="N",page_count=100,page_no=1)
                need(listing and str(listing.get("total_page"))=="1","REPORT_LIST_INCOMPLETE")
                rep=choose_report(listing["list"],corp,x["code"],market,cutoff);need(rep,"NO_PIT_REPORT")
                receipt=rep["rcept_no"]
                r.update(receipt=receipt,report_nm=rep["report_nm"],rcept_dt=rep["rcept_dt"],source_url="https://dart.fss.or.kr/dsaf001/main.do?rcpNo="+receipt)
                # Only standard December-year periods; other fiscal years remain unknown.
                m=re.search(r"\((\d{4})\.(03|06|09|12)\)",rep["report_nm"]);need(m,"UNSUPPORTED_PERIOD")
                year,month=m.groups();report={"03":"11013","06":"11012","09":"11014","12":"11011"}[month]
                f=api.js("fnlttSinglAcntAll.json",corp_code=corp,bsns_year=year,reprt_code=report,fs_div="CFS")
                basis="CFS"
                if f is None:
                    f=api.js("fnlttSinglAcntAll.json",corp_code=corp,bsns_year=year,reprt_code=report,fs_div="OFS");basis="OFS"
                need(f and isinstance(f.get("list"),list),"FINANCIAL_UNAVAILABLE")
                r.update(financial=extract_financial(f["list"],receipt,corp,year,report),basis=basis,report_period=year+"-"+month,financial_sha256=sha(json.dumps(f,sort_keys=True,ensure_ascii=False).encode()),status="FINANCIAL_COLLECTED")
                # Official business section evidence only; no technology or commercialization score.
                try:
                    raw=api.zipped("document.xml",rcept_no=receipt);_,body=business_section(raw)
                    terms={"research":r"연구개발|연구 개발|R&D","patent":r"특허|지식재산권","commercial":r"상용화|사업화|양산","sales":r"매출실적|매출 실적|수주잔고|수주 잔고|공급계약"}
                    evidence={}
                    for kind,pattern in terms.items():
                        evidence[kind]=[body[max(0,m.start()-120):min(len(body),m.end()+180)] for m in list(re.finditer(pattern,body))[:3]]
                    r.update(business_source_sha256=sha(raw),business_section_sha256=sha(body.encode()),business_section_chars=len(body),business_review="HUMAN_REVIEW_REQUIRED",candidate_evidence=evidence)
                except Reject:r["business_review"]="SOURCE_REJECTED"
            except (Reject,ValueError,KeyError):r["status"]="FINANCIAL_OR_ID_REJECTED" if "financial" not in r else r["status"]
    except Stop as e:status="DART_BLOCKED_OR_BUDGET_"+str(e)
    # Public aggregate: do not expose names, code/day pairs, receipts or URLs.
    groups={}
    for label,pos in (("LOSS10",0),("MATCHED_LOSS10",0),("MATCHED_WIN",1)):
        members=[cache.get((p[pos]["day"],p[pos]["code"]),{}) for p in pairs if p[pos] is not None and (label=="LOSS10" or p[1] is not None)]
        ok=[r for r in members if "financial" in r]
        # No mixing CFS/OFS or treating missing as zero.
        groups[label]={"requested":len(members),"financial_n":len(ok),"business_section_n":sum(r.get("business_review")=="HUMAN_REVIEW_REQUIRED" for r in members),
         "by_basis_period":{basis+"|"+period:{k:{"n":len(v),"median":median(v) if v else None} for k in (*ACCOUNTS,"op_margin_pct","debt_equity_pct") for v in [[r["financial"][k] for r in ok if r["basis"]==basis and r["report_period"]==period and r["financial"][k] is not None]]} for basis,period in sorted({(r["basis"],r["report_period"]) for r in ok})}}
    return dict(status=status,calls=api.calls if api else 0,groups=groups,technology_assessment="NOT_VALIDATED",commercialization_assessment="NOT_VALIDATED"),records

def self_test():
    b=lambda c:dict(open=c,high=c+1,low=c-1,close=c,market="KOSPI")
    h=[b(100+i) for i in range(21)];g=geometry(h,"KOSPI")
    assert g["efficiency20"]==1 and g["direction_changes20"]==0
    assert geometry(h[:-1],"KOSPI")=={}
    h[-1]=dict(open=120,high=121,low=99,close=100,market="KOSPI")
    g=geometry(h,"KOSPI");assert abs(g["max_bear_body_pct"]-100/6)<1e-9 and g["max_bear_age"]==0
    sample=[dict(code=str(i),day="2026-11-10",market="KOSPI",ret=r) for i,r in enumerate((-25,-12,5,10))]
    pairs=matched_pairs(sample);assert len(pairs)==2 and pairs[0][1]["code"]!=pairs[1][1]["code"]
    assert compare(sample)["rules"][0]["retained_win_pct"]==100
    f=dict(rcept_no="20261110000001",corp_code="00000001",bsns_year="2026",reprt_code="11014",currency="KRW",sj_div="IS",account_id="ifrs-full_Revenue",thstrm_amount="100",thstrm_add_amount="300")
    assert extract_financial([f],f["rcept_no"],f["corp_code"],"2026","11014")["revenue"]==300
    try:extract_financial([f],"20261109000001",f["corp_code"],"2026","11014")
    except ValueError:pass
    else:raise AssertionError("future revision accepted")
    print("BLUE_ENV20_RISK_VALUE_SYNTHETIC_OK")

def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true")
    for k in ("source","snapshot","out","private"):p.add_argument("--"+k,type=Path)
    a=p.parse_args()
    if a.test:self_test();return
    need(all((a.source,a.snapshot,a.out,a.private)),"ARGS")
    raw=a.source.read_bytes();snap=a.snapshot.read_bytes()
    need(hashlib.sha256(snap).hexdigest()=="02adc26b48fae6e134cf613e602c91ba1c4dbd7eea2af5dce581c49634776242","FROZEN_SNAPSHOT_HASH")
    rows,baseline,bundle,index_hash=extract(json.loads(raw),json.loads(snap))
    hashes={"source_sha256":hashlib.sha256(raw).hexdigest(),"snapshot_sha256":hashlib.sha256(snap).hexdigest()}
    bundle.update(hashes)
    a.private.mkdir(parents=True,exist_ok=True)
    (a.private/"cases.json").write_text(json.dumps(bundle,ensure_ascii=False,allow_nan=False),encoding="utf-8")
    pairs=matched_pairs(rows)
    finance,records=collect_finance(pairs)
    (a.private/"research-evidence.json").write_text(json.dumps({"schema":"BLUE_PRIVATE_ENV20_RISK_VALUE_V1","asof":ASOF,"pattern":PATTERN,"rows":rows,"financial_records":records,**hashes},ensure_ascii=False,allow_nan=False),encoding="utf-8")
    need(raw==a.source.read_bytes() and snap==a.snapshot.read_bytes(),"SOURCE_CHANGED")
    result=dict(status="RESEARCH_ONLY",asof=ASOF,pattern=PATTERN,baseline=baseline,full_path_n=len(rows),
      index_sha256=index_hash,chart=compare(rows),finance=finance,matched_pairs=sum(b is not None for _,b in pairs),
      limits=["FROZEN_IN_SAMPLE_15_DATES","NO_CORPORATE_ACTION_INDEPENDENT_PROOF","NO_EXECUTION_COSTS","NO_WICK_RESEARCH","NO_RAW_PUBLIC_CASES","FINANCIAL_PILOT_ONLY","TECHNOLOGY_COMMERCIALIZATION_NOT_VALIDATED","NO_PROMOTION"],**hashes)
    a.out.parent.mkdir(parents=True,exist_ok=True)
    a.out.write_text(json.dumps(result,ensure_ascii=False,allow_nan=False,indent=2)+"\n",encoding="utf-8")
    print("BLUE_ENV20_RISK_VALUE",json.dumps({"status":result["status"],"n":len(rows),"matched_pairs":result["matched_pairs"],"financial_status":finance["status"],"calls":finance["calls"]}))
if __name__=="__main__":main()
