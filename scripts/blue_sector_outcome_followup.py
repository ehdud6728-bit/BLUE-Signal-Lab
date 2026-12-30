"""Track frozen 12/29 observational cohorts; no DB or signal publication."""
import argparse,json,hashlib,math,time,re
from pathlib import Path
from datetime import date,datetime,timedelta,timezone
from collections import defaultdict,Counter
from statistics import mean,median
from blue_flow_sector_research import digest,integer,SAMPLES
from blue_flow_rank_pilot import normal_code,need

ANCHOR_SHA="f8ff7634938a398b617d7e23cce6a941f9d58ee49c981704d061ce4112eef29b"
HORIZONS=(1,3,5,10,20)
INDEX={"KOSPI":"1001","KOSDAQ":"2001"}
STATES=("PRICE_PLUS_FLOW","PRICE_ONLY","FLOW_ONLY","NEITHER","UNKNOWN")
FIELDS=["code","industry","close","volume","institution_5","foreign_total_5","relative_5_pp"]
def load_anchor(path):
    b=Path(path).read_bytes();need(hashlib.sha256(b).hexdigest()==ANCHOR_SHA,"ANCHOR_HASH")
    x=json.loads(b);need(x["schema"]=="BLUE_SECTOR_OUTCOME_ANCHOR_V1" and x["day"]=="2026-12-29" and x["price_run"]==52761575163 and x["flow_run"]==52756216863 and x["row_fields"]==FIELDS,"ANCHOR_ID")
    need({m["market"] for m in x["markets"]}==set(INDEX) and len(x["markets"])==2,"ANCHOR_MARKETS")
    for m in x["markets"]:
        rows=m["rows"];need(digest(rows)==m["rows_sha256"] and len(rows)==(934 if m["market"]=="KOSPI" else 1839),"ANCHOR_ROWS")
        seen=set()
        for r in rows:
            need(len(r)==7 and normal_code(r[0]) and r[0] not in seen,"ANCHOR_CODE")
            seen.add(r[0]);need(r[1] is None or isinstance(r[1],str) and bool(r[1]),"ANCHOR_INDUSTRY")
            need(all(type(z) is int and z>=0 for z in r[2:4]) and all(z is None or type(z) is int for z in r[4:6]),"ANCHOR_VALUE")
            need(r[6] is None or isinstance(r[6],(int,float)) and math.isfinite(r[6]) and r[2]>0 and r[3]>0,"ANCHOR_RELATIVE")
    need(not ({r[0] for r in x["markets"][0]["rows"]}&{r[0] for r in x["markets"][1]["rows"]}),"MARKET_OVERLAP")
    return x

def freeze_groups(rows):
    buckets=defaultdict(list);result={};group_map={}
    for r in rows:buckets[r[1]].append(r)
    for industry,rs in sorted(buckets.items(),key=lambda kv:(kv[0] is None,kv[0] or "")):
        common=[r for r in rs if r[4] is not None and r[5] is not None and r[6] is not None]
        i=sum(r[4] for r in common) if common else None;f=sum(r[5] for r in common) if common else None
        relative=median(r[6] for r in common) if common else None
        state="UNKNOWN"
        if industry is not None and len(common)>=10 and 5*len(common)>=4*len(rs):
            flow=i>0 and f>0;price=relative>0
            state="PRICE_PLUS_FLOW" if price and flow else "PRICE_ONLY" if price else "FLOW_ONLY" if flow else "NEITHER"
        result[industry]={"industry":industry,"state":state,"eligible":len(rs),"common_known":len(common),"common_relative_median_pp":relative,"common_institution_krw":i,"common_foreign_krw":f}
        for r in rs:
            # Individual context unavailable: retained as UNKNOWN, not dropped.
            group_map[r[0]]=state if r[4] is not None and r[5] is not None and r[6] is not None else "UNKNOWN"
    return list(result.values()),group_map

def index_days(stock,day,cutoff,wait=time.sleep):
    result={}
    for market,code in INDEX.items():
        wait(.65);f=stock.get_index_ohlcv_by_date(day.replace("-",""),cutoff.replace("-",""),code)
        need(f is not None and "종가" in f.columns and len(f)>=1,"INDEX_SOURCE")
        days=[d.strftime("%Y-%m-%d") for d in f.index];need(days==sorted(set(days)) and days[0]==day and days[-1]==cutoff and all(day<=d<=cutoff for d in days),"INDEX_EXACT_DATES")
        vals=[float(v) for v in f["종가"]];need(all(math.isfinite(v) and v>0 for v in vals),"INDEX_VALUE")
        result[market]=dict(zip(days[:21],vals[:21]))
    need(list(result["KOSPI"])==list(result["KOSDAQ"]),"INDEX_MARKET_DATE_MISMATCH")
    return result

