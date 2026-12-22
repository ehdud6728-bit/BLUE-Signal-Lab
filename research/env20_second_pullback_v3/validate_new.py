"""Original BLUE signal membership is locked; independent OHLCV and exact KRX calendar gating."""
import ast,datetime as dt,hashlib,json,pathlib,collections,argparse
from zoneinfo import ZoneInfo
import pandas as pd,numpy as np
from study import features
P=pathlib.Path(__file__).resolve().parent;KST=ZoneInfo('Asia/Seoul');OHLC=['open','high','low','close']
def yahoo(raw):
 j=json.loads(raw.read_text())['chart']['result'][0];q=j['indicators']['quote'][0];dates=[dt.datetime.fromtimestamp(t,KST).date().isoformat() for t in j['timestamp']];assert len(dates)==len(set(dates))
 y={d:{k:q[k][i] for k in OHLC+['volume']} for i,d in enumerate(dates)}
 ev=[(k,dt.datetime.fromtimestamp(z['date'],KST).date().isoformat()) for k,v in j.get('events',{}).items() for z in v.values()];return y,ev
def daum(raw):
 a=json.loads(raw.read_text())['data'];d={z['date'][:10]:dict(open=z['openingPrice'],high=z['highPrice'],low=z['lowPrice'],close=z['tradePrice'],volume=z['totalAccTradeVolume']) for z in a};assert len(d)==len(a);return d
def naver(raw):
 a=ast.literal_eval(raw.read_text().strip())[1:];v={dt.datetime.strptime(z[0],'%Y%m%d').date().isoformat():z[5] for z in a};assert len(v)==len(a);return v
def valid(q):
 return q and all(q.get(k) is not None and np.isfinite(q[k]) and q[k]>0 for k in OHLC) and q['low']<=min(q['open'],q['close'])<=max(q['open'],q['close'])<=q['high']
def audit(r,y,d,n,events):
 dates=r['calendar'];assert len(dates)==36 and dates[20]==r['day'] and dates==sorted(set(dates));orig={z['day']:z for z in r['original']};assert len(orig)==len(r['original']) and all(z['code']==r['code'] and z['market']==r['market'] for z in orig.values())
 assert all(t in orig for t in dates[:26]),'Original pre20 and D0..5 membership integrity'
 amounts=[orig[t]['amount'] for t in dates[:20]];assert sum(amounts)==r['amount_denominator'] and orig[dates[20]]['amount']*20==r['amount_numerator'] and r['amount_denominator']<=2*r['amount_numerator']<2*r['amount_denominator']
 if any(dates[0]<=t<=dates[-1] for _,t in events):return 'PROVIDER_CORPORATE_ACTION',None,0
 rows=[];orig_n=0
 for i,t in enumerate(dates,-20):
  a,b=y.get(t),d.get(t)
  if not valid(a) or not valid(b):return 'PROVIDER_PRICE_MISSING',None,orig_n
  if any(a[k]!=b[k] for k in OHLC):return 'PROVIDER_PRICE_MISMATCH',None,orig_n
  if t in orig:
   if any(a[k]!=orig[t][k] for k in OHLC):return 'BLUE_PRICE_MISMATCH',None,orig_n
   orig_n+=1
  v=a['volume'];other=b['volume'] if b['volume'] is not None else n.get(t)
  if not (v is not None and v>0 and v==other):return 'VOLUME_MISSING_OR_MISMATCH',None,orig_n
  if rows and abs(a['open']/rows[-1]['close']-1)>=.4:return 'OPEN_GAP',None,orig_n
  rows.append(dict(day=t,relative_day=i,**a,confirmed_blue=t in orig,volume_basis='DAUM_TOTAL' if b['volume'] is not None else 'NAVER'))
 return 'PASS',pd.DataFrame(rows).set_index('relative_day'),orig_n
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--candidates',type=pathlib.Path,required=True);ap.add_argument('--v2',type=pathlib.Path,default=P.parent/'second-pullback-v2');a=ap.parse_args()
 source=json.loads(a.candidates.read_text());cal=source['calendar'];assert hashlib.sha256(json.dumps(cal).encode()).hexdigest()==source['meta']['calendar_sha256']
 iy,_=yahoo(a.v2/'raw/index/^KS11.json');iq,_=yahoo(a.v2/'raw/index/^KQ11.json')
 for i in (iy,iq):
  idx=sorted(t for t,z in i.items() if valid(z) and cal[0]<=t<=cal[-1]);assert idx==cal,'KRX/YAHOO_CALENDAR_MISMATCH'
 frozen_codes={r['code'] for r in json.loads((a.v2/'input/cohort-dec.json').read_text())['exact_paths']['groups'][0]['rows']}
 hist_codes=set(pd.read_csv(a.v2/'features.csv',dtype={'code':str}).code)
 manifest=json.loads((P/'output/provider-manifest.json').read_text());mm={(z['provider'],z['code']):z for z in manifest}
 audit_rows=[];extra=[];charts=[];cache={};last={}
 for r in sorted(source['rows'],key=lambda r:(r['day'],r['code'])):
  c=r['code'];d0=r['day'];q=dict(code=c,day=d0,market=r['market'],name=r['name'],previous_fixed_watchlist=c in frozen_codes or c in hist_codes)
  if c not in cache:
   try:
    paths={k:P/'raw'/k/(c+('.txt' if k=='naver' else '.json')) for k in ('yahoo','daum','naver')}
    for k in ('yahoo','daum','naver'):
     if mm[k,c]['status']=='OK':assert hashlib.sha256(paths[k].read_bytes()).hexdigest()==mm[k,c]['sha256']
    y,events=yahoo(paths['yahoo']);d=daum(paths['daum']);n=naver(paths['naver']) if mm['naver',c]['status']=='OK' else {};cache[c]=(y,d,n,events)
   except (FileNotFoundError,KeyError,ValueError,AssertionError):cache[c]=None
  if cache[c] is None:audit_rows.append({**q,'status':'SOURCE_MISSING_OR_INVALID'});continue
  status,z,n=audit(r,*cache[c]);row={**q,'status':status,'blue_overlap_rows':n};audit_rows.append(row)
  if status!='PASS':continue
  i=cal.index(d0);overlap=c in last and i-last[c]<=15
  row['nonoverlap_excluded']=overlap
  if not overlap:last[c]=i
  lane='ORIGINAL_NEW_CODES' if not q['previous_fixed_watchlist'] else 'ORIGINAL_OVERLAP_CODES'
  f=features(z,dict(lane=lane,code=c,day=d0,market=r['market'],name=r['name']))
  row['path_status']='P2' if f else 'NO_P2'
  if not f or overlap:continue
  extra.append(f)
  for offset,v in z.iterrows():charts.append(dict(lane=lane,code=c,signal_day=d0,relative_day=offset,**v.to_dict()))
 pd.DataFrame(audit_rows).to_csv(P/'output/original-source-audit.csv',index=False,encoding='utf-8-sig');pd.DataFrame(charts).to_csv(P/'output/original-chart-bars.csv',index=False,encoding='utf-8-sig');(P/'output/extra-features.json').write_text(json.dumps(extra,ensure_ascii=False,allow_nan=False,default=lambda x:x.item()))
 print(json.dumps({'source':source['meta'],'audit':dict(collections.Counter(r['status'] for r in audit_rows)),'pass_dedup':sum(r['status']=='PASS' and not r.get('nonoverlap_excluded') for r in audit_rows),'p2_lanes':dict(collections.Counter(r['lane'] for r in extra))},ensure_ascii=False))
if __name__=='__main__':main()
