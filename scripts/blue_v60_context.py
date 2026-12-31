"""Research-only V60 capture: frozen signals, point-in-time industry peers and flow."""
import csv,hashlib,json,sys
from datetime import datetime,timezone
from pathlib import Path
from collections import Counter
from blue_v51_historical_context import calendar, prices, request, stamp, cross_flow, parity, hash_obj
from blue_direction_flow import exact_series
from blue_krx_flow_diagnostic import shape
from blue_flow_rank_pilot import normal_code,need,ACTORS
from research_dated_classification import normalize
SHA="399d7df6de5507c6efcafa84468433b4dc82dffec1c9c701ed7c268da68a58f2"
ACTOR_KEYS=("institution","foreign_total")

def load(path):
    need(hashlib.sha256(path.read_bytes()).hexdigest()==SHA,"COHORT_SHA")
    with path.open() as f: rows=list(csv.DictReader(f))
    need(len(rows)==473 and len({(r['date'],r['code']) for r in rows})==473,"COHORT_COUNT")
    dates={r['date'] for r in rows}
    need(len(dates)==len({d[:7] for d in dates})==22,"COHORT_DATES")
    need(all(normal_code(r['code']) and r['market'] in ('KOSPI','KOSDAQ') and int(r['close'])>0 for r in rows),"COHORT_ROW")
    return rows

def classification_rows(classes,p1,market,day):
    need(all(r['day']==day and r['market']==market for r in classes),"CLASSIFICATION_SCOPE")
    matched=[r for r in classes if r['code'] in p1]
    need(len(matched)>=.8*len(p1) and all(r['close']==p1[r['code']][0] for r in matched),"CLASSIFICATION_PARITY")
    return {r['code']:r['industry'] for r in matched if min(p1[r['code']])>0}

def peer_rows(p0,p1,industry,raws):
    # Stable endpoint universe, not a claim of unchanged membership between endpoints.
    # Unknown flows kept as null; no zeros are imputed.
    out=[]
    for c in sorted(p0.keys()&p1.keys()):
        if min(*p0[c],*p1[c])<=0: continue
        out.append({'code':c,'industry':industry.get(c),'p0':p0[c][0],'p1':p1[c][0],
                    **cross_flow(raws,c)})
    return out

def capture_market(stock,group,day,m,idx):
    dates=list(idx[m]);prior=dates[1:-1];need(len(prior)==5,"PRIOR_WINDOW")
    frame,rows=[],[]
    try:
        p0,p1,p2=[prices(stock,k,m) for k in (dates[0],dates[-2],day)]
        sample=sorted(c for c in p0.keys()&p1.keys()&p2.keys() if all(min(p[c])>0 for p in (p0,p1,p2)))[0]
        f=request(stock.get_market_ohlcv_by_date,stamp(dates[0]),stamp(day),sample,adjusted=False)
        exact={t.strftime("%Y-%m-%d"):[int(r["종가"]),int(r["거래량"])] for t,r in f.iterrows()}
        need(all(exact.get(k)==p[sample] for k,p in ((dates[0],p0),(dates[-2],p1),(day,p2))),"PRICE_SAMPLE_PARITY")
    except Exception as exc:
        return {'date':day,'market':m,'status':'PRICE_UNVERIFIED','error_type':type(exc).__name__},[dict(r,status='PRICE_UNVERIFIED') for r in group]
    cls={};cls_status='UNVERIFIED';cls_sha=None
    try:
        classes=normalize(request(stock.get_market_sector_classifications,stamp(dates[-2]),m),dates[-2],m)
        cls=classification_rows(classes,p1,m,dates[-2]);cls_sha=hash_obj(classes);cls_status='MATCHED_CLOSE_PARITY'
    except Exception: pass
    raws={};fstats={}
    for key,actor in ACTORS.items():
        try:
            raw,s=shape(request(stock.get_market_net_purchases_of_equities,stamp(prior[0]),stamp(prior[-1]),m,actor))
            need(all(normal_code(c) for c in raw),"FLOW_CODE")
        except Exception: raw,s={},'UNAVAILABLE'
        raws[key]=raw;fstats[key]={'status':s,'count':len(raw),'sha256':hash_obj(raw)}
    frame=peer_rows(p0,p1,cls,raws)
    for r in group:
        c=r['code'];q=dict(r,status='CONTEXT_PARTIAL',archive_close_parity=c in p2 and p2[c][0]==int(r['close']) and p2[c][1]>0,
                             industry=cls.get(c),market_prior5_pct=100*(idx[m][dates[-2]]/idx[m][dates[0]]-1),
                             bulk_flow=cross_flow(raws,c))
        try:
            series=request(exact_series,stock,c,prior[0],day,set(prior+[day]))
            need(set(series)==set(prior+[day]),"EXACT_CALENDAR")
            totals={k:sum(series[t][k] for t in prior) for k in ACTOR_KEYS}
            checks=parity(totals,q['bulk_flow']);q.update(prior5_net_krw=totals,range_parity=checks)
            if 'MISMATCH' in checks.values(): q['status']='FLOW_MISMATCH'
            elif q['archive_close_parity'] and cls_status=='MATCHED_CLOSE_PARITY' and q['industry'] is not None and all(v=='MATCH' for v in checks.values()):q['status']='SOURCE_ENDPOINT_PARITY'
        except Exception as exc:q['flow_error_type']=type(exc).__name__
        rows.append(q)
    meta={'date':day,'market':m,'status':'CAPTURED','calendar':dates,'index':idx[m],'price_sample':sample,
          'price_sha256':[hash_obj(p) for p in (p0,p1,p2)],'classification_status':cls_status,'classification_sha256':cls_sha,
          'flow_range':fstats,'candidate_parity_counts':{k:dict(Counter(r.get('range_parity',{}).get(k,'UNAVAILABLE') for r in rows)) for k in ACTOR_KEYS},'peer_rows_sha256':hash_obj(frame),'peer_rows':frame,
          'endpoint_eligible':len(p0.keys()&p1.keys()),'tradable_endpoint_eligible':len(frame)}
    return meta,rows