def bulk_ohlcv(f):
    need(f is not None and 400<=len(f)<=5000 and {"시가","고가","저가","종가","거래량"}<=set(f.columns),"BULK_SCHEMA")
    rows={}
    for c,r in f.iterrows():
        c=str(c);need(normal_code(c) and c not in rows,"BULK_CODE")
        o,h,l,cl,v=(integer(r[k]) for k in ("시가","고가","저가","종가","거래량"))
        need(v==0 or (min(o,h,l,cl)>0 and l<=min(o,cl)<=max(o,cl)<=h),"BULK_OHLC")
        rows[c]=[o,h,l,cl,v]
    return rows

def collect(stock,market,days,anchor,wait=time.sleep):
    sample=SAMPLES[market];base={r[0]:r for r in anchor};need(sample in base,"ANCHOR_SAMPLE_MISSING")
    prices={};meta=[]
    for d in days[1:]:
        wait(.65);rows=bulk_ohlcv(stock.get_market_ohlcv_by_ticker(d.replace("-",""),market=market,alternative=False))
        need(sample in rows,"BULK_SAMPLE_MISSING")
        prices[d]={c:rows[c] for c in sorted(base) if c in rows}
        meta.append({"day":d,"rows":len(rows),"sha256":digest(rows),"anchor_rows":len(prices[d]),"anchor_sha256":digest(prices[d])})
    wait(.65);f=stock.get_market_ohlcv_by_date(days[0].replace("-",""),days[-1].replace("-",""),sample,adjusted=False)
    need(f is not None and {"시가","고가","저가","종가","거래량"}<=set(f.columns) and [d.strftime("%Y-%m-%d") for d in f.index]==days,"SAMPLE_DATES")
    for d,(_,r) in zip(days,f.iterrows()):
        vals=[integer(r[k]) for k in ("시가","고가","저가","종가","거래량")]
        need(vals[-1]>0 and vals[-2]>0,"SAMPLE_INVALID")
        if d==days[0]:need(vals[-2:]==base[sample][2:4],"ANCHOR_SAMPLE_PARITY")
        else:need(vals==prices[d][sample],"SAMPLE_OHLC_PARITY")
    return prices,meta

def outcome(r,path,n,market_ret):
    if len(path)<n:return None,"IMMATURE"
    if r[2]<=0 or r[3]<=0:return None,"ANCHOR_NO_TRADE"
    tail=path[:n]
    if any(x is None for x in tail):return None,"MISSING_PRICE"
    if any(min(x)<=0 for x in tail):return None,"NO_TRADE_OR_INVALID"
    closes=[r[2]]+[x[3] for x in tail]
    if any(abs(b-a)*1000>a*305 for a,b in zip(closes,closes[1:])):return None,"RAW_DISCONTINUITY"
    c0=r[2];entry=tail[0][0];last=tail[-1][3];high=max(x[1] for x in tail);low=min(x[2] for x in tail)
    ret=100*(last-c0)/c0
    return {"close_return_pct":ret,"relative_pp":ret-market_ret,"max_high_pct":100*(high-c0)/c0,"min_low_pct":100*(low-c0)/c0,
            "next_open_reference_pct":100*(last-entry)/entry}, "OBSERVED"

def statistics(rows):
    valid=[r["outcome"] for r in rows if r["outcome"] is not None]
    vals=[v["close_return_pct"] for v in valid];pos=sum(v for v in vals if v>0);neg=-sum(v for v in vals if v<0)
    return {"eligible":len(rows),"observed":len(vals),"status_counts":dict(Counter(r["status"] for r in rows)),
            "up":sum(v>0 for v in vals),"mean_pct":mean(vals) if vals else None,"median_pct":median(vals) if vals else None,
            "win_rate":sum(v>0 for v in vals)/len(vals) if vals else None,"profit_factor":pos/neg if neg else None,
            "min_pct":min(vals) if vals else None,"max_pct":max(vals) if vals else None,
            "median_relative_pp":median(v["relative_pp"] for v in valid) if valid else None,
            "median_max_high_pct":median(v["max_high_pct"] for v in valid) if valid else None,
            "median_min_low_pct":median(v["min_low_pct"] for v in valid) if valid else None,
            "median_next_open_reference_pct":median(v["next_open_reference_pct"] for v in valid) if valid else None}

