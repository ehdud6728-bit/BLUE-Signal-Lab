"""Retrieve only source-selected symbols. Reuse V2 verified raw cache; exact provider/BLUE OHLC checks."""
import argparse,ast,datetime as dt,hashlib,json,os,pathlib,urllib.request,urllib.parse,concurrent.futures as cf
from zoneinfo import ZoneInfo
P=pathlib.Path(__file__).resolve().parent;KST=ZoneInfo('Asia/Seoul')
def digest(x):return hashlib.sha256(x).hexdigest()
def get(kind,code,market,base,v2):
 sym=code+('.KS' if market=='KOSPI' else '.KQ');ext='.txt' if kind=='naver' else '.json'; fn=base/kind/(code+ext);cache=v2/'raw'/kind/(code+ext)
 fn.parent.mkdir(parents=True,exist_ok=True)
 p1=int(dt.datetime(2024,1,1,tzinfo=dt.timezone.utc).timestamp());p2=int(dt.datetime(2026,12,19,tzinfo=dt.timezone.utc).timestamp())
 if kind=='daum':urls=[f'https://finance.daum.net/api/quote/A{code}/days?symbolCode=A{code}&page=1&perPage=750'];ref=f'https://finance.daum.net/quotes/A{code}'
 elif kind=='naver':urls=[f'https://api.finance.naver.com/siseJson.naver?symbol={code}&requestType=1&startTime=20240101&endTime=20261218&timeframe=day'];ref='https://finance.naver.com/'
 else:urls=[f'https://query{i}.finance.yahoo.com/v8/finance/chart/'+urllib.parse.quote(sym,safe='')+'?'+urllib.parse.urlencode(dict(period1=p1,period2=p2,interval='1d',events='div,splits',includeAdjustedClose='true')) for i in (1,2)];ref='https://finance.yahoo.com/'
 rec=dict(provider=kind,code=code,market=market)
 for url in urls:
  try:
   if fn.exists():raw=fn.read_bytes();origin='V3_CACHE'
   elif cache.exists():raw=cache.read_bytes();origin='V2_CACHE'
   else:
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0','Referer':ref}),timeout=25) as h:raw=h.read()
    origin='NETWORK'
   if kind=='daum':
    x=json.loads(raw);assert x['code']==200 and x['data'] and all(r['symbolCode']=='A'+code for r in x['data']);n=len(x['data'])
   elif kind=='naver':
    x=ast.literal_eval(raw.decode().strip());assert len(x)>1 and all(len(r)>=6 for r in x[1:]);n=len(x)-1
   else:
    x=json.loads(raw)['chart']['result'][0];assert x['meta']['symbol']==sym and x['meta']['currency']=='KRW' and x['meta']['exchangeTimezoneName']=='Asia/Seoul' and x['meta']['dataGranularity']=='1d';n=len(x['timestamp'])
   if not fn.exists():fn.write_bytes(raw)
   rec.update(status='OK',origin=origin,url=url,sha256=digest(raw),rows=n,checked_utc=dt.datetime.now(dt.timezone.utc).isoformat());return rec
  except Exception as e:rec.update(status='ERROR',error=type(e).__name__,url=url)
 return rec
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--candidates',type=pathlib.Path,required=True);p.add_argument('--v2',type=pathlib.Path,default=P.parent/'second-pullback-v2');p.add_argument('--raw',type=pathlib.Path,default=P/'raw');a=p.parse_args()
 src=json.loads(a.candidates.read_text());codes=sorted({(r['code'],r['market']) for r in src['rows']});tasks=[(k,c,m,a.raw,a.v2) for c,m in codes for k in ('yahoo','daum','naver')]
 result=[]
 with cf.ThreadPoolExecutor(max_workers=6) as pool:
  for rec in pool.map(lambda t:get(*t),tasks):result.append(rec);print(rec['provider'],rec['code'],rec['status'],flush=True)
 (P/'output'/'provider-manifest.json').write_text(json.dumps(result,indent=2))
