"""Separate Decimal recomputation from raw data, CSV partition and outcome checks."""
import argparse,csv,json,datetime as dt
from collections import defaultdict
from decimal import Decimal as D
from pathlib import Path
from zoneinfo import ZoneInfo
from statistics import median
ET=ZoneInfo('America/New_York')
def csvrows(p):
    with p.open(encoding='utf-8-sig') as f:return list(csv.DictReader(f))
def bit(v):return {'True':True,'False':False,'':None}[v]
def num(v):return None if v in ('',None,'.') else D(str(v))
def eq(a,b):
    if a is None or b is None:assert a is b,(a,b)
    else:assert abs(D(str(a))-D(str(b)))<=D('0.0000001'),(a,b)
def ret(a,b):return None if a is None or b is None else (b-a)*100/a
def signed(x,up=False):return None if x is None else x>0 if up else x<0
def joint(*z):
    if any(x is None for x in z):return None
    return not any(x is False for x in z)
def endpoint(data,t,step,commodity):
    q=data['chart']['result'][0];idx=[i for i,x in enumerate(q['timestamp']) if x+step==t and x%step==0]
    assert len(idx)<=1
    if not idx:return None
    i=idx[0];o,h,l,c,v=[q['indicators']['quote'][0][k][i] for k in ['open','high','low','close','volume']]
    if None in [o,h,l,c] or not (0<l<=o<=h and l<=c<=h) or commodity and (v is None or v<=0):return None
    return D(str(c))