def build(m,idx,prices):
    rows=m["rows"];groups,labels=freeze_groups(rows);days=list(idx);horizons=[]
    for h in HORIZONS:
        mature=len(days)>h;benchmark=100*(idx[days[h]]/idx[days[0]]-1) if mature else None;results=[]
        for r in rows:
            path=[prices[d].get(r[0]) for d in days[1:]]
            y,reason=outcome(r,path,h,benchmark) if mature else (None,"IMMATURE")
            results.append({"code":r[0],"industry":r[1],"state":labels[r[0]],"status":reason,"outcome":y})
        summaries=[{"state":state,**statistics([r for r in results if r["state"]==state])} for state in STATES]
        # Keep industry-level data so group clustering is visible, not treated as independent trades.
        industry_summaries=[{"industry":g["industry"],"state":g["state"],**statistics([r for r in results if r["industry"]==g["industry"]])} for g in groups]
        need(sum(g["eligible"] for g in summaries)==len(rows),"OUTCOME_DENOMINATOR")
        horizons.append({"horizon":h,"status":"MATURE_DATE_OBSERVED" if mature else "IMMATURE","end_day":days[h] if mature else None,"market_return_pct":benchmark,"rows_sha256":digest(results),"rows":results,"states":summaries,"industries":industry_summaries})
    return {"anchor_groups":groups,"horizons":horizons}

def capture(stock,anchor,cutoff,wait=time.sleep):
    indexes=index_days(stock,anchor["day"],cutoff,wait);markets=[]
    for m in anchor["markets"]:
        market=m["market"];idx=indexes[market];days=list(idx)
        try:
            prices,meta=collect(stock,market,days,m["rows"],wait)
            markets.append({"market":market,"status":"OBSERVED_RESEARCH_ONLY","index":idx,"prices":prices,"source_meta":meta,**build(m,idx,prices)})
        except Exception as exc:
            code=str(exc) if isinstance(exc,ValueError) and str(exc) in {"ANCHOR_SAMPLE_MISSING","BULK_SCHEMA","BULK_CODE","BULK_OHLC","BULK_SAMPLE_MISSING","SAMPLE_DATES","SAMPLE_INVALID","ANCHOR_SAMPLE_PARITY","SAMPLE_OHLC_PARITY","PRICE_VALUE_INVALID","OUTCOME_DENOMINATOR"} else "SOURCE_OR_PARSE_FAILURE"
            markets.append({"market":market,"status":"WITHHELD","reason":code,"horizons":[]})
    return {"schema":"BLUE_SECTOR_OUTCOME_FOLLOWUP_V1","source":"KRX_VIA_PYKRX_1_2_9","anchor_day":anchor["day"],"anchor_sha256":ANCHOR_SHA,
            "requested_cutoff":cutoff,"observed_days":list(indexes["KOSPI"]),"observed_at_utc":datetime.now(timezone.utc).isoformat(),"markets":markets,
            "limits":["one signal date; baseline compiled after D+1 close; all retrospective observational, not prospective live trade","five-day common actor+price subset, industry min 10 common and 80% eligible coverage are preregistered research gates, not optimized filters","target-day industry only, no theme equivalence or historical membership changes","raw close and raw OHLC; >30.5% daily discontinuity quarantined but corporate actions not fully verified","D0 close and next-day open are hypothetical reference prices, no fill or costs; high/low endpoints not realized returns","fixed horizon maturity by exact market index dates; no missing or nontrading imputation","same provider sample check, not independent vendor","same market and date comparison, industry clustering, not independent events; no production changes"]}

