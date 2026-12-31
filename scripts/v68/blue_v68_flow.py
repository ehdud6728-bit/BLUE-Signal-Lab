"""V68 research only: frozen V67 cohort, exact investor-flow on contact through E+5."""
import base64,gzip,hashlib,json,sys,time,math
from pathlib import Path
from collections import Counter,defaultdict
from statistics import mean,median
P=Path(__file__).resolve().parent
OUT=Path('output/v68')
HASH=['732fd147b5fa90236e507da24651570bbf1d97f1dddb624796a928a0558754e8','d9984f469178d621a90fee64c261d9343440e03d100351dd43084d2fcf0636de','2c2e2bb9e80524a72d93268719c6b4e7e11e81a949c5aba5cd2dea3f41ef29ba','4cdd8a3ad898313dc8c872ac7222a37f376dc2dffbf5dd0f2d96774aa2fe780f']
COUNTS=[771,817,775,786]
ACT={'institution':'기관합계','individual':'개인','corporation':'기타법인','foreign':'외국인합계'}
def digest(x):return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest()
def need(ok,msg):
    if not ok:raise ValueError(msg)
def load(i):
    raw=gzip.decompress(base64.b64decode((P/f'blue_v68_cohort_{i}.json.gz.b64').read_bytes()))
    need(hashlib.sha256(raw).hexdigest()==HASH[i],'COHORT_SHA')
    a=json.loads(raw);need(len(a)==COUNTS[i] and len({(r['code'],r['date']) for r in a})==len(a),'COHORT_COUNT')
    for r in a:
        ds=r['days'];need(len(ds)==6 and ds[0][0]==r['date'] and ds[-1][0]==r['landmark_date'] and [d[0] for d in ds]==sorted({d[0] for d in ds}) and all(min(d[1:])>0 for d in ds),'COHORT_DATE')
    return a
def integer(v):
    n=int(v);need(math.isfinite(float(v)) and n==v,'NONINTEGER');return n
def call(fn,*args,**kw):
    time.sleep(.7);return fn(*args,**kw)
def stamp(s):return s.replace('-','')
def series(stock,c,start,end):
    f=call(stock.get_market_trading_value_by_date,stamp(start),stamp(end),c,detail=False)
    need(not f.empty and f.index.is_unique and set(ACT.values())<=set(f.columns),'FLOW_SHAPE')
    out={}
    for dt,r in f.iterrows():
        day=dt.strftime('%Y-%m-%d');need(start<=day<=end,'FLOW_DATE')
        v={a:integer(r[k]) for a,k in ACT.items()};need(sum(v.values())==0,'FLOW_BALANCE');out[day]=v
    return out
def price(stock,c,start,end):
    f=call(stock.get_market_ohlcv_by_date,stamp(start),stamp(end),c,adjusted=False)
    need(not f.empty and f.index.is_unique and {'종가','거래량','거래대금'}<=set(f.columns),'PRICE_SHAPE')
    return {dt.strftime('%Y-%m-%d'):[integer(r[k]) for k in ['종가','거래량','거래대금']] for dt,r in f.iterrows()}
def classify(r,v):
    # E0 feature only. Post features are used only with E+5 outcome.
    amt=r['days'][0][3];net=v[0];pct=-100*net['individual']/amt
    if net['individual']<0 and net['institution']>0 and net['foreign']>0: group='PERSON_SELL_BOTH_BUY'
    elif net['individual']<0 and (net['institution']>0 or net['foreign']>0):group='PERSON_SELL_ONE_BUY'
    elif net['individual']>0 and net['institution']<0 and net['foreign']<0:group='PERSON_BUY_BOTH_SELL'
    else:group='OTHER'
    after={k:sum(w[k] for w in v[1:]) for k in ACT}
    both=after['institution']>0 and after['foreign']>0
    return dict(group=group,individual_sell_pct=pct,post_both_buy=both,post_net=after,event_net=net,post_person_sell_pct=-100*after['individual']/sum(d[3] for d in r['days'][1:]),institution_buy_days=sum(w['institution']>0 for w in v[1:]),foreign_buy_days=sum(w['foreign']>0 for w in v[1:]))
