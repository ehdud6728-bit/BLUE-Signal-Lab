"""Research only. No fetching, database access, trading or filter edits."""
import argparse,csv,json,datetime as dt,hashlib,math,zipfile
from pathlib import Path
from collections import defaultdict,Counter
from statistics import mean,median
from zoneinfo import ZoneInfo
from decimal import Decimal as D
ET=ZoneInfo('America/New_York'); UTC=dt.timezone.utc
RULES=['A','B','A_T','A_V','A_T_V','A_Y','B_FX','L','H','L_ROLL_SENS']
ASSETS=['gold','oil','fx','dxy']
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def readcsv(p):
    with p.open(encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))
def ts(s):return int(dt.datetime.fromisoformat(s).timestamp())
def val(x):return None if x in (None,'','.') else float(x)
def flag(x):return {'True':True,'False':False,'':None}[x]
def all3(*x):return None if None in x else all(x)
def sign(x,d):return None if x is None else x<0 if d=='down' else x>0
def pct(a,b):return None if None in (a,b) else 100*(a/b-1)
def loadbars(p,s,interval,typ,ex,cur):
    j=json.loads(p.read_bytes())['chart']['result'][0];m=j['meta'];t=j['timestamp'];v=j['indicators']['quote'][0]
    assert (m['symbol'],m['dataGranularity'],m['instrumentType'],m['exchangeName'],m['currency'])==(s,interval,typ,ex,cur),str(p)
    assert t==sorted(set(t)) and all(len(v[k])==len(t) for k in ('open','high','low','close','volume'))
    step={'5m':300,'15m':900,'1h':3600}[interval];b={};audit=Counter()
    for i,k in enumerate(t):
        q=[v[f][i] for f in ('open','high','low','close')]
        if k%step:audit['misaligned']+=1;continue
        if None in q:audit['null']+=1;continue
        if not all(math.isfinite(x) and x>0 for x in q) or not q[2]<=min(q[0],q[3])<=max(q[0],q[3])<=q[1]:audit['invalid']+=1;continue
        volume=v['volume'][i]
        if volume is not None and (not math.isfinite(volume) or volume<0):audit['invalid_volume']+=1;continue
        b[k+step]=(q[3],volume);audit['valid']+=1
    assert sum(audit.values())==len(t)
    return b,dict(audit)
def point(b,t,commodity):
    x=b.get(t)
    if x is None or commodity and (x[1] is None or x[1]<=0):return None
    return x[0]
def getret(b,t0,t1,commodity,b5=None,tol=.005):
    a,c=point(b,t0,commodity),point(b,t1,commodity)
    status='MISSING_ENDPOINT' if None in (a,c) else 'AVAILABLE'
    if b5 is not None:
        x,y=point(b5,t0,commodity),point(b5,t1,commodity)
        if None not in (a,c,x,y):
            if abs(a-x)>tol or abs(c-y)>tol or sign(pct(c,a),'down')!=sign(pct(y,x),'down') or sign(pct(c,a),'up')!=sign(pct(y,x),'up'):status='INTERVAL_MISMATCH'
            else:status='COINCIDENT_PARITY'
        elif None not in (a,c):status='5M_UNAVAILABLE_15M_ONLY'
    return a,c,pct(c,a) if status not in ('MISSING_ENDPOINT','INTERVAL_MISMATCH') else None,status
def cash_read(p,s):
    j=json.loads(p.read_bytes())['chart']['result'][0];m=j['meta'];t=j['timestamp'];v=j['indicators']['quote'][0]
    assert m['symbol']==s and m['dataGranularity']=='1d' and len(t)==len(v['close']) and t==sorted(set(t))
    q={dt.datetime.fromtimestamp(z,ET).date().isoformat():c for z,c in zip(t,v['close']) if c is not None}
    assert len(q)==sum(c is not None for c in v['close']) and all(math.isfinite(x) and x>0 for x in q.values())
    return q
