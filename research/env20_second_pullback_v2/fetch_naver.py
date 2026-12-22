import urllib.request,ast,json,pathlib,concurrent.futures,hashlib,datetime
P=pathlib.Path(__file__).resolve().parent
cs=sorted({x['code'] for x in json.load(open(P/'manifest.json')) if x['provider']=='yahoo'})
def f(c):
 url=f'https://api.finance.naver.com/siseJson.naver?symbol={c}&requestType=1&startTime=20240101&endTime=20261218&timeframe=day'
 fn=P/'raw/naver'/f'{c}.txt';r=dict(code=c,url=url)
 try:
  if fn.exists():raw=fn.read_bytes()
  else:
   with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0','Referer':'https://finance.naver.com/'}),timeout=25) as h:raw=h.read()
  t=ast.literal_eval(raw.decode().strip());assert len(t)>1 and all(len(x)>=6 for x in t[1:])
  if not fn.exists():fn.write_bytes(raw)
  r.update(status='OK',rows=len(t)-1,sha256=hashlib.sha256(raw).hexdigest(),retrieved_utc=datetime.datetime.now(datetime.timezone.utc).isoformat())
 except Exception as e:r.update(status='ERROR',error=str(e))
 return r
if __name__=='__main__':
 with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
  rs=[]
  for r in pool.map(f,cs):rs.append(r);print(r['code'],r['status'],r.get('rows',r.get('error')),flush=True)
 (P/'naver_manifest.json').write_text(json.dumps(rs,indent=2))