def capture(stock,cohort,dates=None):
    dates=sorted({r['date'] for r in cohort}) if dates is None else dates
    cohort=[r for r in cohort if r['date'] in dates]
    audits=[];rows=[]
    for day in dates:
        group=[r for r in cohort if r['date']==day]
        try:idx=calendar(stock,day)
        except Exception as exc:
            rows.extend(dict(r,status='CALENDAR_UNAVAILABLE') for r in group)
            audits.append({'date':day,'status':'CALENDAR_UNAVAILABLE','error_type':type(exc).__name__});continue
        for m in sorted({r['market'] for r in group}):
            meta,results=capture_market(stock,[r for r in group if r['market']==m],day,m,idx)
            audits.append(meta);rows.extend(results)
        print('V60_DAY',day,'rows',len(group),'total',len(rows),flush=True)
    need(len(rows)==len(cohort) and len({(r['date'],r['code']) for r in rows})==len(rows),'REPORT_COUNT')
    return {'schema':'BLUE_V60_HISTORICAL_CONTEXT_V1','generated_utc':datetime.now(timezone.utc).isoformat(),'cohort_sha256':SHA,
            'dates':dates,'audits':audits,'rows':rows,'limitations':['KRX via pykrx 1.2.9; exact vs range same-provider checks, not independent source.',
            'Prior five sessions only. Industry as of previous session; both endpoint prices, not verified daily membership. No adjustment/corporate-action confirmation.',
            'Flow missing is null; industry aggregation must exclude candidate, report coverage and concentration. No outcomes, no production writes.']}

def test():
    rows=load(Path(__file__).with_name('blue_v60_cohort.csv'));assert len(rows)==473
    p0={'000001':[100,1],'000002':[90,1],'000003':[10,1]};p1={'000001':[110,2],'000002':[80,1],'000003':[0,0]}
    raw={'institution':{'000001':100,'000002':-20},'foreign':{'000001':30,'000002':0},'other_foreign':{'000001':10}}
    p=peer_rows(p0,p1,{'000001':'A','000002':'A','000003':'B'},raw)
    assert len(p)==2 and p[0]['foreign_total']==40 and p[1]['foreign_total'] is None and p[1]['institution']==-20
    classes=[{'day':'2025-01-03','market':'KOSPI','code':c,'close':v[0],'industry':'A'} for c,v in p1.items()]
    assert len(classification_rows(classes,p1,'KOSPI','2025-01-03'))==2
    for bad in ([dict(r,close=r['close']+1) for r in classes],[dict(r,day='2025-01-02') for r in classes]):
        try:classification_rows(bad,p1,'KOSPI','2025-01-03')
        except ValueError:pass
        else:raise AssertionError('classification guard')
    print('V60_TEST_PASS')

if __name__=='__main__':
    if '--test' in sys.argv:test()
    else:
        from pykrx import stock
        all_rows=load(Path(__file__).with_name('blue_v60_cohort.csv'))
        dates=sorted({r['date'] for r in all_rows})
        # Two independent bounded jobs, no date selected using returns.
        part=sys.argv[sys.argv.index('--part')+1] if '--part' in sys.argv else 'all'
        need(part in ('2025','2026','all'),'PART')
        dates=[d for d in dates if part=='all' or d.startswith(part)]
        result=capture(stock,all_rows,dates)
        out=Path(f'output/v60-context-{part}.json');out.parent.mkdir(exist_ok=True)
        out.write_text(json.dumps(result,ensure_ascii=False,allow_nan=False,separators=(',',':')))
        print('V60_RESULT',part,len(result['rows']),dict(Counter(r['status'] for r in result['rows'])),hashlib.sha256(out.read_bytes()).hexdigest())
