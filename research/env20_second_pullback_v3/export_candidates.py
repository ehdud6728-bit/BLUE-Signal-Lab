"""Read an already audited BLUE source, exact historic D5 memberships; encrypt selected paths only."""
import argparse,base64,collections,hashlib,json,os,math
from pathlib import Path
from datetime import date,timedelta
CUTOFF='2026-11-09'; FMT='BLUE_P2_V3_RSA_AES_GCM'
def need(ok,msg):
 if not ok: raise ValueError(msg)
def digest(b): return hashlib.sha256(b).hexdigest()
def valid(row,m):
 return row is not None and row['market']==m and all(type(row[k]) is int and row[k]>0 for k in ['open','high','low','close']) and row['low']<=min(row['open'],row['close'])<=max(row['open'],row['close'])<=row['high']
def contiguous(rows,m):
 return all(valid(r,m) for r in rows) and all(5*abs(b['open']-a['close'])<2*a['close'] for a,b in zip(rows,rows[1:]))
def select(source,cal):
 need(source['format']=='BLUE_TURSO_EXIT_SOURCE_V1' and source['audits_readback_verified'] is True,'SOURCE_AUDIT')
 eod=source['eod_days']; days=[r['day'] for r in eod];need(days==sorted(set(days)) and all(r['actual']==r['expected'] for r in eod),'EOD_AUDIT')
 need(cal==sorted(set(cal)),'CALENDAR'); ix={d:i for i,d in enumerate(cal)}; good=set(source['research_audited_dates']); need(good<=set(days),'RESEARCH_DATES')
 bars={(r['day'],r['code']):r for r in source['bars']};need(len(bars)==len(source['bars']) and all(d in days for d,c in bars),'BAR_KEYS')
 keys=[(s['day'],s['code']) for s in source['signals']];need(len(keys)==len(set(keys)) and all(d in good and (d,c) in bars for d,c in keys),'SIGNAL_KEY')
 counts=collections.Counter(); rows=[]
 for s in source['signals']:
  d,c=s['day'],s['code']
  if d>=CUTOFF or 'ENV20_LOWER_TOUCH' not in s['names']:continue
  counts['pre_cutoff_signal']+=1
  need(d in ix,'SIGNAL_CALENDAR');i=ix[d]
  if i+5>=len(cal) or cal[i+5]>=CUTOFF:counts['d5_overlap_or_pending']+=1;continue
  if i<20 or not set(cal[i-20:i]).issubset(days):counts['amount_calendar_missing']+=1;continue
  b=bars[d,c];m=b['market'];h=[bars.get((t,c),{}) for t in cal[i-20:i]];a=[r.get('amount') for r in h];a0=b.get('amount')
  if not all(type(x) is int and x>=0 for x in [a0,*a]) or sum(a)<=0:counts['amount_missing']+=1;continue
  total=sum(a)
  if not(total<=40*a0 and 20*a0<total):counts['other_band']+=1;continue
  counts['target_band']+=1
  p=[bars.get((t,c)) for t in cal[i:i+6]]
  if not contiguous(p,m):counts['d5_missing_or_discontinuous']+=1;continue
  counts['original_d5_complete']+=1
  if i+15>=len(cal) or cal[i+15]>=CUTOFF:counts['d15_overlap_or_pending']+=1;continue
  counts['d15_time_eligible']+=1
  history=cal[i-20:i+16]; available=[dict(bars[t,c]) for t in history if (t,c) in bars]
  rows.append(dict(day=d,code=c,name=s.get('stock_name_at_signal'),market=m,calendar=history,original=available,amount_numerator=20*a0,amount_denominator=total))
 need(counts['target_band']==counts['original_d5_complete']+counts['d5_missing_or_discontinuous'],'PARTITION')
 need(counts['original_d5_complete']==len(rows)+counts['d15_overlap_or_pending'],'D15_PARTITION')
 return rows,dict(counts)
def seal(obj,pub_path,out):
 from cryptography.hazmat.primitives import hashes,serialization
 from cryptography.hazmat.primitives.asymmetric import padding,rsa
 from cryptography.hazmat.primitives.ciphers.aead import AESGCM
 pub=serialization.load_pem_public_key(pub_path.read_bytes());need(isinstance(pub,rsa.RSAPublicKey) and pub.key_size>=3072,'RSA')
 fingerprint=digest(pub.public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo))
 key=AESGCM.generate_key(bit_length=256);nonce=os.urandom(12); raw=json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()
 enc=lambda b:base64.b64encode(b).decode('ascii')
 z=dict(schema=FMT,fingerprint=fingerprint,nonce=enc(nonce),key=enc(pub.encrypt(key,padding.OAEP(mgf=padding.MGF1(hashes.SHA256()),algorithm=hashes.SHA256(),label=None))),ciphertext=enc(AESGCM(key).encrypt(nonce,raw,(FMT+'|'+fingerprint).encode())))
 out.write_text(json.dumps(z,separators=(',',':')))
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=Path,required=True);ap.add_argument('--public-key',type=Path,required=True);ap.add_argument('--out',type=Path,required=True);a=ap.parse_args()
 raw=a.source.read_bytes();src=json.loads(raw)
 from pattern_performance_env20_amount20_downside import load_index
 start=(date.fromisoformat(src['eod_days'][0]['day'])-timedelta(days=45)).isoformat()
 idx=load_index(start,CUTOFF);cal=list(idx['KOSPI']);need(cal==list(idx['KOSDAQ']),'INDEX_CALENDAR')
 rows,counts=select(src,cal)
 meta=dict(schema='BLUE_P2_V3_SOURCE',source_sha256=digest(raw),source_asof=src['asof_day'],source_start=src['eod_days'][0]['day'],calendar_start=cal[0],calendar_end=cal[-1],calendar_sha256=digest(json.dumps(cal).encode()),counts=counts,unique_codes=len({r['code'] for r in rows}),signal_dates=len({r['day'] for r in rows}))
 a.out.mkdir(parents=True,exist_ok=True);seal(dict(meta=meta,calendar=cal,rows=rows),a.public_key,a.out/'candidates-sealed.json');(a.out/'aggregate.json').write_text(json.dumps(meta,indent=2));print('RESEARCH_ONLY',json.dumps(meta))
if __name__=='__main__':main()