def main(root,local,out):
    dates=csvrows(out/'dates.csv');cases=csvrows(out/'cases.csv');a=json.load(open(out/'aggregate.json'))
    raw=json.load(open(local/'fred-source.json'))['rows']
    oldcases={}
    for k,f in [('ENV118',root/'global-intraday/results/cases.csv'),('G80',root/'global-intraday/hourly/results/cases.csv')]:
        oldcases[k]={(r['day'],r['code']):r for r in csvrows(f)}
    idx={(r['cohort'],r['day']):r for r in dates};checks=0
    symbols={'gold':('GCG27.CMX','GC_F',True),'oil':('CLF27.NYM','CL_F',True),'fx':('KRW_X','KRW_X',False),'dxy':('DX-Y.NYB','DX-Y.NYB',False)}
    q={}
    for s,(f,g,c) in symbols.items():
        for cohort,n,path in [('ENV118',900,root/'global-intraday'/f'{f}.15m.json'),('G80',3600,local/'hourly'/f'{g}.1h.json')]:
            q[cohort,s]=(n,c,json.load(open(path)))
    for r in dates:
        t0,t1=[int(dt.datetime.fromisoformat(r[x]).timestamp()) for x in ('start_utc','end_utc')]
        cash=sorted(d for d,v in raw['SP500'].items() if v!='.' and raw['NASDAQCOM'].get(d) not in (None,'.'))
        prior=dt.datetime.fromisoformat(r['ref_utc']).astimezone(ET).date().isoformat()
        assert prior==r['prior_us'] and prior==max(d for d in cash if d<r['day'])
        j=cash.index(prior);start=cash[j-5];prev=cash[j-1]
        assert start==r['prior_5start'] and prev==r['prior_vix_prev']
        for name,k in [('sp5','SP500'),('nd5','NASDAQCOM'),('sox5','NASDAQSOX')]:
            values=[None if d in a['cash_mismatches'].get(k,{}) else num(raw[k].get(d)) for d in [start,prior]]
            eq(ret(*values),num(r[name]));checks+=1
        eq(ret(num(raw['VIXCLS'].get(prev)),num(raw['VIXCLS'].get(prior))),num(r['vix_chg']));checks+=1
        for key,k in [('y2','DGS2'),('y10','DGS10')]:
            ds=sorted(d for d,v in raw[k].items() if d<=prev and v!='.')
            da,db=ds[-2:];age=(dt.date.fromisoformat(prev)-dt.date.fromisoformat(db)).days
            if age<=4:
                assert (da,db)==(r[key+'_old_day'],r[key+'_new_day']);eq((num(raw[k][db])-num(raw[k][da]))*100,num(r[key+'_bp']))
            else:assert r[key+'_bp']==''
            checks+=2
        for s in symbols:
            step,commodity,data=q[r['cohort'],s]
            x=endpoint(data,t0,step,commodity);y=endpoint(data,t1,step,commodity)
            eq(x,num(r[s+'_open']));eq(y,num(r[s+'_end']))
            if r[s+'_status']!='INTERVAL_MISMATCH':eq(ret(x,y),num(r[s+'_ret']))
            else:assert r[s+'_ret']==''
            checks+=3
        A=bit(r['A']);B=bit(r['B']);T=joint(signed(num(r['nd5'])),signed(num(r['sox5'])));V=signed(num(r['vix_chg']),True);Y=signed(num(r['y10_bp']),True)
        fk=signed(num(r['fx_ret']),True);gk=signed(num(r['gold_ret']));gu=signed(num(r['gold_ret']),True)
        expect={'T':T,'V':V,'Y':Y,'A_T':joint(A,T),'A_V':joint(A,V),'A_T_V':joint(A,T,V),'A_Y':joint(A,Y),'B_FX':joint(B,fk),'L':joint(B,fk,gk),'H':joint(B,gu),'L_ROLL_SENS':None if bit(r['commodity_roll_window_sensitivity']) else joint(B,fk,gk)}
        for k,v in expect.items():assert bit(r[k]) is v;checks+=1
    for r in cases:
        rr=idx[r['cohort'],r['day']];o=oldcases[r['cohort']][r['day'],r['code']]
        if r['cohort']=='ENV118':
            gap=ret(num(o['d0_close']),num(o['d1_open']));eq(gap,num(r['gap']));assert bit(r['bad'])==(gap<=-3);eq(num(o['net5']),num(r['ret']))
            assert bit(r['strong'])==(num(o['mfe5'])>=20) and bit(r['mae20'])==(num(o['mae5'])<=-20)
        else:
            assert r['gap']=='';eq(num(o['D20_ret']),num(r['ret']));assert bit(r['bad'])==(num(o['D20_mae'])<=-20) and bit(r['strong'])==(num(o['D20_mfe'])>=20)
        for k in a['cohorts'][r['cohort']]['rules']:assert r[k]==rr[k];checks+=1
        checks+=4
    for cohort,c in a['cohorts'].items():
        rr=[r for r in cases if r['cohort']==cohort];assert len(rr)==len({(r['day'],r['code']) for r in rr})
        bad=sum(bit(r['bad']) for r in rr);strong=sum(bit(r['strong']) for r in rr)
        for k,v in c['rules'].items():
            groups=defaultdict(list)
            for r in rr:groups[str(bit(r[k]))].append(r)
            for name,g in groups.items():
                x=v['groups'][name];assert (x['n'],x['bad'],x['strong'],x['days'])==(len(g),sum(bit(r['bad']) for r in g),sum(bit(r['strong']) for r in g),len({r['day'] for r in g}))
                if g:
                    returns=[num(r['ret']) for r in g];eq(sum(returns)/len(g),x['mean_ret']);eq(median(returns),x['median_ret'])
                checks+=6
            eq(D(v['groups']['True']['bad'])/bad,v['capture']);eq(D(v['groups']['False']['strong'])/strong,v['confirmed_keep'])
            loo=[]
            for day in {r['day'] for r in rr}:
                g=[r for r in rr if r['day']!=day];b=sum(bit(r['bad']) for r in g);s=sum(bit(r['strong']) for r in g)
                if b and s:loo.append((D(sum(bit(r['bad']) and bit(r[k]) is True for r in g))/b,D(sum(bit(r['strong']) and bit(r[k]) is False for r in g))/s))
            for index,key in [(0,'loo_capture'),(1,'loo_keep')]:eq(min(x[index] for x in loo),v[key][0]);eq(max(x[index] for x in loo),v[key][1]);checks+=2
            checks+=2
    print('PASS',checks,'independent calculation / original outcomes / raw endpoints / grouped LOO checks. Same sources, not additional independent market events.')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--root',type=Path,required=True);p.add_argument('--local',type=Path,default=Path(__file__).parent);p.add_argument('--out',type=Path,required=True);a=p.parse_args();main(a.root,a.local,a.out)
