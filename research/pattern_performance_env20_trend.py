"""Frozen cohort trend research. No production writes or public case identities."""
import argparse, hashlib, json, os, re
from pathlib import Path
from datetime import date,timedelta
from statistics import mean,median
from collections import Counter
from pattern_performance_env20_risk_value import extract,extract_financial,RULES,need,load_index
from pattern_performance_env20_full_cohort import evaluate
from pattern_performance_short_execution import contiguous

def chart(h):
    if len(h)!=41 or not contiguous(h,h[-1]["market"]): return {}
    def window(b):
        c=[x["close"] for x in b]
        p=sum(abs(y-x) for x,y in zip(c,c[1:]))
        return abs(c[-1]-c[0])/p if p else 0,mean((x["high"]-x["low"])/x["close"] for x in b),mean(abs(y/x-1) for x,y in zip(c,c[1:]))
    a,b=window(h[-20:]),window(h[-40:-20])
    return dict(efficiency20=a[0],range_ratio=a[1]/b[1] if b[1] else None,move_ratio=a[2]/b[2] if b[2] else None,efficiency5=window(h[-6:])[0],efficiency10=window(h[-11:])[0],efficiency40=window(h)[0])

def direction(v):
    if len(v)<3 or any(x is None for x in v):return "UNKNOWN"
    scale=max(abs(x) for x in v)
    if not scale:return "STABLE"
    if max(v)-min(v)<=.1*scale:return "STABLE"
    if v[0]<=v[1]<=v[2]:return "UP"
    if v[0]>=v[1]>=v[2]:return "DOWN"
    return "MIXED"

def finance(rows):
    from dart_theme_pilot import Dart,Stop,Reject,corp_map
    cache={}; result={}; calls=0; api=None
    try:
        api=Dart(os.environ.get("DART_API_KEY","")); cmap=corp_map(api.zipped("corpCode.xml"))
        for x in sorted(rows,key=lambda r:(r["day"],r["code"])):
            key=x["day"],x["code"]; cutoff=date.fromisoformat(x["day"])-timedelta(days=1)
            corp=cmap.get(x["code"]); out={};result[key]=out
            if not corp:continue
            try:
                if api.calls>=75:
                    calls+=api.calls;api=Dart(os.environ.get("DART_API_KEY",""))
                ck=(corp,cutoff)
                if ck not in cache:
                    j=api.js("list.json",corp_code=corp,bgn_de=(cutoff-timedelta(days=1500)).strftime("%Y%m%d"),end_de=cutoff.strftime("%Y%m%d"),pblntf_ty="A",last_reprt_at="N",page_count=100,page_no=1)
                    need(j and str(j.get("total_page"))=="1","LIST_INCOMPLETE")
                    cache[ck]=j["list"]
                reports={}
                for r in cache[ck]:
                    m=re.search(r"(사업보고서|반기보고서|분기보고서)\s*\((\d{4})\.(03|06|09|12)\)",r.get("report_nm",""))
                    rn=r.get("rcept_no","");rd=r.get("rcept_dt","")
                    if not m or r.get("corp_code")!=corp or r.get("stock_code")!=x["code"] or r.get("corp_cls")!={"KOSPI":"Y","KOSDAQ":"K"}[x["market"]] or not re.fullmatch(r"\d{14}",rn) or rn[:8]!=rd or rd>cutoff.strftime("%Y%m%d"):continue
                    period=m[2]+"-"+m[3]
                    if period not in reports or rn>reports[period]:reports[period]=rn
                annual=sorted(p for p in reports if p.endswith("-12"))[-3:]
                recent=sorted(reports)[-9:]
                values={}
                for p in sorted(set(annual+recent)):
                    y,m=p.split("-");rc={"03":"11013","06":"11012","09":"11014","12":"11011"}[m];rn=reports[p]
                    fk=(corp,rn)
                    if fk not in cache:
                        if api.calls>=95:
                            calls+=api.calls;api=Dart(os.environ.get("DART_API_KEY",""))
                        f=api.js("fnlttSinglAcntAll.json",corp_code=corp,bsns_year=y,reprt_code=rc,fs_div="CFS")
                        cache[fk]=extract_financial(f["list"],rn,corp,y,rc) if f else {}
                    values[p]=cache[fk]
                if len(annual)==3 and int(annual[-1][:4])-int(annual[0][:4])==2:
                    for k in ("revenue","operating_income","operating_cf"):
                        out[k]=direction([values[p].get(k) for p in annual])
                # Cumulative interim values converted to individual quarters, never mixed with annual totals.
                quarters={}
                for p in recent:
                    y,m=p.split("-"); prev={"06":"03","09":"06","12":"09"}.get(m)
                    q={}
                    for k in ("revenue","operating_income"):
                        v=values[p].get(k);u=values.get(y+"-"+prev,{}).get(k) if prev else 0
                        q[k]=v-u if v is not None and u is not None else None
                    quarters[p]=q
                for k in ("revenue","operating_income"):
                    yoy=[]
                    for p in sorted(quarters)[-4:]:
                        y,m=p.split("-");old=quarters.get(str(int(y)-1)+"-"+m,{}).get(k);new=quarters[p][k]
                        if old is not None and new is not None:yoy.append(new-old)
                    out[k+"_yoy_n"]=len(yoy)
                    out[k+"_yoy_down"]=len(yoy)==4 and all(v<0 for v in yoy)
            except (Reject,ValueError,KeyError):out["status"]="REJECTED"
    except Stop as e:return result,calls+(api.calls if api else 0),"STOP_"+str(e)
    return result,calls+(api.calls if api else 0),"COLLECTED"