def audit_macro(fred,old,intra):
    rows=fred['rows'];out={};mis={}; checks=0
    for k,t in rows.items():
        assert all(dt.date.fromisoformat(d).weekday()<5 and (v=='.' or math.isfinite(float(v)) and float(v)>0) for d,v in t.items())
        common=set(t)&set(old['macro'][k])
        for d in common:
            assert D(t[d])==D(old['macro'][k][d]) if t[d]!='.' and old['macro'][k][d]!='.' else t[d]==old['macro'][k][d],(k,d)
            checks+=1
        out[k]={d:float(v) for d,v in t.items() if v!='.'}
    for k,f,s in [('SP500','IDX_GSPC.1d.json','^GSPC'),('NASDAQCOM','IDX_IXIC.1d.json','^IXIC')]:
        actual=cash_read(intra/'hourly'/f,s);assert set(actual)<=set(out[k]);m={}
        for d,v in actual.items():
            checks+=1
            if abs(v-out[k][d])>.0050001:m[d]=dict(fred=out[k][d],yahoo=v)
        mis[k]=m
    # calendar authoritative actual cash common observed; quarantine prices not the date.
    cash=sorted(set(out['SP500'])&set(out['NASDAQCOM']))
    for k,m in mis.items():
        for d in m:del out[k][d]
    return out,cash,mis,checks
def feature(d,ref,rows,cash,mis):
    prior=dt.datetime.fromisoformat(ref).astimezone(ET).date().isoformat()
    i=cash.index(prior); assert i>=5 and prior<d
    prev=cash[i-1];start=cash[i-5]
    assert not any(prior<c<d for c in cash)
    z={'prior_us':prior,'prior_5start':start,'prior_vix_prev':prev}
    for k,key in [('SP500','sp5'),('NASDAQCOM','nd5'),('NASDAQSOX','sox5')]:
        z[key]=pct(rows[k].get(prior),rows[k].get(start))
        z[key+'_last']=rows[k].get(prior);z[key+'_start']=rows[k].get(start)
    z['vix_chg']=pct(rows['VIXCLS'].get(prior),rows['VIXCLS'].get(prev))
    z['vix_last']=rows['VIXCLS'].get(prior);z['vix_prev']=rows['VIXCLS'].get(prev)
    for k,key in [('DGS2','y2'),('DGS10','y10')]:
        dates=sorted(x for x in rows[k] if x<=prev)
        a,b=dates[-2:] if len(dates)>=2 else (None,None)
        if b is None or (dt.date.fromisoformat(prev)-dt.date.fromisoformat(b)).days>4:a=b=None
        z.update({key+'_old_day':a,key+'_new_day':b,key+'_old':rows[k].get(a),key+'_new':rows[k].get(b),key+'_bp':100*(rows[k][b]-rows[k][a]) if a and b else None})
    z['T']=all3(sign(z['nd5'],'down'),sign(z['sox5'],'down'));z['V']=sign(z['vix_chg'],'up');z['Y']=sign(z['y10_bp'],'up')
    return z
def marker(a,b,t,v,y,gold,fx,roll):
    return {'A':a,'B':b,'A_T':all3(a,t),'A_V':all3(a,v),'A_T_V':all3(a,t,v),'A_Y':all3(a,y),
      'B_FX':all3(b,sign(fx,'up')),'L':all3(b,sign(gold,'down'),sign(fx,'up')),
      'H':all3(b,sign(gold,'up')),'L_ROLL_SENS':None if roll else all3(b,sign(gold,'down'),sign(fx,'up'))}
def summarize(rs):
    if not rs:return dict(n=0,days=0,bad=0,bad_days=0,strong=0,mae20=0,positive=0)
    daily=defaultdict(list)
    for r in rs:daily[r['day']].append(r)
    gap=[r['gap'] for r in rs if r['gap'] is not None]
    return dict(n=len(rs),days=len(daily),bad=sum(r['bad'] for r in rs),bad_days=sum(any(r['bad'] for r in l) for l in daily.values()),
     strong=sum(r['strong'] for r in rs),mae20=sum(r['mae20'] for r in rs),positive=sum(r['ret']>0 for r in rs),mean_ret=mean(r['ret'] for r in rs),median_ret=median(r['ret'] for r in rs),
     mean_gap=mean(gap) if gap else None,median_gap=median(gap) if gap else None,
     date_equal_ret=mean(mean(r['ret'] for r in l) for l in daily.values()))
