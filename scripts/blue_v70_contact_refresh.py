"""Append-only KRX flow refresh. Same-provider endpoint checks, never impute or trade."""
import argparse, hashlib, json, re, shutil
from pathlib import Path
from datetime import datetime, timedelta, date
from zoneinfo import ZoneInfo
from collections import defaultdict
from blue_v69_recent_flow import capture, call, day, need
from blue_direction_flow import exact_series, integer

ACTORS=('individual','institution','foreign_total','corporation')
def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,v): p.write_text(json.dumps(v,separators=(',',':'),sort_keys=True),encoding='utf-8')
def read(p): return json.loads(p.read_text(encoding='utf-8'))
def valid_date(d):
    return isinstance(d,str) and re.fullmatch(r'20\d{2}-\d{2}-\d{2}',d) and date.fromisoformat(d).isoformat()==d
def validate(v,d):
    need(v['schema']=='BLUE_CONTACT_FLOW_DAY_V1' and v['source']=='KRX_VIA_PYKRX_1_2_9' and v['date']==d and valid_date(d),'DAY_ID')
    rows={}
    for r in v['rows']:
        need(len(r)==9 and re.fullmatch(r'[0-9A-Z]{6}',r[0]) and r[1] in ('KOSPI','KOSDAQ') and r[0] not in rows,'ROW_ID')
        need(all(type(x)==int and abs(x)<=2**53-1 for x in r[2:]) and min(r[2:5])>0 and sum(r[5:])==0 and all(abs(x)<=r[4] for x in r[5:]),'ROW_VALUES')
        rows[r[0]]=r
    need(type(v['eligible'])==int and 0<len(rows)<=v['eligible'] and len(set(v['exactChecked']))==len(v['exactChecked'])==4 and set(v['exactChecked'])<=rows.keys(),'DAY_COUNTS')
    return rows
def load(root):
    m=read(root/'manifest.json')
    ds=m['requested']; ready=m['days']
    need(m['schema']=='BLUE_CONTACT_FLOW_MANIFEST_V1' and 20<=len(ds)<=1500 and all(valid_date(d) for d in ds) and ds==sorted(set(ds)) and ready==sorted(set(ready)) and set(ready)<=set(ds),'MANIFEST')
    if 'files' in m: need(set(m['files'])==set(ready),'HASH_KEYS')
    docs={}
    for d in ready:
        p=root/(d+'.json')
        if 'files' in m: need(digest(p)==m['files'][d],'HASH')
        docs[d]=read(p);validate(docs[d],d)
    return m,docs
def calendar(stock,start,end):
    markets=[]
    for index in ('1001','2001'):
        f=call(stock.get_index_ohlcv_by_date,day(start),day(end),index)
        ds=[x.strftime('%Y-%m-%d') for x in f.index]
        need(ds==sorted(set(ds)) and ds and all(start<=d<=end for d in ds),'CALENDAR')
        markets.append(ds)
    need(markets[0]==markets[1],'CALENDAR_PARITY')
    return markets[0]
def prices(stock,d):
    out={}
    for m in ('KOSPI','KOSDAQ'):
        f=call(stock.get_market_ohlcv_by_ticker,day(d),market=m,alternative=False)
        need(not f.empty and f.index.is_unique and {'종가','거래량','거래대금'}<=set(f.columns),'PRICE_SCHEMA')
        for c,r in f.iterrows():
            c=str(c); need(c not in out,'PRICE_DUP')
            p=[integer(r[k]) for k in ('종가','거래량','거래대금')]
            if min(p)>0: out[c]=[m,*p]
    return out
def recover_row(c,p,q,exact_price):
    if q is None or exact_price is None or p[1:]!=exact_price: return None
    vals=[integer(q[k]) for k in ACTORS]
    if sum(vals)!=0 or any(abs(v)>p[3] for v in vals): return None
    return [c,*p,*vals]
def append_verified(doc, additions):
    rows=validate(doc,doc['date']); old=len(rows)
    for r in additions:
        need(r[0] not in rows,'OVERWRITE'); rows[r[0]]=r
    updated={**doc,'rows':sorted(rows.values(),key=lambda r:r[0])}
    validate(updated,doc['date'])
    return updated,len(rows)-old
