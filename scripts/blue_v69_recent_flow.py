"""Bounded read-only recent exact-date flow reference. No DB or production write."""
import sys, json, hashlib,time
from pathlib import Path
from collections import Counter
from blue_direction_flow import exact_series,integer
END='2026-12-30'
ACT={'institution':'기관합계','individual':'개인','corporation':'기타법인','foreign':'외국인','other_foreign':'기타외국인'}
def need(b,msg):
 if not b: raise ValueError(msg)
def call(f,*a,**kw):
 time.sleep(.65);return f(*a,**kw)
def day(s):return s.replace('-','')
def capture(stock,date):
 prices={}
 for m in ['KOSPI','KOSDAQ']:
  f=call(stock.get_market_ohlcv_by_ticker,day(date),market=m,alternative=False)
  need(not f.empty and f.index.is_unique and {'종가','거래량','거래대금'}<=set(f.columns),'PRICE_SCHEMA')
  for code,row in f.iterrows():
   c=str(code);need(c not in prices,'PRICE_DUP')
   p,v,a=(integer(row[k]) for k in ['종가','거래량','거래대금'])
   if min(p,v,a)>0:prices[c]=[m,p,v,a]
 tables={}
 for key,actor in ACT.items():
  f=call(stock.get_market_net_purchases_of_equities,day(date),day(date),'ALL',actor)
  need(not f.empty and f.index.is_unique and {'매도거래대금','매수거래대금','순매수거래대금'}<=set(f.columns),'FLOW_SCHEMA')
  q={}
  for c,r in f.iterrows():
   a,b,n=(integer(r[k]) for k in ['매도거래대금','매수거래대금','순매수거래대금'])
   need(a>=0 and b>=0 and b-a==n,'FLOW_ARITH');q[str(c)]=n
  tables[key]=q
 common=set(prices).intersection(*[set(v) for v in tables.values()]);out=[]
 for c in sorted(common):
  m,p,v,a=prices[c];q={k:t[c] for k,t in tables.items()};need(sum(q.values())==0,'FLOW_BALANCE')
  vals=[q['individual'],q['institution'],q['foreign']+q['other_foreign'],q['corporation']]
  need(all(abs(n)<=a for n in vals),'FLOW_AMOUNT_BOUND')
  out.append([c,m,p,v,a,*vals])
 # Deterministically check two independent endpoint samples per market, same provider.
 checks=[]
 for m in ['KOSPI','KOSDAQ']:
  g=[r for r in out if r[1]==m];need(len(g)>=20,'MARKET_SAMPLE')
  for row in (g[len(g)//4],g[3*len(g)//4]):
   c=row[0];x=call(exact_series,stock,c,date,date,[date]);need(date in x,'EXACT_MISSING');q=x[date]
   need([q[k] for k in ['individual','institution','foreign_total','corporation']]==row[5:],'EXACT_PARITY')
   checks.append(c)
 return {'schema':'BLUE_CONTACT_FLOW_DAY_V1','date':date,'source':'KRX_VIA_PYKRX_1_2_9','rows':out,'eligible':len(prices),'exactChecked':checks,'coverage':{k:len(set(t)&set(prices)) for k,t in tables.items()}}
def main():
 from pykrx import stock
 part=int(sys.argv[1]);need(part in range(4),'PART')
 days_by_market=[]
 for idx in ['1001','2001']:
  f=call(stock.get_index_ohlcv_by_date,'20261115',day(END),idx)
  ds=[d.strftime('%Y-%m-%d') for d in f.index];need(len(ds)>=20 and ds[-1]==END and ds==sorted(set(ds)),'CALENDAR');days_by_market.append(ds[-20:])
 need(days_by_market[0]==days_by_market[1],'CALENDAR_PARITY')
 out=Path('output/v69');out.mkdir(parents=True,exist_ok=True)
 status=[]
 for d in days_by_market[0][part*5:(part+1)*5]:
  try:
   r=capture(stock,d);p=out/(d+'.json');p.write_text(json.dumps(r,separators=(',',':')));status.append({'date':d,'rows':len(r['rows']),'eligible':r['eligible'],'sha256':hashlib.sha256(p.read_bytes()).hexdigest()});print('V69_READY',d,len(r['rows']),r['eligible'],flush=True)
  except Exception as exc:
   # Fail closed, report day missing rather than impute.
   status.append({'date':d,'error':str(exc) if isinstance(exc,ValueError) else type(exc).__name__});print('V69_MISSING',d,status[-1]['error'],flush=True)
 (out/('manifest-'+str(part)+'.json')).write_text(json.dumps(status))
if __name__=='__main__': main()