def eval_rules(rs):
    base=summarize(rs);out={}
    for k in RULES:
        groups={str(v):summarize([r for r in rs if r[k] is v]) for v in (True,False,None)}
        cap=groups['True']['bad']/base['bad'];keep=groups['False']['strong']/base['strong']
        loo=[]
        for day in {r['day'] for r in rs}:
            z=[r for r in rs if r['day']!=day];bad=sum(r['bad'] for r in z);strong=sum(r['strong'] for r in z)
            if bad and strong:loo.append((sum(r['bad'] and r[k] is True for r in z)/bad,sum(r['strong'] and r[k] is False for r in z)/strong))
        out[k]=dict(groups=groups,capture=cap,confirmed_keep=keep,screen_pass=(k not in ('H','L_ROLL_SENS') and cap>=.5 and keep>=.8),loo_capture=[min(x[0] for x in loo),max(x[0] for x in loo)],loo_keep=[min(x[1] for x in loo),max(x[1] for x in loo)])
    regimes={k:summarize([r for r in rs if r['regime']==k]) for k in ['T_DOWN_A_DOWN','T_DOWN_A_OTHER','T_OTHER_A_DOWN','T_OTHER_A_OTHER','UNKNOWN']}
    return dict(baseline=base,rules=out,regimes=regimes)
def writecsv(p,rs):
    with p.open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in rs for k in r)));w.writeheader();w.writerows(rs)
def archive_check(z,path,member):
    with zipfile.ZipFile(z) as f:assert hashlib.sha256(f.read(member)).hexdigest()==sha(path),(z,member)