def main():
    p=argparse.ArgumentParser()
    p.add_argument('--source',type=Path,required=True);p.add_argument('--output',type=Path,required=True)
    p.add_argument('--mode',choices=['daily','backfill'],default='daily');p.add_argument('--limit',type=int,default=80);p.add_argument('--run',type=int,required=True)
    a=p.parse_args();need(0<=a.limit<=120,'LIMIT');need(a.output.resolve()!=a.source.resolve(),'OUTPUT')
    from pykrx import stock
    m,docs=load(a.source); old={d:validate(v,d) for d,v in docs.items()}
    now=datetime.now(ZoneInfo('Asia/Seoul')); end=(now.date() if now.hour>=19 else now.date()-timedelta(days=1)).isoformat()
    ds=calendar(stock,m['requested'][0],end);need(ds[:len(m['requested'])]==m['requested'] and len(ds)<=1500,'CALENDAR_PREFIX')
    report={'run':a.run,'mode':a.mode,'base_manifest':digest(a.source/'manifest.json'),'new_days':[],'capture_errors':[],'price_errors':[],'attempted':0,'conflicts':0,'failures':0,'added':0,'before_rows':sum(map(len,old.values())),'before_eligible':sum(v['eligible'] for v in docs.values())}
    for d in [d for d in ds if d not in docs][-3:]:
        try:
            v=capture(stock,d);validate(v,d);docs[d]=v;report['new_days'].append(d)
        except Exception as e:
            report['capture_errors'].append([d,type(e).__name__]);print('CAPTURE_MISSING',d,type(e).__name__,flush=True)
    # No weekend/holiday repeated repair unless explicitly requested.
    scope=ds[-20:] if a.mode=='backfill' else ds[-5:] if ds[-1]!=m['requested'][-1] or report['new_days'] else []
    maps={}; missing=defaultdict(list)
    for d in scope:
        if d not in docs:continue
        try:
            rows=validate(docs[d],d); px=prices(stock,d)
            need(len(px)==docs[d]['eligible'] and all(px.get(c)==r[1:5] for c,r in rows.items()),'BULK_PRICE_PARITY')
            maps[d]=px
            for c in px.keys()-rows.keys():missing[c].append(d)
        except Exception as e:report['price_errors'].append([d,type(e).__name__])
    ranked=sorted(missing,key=lambda c:(-sum(maps[d][c][3] for d in missing[c]),c))
    report['missing_candidates']=len(ranked); consecutive=0
    for c in ranked[:a.limit]:
        report['attempted']+=1
        dates=sorted(missing[c]); start,end=dates[0],dates[-1]
        try:
            q=call(exact_series,stock,c,start,end,ds)
            f=call(stock.get_market_ohlcv_by_date,day(start),day(end),c,adjusted=False)
            need(not f.empty and f.index.is_unique and {'종가','거래량','거래대금'}<=set(f.columns),'EXACT_PRICE')
            px={dt.strftime('%Y-%m-%d'):[integer(r[k]) for k in ('종가','거래량','거래대금')] for dt,r in f.iterrows()}
            conflict=False
            for d in ds:
                r=old.get(d,{}).get(c)
                if r and d in q and ([q[d][k] for k in ACTORS]!=r[5:] or px.get(d)!=r[2:5]):conflict=True;break
            if conflict:report['conflicts']+=1;continue
            for d in dates:
                r=recover_row(c,maps[d][c],q.get(d),px.get(d))
                if r:
                    docs[d],n=append_verified(docs[d],[r]);report['added']+=n
            consecutive=0
        except Exception as e:
            report['failures']+=1;consecutive+=1
            if consecutive>=5:break
    a.output.mkdir(parents=True,exist_ok=True);out=a.output/'data';out.mkdir(exist_ok=True)
    files={}
    for d,v in sorted(docs.items()):
        rows=validate(v,d)
        need(all(rows.get(c)==r for c,r in old.get(d,{}).items()),'OLD_ROW_CHANGED')
        dest=out/(d+'.json')
        if d in old and len(rows)==len(old[d]):shutil.copyfile(a.source/dest.name,dest)
        else:dump(dest,v)
        files[d]=digest(dest)
    new={'schema':m['schema'],'days':sorted(docs),'requested':ds,'files':files,'run':a.run}
    # Preserve identical manifest if absolutely nothing changed.
    if all(m.get(k)==new[k] for k in ('days','requested','files')):shutil.copyfile(a.source/'manifest.json',out/'manifest.json')
    else:dump(out/'manifest.json',new)
    load(out)
    report.update(after_rows=sum(len(v['rows']) for v in docs.values()),after_eligible=sum(v['eligible'] for v in docs.values()),ready_days=len(docs),requested_days=len(ds))
    dump(a.output/'report.json',report);print(json.dumps(report),flush=True)
if __name__=='__main__':main()
