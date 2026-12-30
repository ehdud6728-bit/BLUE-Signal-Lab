import json,hashlib,urllib.request,urllib.parse,concurrent.futures
from datetime import datetime,timezone
from pathlib import Path
import argparse
def epoch(s):return int(datetime.fromisoformat(s).replace(tzinfo=timezone.utc).timestamp())
def fetch(sym,out,host):
    p1,p2=epoch('2026-04-27'),epoch('2026-11-06')
    url='https://'+host+'/v8/finance/chart/'+urllib.parse.quote(sym,safe='')+'?'+urllib.parse.urlencode(dict(period1=p1,period2=p2,interval='1h',includePrePost='true'))
    rec=dict(symbol=sym,url=url,interval='1h',retrieved_utc=datetime.now(timezone.utc).isoformat())
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=35) as r:raw=r.read()
        j=json.loads(raw)['chart']['result'][0]; assert j['meta']['symbol']==sym and j['meta']['dataGranularity']=='1h'
        f=sym.replace('=','_').replace('^','IDX_')+'.1h.json'; (out/f).write_bytes(raw)
        rec.update(status='RETURNED',file=f,sha256=hashlib.sha256(raw).hexdigest(),rows=len(j['timestamp']),first=j['timestamp'][0],last=j['timestamp'][-1])
    except Exception as e:rec.update(status='MISSING',error=str(e))
    return rec
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--out',type=Path,required=True);p.add_argument('--host',default='query1.finance.yahoo.com',choices=['query1.finance.yahoo.com','query2.finance.yahoo.com']);a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:r=list(pool.map(lambda s:fetch(s,a.out,a.host),['GC=F','CL=F','KRW=X','DX-Y.NYB']))
    (a.out/'manifest.json').write_text(json.dumps(r,indent=2)+'\n')
    for x in r:print(x['symbol'],x['status'],x.get('rows',x.get('error')),flush=True)