def run(root,local,out):
    intr=root/'global-intraday';sev=root/'global-severity';deliver=root/'deliverables'
    inz=deliver/'BLUE_글로벌시황_장중시점_검증자료_20261221.zip';sz=deliver/'BLUE_글로벌선물_조정급락_강도검증_20261221.zip'
    for f in ['results/cases.csv','results/dates.csv']:archive_check(sz,sev/f,f)
    for f in ['hourly/IDX_GSPC.1d.json','hourly/IDX_IXIC.1d.json']:archive_check(inz,intr/f,f)
    fred=json.loads((local/'fred-source.json').read_text());old=json.loads((root/'global-pilot/source_prices.json').read_text())
    macro,cash,mis,checks=audit_macro(fred,old,intr)
    manifest={x['symbol']:x for x in json.loads((local/'hourly/manifest.json').read_text())}
    meta={'gold':('GCG27.CMX','GC=F','FUTURE','CMX','USD',.05),'oil':('CLF27.NYM','CL=F','FUTURE','NYM','USD',.005),'fx':('KRW=X','KRW=X','CURRENCY','CCY','KRW',.005),'dxy':('DX-Y.NYB','DX-Y.NYB','INDEX','NYB','USD',.0005)}
    bars={};audit={};hashes={}
    for k,(env,g,typ,ex,cur,tol) in meta.items():
        for interval in ('5m','15m','1h'):
            sym=g if interval=='1h' else env;f=sym.replace('=','_')+'.'+interval+'.json'
            path=(local/'hourly'/f) if interval=='1h' else intr/f
            if interval=='1h':
                rec=manifest[sym];assert rec['status']=='RETURNED' and rec['sha256']==sha(path)
            else:archive_check(inz,path,f)
            bars[k,interval],audit[k+'_'+interval]=loadbars(path,sym,interval,typ,ex,cur)
            hashes[str(path.relative_to(root))]=sha(path)
    dates=readcsv(sev/'results/dates.csv');cases=readcsv(sev/'results/cases.csv')
    out.mkdir(parents=True,exist_ok=True);allrows=[];all_dates=[];output={}
    for cohort,kind,n,nd in [('ENV15','ENV118',118,15),('G80','G80',229,76)]:
        dd=[r for r in dates if r['cohort']==cohort];cc=[r for r in cases if r['cohort']==cohort]
        assert len(dd)==len(set(r['day'] for r in dd))==nd and len(cc)==len(set((r['day'],r['code']) for r in cc))==n
        group=defaultdict(list)
        for r in cc:group[r['day']].append(r)
        result=[]
        for r in dd:
            d=r['day'];start,end=ts(r['start_utc']),ts(r['end_utc']);assert end-start==21600
            z=dict(cohort=kind,day=d,start_utc=r['start_utc'],end_utc=r['end_utc'],ref_utc=r['ref_utc'],count=int(r['count']))
            z.update(feature(d,r['ref_utc'],macro,cash,mis))
            a,b=flag(r['A']),flag(r['B']);z.update(A=a,B=b)
            date=dt.date.fromisoformat(d);roll=date.day<=7 or (date+dt.timedelta(days=7)).month!=date.month
            z['commodity_roll_window_sensitivity']=roll if kind=='G80' else False
            interval='1h' if kind=='G80' else '15m'
            for k in ASSETS:
                _,_,typ,_,_,tol=meta[k]
                s,e,ret,status=getret(bars[k,interval],start,end,typ=='FUTURE',None if interval=='1h' else bars[k,'5m'],tol)
                z.update({k+'_open':s,k+'_end':e,k+'_ret':ret,k+'_status':status})
            z.update(marker(a,b,z['T'],z['V'],z['Y'],z['gold_ret'],z['fx_ret'],z['commodity_roll_window_sensitivity']))
            z['regime']='UNKNOWN' if None in (z['T'],a) else ('T_DOWN' if z['T'] else 'T_OTHER')+('_A_DOWN' if a else '_A_OTHER')
            assert len(group[d])==z['count']
            for c in group[d]:
                assert flag(c['A']) is a and flag(c['B']) is b
                result.append(dict(cohort=kind,day=d,code=c['code'],gap=val(c['gap']),ret=float(c['ret']),bad=flag(c['bad']),strong=flag(c['strong']),mae20=flag(c['mae20']),regime=z['regime'],**{k:z[k] for k in RULES}))
            z.update(summarize(result[-z['count']:]))
            all_dates.append(z)
        base=summarize(result)
        assert (base['n'],base['days'],base['bad'],base['strong'],base['mae20'])==((118,15,14,36,7) if kind=='ENV118' else (229,76,104,45,104))
        output[kind]=eval_rules(result);allrows.extend(result)
    audit_summary={kind:{k:dict(Counter(str(r[k]) for r in all_dates if r['cohort']==kind)) for k in ['T','V','Y']+[a+'_status' for a in ASSETS]} for kind in output}
    data=dict(research_only=True,source_hashes=hashes,fred_hash=sha(local/'fred-source.json'),old_macro_hash=sha(root/'global-pilot/source_prices.json'),prior_archive_hashes={p.name:sha(p) for p in [inz,sz]},macro_overlap_checks=checks,cash_mismatches=mis,bar_audit=audit,coverage=audit_summary,cohorts=output)
    (out/'aggregate.json').write_text(json.dumps(data,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
    writecsv(out/'dates.csv',all_dates);writecsv(out/'cases.csv',allrows)
    print('PASS raw source/archive checks, macro comparisons',checks,'cases',len(allrows),'dates',len(all_dates))
    for k,v in output.items():
        print(k,v['baseline']);print('rule flag bad strong unknown kept')
        for name,r in v['rules'].items():print(name,r['groups']['True']['n'],r['groups']['True']['bad'],r['groups']['True']['strong'],r['groups']['None']['n'],r['groups']['False']['strong'])
def tests():
    assert all3(False,None) is None and all3(True,False) is False
    b={0:(100,2),900:(99,3)};assert getret(b,0,900,True)[2]<0
    assert getret(b,0,1800,True)[2] is None and getret({0:(100,0),900:(99,3)},0,900,True)[2] is None
    assert getret(b,0,900,True,{0:(100,2),900:(101,3)})[3]=='INTERVAL_MISMATCH'
    assert marker(True,True,True,True,True,-1,1,False)['L'] is True
    assert marker(True,True,True,True,True,-1,1,True)['L_ROLL_SENS'] is None
    print('PASS 7 synthetic checks')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--root',type=Path);p.add_argument('--local',type=Path,default=Path(__file__).parent);p.add_argument('--out',type=Path);p.add_argument('--test',action='store_true');a=p.parse_args()
    if a.test:tests()
    else:run(a.root.resolve(),a.local.resolve(),a.out.resolve())
