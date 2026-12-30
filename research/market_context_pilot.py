"""Read-only BLUE market context diagnostic; no production dependencies."""
from collections import defaultdict
from pathlib import Path
from fractions import Fraction as F
from decimal import Decimal as D
from statistics import mean, median
import csv, json, hashlib, math, argparse
pins={
'protocol':'3275f164b7fa433540316868500db5c3536ddd21c3c29babd110eca1e12d0a54',
'frozen':'875c9880fc02bd237f0bc03b3db992f0249266799db4eaf69df0e6b8f6612a21',
'env':'22018c59abc46b0be0fba33d5b62c67868e6e43de6bb7e3c8e77ae7ba4844d25',
'wave':'a85b450718658ec51dcfe8176744a75e8894da4aa6d618d9a62a78e8a7d7852d',
'priorcsv':'4825826983a7ccbf0a4361b99947ba1abe12eaa45e551391239aad31c3125795'}
def read(path,key):
 b=Path(path).read_bytes();assert hashlib.sha256(b).hexdigest()==pins[key],key
 return b
def price(a,b):return F(100*(a-b),b)
def decprice(a,b):return (D(a)/D(b)-1)*100
def close(a,b):return math.isclose(float(a),float(b),abs_tol=1e-9,rel_tol=1e-10)
def key(r):return (r['code'],r['day'])
def unique(rows):
 d={key(r):r for r in rows};assert len(d)==len(rows);return d
def valid(b):
 o,h,l,c=b
 return all(type(x)==int and x>0 for x in b) and l<=min(o,c)<=max(o,c)<=h
def retstat(rows,ret,mfe,mae):
 if not rows:return {'n':0}
 vals=[r[ret] for r in rows];mx=[r[mfe] for r in rows];mn=[r[mae] for r in rows];n=len(vals)
 return dict(n=n,stocks=len({r['code'] for r in rows}),dates=len({r['day'] for r in rows}),market_dates=len({(r['day'],r['market']) for r in rows}),
 positive=sum(v>0 for v in vals),mean=float(mean(vals)),median=float(median(vals)),mfe20=sum(v>=20 for v in mx),mae20=sum(v<=-20 for v in mn),worst_mae=float(min(mn)),loss20=sum(v<=-20 for v in vals))
def envstat(rows):
 x=retstat(rows,'d0_d5_net','d0_mfe','d0_mae')
 if rows:
  x.update(d0_d1_net_mean=float(mean(r['d0_d1_net'] for r in rows)),gap_mean=float(mean(r['gap'] for r in rows)),gap_median=float(median(r['gap'] for r in rows)),gap_negative=sum(r['gap']<0 for r in rows),gap_minus3=sum(r['gap']<=-3 for r in rows),d1_open=retstat(rows,'d1_d5_net','d1_mfe','d1_mae'),gross_mean=float(mean(r['d0_d5_gross'] for r in rows)))
 return x
def grouped(rows,fields,fn):
 groups=defaultdict(list)
 for r in rows:groups['|'.join(str(r[k]) for k in fields)].append(r)
 assert sum(map(len,groups.values()))==len(rows)
 return {k:fn(v) for k,v in sorted(groups.items())}
