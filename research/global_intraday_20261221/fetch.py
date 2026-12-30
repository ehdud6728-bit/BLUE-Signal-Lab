"""Explicit dates and fixed contracts; read-only Yahoo historical chart requests. No secrets."""
import argparse, concurrent.futures, json, hashlib, urllib.request, urllib.parse
from pathlib import Path
from datetime import datetime, timezone
SYMBOLS=['ESZ26.CME','NQZ26.CME','GCZ26.CMX','GCG27.CMX','CLF27.NYM','KRW=X','DX-Y.NYB','^TNX','^VIX']
def filename(symbol,interval):
 return symbol.replace('^','IDX_').replace('=','_')+'.'+interval+'.json'
def request(symbol,interval,folder,host='query1.finance.yahoo.com'):
 p1=int(datetime(2026,11,5,tzinfo=timezone.utc).timestamp());p2=int(datetime(2026,12,10,tzinfo=timezone.utc).timestamp())
 url='https://'+host+'/v8/finance/chart/'+urllib.parse.quote(symbol,safe='')+'?'+urllib.parse.urlencode({'period1':p1,'period2':p2,'interval':interval,'includePrePost':'true'})
 rec={'symbol':symbol,'interval':interval,'url':url}
 try:
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=30) as r: raw=r.read()
  data=json.loads(raw); result=data['chart']['result'][0]
  assert result['meta']['symbol']==symbol and result['meta']['dataGranularity']==interval
  path=folder/filename(symbol,interval);path.write_bytes(raw)
  rec.update(status='RETURNED',sha256=hashlib.sha256(raw).hexdigest(),bars=len(result['timestamp']),first=result['timestamp'][0],last=result['timestamp'][-1],path=path.name)
 except Exception as e:rec.update(status='MISSING',error=str(e))
 return rec
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--directory',type=Path,required=True);p.add_argument('--intervals',nargs='+',default=['5m','15m']);p.add_argument('--symbols',nargs='+',default=SYMBOLS);p.add_argument('--host',default='query1.finance.yahoo.com',choices=['query1.finance.yahoo.com','query2.finance.yahoo.com']);a=p.parse_args();a.directory.mkdir(parents=True,exist_ok=True)
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
  rows=list(pool.map(lambda x:request(*x,a.directory,a.host),[(s,i) for i in a.intervals for s in a.symbols]))
 out={'retrieved_utc':datetime.now(timezone.utc).isoformat(),'rows':rows}
 (a.directory/('fetch-'+a.host.split('.')[0]+'-'+'_'.join(a.intervals)+'.json')).write_text(json.dumps(out,indent=2)+'\n')
 for r in rows:print(r['symbol'],r['interval'],r['status'],r.get('bars',r.get('error')),flush=True)
