"""Read-only current theme membership probe. No orders, historical backfill or DB writes.
Only counts and sanitized errors are emitted; no membership redistribution.
"""
import os,json,re,time,unittest,sys
from datetime import datetime,timezone,timedelta
from pathlib import Path
import urllib.request
from urllib.error import HTTPError
HOST='https://api.kiwoom.com'
KST=timezone(timedelta(hours=9))
def need(ok,reason):
    if not ok: raise ValueError(reason)
def label(x):return isinstance(x,str) and 0<len(x.strip())<=100 and not any(ord(c)<32 for c in x)
def code(x):
    # Accept only exact KRX six-character response or documented A-prefix.
    if isinstance(x,str) and re.fullmatch(r'A[0-9A-Z]{6}',x):x=x[1:]
    need(isinstance(x,str) and re.fullmatch(r'[0-9A-Z]{6}',x),'MEMBER_CODE')
    return x
def call(path,body,headers):
    req=urllib.request.Request(HOST+path,data=json.dumps(body).encode(),headers={'Content-Type':'application/json;charset=UTF-8',**headers},method='POST')
    with urllib.request.urlopen(req,timeout=30) as r:
        raw=r.read(4*1024*1024+1)
        need(len(raw)<=4*1024*1024,'RESPONSE_SIZE')
        data=json.loads(raw)
        need(isinstance(data,dict) and str(data.get('return_code'))=='0','API_RETURN_CODE')
        return data,r.headers
def pages(request,tr,body,key,max_pages=50):
    out=[];cursor='';used=set()
    for i in range(max_pages):
        data,h=request(tr,body,'Y' if cursor else 'N',cursor)
        need(isinstance(data.get(key),list),'RESPONSE_ARRAY')
        out.extend(data[key]);need(len(out)<=20000,'RESPONSE_ROWS')
        flag=h.get('cont-yn','N')
        need(flag in ('Y','N'),'CONT_FLAG')
        if flag=='N':return out
        cursor=h.get('next-key','')
        need(isinstance(cursor,str) and 0<len(cursor)<=200 and cursor not in used,'CONT_CURSOR')
        used.add(cursor)
    raise ValueError('CONT_LIMIT')
def groups(request):
    raw=pages(request,'ka90001',{'qry_tp':'0','stk_cd':'','date_tp':'10','thema_nm':'','flu_pl_amt_tp':'1','stex_tp':'1'},'thema_grp')
    rows={}
    for x in raw:
        k=x.get('thema_grp_cd');n=x.get('thema_grp_nm')
        need(isinstance(k,str) and re.fullmatch(r'[0-9A-Za-z_-]{1,20}',k) and label(n) and k not in rows,'GROUP_IDENTITY')
        rows[k]=n.strip()
    need(0<len(rows)<=1500,'GROUP_COUNT')
    return rows
def members(request,k):
    raw=pages(request,'ka90002',{'date_tp':'2','thema_grp_cd':k,'stex_tp':'1'},'thema_comp_stk')
    out={}
    for x in raw:
        c=code(x.get('stk_cd'));n=x.get('stk_nm')
        need(label(n) and c not in out,'MEMBER_IDENTITY')
        out[c]=n.strip()
    need(0<len(out)<=3000,'MEMBER_COUNT')
    return out
def probe(request,limit):
    start=datetime.now(KST);g=groups(request);seen={};fail=0;links=0;good=0
    for k in sorted(g)[:limit]:
        try:m=members(request,k)
        except (ValueError,HTTPError,TimeoutError,OSError):fail+=1;continue
        good+=1;links+=len(m)
        for c,n in m.items():
            need(c not in seen or seen[c]==n,'CROSS_GROUP_IDENTITY')
            seen[c]=n
    end=datetime.now(KST)
    need(start.date()==end.date(),'DATE_CHANGED')
    return {'status':'PROBE_COMPLETE' if good and not fail else 'PROBE_PARTIAL' if good else 'MEMBERS_UNAVAILABLE','source':'KIWOOM_REST_CURRENT','observed_at_kst':end.isoformat(),'groups_received':len(g),'groups_requested':min(limit,len(g)),'groups_valid':good,'groups_failed':fail,'unique_stocks_in_sample':len(seen),'links_in_sample':links,'all_groups_checked':limit>=len(g),'writes':0,'limitations':'Current provider membership, not historical proof. No KRX identity join yet.'}
def main():
    key=os.environ.get('KIWOOM_APP_KEY','').strip();secret=os.environ.get('KIWOOM_APP_SECRET','').strip()
    if not key or not secret:
        report={'status':'KIWOOM_CREDENTIALS_MISSING','writes':0}
    else:
        data,_=call('/oauth2/token',{'grant_type':'client_credentials','appkey':key,'secretkey':secret},{'api-id':'au10001'})
        token=data.get('token')
        need(isinstance(token,str) and len(token)>10,'TOKEN_MISSING')
        def request(tr,body,cy,nk):
            time.sleep(.4)
            return call('/api/dostk/thme',body,{'authorization':'Bearer '+token,'api-id':tr,'cont-yn':cy,'next-key':nk})
        report=probe(request,int(os.environ.get('THEME_PROBE_LIMIT','20')))
    path=Path('output/kiwoom-theme-probe');path.mkdir(parents=True,exist_ok=True)
    (path/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print('BLUE_KIWOOM_THEME_PROBE',json.dumps(report,ensure_ascii=False))
    if report['status']!='PROBE_COMPLETE':raise SystemExit(1)
class Tests(unittest.TestCase):
    def test_pages(self):
        def request(tr,b,cy,nk):return ({'rows':[1]},{'cont-yn':'Y','next-key':'next'}) if not nk else ({'rows':[2]},{'cont-yn':'N'})
        self.assertEqual(pages(request,'x',{},'rows'),[1,2])
        with self.assertRaisesRegex(ValueError,'CONT_CURSOR'):pages(lambda *a:({'rows':[]},{'cont-yn':'Y','next-key':'same'}),'x',{},'rows')
    def test_groups_and_members(self):
        def request(tr,*a):return ({'thema_grp':[{'thema_grp_cd':'100','thema_grp_nm':'테마A'}]} if tr=='ka90001' else {'thema_comp_stk':[{'stk_cd':'A005930','stk_nm':'삼성전자'},{'stk_cd':'000660','stk_nm':'SK하이닉스'}]}, {'cont-yn':'N'})
        r=probe(request,20);self.assertEqual((r['groups_received'],r['groups_valid'],r['unique_stocks_in_sample']),(1,1,2))
        self.assertEqual(r['writes'],0)
        with self.assertRaisesRegex(ValueError,'MEMBER_CODE'):code('005930_NX')
    def test_invalid_response(self):
        with self.assertRaisesRegex(ValueError,'RESPONSE_ARRAY'):pages(lambda *a:({},{}),'x',{},'rows')
if __name__=='__main__':
    if '--test' in sys.argv:unittest.main(argv=[sys.argv[0]])
    else:
        try:main()
        except Exception as e:
            print('BLUE_KIWOOM_THEME_PROBE_FAILED',str(e) if isinstance(e,ValueError) and re.fullmatch('[A-Z_]+',str(e)) else type(e).__name__)
            raise SystemExit(1)
