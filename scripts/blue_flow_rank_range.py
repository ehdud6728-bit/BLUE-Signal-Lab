"""Compare KRX date-range flow queries with the prior daily-intersection method.
Research only: all incomplete universes are explicitly observed subsets.
"""
import argparse
import hashlib
import json
import re
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from blue_direction_flow import exact_series
from blue_krx_flow_diagnostic import shape
from blue_flow_rank_pilot import MARKETS, ACTORS, HORIZONS, TOP, calendar, normal_code, need

def flow_map(stock,days,market,actor,cohort):
    try:
        rows,status=shape(stock.get_market_net_purchases_of_equities(
            days[0].replace("-",""),days[-1].replace("-",""),market,actor))
        if not all(normal_code(c) for c in rows):rows,status={},"BAD_TICKER"
    except Exception:rows,status={},"PROVIDER_OR_PARSE_FAILURE"
    time.sleep(.65)
    matched={c:v for c,v in rows.items() if c in cohort}
    return matched,{"status":status,"returned":len(rows),"eligible_matched":len(matched)}

def ranking(values,cohort,days,actor,changed):
    positive=sorted(((c,v) for c,v in values.items() if c in cohort and v>0),key=lambda x:(-x[1],x[0]))
    known=len(set(values)&cohort)
    return {"horizon":len(days),"days":days,"actor":actor,"eligible":len(cohort),"membership_changes_excluded":changed,
      "known":known,"missing":len(cohort)-known,"positive":len(positive),
      "boundary_tie":len(positive)>TOP and positive[TOP-1][1]==positive[TOP][1],
      "scope":"COMPLETE_STABLE_MEMBERSHIP" if cohort and known==len(cohort) else "OBSERVED_SUBSET_ONLY" if known else "UNAVAILABLE",
      "rows":[{"code":c,"net_krw":v,"observed_rank":1+sum(a>v for _,a in positive),"exact_check":"NOT_SAMPLED"} for c,v in positive[:TOP]]}

def make_window(stock,dates,members,market):
    cohort=set.intersection(*(members[d] for d in dates));union=set.union(*(members[d] for d in dates))
    raw={};stats={}
    for key,actor in ACTORS.items():
        raw[key],stats[key]=flow_map(stock,dates,market,actor,cohort)
    foreign={c:raw["foreign"][c]+raw["other_foreign"][c] for c in raw["foreign"].keys()&raw["other_foreign"].keys()}
    values={"institution":raw["institution"],"foreign_total":foreign}
    groups=[ranking(v,cohort,dates,a,len(union-cohort)) for a,v in values.items()]
    # Some large foreign-only candidates have missing other-foreign values.
    # Their full total is fetched via exact series, never by replacing missing with zero.
    missing_other=sorted(((c,v) for c,v in raw["foreign"].items() if c not in foreign and v>0),key=lambda x:(-x[1],x[0]))
    repair=[c for c,_ in missing_other[:2]]
    return {"days":dates,"cohort":cohort,"stats":stats,"values":values,"groups":groups,"repair":repair}

def audit_windows(windows,exact,failed):
    mismatch=0;checked=0
    for w in windows:
        for a,values in w["values"].items():
            for c,series in exact.items():
                if c not in values:continue
                if not all(d in series for d in w["days"]) or sum(series[d][a] for d in w["days"])!=values[c]:
                    mismatch+=1
                else:checked+=1
        for g in w["groups"]:
            for row in g["rows"]:
                if row["code"] in exact and all(d in exact[row["code"]] for d in w["days"]):
                    row["exact_check"]="MATCH" if sum(exact[row["code"]][d][g["actor"]] for d in w["days"])==row["net_krw"] else "FAILED"
    if mismatch or failed or not exact:
        for w in windows:
            for g in w["groups"]:g["scope"]="WITHHELD_PARITY_FAILED";g["rows"]=[]
        return mismatch,checked,[]
    # Exact candidate pool is a separate, intentionally small set. Its ranks are not market ranks.
    exact_groups=[]
    for w in windows:
        pool={c:s for c,s in exact.items() if c in w["cohort"] and all(d in s for d in w["days"])}
        for a in ("institution","foreign_total"):
            values={c:sum(s[d][a] for d in w["days"]) for c,s in pool.items()}
            g=ranking(values,set(pool),w["days"],a,0)
            g["scope"]="EXACT_VERIFIED_CANDIDATE_POOL_ONLY" if pool else "UNAVAILABLE"
            g["market_eligible"]=len(w["cohort"])
            for row in g["rows"]:row["exact_check"]="MATCH"
            exact_groups.append(g)
    return mismatch,checked,exact_groups

