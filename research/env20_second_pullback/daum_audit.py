import urllib.request,concurrent.futures,json,pathlib,hashlib,datetime,csv
import study
p=study.BASE;od=p/'daum';od.mkdir(exist_ok=True)
codes=sorted({x['code'] for x in study.read(p/'manifest.json')})
def fetch(code):
 url=f'https://finance.daum.net/api/quote/A{code}/days?symbolCode=A{code}&page=1&perPage=40'
 f=od/f'{code}.json'
 try:
  if f.exists():raw=f.read_bytes()
  else:
   with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0','Referer':f'https://finance.daum.net/quotes/A{code}'}),timeout=18) as h:raw=h.read()
   f.write_bytes(raw)
  j=json.loads(raw); assert j['code']==200 and all(r['symbolCode']=='A'+code for r in j['data'])
  d={x['date'][:10]:dict(open=x['openingPrice'],high=x['highPrice'],low=x['lowPrice'],close=x['tradePrice'],volume=x.get('totalAccTradeVolume')) for x in j['data'] if x['date'][:10]<=study.CUTOFF}
  assert len(d)==len([x for x in j['data'] if x['date'][:10]<=study.CUTOFF])
  return code,{'code':code,'status':'OK','url':url,'sha256':hashlib.sha256(raw).hexdigest(),'retrieved_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'n':len(d)},d
 except Exception as e:return code,{'code':code,'status':'ERROR','url':url,'error':str(e)},{}
def main():
 with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
  dataset={};manifest=[]
  for code,m,x in pool.map(fetch,codes):
   dataset[code]=x;manifest.append(m);print(code,m['status'],m.get('n',m.get('error')),flush=True)
 (p/'daum_manifest.json').write_text(json.dumps(manifest,indent=2))
 source=list(csv.DictReader(open(p/'verified_bars.csv',encoding='utf-8-sig')))
 rows=[]
 for row in source:
  if int(row['relative_day'])<0:continue
  a=dataset[row['code']].get(row['day'])
  flags={k:bool(a and a.get(k) is not None and abs(float(row[k])-float(a[k]))<1e-6) for k in (*study.CORE,'volume')}
  rows.append({'code':row['code'],'signal_day':row['signal_day'],'relative_day':row['relative_day'],'day':row['day'],'source_present':bool(a),'ohlc_match':all(flags[k] for k in study.CORE),**{k+'_match':v for k,v in flags.items()},**{'daum_'+k:a.get(k) if a else None for k in (*study.CORE,'volume')}})
 study.writecsv(p/'daum_parity.csv',rows)
 for k in ('source_present','ohlc_match','volume_match'):print(k,sum(x[k] for x in rows),'/',len(rows))
if __name__=='__main__':main()
