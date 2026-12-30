import concurrent.futures as cf,datetime as dt,hashlib,json,pathlib,urllib.request,urllib.parse
BASE=pathlib.Path(__file__).resolve().parent
prior=BASE.parent/'second-pullback'
cohort=json.load(open(prior/'input/cohort-dec.json'))['exact_paths']['groups'][0]['rows']
codes=sorted({(x['code'],x['market']) for x in cohort})
p1=int(dt.datetime(2024,1,1,tzinfo=dt.timezone.utc).timestamp())
p2=int(dt.datetime(2026,12,19,tzinfo=dt.timezone.utc).timestamp())
def get(x):
 kind,c,m=x
 sym=c+('.KS' if m=='KOSPI' else '.KQ') if kind!='index' else c
 fn=BASE/'raw'/kind/(c+'.json')
 if kind=='daum':
  urls=[f'https://finance.daum.net/api/quote/A{c}/days?symbolCode=A{c}&page=1&perPage=750'];ref=f'https://finance.daum.net/quotes/A{c}'
 else:
  urls=[f'https://query{i}.finance.yahoo.com/v8/finance/chart/'+urllib.parse.quote(sym,safe='')+'?'+urllib.parse.urlencode(dict(period1=p1,period2=p2,interval='1d',events='div,splits',includeAdjustedClose='true')) for i in [1,2]];ref='https://finance.yahoo.com/'
 rec=dict(provider=kind,code=c,market=m)
 for url in urls:
  try:
   if fn.exists():raw=fn.read_bytes()
   else:
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0','Referer':ref}),timeout=25) as h:raw=h.read()
   z=json.loads(raw)
   if kind=='daum':
    assert z['code']==200 and all(r['symbolCode']=='A'+c for r in z['data'])
    n=len(z['data'])
   else:
    q=z['chart']['result'][0];assert q['meta']['symbol']==sym and q['meta']['currency']=='KRW' and q['meta']['dataGranularity']=='1d'
    n=len(q['timestamp'])
   if not fn.exists():fn.write_bytes(raw)
   rec.update(status='OK',url=url,sha256=hashlib.sha256(raw).hexdigest(),rows=n,retrieved_utc=dt.datetime.now(dt.timezone.utc).isoformat())
   return rec
  except Exception as e:rec.update(status='ERROR',error=str(e),url=url)
 return rec
if __name__=='__main__':
 # interleave sources for each code, fixed concurrency; no production API calls
 tasks=[('index','^KS11','KOSPI'),('index','^KQ11','KOSDAQ')]+[(k,c,m) for c,m in codes for k in ['yahoo','daum']]
 rs=[]
 with cf.ThreadPoolExecutor(max_workers=6) as pool:
  for rec in pool.map(get,tasks):
   rs.append(rec);print(rec['provider'],rec['code'],rec['status'],rec.get('rows',rec.get('error')),flush=True)
 (BASE/'manifest.json').write_text(json.dumps(rs,indent=2))