def test():
    rows=[[f"{j+1:06d}","A",100,10,1,2,1.0] for j in range(10)]
    groups,labels=freeze_groups(rows);assert groups[0]["state"]=="PRICE_PLUS_FLOW" and len(labels)==10
    bad=[r.copy() for r in rows];bad[0][5]=None
    assert freeze_groups(bad)[0][0]["state"]=="UNKNOWN"
    assert outcome(rows[0],[[101,105,99,103,10]],1,1)[0]["close_return_pct"]==3
    assert outcome(rows[0],[[101,105,99,103,10]],3,1)[1]=="IMMATURE"
    assert outcome(rows[0],[None],1,1)[1]=="MISSING_PRICE"
    assert outcome(rows[0],[[100,200,100,200,10]],1,1)[1]=="RAW_DISCONTINUITY"
    assert outcome(rows[0],[[0,0,0,0,0]],1,1)[1]=="NO_TRADE_OR_INVALID"
    idx={"2026-12-29":100,"2026-12-30":101};prices={"2026-12-30":{r[0]:[101,105,99,103,10] for r in rows}}
    rep=build({"rows":rows},idx,prices);assert rep["horizons"][0]["states"][0]["observed"]==10 and rep["horizons"][0]["states"][0]["median_pct"]==3
    assert all(h["status"]=="IMMATURE" and h["end_day"] is None and sum(x["observed"] for x in h["states"])==0 for h in rep["horizons"][1:])
    # Fake full-sized provider validates exact session sequence and anchor/sample parity.
    sample=SAMPLES["KOSPI"];codes=[sample]+[f"{i:06d}" for i in range(1,400)]
    class Frame:
        def __init__(self,keys,rows):self.index=keys;self.rows=rows;self.columns=list(rows[0])
        def __len__(self):return len(self.rows)
        def __getitem__(self,k):return [r[k] for r in self.rows]
        def iterrows(self):return iter(zip(self.index,self.rows))
    class Provider:
        wrong=False
        def get_index_ohlcv_by_date(self,start,end,code):return Frame([date.fromisoformat(d) for d in idx],[{"종가":100},{"종가":101}])
        def get_market_ohlcv_by_ticker(self,stamp,market,alternative):return Frame(codes,[{"시가":100,"고가":105,"저가":99,"종가":103,"거래량":10} for _ in codes])
        def get_market_ohlcv_by_date(self,start,end,code,adjusted):return Frame([date.fromisoformat(d) for d in idx],[{"시가":100,"고가":101,"저가":99,"종가":100,"거래량":10},{"시가":100,"고가":105,"저가":99,"종가":104 if self.wrong else 103,"거래량":10}])
    fake=Provider();base=[[sample,"A",100,10,1,1,1]]
    assert list(index_days(fake,"2026-12-29","2026-12-30",lambda _:None)["KOSPI"])==list(idx)
    assert collect(fake,"KOSPI",list(idx),base,lambda _:None)[0]["2026-12-30"][sample][3]==103
    fake.wrong=True
    try:collect(fake,"KOSPI",list(idx),base,lambda _:None)
    except ValueError:pass
    else:raise AssertionError("mismatch accepted")
    print("BLUE_SECTOR_OUTCOME_TESTS PASS")

def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true");p.add_argument("--anchor",default="research/data/sector-outcome-20261229.json");p.add_argument("--cutoff");p.add_argument("--output",default="output/sector-outcome-followup.json");a=p.parse_args()
    anchor=load_anchor(a.anchor)
    if a.test:
        test();print("FROZEN_ANCHOR",sum(len(m["rows"]) for m in anchor["markets"]));return
    need(a.cutoff and re.fullmatch(r"20\d{2}-\d{2}-\d{2}",a.cutoff),"CUTOFF_REQUIRED")
    day=date.fromisoformat(a.cutoff);base=date.fromisoformat(anchor["day"]);now=datetime.now(timezone(timedelta(hours=9)))
    need(base<day<=base+timedelta(days=45) and (day<now.date() or day==now.date() and now.hour>=18),"CUTOFF_RANGE_AFTER_CLOSE")
    from pykrx import stock
    result=capture(stock,anchor,a.cutoff);raw=json.dumps(result,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False).encode()
    out=Path(a.output);out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(raw)
    print("BLUE_SECTOR_OUTCOME",json.dumps({"sha256":hashlib.sha256(raw).hexdigest(),"days":result["observed_days"],"markets":[{"market":m["market"],"status":m["status"],"reason":m.get("reason"),"horizons":[{"horizon":h["horizon"],"status":h["status"],"observed":sum(x["observed"] for x in h["states"])} for h in m["horizons"]]} for m in result["markets"]]},ensure_ascii=False))
if __name__=="__main__":main()
