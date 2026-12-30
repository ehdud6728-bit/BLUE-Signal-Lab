"""Retrospective D+1 individual flow audit. Requires frozen anchor, followup, six-day price artifact."""
import argparse,hashlib,json,statistics as s
from pathlib import Path
from collections import defaultdict,Counter
from decimal import Decimal
A='f8ff7634938a398b617d7e23cce6a941f9d58ee49c981704d061ce4112eef29b'
B='5925b673e551b09fbe441b9b410772393067a9884efce41a299c234c8c96b910'
C='1e630ec067fc836d351c34085e8bf89da4a2dd2dea382940beaa19cf8e294487'
def load(path,sha):
 b=Path(path).read_bytes()
 if hashlib.sha256(b).hexdigest()!=sha:raise ValueError('SOURCE_SHA_MISMATCH')
 return json.loads(b)
def pct(a,b):return float((Decimal(str(a))/Decimal(str(b))-1)*100)
def stats(rows):
 v=[r['ret'] for r in rows]
 if not v:return {'n':0}
 w=sum(x for x in v if x>0);l=-sum(x for x in v if x<0)
 return {'n':len(v),'mean':s.mean(v),'median':s.median(v),'win':sum(x>0 for x in v)/len(v),'pf':w/l if l else None,'worst':min(v),'loss5':sum(x<=-5 for x in v),'median_mae':s.median(r['mae'] for r in rows)}
def main():
 p=argparse.ArgumentParser();p.add_argument('anchor');p.add_argument('followup');p.add_argument('price');p.add_argument('output');args=p.parse_args()
 a,b,c=load(args.anchor,A),load(args.followup,B),load(args.price,C)
 assert a['day']==b['anchor_day']==c['target_day']=='2026-12-29' and b['observed_days']==['2026-12-29','2026-12-30']
 assert a['price_sha256']==C and b['anchor_sha256']==A
 out={'source_sha':[A,B,C],'date':a['day'],'limits':['single day retrospective, frozen after D+1','individual five-day net flow sign, zero distinct','same source, no vendor independence','volume ratio vs previous five sessions, not first-wave evidence','same industry matching descriptive, no price/cap controls'],'markets':{},'case':{}}
 for am in a['markets']:
  market=am['market'];bm=next(x for x in b['markets'] if x['market']==market);cm=next(x for x in c['markets'] if x['market']==market);pr=cm['price_rows'];ar={r[0]:r for r in am['rows']};assert len(ar)==len(am['rows'])
  h=next(x for x in bm['horizons'] if x['horizon']==1);rr={r['code']:r for r in h['rows']};assert len(rr)==len(h['rows']) and set(rr)==set(ar)
  rows=[];excluded=Counter()
  for code,r in ar.items():
   x=rr[code]; assert x['industry']==r[1]
   if x['status']!='OBSERVED':excluded[x['status']]+=1;continue
   ohlcv=bm['prices']['2026-12-30'][code]; assert r[2:4]==pr['2026-12-29'][code][:2]
   ret=pct(ohlcv[3],r[2]);mae=pct(ohlcv[2],r[2]);assert abs(ret-x['outcome']['close_return_pct'])<1e-9 and abs(mae-x['outcome']['min_low_pct'])<1e-9
   i,f=r[4:6];tag='UNKNOWN' if i is None or f is None else 'ZERO' if i==0 or f==0 else 'BOTH_BUY' if i>0 and f>0 else 'BOTH_SELL' if i<0 and f<0 else 'MIXED'
   v=[pr[d].get(code) for d in c['price_days'][:-1]];ratio=r[3]/s.mean(t[1] for t in v) if all(t and t[1]>0 for t in v) else None
   z=dict(code=code,industry=r[1],sector=x['state'],flow=tag,ret=ret,mae=mae,volume_ratio=ratio);rows.append(z)
   if code=='058970':out['case']={**z,'institution_5_krw':i,'foreign_5_krw':f,'price_5_relative_pp':r[6],'price_history':{d:pr[d][code] for d in c['price_days']},'next_ohlcv':ohlcv,'next_open_to_close':pct(ohlcv[3],ohlcv[0])}
  groups={k:stats([r for r in rows if r['flow']==k]) for k in ('BOTH_BUY','BOTH_SELL','MIXED','ZERO','UNKNOWN')}
  sectors={k:{f:stats([r for r in rows if r['sector']==k and r['flow']==f]) for f in ('BOTH_BUY','BOTH_SELL','MIXED','ZERO','UNKNOWN')} for k in sorted(set(r['sector'] for r in rows))}
  by=defaultdict(list)
  for r in rows:
   if r['industry'] is not None:by[r['industry']].append(r)
  diffs=[]
  for name,rs in sorted(by.items()):
   u=stats([r for r in rs if r['flow']=='BOTH_BUY']);v=stats([r for r in rs if r['flow']=='BOTH_SELL'])
   if min(u['n'],v['n'])>=5:diffs.append({'industry':name,'buy':u,'sell':v,'diff':u['mean']-v['mean']})
  contraction={k:stats([r for r in rows if r['volume_ratio'] is not None and (r['volume_ratio']<1)==(k=='BELOW_PREV5')]) for k in ('BELOW_PREV5','AT_OR_ABOVE_PREV5')}
  out['markets'][market]={'excluded':dict(excluded),'individual_flow':groups,'by_sector_state':sectors,'matched_industries':diffs,'equal_industry_diff':s.mean(x['diff'] for x in diffs) if diffs else None,'volume_descriptive':contraction}
 Path(args.output).write_text(json.dumps(out,ensure_ascii=False,indent=2,allow_nan=False)+'\n')
 print(json.dumps({'case':out['case'],'markets':{k:{'individual_flow':v['individual_flow'],'paired_n':len(v['matched_industries']),'equal_industry_diff':v['equal_industry_diff'],'volume_descriptive':v['volume_descriptive']} for k,v in out['markets'].items()}},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
