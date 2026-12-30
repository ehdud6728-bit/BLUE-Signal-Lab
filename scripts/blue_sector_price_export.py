import json,hashlib,math
from pathlib import Path
from collections import Counter
import numpy as np
def sha(b):return hashlib.sha256(b).hexdigest()
def dig(x):return sha(json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False).encode())
def export(price_path,sector_path,range_path,price_sha,sector_sha,range_sha,run_id):
 if not __debug__:raise RuntimeError("AUDIT_REQUIRES_ASSERTIONS")
 pb=Path(price_path).read_bytes();sb=Path(sector_path).read_bytes();rb=Path(range_path).read_bytes()
 assert sha(pb)==price_sha and sha(sb)==sector_sha and sha(rb)==range_sha
 s=json.loads(sb);r=json.loads(pb);frozen=json.loads(rb)
 assert r['schema']=='BLUE_SECTOR_FLOW_PRICE_CONTEXT_V1' and s['schema']=='BLUE_FLOW_SECTOR_RESEARCH_V1' and frozen['schema']=='BLUE_FLOW_RANK_RANGE_V1'
 assert r['source']==s['source']==frozen['source']=='KRX_VIA_PYKRX_1_2_9'
 assert r['sector_sha256']==sector_sha and r['range_sha256']==s['range_sha256']==range_sha
 assert r['flow_days']==s['days']==frozen['days']==r['price_days'][-5:] and r['target_day']==s['target_day']==frozen['target_day']==r['price_days'][-1]
 assert r['price_days']==sorted(set(r['price_days'])) and len(r['price_days'])==6
 from datetime import date,datetime,timedelta,timezone
 assert all(date.fromisoformat(d).isoformat()==d for d in r['price_days'])
 assert datetime.fromisoformat(r['observed_at_utc'])>=datetime.fromisoformat(s['observed_at_utc'])
 assert datetime.fromisoformat(r['observed_at_utc'])>=datetime.combine(date.fromisoformat(r['target_day']),datetime.min.time(),timezone(timedelta(hours=9)))+timedelta(hours=18)
 assert type(run_id) is int and run_id>0 and type(r['flow_run']) is int and r['flow_run']>0
 assert {m['market'] for m in r['markets']}=={m['market'] for m in s['markets']}=={'KOSPI','KOSDAQ'} and len(r['markets'])==len(s['markets'])==2
 from blue_sector_flow_export import export as audit_flow
 base=audit_flow(sector_path,range_path,r['flow_run'],sector_sha,range_sha)
 assert base['day']==r['target_day']
 counts=Counter()
 def eq(a,b):
  if isinstance(a,(float,np.floating)) or isinstance(b,(float,np.floating)):
   return a is not None and b is not None and math.isclose(a,b,rel_tol=1e-12,abs_tol=1e-9)
  return a==b
 def check(a,b):
  assert set(a)==set(b)
  for k in a:
   assert eq(a[k],b[k]),(k,a[k],b[k])
   counts['stats_fields']+=1
 def calc(rs):
  q=[x['price'] for x in rs if x['price'] is not None]
  v=np.array([x['return_pct'] for x in q]);w=np.array([x['relative_pp'] for x in q]);a=np.array([x['amount_ratio_d0_prev5'] for x in rs if x['amount_ratio_d0_prev5'] is not None])
  return dict(eligible=len(rs),price_known=len(q),missing_price=len(rs)-len(q),mean_return_pct=np.mean(v) if len(v) else None,median_return_pct=np.median(v) if len(v) else None,median_relative_pp=np.median(w) if len(w) else None,up=int(np.sum(v>0)),outperform=int(np.sum(w>0)),min_return_pct=np.min(v) if len(v) else None,max_return_pct=np.max(v) if len(v) else None,amount_ratio_known=len(a),median_amount_ratio_d0_prev5=np.median(a) if len(a) else None)
 for m in r['markets']:
  assert sorted(w['horizon'] for w in m['windows'])==[1,3,5]
  market=m['market'];f=next(x for x in s['markets'] if x['market']==market);prices=m['price_rows'];days=r['price_days'];idx=m['index']
  assert m['status']=='OBSERVED_PRICE_FLOW_CONTEXT_ONLY' and list(idx)==days and dig(prices)==m['price_rows_sha256']
  assert all(prices[days[-1]][c][:2]==[v['eod_close'],v['eod_volume']] for c,v in f['classification']['records'].items())
  counts['d0_price_volume_pairs']+=len(f['classification']['records'])
  for meta in m['price_source']:
   day=meta['day'];assert len(prices[day])<=meta['rows']
   if len(prices[day])==meta['rows']:
    assert dig(prices[day])==meta['sha256'];counts['full_daily_hash_matches']+=1
   else:counts['subset_daily_hash_not_reconstructable']+=1
  for w in m['windows']:
   h=w['horizon'];old=next(x for x in f['windows'] if x['horizon']==h);arr=w['rows'];assert dig(arr)==w['rows_sha256'];assert len(arr)==old['eligible']
   assert [{k:z[k] for k in ('code','industry','institution','foreign_total')} for z in arr]==old['rows']
   start=days[-h-1];end=days[-1];assert w['start_price_day']==start and w['end_day']==end and w['flow_days']==days[-h:]
   bench=100*(idx[end]-idx[start])/idx[start];assert eq(bench,w['market_return_pct'])
   # Use exact integer comparisons for raw daily jump cutoff and rational change; no production helper import.
   for z in arr:
    path=[prices[d].get(z['code']) for d in days];tail=path[-h-1:]
    if None in tail: reason='MISSING_PRICE'
    elif any(min(x)<=0 for x in tail):reason='NO_TRADE_OR_INVALID'
    elif any(abs(y[0]-x[0])*1000>x[0]*305 for x,y in zip(tail,tail[1:])):reason='RAW_PRICE_DISCONTINUITY'
    else:reason='OK'
    assert reason==z['price_status'],(z['code'],reason,z['price_status'])
    if reason=='OK':
     c0,cn=tail[0][0],tail[-1][0];ret=100*(cn-c0)/c0
     assert eq(ret,z['price']['return_pct']) and eq(ret-bench,z['price']['relative_pp'])
    else:assert z['price'] is None
    good=None not in path and all(min(x)>0 for x in path) and not any(abs(y[0]-x[0])*1000>x[0]*305 for x,y in zip(path,path[1:]))
    expected=5*path[-1][2]/sum(x[2] for x in path[:-1]) if good else None
    assert eq(expected,z['amount_ratio_d0_prev5'])
    counts['rows']+=1;counts[reason]+=1
   assert len(w['groups'])==len({z['industry'] for z in arr}) and {g['industry'] for g in w['groups']}=={z['industry'] for z in arr}
   for g in w['groups']:
    rows=[z for z in arr if z['industry']==g['industry']]
    check(calc(rows),g['price'])
    assert dict(Counter(z['price_status'] for z in rows if z['price'] is None))==g['price_missing_reasons']
    for a in ['institution','foreign_total']:
     paired=[z for z in rows if z[a] is not None and z['price'] is not None];v=g['actors'][a]
     assert v['paired']==len(paired) and v['flow_known']==sum(z[a] is not None for z in rows)
     assert v['paired_net_krw']==(sum(z[a] for z in paired) if paired else None)
     assert v['buy_outperform']==sum(z[a]>0 and z['price']['relative_pp']>0 for z in paired)
     for label,cond in [('buy',lambda n:n>0),('sell',lambda n:n<0),('zero',lambda n:n==0)]:check(calc([z for z in paired if cond(z[a])]),v[label])
    both=[z for z in rows if z['price'] is not None and z['institution'] is not None and z['foreign_total'] is not None]
    assert len(both)==g['both_known_price'];check(calc([z for z in both if z['institution']>0 and z['foreign_total']>0]),g['both_positive'])
    counts['groups']+=1
   print(market,h,'price status',Counter(z['price_status'] for z in arr))
 print('AUDIT PASS',dict(counts))
 markets=[]
 for m in r['markets']:
  windows=[]
  for w in m['windows']:
   groups=[]
   for g in w['groups']:
    p=g['price'];actors={}
    for a,v in g['actors'].items():
     actors[a]=dict(paired=v['paired'],net=v['paired_net_krw'],buy=v['buy']['eligible'],sell=v['sell']['eligible'],zero=v['zero']['eligible'],buyMedian=v['buy']['median_return_pct'],sellMedian=v['sell']['median_return_pct'])
    groups.append(dict(industry=g['industry'],eligible=p['eligible'],priceKnown=p['price_known'],rawMedian=p['median_return_pct'],relativeMedian=p['median_relative_pp'],up=p['up'],outperform=p['outperform'],amountKnown=p['amount_ratio_known'],amountMedian=p['median_amount_ratio_d0_prev5'],**actors))
   windows.append(dict(horizon=w['horizon'],start=w['start_price_day'],marketReturn=w['market_return_pct'],groups=groups))
  markets.append(dict(market=m['market'],windows=windows))
 return dict(schema='BLUE_SECTOR_PRICE_WEB_V1',day=r['target_day'],days=r['price_days'],observedAt=r['observed_at_utc'],sourceRun=run_id,sourceSha256=price_sha,flowRun=r['flow_run'],sectorSha256=sector_sha,rangeSha256=range_sha,audit=dict(counts),markets=markets)

if __name__=='__main__':
 import argparse
 p=argparse.ArgumentParser()
 for name in ['price','sector','range','price-sha','sector-sha','range-sha','output']:p.add_argument('--'+name,required=True)
 p.add_argument('--run-id',required=True,type=int);a=p.parse_args()
 result=export(a.price,a.sector,a.range,a.price_sha,a.sector_sha,a.range_sha,a.run_id)
 target=Path(a.output);target.parent.mkdir(parents=True,exist_ok=True)
 target.write_text('// Generated from independently audited same-period raw price and flow observations.\nexport const SECTOR_PRICE_REFERENCE: unknown = '+json.dumps(result,ensure_ascii=False,separators=(',',':'),allow_nan=False)+';\n',encoding='utf-8')