def capture(i):
    from pykrx import stock
    rows=load(i);g=defaultdict(list)
    for r in rows:g[(r['code'],r['year'])].append(r)
    output=[];proof=[];fail=0
    for (c,y),rs in g.items():
        s=min(r['date'] for r in rs);e=max(r['landmark_date'] for r in rs)
        try:
            a=series(stock,c,s,e);p=price(stock,c,s,e)
            # Same-source date-range vs exact-day sample on each code/year.
            day=rs[0]['date'];one=series(stock,c,day,day)
            need(day in a and one.get(day)==a[day],'EXACT_DAY_MISMATCH')
            proof.append({'code':c,'year':y,'status':'MATCH','sample_day':day,'flow_sha':digest(a),'price_sha':digest(p)})
            fail=0
            for r in rs:
                ds=r['days'];status='READY';v=[]
                for day,cl,vol,amount in ds:
                    if p.get(day)!=[cl,vol,amount]:status='PRICE_MISMATCH_OR_MISSING';break
                    if day not in a:status='FLOW_MISSING';break
                    q=a[day]
                    if any(abs(w)>amount for w in q.values()):status='FLOW_AMOUNT_BOUND';break
                    v.append(q)
                output.append({'code':c,'date':r['date'],'status':status,'flow':v if status=='READY' else None})
        except Exception as exc:
            msg=str(exc) if isinstance(exc,ValueError) and str(exc) in ['FLOW_SHAPE','FLOW_DATE','FLOW_BALANCE','PRICE_SHAPE','EXACT_DAY_MISMATCH','NONINTEGER'] else type(exc).__name__
            proof.append({'code':c,'year':y,'status':msg});fail+=1
            output.extend({'code':c,'date':r['date'],'status':msg,'flow':None} for r in rs)
            if fail>=8:break
        if len(proof)%10==0:print('V68_CAPTURE',i,len(proof),len(g),dict(Counter(r['status'] for r in output)),flush=True)
    keys={(r['code'],r['date']) for r in output};output.extend({'code':r['code'],'date':r['date'],'status':'CIRCUIT_BREAKER_UNATTEMPTED','flow':None} for r in rows if (r['code'],r['date']) not in keys)
    need(len(output)==len(rows),'REPORT_COUNT')
    z={'part':i,'cohort_sha':HASH[i],'source':'KRX via pykrx 1.2.9; same-provider price/source parity; not independent vendor','rows':output,'proof':proof}
    OUT.mkdir(parents=True,exist_ok=True);(OUT/f'capture-{i}.json').write_text(json.dumps(z,ensure_ascii=False,allow_nan=False))
    print('V68_RESULT',i,dict(Counter(r['status'] for r in output)),flush=True)
def stats(a):
    return {'n':len(a),'dates':len({r['landmark_date'] for r in a}),'codes':len({r['code'] for r in a}),'reclear20':100*mean(r['reclear20'] for r in a),'mean':mean(r['d20'] for r in a),'median':median(r['d20'] for r in a),'win':100*mean(r['d20']>0 for r in a),'mfe':mean(r['mfe20'] for r in a),'mae':mean(r['mae20'] for r in a),'worst':min(r['d20'] for r in a)}