def analyze(rows):
    def rough(x):return x.get("efficiency20",1)<.25 and (x.get("range_ratio") or 0)>1.2
    def weak(x):return x.get("revenue")=="DOWN" and x.get("operating_income")=="DOWN"
    market=RULES[3][1]
    rules={"A_BASE":lambda x:False,"B_CHART":rough,"C_FIN":weak,"D_MARKET":market,"E_CHART_FIN":lambda x:rough(x) and weak(x),"F_CHART_MARKET":lambda x:rough(x) or market(x),"G_FIN_MARKET":lambda x:weak(x) or market(x),"H_ALL":lambda x:market(x) or (rough(x) and weak(x))}
    return {k:evaluate(rows,f) for k,f in rules.items()}

def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true")
    for k in ("source","snapshot","out"):p.add_argument("--"+k,type=Path)
    a=p.parse_args()
    if a.test:
        assert direction([100,120,140])=="UP" and direction([-30,-15,-3])=="UP" and direction([100,101,99])=="STABLE"
        assert direction([100,None,90])=="UNKNOWN"
        assert analyze([dict(code="000001",day="2026-11-10",ret=10),dict(code="000002",day="2026-11-10",ret=-25)])["B_CHART"]["winner_retention"]==1
        return
    raw=a.source.read_bytes();snap=a.snapshot.read_bytes()
    need(hashlib.sha256(snap).hexdigest()=="02adc26b48fae6e134cf613e602c91ba1c4dbd7eea2af5dce581c49634776242","FROZEN_HASH")
    source=json.loads(raw);rows,baseline,_,ih=extract(source,json.loads(snap))
    need(len({r["code"] for r in rows})==104,"CODE_COUNT")
    index=load_index((date.fromisoformat(min(r["day"] for r in rows))-timedelta(days=100)).isoformat(),"2026-12-16")
    bars={(b["day"],b["code"]):b for b in source["bars"]}
    for x in rows:
        days=[d for d in index[x["market"]] if d<=x["day"]][-41:]
        x.update(chart([bars.get((d,x["code"])) for d in days]) if len(days)==41 and all((d,x["code"]) in bars for d in days) else {})
    f,calls,status=finance(rows)
    for x in rows:x.update(f.get((x["day"],x["code"]),{}))
    result=dict(status="RESEARCH_ONLY",baseline=baseline,rules=analyze(rows),calls=calls,finance_status=status,chart_n=sum("range_ratio" in x for x in rows),coverage={k:dict(Counter(x.get(k,"UNKNOWN") for x in rows)) for k in ("revenue","operating_income","operating_cf","revenue_yoy_n","operating_income_yoy_n")},source_sha256=hashlib.sha256(raw).hexdigest(),snapshot_sha256=hashlib.sha256(snap).hexdigest(),index_sha256=ih,limits=["IN_SAMPLE_ONLY","CFS_ONLY","NO_CORPORATE_ACTION_CHECK","NO_TECH_COMMERCIAL_VALIDATION","NO_LIVE_SHADOW_YET","NO_PROMOTION"])
    a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(result,ensure_ascii=False,allow_nan=False,indent=2))
if __name__=="__main__":main()