def norm(x):return float(x) if isinstance(x,F) else x
def main():
 p=argparse.ArgumentParser()
 for k in pins:p.add_argument('--'+k,required=True)
 p.add_argument('--out',required=True);p.add_argument('--evidence',required=True);args=p.parse_args()
 read(args.protocol,'protocol');frozen=json.loads(read(args.frozen,'frozen'));env=json.loads(read(args.env,'env'))['env118'];wave=json.loads(read(args.wave,'wave'))
 prior=list(csv.DictReader(read(args.priorcsv,'priorcsv').decode('utf-8-sig').splitlines()))
 fs=unique(frozen['rows']);es=unique(env);ps=unique([r for g in frozen['exact_paths']['groups'] for r in g['rows']]);assert fs.keys()==es.keys()==ps.keys() and len(fs)==118
 e=[];ncheck=0
 for k,z in fs.items():
  r=es[k];p=ps[k]['path'];b=r['bars'];assert len(b)>=6 and all(valid(q) for q in b) and len(p)==6 and len({x['day'] for x in p})==6 and [x['day'] for x in p]==sorted(x['day'] for x in p)
  assert k[1]==p[0]['day'] and p[-1]['day']==z['end_day'] and b[-1]==[p[0][f] for f in ('open','high','low','close')] and r['market']==z['market']==ps[k]['market']
  assert p[0]['close']==z['close'] and p[-1]['close']==z['end_close']
  assert all(valid([x[f] for f in ('open','high','low','close')]) for x in p)
  c0=p[0]['close'];o1=p[1]['open'];c1=p[1]['close'];c5=p[-1]['close'];hi=max(x['high'] for x in p[1:]);lo=min(x['low'] for x in p[1:]);prior5=b[-6][3]
  stock5=price(c0,prior5);idx=F(str(z['index_pre5']));rel=stock5-idx;fee=F(3,10)
  x=dict(code=k[0],day=k[1],market=z['market'],market5='DOWN' if idx<0 else 'NOT_DOWN',rel5='OUTPERFORM' if rel>0 else 'NOT_OUTPERFORM',
   market5_pct=idx,stock5_pct=stock5,relative5_pp=rel,d_minus5_close=prior5,d0_close=c0,d1_open=o1,d1_close=c1,d5_close=c5,d1_d5_high=hi,d1_d5_low=lo,
   gap=price(o1,c0),d0_d1_net=price(c1,c0)-fee,d0_d5_gross=price(c5,c0),d0_d5_net=price(c5,c0)-fee,d0_mfe=max(F(0),price(hi,c0)),d0_mae=min(F(0),price(lo,c0)),d1_d5_net=price(c5,o1)-fee,d1_mfe=price(hi,o1),d1_mae=price(lo,o1))
  for a,b0 in [(stock5,decprice(c0,prior5)),(rel,decprice(c0,prior5)-D(str(z['index_pre5']))),(x['gap'],decprice(o1,c0)),(x['d0_d1_net'],decprice(c1,c0)-D('.3')),(x['d0_d5_gross'],z['ret']),(x['d0_d5_net'],decprice(c5,c0)-D('.3')),(x['d0_mfe'],z['mfe']),(x['d0_mae'],z['mae']),(x['d1_d5_net'],r['out']['5']['ret']),(x['d1_mfe'],r['out']['5']['mfe']),(x['d1_mae'],r['out']['5']['mae'])]:assert close(a,b0);ncheck+=1
  e.append(x)
 assert sum(r['d0_d5_gross']>0 for r in e)==94 and sum(r['d1_d5_net']>0 for r in e)==91
 match=defaultdict(list)
 for r in e:match[(r['market'],r['day'])].append(r)
 deltas=[]
 for g in match.values():
  m=[r for r in g if r['rel5']=='OUTPERFORM'];w=[r for r in g if r['rel5']=='NOT_OUTPERFORM']
  if m and w:deltas.append({'n':len(g),'delta':mean(x['d0_d5_net'] for x in m)-mean(x['d0_d5_net'] for x in w)})
 eg={'baseline':envstat(e),'market':grouped(e,['market5'],envstat),'relative':grouped(e,['rel5'],envstat),'both':grouped(e,['market5','rel5'],envstat),
 'matched_market_date':{'total_market_dates':len(match),'matched':len(deltas),'events_in_matched':sum(x['n'] for x in deltas),'equal_group_mean_delta_pp':float(mean(x['delta'] for x in deltas)) if deltas else None,'positive_groups':sum(x['delta']>0 for x in deltas)}}
 maps={k:unique(v) for k,v in wave.items()};w=[];nparity=0
 for row in prior:
  if row['cohort']=='ENV118':continue
  r=maps[row['cohort']][key(row)];bar=r['bars']
  assert r['prior'] and row['market']==r['market'] and row['market_dir']==r['market_dir'] and row['market_dir'] in ('DOWN','NOT_DOWN') and 0<=int(row['age'])<=4
  assert [int(row[x]) for x in ('d0_open','d0_high','d0_low','d0_close')]==bar[-1] and int(row['d_minus1_close'])==bar[-2][3]
  z=dict(code=row['code'],day=row['day'],market=row['market'],period=row['cohort'],year=row['day'][:4],market_dir=row['market_dir'],stock_dir='UP' if bar[-1][3]>bar[-2][3] else 'NOT_UP',d0_close=bar[-1][3],d_minus1_close=bar[-2][3])
  for h in ('5','20'):
   for f in ('ret','mfe','mae'):
    name='D'+h+'_'+f;assert close(row[name],r['out'][h][f]);z[name]=float(row[name]);nparity+=1
  w.append(z)
 assert len(w)==2836==len({key(r) for r in w})
 def wstat(z):return {h:retstat(z,'D'+h+'_ret','D'+h+'_mfe','D'+h+'_mae') for h in ('5','20')}
 wg={'baseline':wstat(w),'period':grouped(w,['period'],wstat),'joint_by_period':grouped(w,['period','market_dir','stock_dir'],wstat),'joint_by_year':grouped(w,['year','market_dir','stock_dir'],wstat)}
 for k,v in wg['period'].items():assert v['20']['n']==(1486 if k=='historical' else 1350) and v['20']['mae20']==(146 if k=='historical' else 198)
 out=dict(research_only=True,pins=pins,env118=eg,wave2836=wg,checks={'env_fraction_decimal_or_source':ncheck,'wave_outcome_source_parity':nparity,'env_identity_paths':118,'wave_identity_ohlc':2836})
 Path(args.out).write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
 with Path(args.evidence).open('w',encoding='utf-8-sig',newline='') as f:
  fields=list(dict.fromkeys(['cohort']+[k for r in e+w for k in r]))
  writer=csv.DictWriter(f,fieldnames=fields);writer.writeheader()
  for c,rs in [('ENV118',e),('G80_EARLY',w)]:
   for r in sorted(rs,key=key):writer.writerow({'cohort':c,**{k:norm(v) for k,v in r.items()}})
 print('PASS',out['checks'])
 print('ENV118:',json.dumps(eg,ensure_ascii=False))
 print('G80:',json.dumps(wg['joint_by_period'],ensure_ascii=False))
if __name__=='__main__':main()