def bin_dist(x):return sum(x>=v for v in [2,5,10,20])
def summarize():
    allrows=[];miss=Counter()
    for i in range(4):
        q=json.loads((OUT/f'capture-{i}.json').read_text());need(q['cohort_sha']==HASH[i] and q['part']==i,'PART_ID')
        fr=load(i);a={(r['code'],r['date']):r for r in q['rows']};need(len(a)==len(fr) and set(a)=={(r['code'],r['date']) for r in fr},'FULL_JOIN')
        for r in fr:
            p=a[r['code'],r['date']];r.update(status=p['status'])
            miss[(r['year'],r['vol_class'],p['status'])]+=1
            if p['status']=='READY':
                v=p['flow'];need(len(v)==6 and all(set(w)==set(ACT) and all(type(z)==int for z in w.values()) and sum(w.values())==0 and all(abs(z)<=d[3] for z in w.values()) for d,w in zip(r['days'],v)),'JOIN_VALUE')
                r.update(classify(r,v))
            allrows.append(r)
    coverage=[]
    for y in (2025,2026):
        for vol in ('HIGH','ORDINARY'):
            a=[r for r in allrows if r['year']==y and r['vol_class']==vol]
            ready=[r for r in a if r['status']=='READY'];coverage.append({'year':y,'vol':vol,'total':len(a),'ready':len(ready),'rate':len(ready)/len(a)})
    ready=[r for r in allrows if r['status']=='READY'];summ=[];matched=[];comparisons=[]
    for yr in (2025,2026):
        for vol in ('HIGH','ORDINARY'):
            b=[r for r in ready if r['year']==yr and r['vol_class']==vol]
            # Primary E+5 still below fixed upper zone; all outcomes in supplementary lane.
            for scope,g in [('ALL',b),('BELOW',[r for r in b if r['state'].startswith('BELOW')])]:
                groups=defaultdict(list)
                for r in g:
                    groups[('event_net',r['group'])].append(r)
                    if r['group']=='PERSON_SELL_BOTH_BUY':
                        groups[('post_net','BOTH_BUY' if r['post_both_buy'] else 'OTHER')].append(r)
                        groups[('individual_pct','>=5%' if r['individual_sell_pct']>=5 else '0-5%')].append(r)
                for (kind,label),a in groups.items():summ.append(dict(year=yr,vol=vol,scope=scope,kind=kind,group=label,**stats(a)))
                if scope!='BELOW':continue
                strata=defaultdict(list)
                for r in g:strata[(r['landmark_date'],r['market'],bin_dist(r['distance']),r['grade'])].append(r)
                for k,a in strata.items():
                    t=[r for r in a if r['group']=='PERSON_SELL_BOTH_BUY'];c=[r for r in a if r['group']!='PERSON_SELL_BOTH_BUY']
                    if t and c:matched.append(dict(year=yr,vol=vol,key=k,n1=len(t),n2=len(c),return_diff=mean(r['d20'] for r in t)-mean(r['d20'] for r in c),reclear_diff=100*(mean(r['reclear20'] for r in t)-mean(r['reclear20'] for r in c))))
    for yr in (2025,2026):
        for vol in ('HIGH','ORDINARY'):
            a=[r for r in matched if r['year']==yr and r['vol']==vol]
            if a:comparisons.append(dict(year=yr,vol=vol,strata=len(a),return_diff=mean(r['return_diff'] for r in a),reclear_diff=mean(r['reclear_diff'] for r in a)))
    # No promotion even if coverage adequate: independent OOS, publication time, transaction costs remain unverified.
    report={'status':'EXPLORATORY_ONLY' if all(r['rate']>=.9 for r in coverage) else 'COVERAGE_INSUFFICIENT','coverage':coverage,'missing':[{'year':k[0],'vol':k[1],'status':k[2],'n':n} for k,n in miss.items()],'summary':summ,'matched':matched,'matched_summary':comparisons,'rows':allrows,'notes':['E0 and E+1..5 features are assessed at E+5, then next-day open to D20 close. Not an E0 entry test.','HIGH is >=2x prior ADV20 volume, not proven accumulation.','Individual, institution, foreign aggregate and other corporation balance; not evidence of actual counterparties or acquisition cost.','No independent vendor, no fees, no corporate-action external check, reused cohort; no production promotion.']}
    (OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,allow_nan=False));print('V68_SUMMARY',json.dumps({k:v for k,v in report.items() if k not in ('rows','matched','summary')},ensure_ascii=False),flush=True)
def test():
    a=sum([load(i) for i in range(4)],[]);need(len(a)==3149 and len({(r['code'],r['date']) for r in a})==3149 and sum(r['vol_class']=='HIGH' for r in a)==545,'TOTAL')
    r={'days':[['x',1,1,1000]]*6};v={'individual':-100,'foreign':50,'institution':40,'corporation':10};z=classify(r,[v]*6)
    need(z['group']=='PERSON_SELL_BOTH_BUY' and z['post_both_buy'] and z['individual_sell_pct']==10,'CLASSIFY')
    need(classify(r,[v]+[{'individual':100,'foreign':-50,'institution':-40,'corporation':-10}]*5)['post_both_buy']==False,'POST')
    print('V68_TEST_PASS',len(a))
if __name__=='__main__':
    if sys.argv[1]=='test':test()
    elif sys.argv[1]=='capture':capture(int(sys.argv[2]))
    elif sys.argv[1]=='summary':summarize()
    else:raise ValueError('COMMAND')