def capture(stock,day,sector=False):
    dates=calendar(stock,day);members={m:{} for m in MARKETS}
    for d in dates:
        for m in MARKETS:
            raw=stock.get_market_ticker_list(d.replace("-",""),market=m)
            codes=set(raw);need(bool(codes) and len(raw)==len(codes) and all(normal_code(c) for c in codes),"MEMBERSHIP_INVALID")
            members[m][d]=codes;time.sleep(.65)
        need(not members["KOSPI"][d]&members["KOSDAQ"][d],"MARKET_MEMBERSHIP_OVERLAP")
    markets=[];exact_calls=0;sector_markets=[]
    for m in MARKETS:
        windows=[make_window(stock,dates[-h:],members[m],m) for h in HORIZONS]
        candidates=sorted({r["code"] for w in windows for g in w["groups"] for r in g["rows"][:2]}|{c for w in windows for c in w["repair"]})
        common=set.intersection(*(members[m][d] for d in dates))
        controls=sorted(common-set(candidates))
        if controls:candidates.append(controls[len(controls)//2])
        need(len(candidates)<=19,"SAMPLE_LIMIT")
        exact={};failed=[]
        for c in candidates:
            try:
                s=exact_series(stock,c,dates[0],dates[-1],dates)
                need({d for d in dates if c in members[m][d]}<=set(s),"EXACT_SERIES_INCOMPLETE")
                exact[c]=s
            except Exception:failed.append(c)
            exact_calls+=1;time.sleep(.65)
        mismatches,checked,exact_groups=audit_windows(windows,exact,failed)
        if sector:
            from blue_flow_sector_research import build_market
            sector_markets.append(build_market(stock,day,m,members[m][day],windows,mismatches,checked,failed))
        markets.append({"market":m,"range_coverage":[{"days":w["days"],"actors":w["stats"],"eligible":len(w["cohort"]),"missing_other_candidate_codes":w["repair"]} for w in windows],
         "groups":[g for w in windows for g in w["groups"]],"exact_candidate_groups":exact_groups,
         "sample_count":len(candidates),"sample_complete":len(exact),"sample_failed":failed,"mismatches":mismatches,"overlap_checks":checked})
    result={"schema":"BLUE_FLOW_RANK_RANGE_V1","source":"KRX_VIA_PYKRX_1_2_9","target_day":day,"days":dates,
      "observed_at_utc":datetime.now(timezone.utc).isoformat(),"mode":"AFTER_CLOSE_RESEARCH_ONLY","bulk_calls":18,"exact_calls":exact_calls,"markets":markets,
      "limits":["date-range provider response; missing is not zero","stable provider market membership only","exact sample same provider; no independent validation",
      "exact candidate pool is selected by flow and is not full market or unbiased research","end-of-day flow not available before close by assumption","no database writes or operational scoring"]}
    if sector:
        result["sector_research"]={"schema":"BLUE_FLOW_SECTOR_RESEARCH_V1","source":result["source"],"target_day":day,"days":dates,"observed_at_utc":result["observed_at_utc"],"markets":sector_markets,
          "limits":["target-day KRX official industry only; historical industry changes not verified","cross-section and one exact-date sample checked per market, same provider not independent","stable market cohort per window; unknown industry remains a separate bucket","only observed signed flows, not full sector net inflow if missing","market positive share and top1 share are observed positive amounts, not net-flow shares","period sums are overlapping, not consecutive buying or prediction","no DB calls or ranking changes"]}
    return result

def test():
    days=["2026-12-22","2026-12-23","2026-12-24","2026-12-28","2026-12-29"]
    a,b,c="000001","000002","000003"
    cohort={a,b,c};vals={"institution":{a:10,b:5,c:-5},"foreign_total":{a:10,c:0}}
    groups=[ranking(v,cohort,days,k,0) for k,v in vals.items()]
    assert groups[1]["scope"]=="OBSERVED_SUBSET_ONLY" and groups[1]["missing"]==1
    assert [r["code"] for r in groups[1]["rows"]]==[a]
    w={"days":days,"cohort":cohort,"values":vals,"groups":groups}
    exact={a:{d:{"institution":2,"foreign_total":2} for d in days},b:{d:{"institution":1,"foreign_total":9} for d in days}}
    errors,checks,pool=audit_windows([w],exact,[])
    assert errors==0 and checks==3 and pool[1]["scope"]=="EXACT_VERIFIED_CANDIDATE_POOL_ONLY"
    assert pool[1]["rows"][0]["code"]==b and pool[1]["rows"][0]["net_krw"]==45 and pool[1]["market_eligible"]==3
    exact[a][days[0]]["foreign_total"]=100
    errors,_,pool=audit_windows([w],exact,[])
    assert errors==1 and not pool and all(g["scope"]=="WITHHELD_PARITY_FAILED" and not g["rows"] for g in groups)
    # no observations is not zero, and failed sample withholds all ranks
    assert ranking({},cohort,days,"institution",0)["scope"]=="UNAVAILABLE"
    groups=[ranking(v,cohort,days,k,0) for k,v in vals.items()];w["groups"]=groups
    errors,_,pool=audit_windows([w],exact,[c]);assert not pool and all(not g["rows"] for g in groups)
    # End-to-end fake provider, date ranges really have 1/3/5 observations.
    class Index(list):
        @property
        def is_unique(self):return len(set(self))==len(self)
    class Frame:
        def __init__(self,keys,records):
            self.index=Index(keys);self.records=records;self.empty=not records
            self.columns=set(records[0]) if records else set()
        def __getitem__(self,k):return [r[k] for r in self.records]
        def iterrows(self):return iter(zip(self.index,self.records))
    class Provider:
        def get_index_ohlcv_by_date(self,start,end,code):
            return Frame([date.fromisoformat(d) for d in days],[{} for d in days])
        def get_market_ticker_list(self,stamp,market):
            return [a,b] if market=="KOSPI" else [c,"000004"]
        def get_market_net_purchases_of_equities(self,start,end,market,actor):
            n=sum(start<=d.replace("-","")<=end for d in days)
            codes=self.get_market_ticker_list(start,market)
            vals={"기관합계":[2,1],"외국인":[3,9],"기타외국인":[1]}[actor]
            return Frame(codes[:len(vals)],[{"매도거래대금":0,"매수거래대금":v*n,"순매수거래대금":v*n} for v in vals])
        def get_market_trading_value_by_date(self,start,end,code,detail=False):
            i=0 if code in [a,c] else 1
            inst,foreign=[2,1][i],[4,9][i]
            return Frame([date.fromisoformat(d) for d in days],[{"기관합계":inst,"기타법인":0,"개인":-inst-foreign,"외국인합계":foreign} for d in days])
    sleep=time.sleep
    try:
        time.sleep=lambda _:None
        result=capture(Provider(),days[-1])
        assert result["bulk_calls"]==18 and result["exact_calls"]==4
        assert all(m["mismatches"]==0 and m["overlap_checks"]==9 for m in result["markets"])
        market=result["markets"][0]
        assert market["groups"][5]["known"]==1 and market["groups"][5]["rows"][0]["net_krw"]==20
        assert market["exact_candidate_groups"][5]["rows"][0]["code"]==b
        assert market["exact_candidate_groups"][5]["rows"][0]["net_krw"]==45
        assert market["range_coverage"][2]["missing_other_candidate_codes"]==[b]
        # Verify the optional research mode receives full signed range maps, not just rank rows.
        from unittest.mock import patch
        def fake_sector(stock,day,market,members,windows,mismatches,checked,failed):
            assert len(windows)==3 and all(len(w["values"]["institution"])==2 for w in windows)
            assert not mismatches and not failed and checked==9
            return {"market":market,"status":"TEST_ONLY"}
        with patch("blue_flow_sector_research.build_market",side_effect=fake_sector) as spy:
            sector_result=capture(Provider(),days[-1],sector=True)
            assert spy.call_count==2 and len(sector_result["sector_research"]["markets"])==2
            assert sector_result["markets"]==result["markets"]
            assert "sector_research" not in result
    finally:time.sleep=sleep
    print("BLUE_FLOW_RANK_RANGE_TESTS PASS")

def main():
    p=argparse.ArgumentParser();p.add_argument("--test",action="store_true");p.add_argument("--day");p.add_argument("--sector",action="store_true");p.add_argument("--out",default="output/flow-rank-range.json");args=p.parse_args()
    if args.test:test();return
    need(args.day and re.fullmatch(r"20\d{2}-\d{2}-\d{2}",args.day),"TARGET_DAY_REQUIRED")
    target=date.fromisoformat(args.day);kst=datetime.now(timezone(timedelta(hours=9)))
    need(target<kst.date() or target==kst.date() and kst.hour>=18,"AFTER_CLOSE_ONLY")
    from pykrx import stock
    result=capture(stock,args.day,sector=args.sector);out=Path(args.out);out.parent.mkdir(parents=True,exist_ok=True)
    sector_report=result.pop("sector_research",None)
    raw=json.dumps(result,ensure_ascii=False,sort_keys=True,indent=2);out.write_text(raw,encoding="utf-8")
    if sector_report is not None:
        sector_report["range_sha256"]=hashlib.sha256(raw.encode()).hexdigest()
        sector_raw=json.dumps(sector_report,ensure_ascii=False,sort_keys=True,indent=2,allow_nan=False)
        out.with_name("flow-rank-sector.json").write_text(sector_raw,encoding="utf-8")
        print("BLUE_FLOW_SECTOR",json.dumps({"target_day":args.day,"sha256":hashlib.sha256(sector_raw.encode()).hexdigest(),"markets":[{"market":m["market"],"status":m["status"]} for m in sector_report["markets"]]},ensure_ascii=False))
    print("BLUE_FLOW_RANK_RANGE",json.dumps({"target_day":args.day,"sha256":hashlib.sha256(raw.encode()).hexdigest(),"bulk_calls":result["bulk_calls"],"exact_calls":result["exact_calls"],
      "markets":[{"market":m["market"],"samples":m["sample_complete"],"mismatches":m["mismatches"],"overlap_checks":m["overlap_checks"],
      "groups":[{k:g[k] for k in ("actor","horizon","known","eligible","scope")} for g in m["groups"]]} for m in result["markets"]]},ensure_ascii=False))
if __name__=="__main__":main()

